package app.opencalc.calculator;

import android.app.Activity;
import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import android.view.View;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

/**
 * OpenCalc universal haptic engine (v2.4.0).
 *
 * JS API:
 *   HapticEngine.play({ kind: "tick" | "click" | "heavy" | "confirm" | "reject", strength: 1..5 })
 *     -> { ok, path: "primitive" | "view" | "predefined" | "oneShot" | "none" }
 *   HapticEngine.getCapabilities()
 *     -> { hasVibrator, hasAmplitudeControl, supportsClickPrimitive,
 *          supportsTickPrimitive, sdkInt, recommendedPath }
 *
 * Design:
 *  - Uses Android's core haptic APIs in a capability-driven fallback chain
 *    (see HapticPolicy). No brand-specific hardcoding, so Global and Chinese
 *    ROMs from any OEM follow the same rules:
 *      1. VibrationEffect.Composition primitives (API 30+) when every required
 *         primitive is supported (rich linear-motor devices; scale = strength).
 *      2. Direct one-shot: amplitude-scaled on amplitude-capable motors, or a
 *         full-strength longer ERM-safe pulse on devices without amplitude
 *         control (the most reliable vibration-only path on budget phones).
 *      3. View.performHapticFeedback semantic constants (OEM-tuned, no special
 *         permission, respects the system touch-feedback setting).
 *      4. Predefined VibrationEffect (API 29+, platform fallback built in).
 *    Confirm/reject alerts start with semantic VIEW constants, then predefined,
 *    then one-shot.
 *  - Direct Vibrator calls pass USAGE_TOUCH (API 33+) or sonification
 *    AudioAttributes (API 26-32) so the OS applies the touch-feedback policy.
 *  - Never bypasses user policy (DND, battery saver, silent/mute, OEM haptics
 *    switches); all failures are caught and haptics never block input.
 */
@CapacitorPlugin(name = "HapticEngine")
public class HapticEnginePlugin extends Plugin {

