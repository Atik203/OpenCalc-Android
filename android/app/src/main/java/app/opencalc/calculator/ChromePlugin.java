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
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", Boolean.FALSE));
        try {
            Activity activity = getActivity();
            if (activity == null) {
                resolveResult(call, enabled, false);
                return;
            }
            activity.runOnUiThread(() -> {
                boolean applied = false;
                try {
                    Activity current = getActivity();
                    Window window = current != null ? current.getWindow() : null;
                    if (window != null) {
                        if (enabled) {
                            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        } else {
                            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        }
                        applied = true;
                    }
                } catch (Exception ignored) {
                    // Never let window flags interfere with the UI.
                }
                resolveResult(call, enabled, applied);
            });
        } catch (Exception ignored) {
            resolveResult(call, enabled, false);
        }
    }

    private void resolveResult(PluginCall call, boolean enabled, boolean applied) {
        JSObject out = new JSObject();
        out.put("enabled", enabled);
        out.put("applied", applied);
        call.resolve(out);
    }
}
