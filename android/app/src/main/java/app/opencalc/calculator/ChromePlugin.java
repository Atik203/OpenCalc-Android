package app.opencalc.calculator;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.provider.Settings;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * OpenCalc app chrome bridge (v1.4.0; device profile added in v2.4.0).
 *
 * JS API:
 *   Chrome.setKeepAwake({ enabled: boolean })
 *   Chrome.getDeviceProfile()
 *     -> { performanceTier: "lite" | "balanced" | "high", lite, lowRam,
 *          totalMemMb, memoryClassMb, cores, sdkInt, mediaPerformanceClass,
 *          socModel, socManufacturer, hardware, webViewMajor,
 *          gpuRenderer, gpuVendor, touchFeedbackEnabled }
 *
 * Adds/clears FLAG_KEEP_SCREEN_ON on the activity window so the screen stays on
 * while the user is calculating. Always resolves with a JSON object and never
 * throws into the WebView, even when the activity is unavailable.
 */
@CapacitorPlugin(name = "Chrome")
public class ChromePlugin extends Plugin {

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        if (call == null) return;
        boolean enabled = false;
        try {
            enabled = Boolean.TRUE.equals(call.getBoolean("enabled", Boolean.FALSE));
        } catch (Throwable ignored) {
            enabled = false;
        }
        try {
            Activity activity = getActivity();
            if (activity == null) {
                resolveResult(call, enabled, false);
                return;
            }
            final boolean wanted = enabled;
            activity.runOnUiThread(() -> {
                boolean applied = false;
                try {
                    Activity current = getActivity();
                    Window window = current != null ? current.getWindow() : null;
                    if (window != null) {
                        if (wanted) {
                            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        } else {
                            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        }
                        applied = true;
                    }
                } catch (Throwable ignored) {
                    // Never let window flags interfere with the UI.
                }
                resolveResult(call, wanted, applied);
            });
        } catch (Throwable ignored) {
            resolveResult(call, enabled, false);
        }
    }

    private void resolveResult(PluginCall call, boolean enabled, boolean applied) {
        if (call == null) return;
        try {
            JSObject out = new JSObject();
            out.put("enabled", enabled);
            out.put("applied", applied);
            call.resolve(out);
        } catch (Throwable ignored) {}
    }

    /**
     * Returns a compact device performance profile used by the web shell's
     * Auto performance tier (Lite / Balanced / High). Capability/spec signals
     * only (RAM, cores, API, WebView, GPU renderer/vendor, soft SoC hints); no
     * brand allowlists and no region checks, so global and Chinese ROMs with
     * identical hardware classify the same. Never throws into JS.
     */
    @PluginMethod
    public void getDeviceProfile(PluginCall call) {
        if (call == null) return;
        JSObject out = new JSObject();
        String tier = DeviceTier.TIER_HIGH;
        try {
            Context context = getContext();
            boolean lowRam = false;
            int totalMemMb = 0;
            int memoryClassMb = 0;
            int cores = 0;
            int sdkInt = Build.VERSION.SDK_INT;
            int mediaPerformanceClass = 0;
            String socModel = "";
            String socManufacturer = "";
            String hardware = "";
            int webViewMajor = 0;
            String gpuRenderer = "";
            String gpuVendor = "";

            if (context != null) {
                try {
                    ActivityManager am =
                            (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
                    if (am != null) {
                        lowRam = am.isLowRamDevice();
                        memoryClassMb = am.getMemoryClass();
                        ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
                        am.getMemoryInfo(info);
                        totalMemMb = (int) Math.max(0L, info.totalMem / (1024L * 1024L));
                    }
                } catch (Throwable ignored) {}
                try {
                    cores = Runtime.getRuntime().availableProcessors();
                } catch (Throwable ignored) {}
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    mediaPerformanceClass = Build.VERSION.MEDIA_PERFORMANCE_CLASS;
                } catch (Throwable ignored) {}
                try {
                    socModel = Build.SOC_MODEL == null ? "" : Build.SOC_MODEL;
                    socManufacturer = Build.SOC_MANUFACTURER == null ? "" : Build.SOC_MANUFACTURER;
                } catch (Throwable ignored) {}
            }
            try {
                hardware = Build.HARDWARE == null ? "" : Build.HARDWARE;
            } catch (Throwable ignored) {}
            try {
                PackageInfo webViewPkg = WebView.getCurrentWebViewPackage();
                if (webViewPkg != null && webViewPkg.versionName != null) {
                    webViewMajor = DeviceTier.parseMajorVersion(webViewPkg.versionName);
                }
            } catch (Throwable ignored) {}
            try {
                String[] gpu = GpuProbe.probe();
                gpuRenderer = gpu[0] == null ? "" : gpu[0];
                gpuVendor = gpu[1] == null ? "" : gpu[1];
            } catch (Throwable ignored) {}

            DeviceTier.Signals signals = new DeviceTier.Signals(
                    lowRam,
                    totalMemMb,
                    memoryClassMb,
                    cores,
                    sdkInt,
                    mediaPerformanceClass,
                    socModel,
                    socManufacturer,
                    hardware,
                    webViewMajor,
                    gpuRenderer,
                    gpuVendor
            );
            tier = DeviceTier.tier(signals);

            out.put("performanceTier", tier);
            out.put("lite", DeviceTier.TIER_LITE.equals(tier));
            out.put("lowRam", lowRam);
            out.put("totalMemMb", totalMemMb);
            out.put("memoryClassMb", memoryClassMb);
            out.put("cores", cores);
            out.put("sdkInt", sdkInt);
            out.put("mediaPerformanceClass", mediaPerformanceClass);
            out.put("socModel", socModel);
            out.put("socManufacturer", socManufacturer);
            out.put("hardware", hardware);
            out.put("webViewMajor", webViewMajor);
            out.put("gpuRenderer", gpuRenderer);
            out.put("gpuVendor", gpuVendor);

            // System "Vibrate on tap" / Touch feedback state. Android's
            // VibratorManager ignores USAGE_TOUCH feedback while this is 0
            // (HyperOS/ColorOS/OriginOS/One UI all gate it in the framework);
            // the shell shows guidance + a shortcut to system sound settings
            // instead of trying to bypass the user's policy.
            boolean touchFeedbackEnabled = true;
            if (context != null) {
                try {
                    android.content.ContentResolver resolver = context.getContentResolver();
                    int enabled = Settings.System.getInt(resolver, "haptic_feedback_enabled", 1);
                    int disabled = Settings.System.getInt(resolver, "haptic_feedback_disable", 0);
                    touchFeedbackEnabled = enabled != 0 && disabled == 0;
                } catch (Throwable ignored) {}
            }
            out.put("touchFeedbackEnabled", touchFeedbackEnabled);
        } catch (Throwable t) {
            try {
                out = new JSObject();
                out.put("performanceTier", DeviceTier.TIER_HIGH);
                out.put("lite", false);
                out.put("touchFeedbackEnabled", true);
                out.put("error", "profile-unavailable");
            } catch (Throwable ignored) {}
        }
        try {
            call.resolve(out);
        } catch (Throwable ignored) {}
    }

    /** Opens the system Sound & vibration settings so the user can enable
     *  "Vibrate on tap" / Touch feedback when Android is suppressing haptics. */
    @PluginMethod
    public void openSoundSettings(PluginCall call) {
        if (call == null) return;
        boolean ok = false;
        try {
            Intent intent = new Intent(Settings.ACTION_SOUND_SETTINGS);
            Activity activity = getActivity();
            if (activity != null) {
                activity.startActivity(intent);
                ok = true;
            } else {
                Context context = getContext();
                if (context != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                    ok = true;
                }
            }
        } catch (Throwable ignored) {}
        try {
            JSObject out = new JSObject();
            out.put("ok", ok);
            call.resolve(out);
        } catch (Throwable ignored) {}
    }
}