    private Vibrator vibrator() {
        try {
            Context context = getContext();
            if (context == null) return null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager manager =
                        (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                return manager != null ? manager.getDefaultVibrator() : null;
            }
            return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private HapticPolicy.Caps capabilities() {
        Vibrator v = vibrator();
        boolean hasVibrator = false;
        boolean hasAmplitude = false;
        boolean clickPrimitive = false;
        boolean tickPrimitive = false;
        try {
            if (v != null) {
                hasVibrator = v.hasVibrator();
                if (hasVibrator) {
                    hasAmplitude = v.hasAmplitudeControl();
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        clickPrimitive = v.areAllPrimitivesSupported(
                                VibrationEffect.Composition.PRIMITIVE_CLICK
                        );
                        tickPrimitive = v.areAllPrimitivesSupported(
                                VibrationEffect.Composition.PRIMITIVE_TICK
                        );
                    }
                }
            }
        } catch (Throwable ignored) {
            // Keep whatever capability bits were safely determined.
        }
        return new HapticPolicy.Caps(
                hasVibrator,
                hasAmplitude,
                clickPrimitive,
                tickPrimitive,
                Build.VERSION.SDK_INT
        );
    }

    @PluginMethod
    public void play(PluginCall call) {
        if (call == null) return;
        String kind = HapticPolicy.KIND_CLICK;
        int strength = 3;
        try {
            String rawKind = call.getString("kind", HapticPolicy.KIND_CLICK);
            kind = HapticPolicy.normalizeKind(rawKind);
            Integer strengthOpt = call.getInt("strength", 3);
            strength = HapticPolicy.clampStrength(strengthOpt == null ? 3 : strengthOpt);
        } catch (Throwable ignored) {
            // Use defaults.
        }

        try {
            HapticPolicy.Caps caps = capabilities();
            List<HapticPolicy.Plan> chain = HapticPolicy.chainFor(kind, strength, caps);
            executeChain(call, chain, 0, kind, strength);
        } catch (Throwable t) {
            try {
                call.resolve(result(false, HapticPolicy.Path.NONE.id));
            } catch (Throwable ignored) {}
        }
    }

    /**
     * Runs the fallback chain in order. Direct Vibrator paths (the common key
     * path on all tiers) execute on the calling bridge thread so the UI thread
     * is untouched; only View.performHapticFeedback hops to the main thread
     * (required by the framework for an attached visible view).
     */
    private void executeChain(
            PluginCall call,
            List<HapticPolicy.Plan> chain,
            int index,
            String kind,
            int strength
    ) {
        if (chain == null || index >= chain.size()) {
            resolvePlay(call, false, HapticPolicy.Path.NONE.id, kind, strength);
            return;
        }
        HapticPolicy.Plan plan = chain.get(index);
        if (plan.path == HapticPolicy.Path.VIEW) {
            Runnable runView = () -> runPlanAndContinue(call, chain, index, kind, strength);
            if (Looper.myLooper() == Looper.getMainLooper()) {
                runView.run();
            } else {
                try {
                    new Handler(Looper.getMainLooper()).post(runView);
                } catch (Throwable t) {
                    resolvePlay(call, false, HapticPolicy.Path.NONE.id, kind, strength);
                }
            }
            return;
        }
        runPlanAndContinue(call, chain, index, kind, strength);
    }

    private void runPlanAndContinue(
            PluginCall call,
            List<HapticPolicy.Plan> chain,
            int index,
            String kind,
            int strength
    ) {
        HapticPolicy.Plan plan = chain.get(index);
        boolean sent = false;
        try {
            sent = execute(plan);
        } catch (Throwable ignored) {
            sent = false;
        }
        if (sent) {
            resolvePlay(call, true, plan.path.id, kind, strength);
            return;
        }
        executeChain(call, chain, index + 1, kind, strength);
    }

    private void resolvePlay(PluginCall call, boolean ok, String path, String kind, int strength) {
        if (call == null) return;
        JSObject out = result(ok, path);
        try {
            out.put("kind", kind);
            out.put("strength", strength);
        } catch (Throwable ignored) {}
        try {
            call.resolve(out);
        } catch (Throwable ignored) {}
    }

    private boolean execute(HapticPolicy.Plan plan) {
        if (plan == null) return false;
        switch (plan.path) {
            case PRIMITIVE:
                return playPrimitive(plan);
            case VIEW:
                return playSemantic(plan.semantic);
            case PREDEFINED:
                return playPredefined(plan.predefined);
            case ONE_SHOT:
                return playOneShot(plan.durationMs, plan.amplitude);
            default:
                return false;
        }
    }

    private boolean playPrimitive(HapticPolicy.Plan plan) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false; // API 30+
        Vibrator v = vibrator();
        if (v == null) return false;
        try {
            int primitiveId = "tick".equals(plan.primitive)
                    ? VibrationEffect.Composition.PRIMITIVE_TICK
                    : VibrationEffect.Composition.PRIMITIVE_CLICK;
            float scale = Math.max(0.05f, Math.min(1.0f, plan.scale));
            VibrationEffect effect = VibrationEffect.startComposition()
                    .addPrimitive(primitiveId, scale)
                    .compose();
            vibrateEffect(v, effect);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private boolean playSemantic(HapticPolicy.Semantic semantic) {
        if (semantic == null) return false;
        try {
            Activity activity = getActivity();
            if (activity == null || activity.getWindow() == null) return false;
            View decor = activity.getWindow().getDecorView();
            if (decor == null || !decor.isAttachedToWindow() || !decor.isShown()) return false;
            int constant = semanticConstant(semantic);
            if (constant < 0) return false;
            // FLAG_IGNORE_VIEW_SETTING only bypasses this view's flag; system
            // touch-feedback settings are still respected by the framework.
            return decor.performHapticFeedback(
                    constant,
                    HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING
            );
        } catch (Throwable ignored) {
            return false;
        }
    }

    private boolean playPredefined(String name) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false; // API 29+
        Vibrator v = vibrator();
        if (v == null) return false;
        try {
            int effectId = predefinedConstant(name);
            if (effectId < 0) return false;
            vibrateEffect(v, VibrationEffect.createPredefined(effectId));
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private boolean playOneShot(long durationMs, int amplitude) {
        Vibrator v = vibrator();
        if (v == null) return false;
        try {
            long ms = Math.max(1L, Math.min(2000L, durationMs));
            int amp = Math.max(1, Math.min(255, amplitude));
            vibrateEffect(v, VibrationEffect.createOneShot(ms, amp));
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void vibrateEffect(Vibrator v, VibrationEffect effect) {
        if (v == null || effect == null) throw new IllegalStateException("Vibrator unavailable");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            // API 33+: USAGE_TOUCH so the OS applies touch-feedback policy and
            // per-usage intensity consistently across OEM skins.
            v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH));
        } else {
            // API 26-32: AOSP maps sonification usage to touch feedback.
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            v.vibrate(effect, attrs);
        }
    }

    private static int semanticConstant(HapticPolicy.Semantic semantic) {
        switch (semantic) {
            case KEYBOARD_TAP:
                return HapticFeedbackConstants.KEYBOARD_TAP;
            case VIRTUAL_KEY:
                return HapticFeedbackConstants.VIRTUAL_KEY;
            case LONG_PRESS:
                return HapticFeedbackConstants.LONG_PRESS;
            case CONFIRM:
                return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                        ? HapticFeedbackConstants.CONFIRM
                        : HapticFeedbackConstants.VIRTUAL_KEY;
            case REJECT:
                return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                        ? HapticFeedbackConstants.REJECT
                        : HapticFeedbackConstants.LONG_PRESS;
            default:
                return HapticFeedbackConstants.VIRTUAL_KEY;
        }
    }

    private static int predefinedConstant(String name) {
        if (name == null) return -1;
        switch (name) {
            case "tick":
                return VibrationEffect.EFFECT_TICK;
            case "heavy_click":
                return VibrationEffect.EFFECT_HEAVY_CLICK;
            case "double_click":
                return VibrationEffect.EFFECT_DOUBLE_CLICK;
            case "click":
            default:
                return VibrationEffect.EFFECT_CLICK;
        }
    }

    private static JSObject result(boolean ok, String path) {
        JSObject out = new JSObject();
        try {
            out.put("ok", ok);
            out.put("path", path == null ? HapticPolicy.Path.NONE.id : path);
        } catch (Throwable ignored) {}
        return out;
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        if (call == null) return;
        try {
            HapticPolicy.Caps caps = capabilities();
            JSObject out = new JSObject();
            out.put("hasVibrator", caps.hasVibrator);
            out.put("hasAmplitudeControl", caps.hasAmplitudeControl);
            out.put("supportsClickPrimitive", caps.supportsClickPrimitive);
            out.put("supportsTickPrimitive", caps.supportsTickPrimitive);
            out.put("sdkInt", caps.sdkInt);
            List<HapticPolicy.Plan> chain = HapticPolicy.chainFor(
                    HapticPolicy.KIND_CLICK,
                    3,
                    caps
            );
            out.put("recommendedPath", chain.isEmpty() ? "none" : chain.get(0).path.id);
            call.resolve(out);
        } catch (Throwable t) {
            try {
                JSObject fallback = new JSObject();
                fallback.put("hasVibrator", false);
                fallback.put("recommendedPath", "none");
                call.resolve(fallback);
            } catch (Throwable ignored) {}
        }
    }
}
