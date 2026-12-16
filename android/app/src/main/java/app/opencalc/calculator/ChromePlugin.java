package app.opencalc.calculator;

import android.app.Activity;
import android.view.Window;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * OpenCalc app chrome bridge (v1.4.0).
 *
 * JS API: Chrome.setKeepAwake({ enabled: boolean })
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
}
