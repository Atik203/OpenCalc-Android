package app.opencalc.calculator;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import android.view.View;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * OpenCalc native haptic engine.
 *
 * JS API: HapticEngine.play({ kind: "tick" | "click" | "heavy" | "confirm" | "reject", strength: 1..5 })
 *
 * - tick / click / heavy: short, sharp waveforms whose duration and amplitude scale with
 *   the user-selected strength (1 = Light ... 5 = Max). Amplitude control is supported by
 *   modern linear motors (e.g. vivo X300 Pro), so higher strength is genuinely stronger.
 * - confirm / reject: Android's semantic CONFIRM / REJECT feedback constants, which OEM
 *   haptic engines (OriginOS, One UI, Pixel) tune natively, with a waveform fallback.
 */
@CapacitorPlugin(name = "HapticEngine")
public class HapticEnginePlugin extends Plugin {

    private Vibrator vibrator() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager manager =
                    (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return manager != null ? manager.getDefaultVibrator() : null;
        }
        return (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
    }

    private boolean hasVibrator() {
        Vibrator v = vibrator();
        return v != null && v.hasVibrator();
    }

    @PluginMethod
    public void play(PluginCall call) {
        String kind = call.getString("kind", "click");
        Integer strengthOpt = call.getInt("strength", 3);
        int strength = strengthOpt == null ? 3 : Math.max(1, Math.min(5, strengthOpt));

        try {
            if ("confirm".equals(kind) || "reject".equals(kind)) {
                semanticFeedback(
                        "confirm".equals(kind) ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.REJECT,
                        "confirm".equals(kind) ? "click" : "heavy",
                        strength);
            } else {
                pulse(kind, strength);
            }
        } catch (Exception ignored) {
            // Haptics must never interfere with calculator input.
        }
        call.resolve();
    }

    /**
     * Plays a single crisp pulse. Duration and amplitude grow with strength 1..5.
     * At strength 3: tick 12ms/95, click 21ms/183, heavy 31ms/203.
     */
    private void pulse(String kind, int strength) {
        Vibrator v = vibrator();
        if (v == null || !v.hasVibrator()) return;

        double t = (strength - 1) / 4.0; // 0.0 .. 1.0

        double durationMs;
        int amplitude;
        switch (kind) {
            case "tick":
                durationMs = 8.0 + 7.0 * t; // 8 .. 15 ms
                amplitude = (int) Math.round(45 + 95 * t); // 45 .. 140
                break;
            case "heavy":
                durationMs = 24.0 + 14.0 * t; // 24 .. 38 ms
                amplitude = (int) Math.round(150 + 105 * t); // 150 .. 255
                break;
            case "click":
            default:
                durationMs = 15.0 + 12.0 * t; // 15 .. 27 ms
                amplitude = (int) Math.round(110 + 145 * t); // 110 .. 255
                break;
        }
        amplitude = Math.max(1, Math.min(255, amplitude));
        long ms = Math.max(1L, Math.round(durationMs));

        // createWaveform with amplitude array requires API 26 (our minSdk).
        v.vibrate(VibrationEffect.createWaveform(new long[] { 0, ms }, new int[] { 0, amplitude }, -1));
    }

    private void semanticFeedback(int viewConstant, String fallbackKind, int strength) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            View decor = getActivity() != null ? getActivity().getWindow().getDecorView() : null;
            if (decor != null && decor.performHapticFeedback(viewConstant)) return;
        }
        pulse(fallbackKind, strength);
    }
}
