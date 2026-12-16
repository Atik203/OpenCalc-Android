package app.opencalc.calculator;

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
        JSObject out = new JSObject();
        String theme = WidgetTheme.MIDNIGHT;
        int updated = 0;
        try {
            String requested = null;
            try {
                if (call != null) requested = call.getString("theme");
            } catch (Exception ignored) {
                requested = null;
            }
            theme = WidgetTheme.write(getContext(), requested);
            updated = OpenCalcWidgetProvider.refreshAllWidgets(getContext());
        } catch (Exception ignored) {
            // Fall through with the safe defaults below.
        }
        out.put("theme", theme);
        out.put("updated", updated);
        if (call != null) call.resolve(out);
    }

    @PluginMethod
    public void getTheme(PluginCall call) {
        JSObject out = new JSObject();
        String theme = WidgetTheme.MIDNIGHT;
        try {
            theme = WidgetTheme.read(getContext());
        } catch (Exception ignored) {
            // Keep midnight.
        }
        out.put("theme", theme);
        if (call != null) call.resolve(out);
    }
}
