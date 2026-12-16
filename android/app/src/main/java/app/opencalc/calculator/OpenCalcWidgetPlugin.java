package app.opencalc.calculator;

import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * OpenCalc home-screen widget bridge (v1.7.0).
 *
 * <p>JS API:
 * <ul>
 *   <li>{@code OpenCalcWidget.setTheme({ theme: "midnight" | "oled" | "light" })} —
 *       persists the widget theme in {@code SharedPreferences("opencalc_widget")}
 *       and re-renders every widget instance. Missing or invalid values default to
 *       {@code "midnight"}.</li>
 *   <li>{@code OpenCalcWidget.getTheme()} — returns the persisted theme (diagnostics).</li>
 * </ul>
 * Both methods always resolve with a JSON object and never throw into the UI.
 */
@CapacitorPlugin(name = "OpenCalcWidget")
public class OpenCalcWidgetPlugin extends Plugin {

    @PluginMethod
    public void setTheme(PluginCall call) {
        if (call == null) return;
        JSObject out = new JSObject();
        String theme = WidgetTheme.MIDNIGHT;
        int updated = 0;
        try {
            String requested = null;
            try {
                requested = call.getString("theme");
            } catch (Throwable ignored) {
                requested = null;
            }
            Context context = getContext();
            if (context == null) {
                resolve(call, null, "App context unavailable");
                return;
            }
            theme = WidgetTheme.write(context, requested);
            updated = OpenCalcWidgetProvider.refreshAllWidgets(context);
        } catch (Throwable ignored) {
            // Fall through with the safe defaults below.
        }
        out.put("theme", theme);
        out.put("updated", updated);
        resolve(call, out, null);
    }

    @PluginMethod
    public void getTheme(PluginCall call) {
        if (call == null) return;
        JSObject out = new JSObject();
        String theme = WidgetTheme.MIDNIGHT;
        try {
            Context context = getContext();
            if (context != null) {
                theme = WidgetTheme.read(context);
            } else {
                resolve(call, null, "App context unavailable");
                return;
            }
        } catch (Throwable ignored) {
            // Keep midnight.
        }
        out.put("theme", theme);
        resolve(call, out, null);
    }

    private void resolve(PluginCall call, JSObject data, String error) {
        if (call == null) return;
        try {
            if (data == null) {
                JSObject fallback = new JSObject();
                fallback.put("ok", false);
                fallback.put("error", error == null ? "Widget operation failed" : error);
                call.resolve(fallback);
            } else {
                call.resolve(data);
            }
        } catch (Throwable ignored) {}
    }
}
