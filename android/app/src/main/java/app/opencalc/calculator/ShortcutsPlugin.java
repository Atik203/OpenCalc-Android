package app.opencalc.calculator;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

/**
 * OpenCalc launcher shortcut bridge (v2.2.0).
 *
 * <p>JS API:
 * <ul>
 *   <li>{@code Shortcuts.getPendingAction()} — resolves
 *       {@code { action: "history" | "quick_switch" | "check_updates" | null }}
 *       and consumes the pending action (cold start or an event that arrived
 *       before JS registered its listener).</li>
 *   <li>{@code Cap.addListener("Shortcuts", "shortcut", cb)} — fires
 *       {@code { action }} on warm starts while JS is listening.</li>
 * </ul>
 * Every action is delivered once: if a JS listener is registered the warm-start
 * action is emitted immediately, otherwise it is stored until JS asks.
 * {@code getPendingAction} never throws into the bridge.
 */
@CapacitorPlugin(name = "Shortcuts")
public class ShortcutsPlugin extends Plugin {

    public static final String EVENT_SHORTCUT = "shortcut";
    private static final Object PENDING_LOCK = new Object();

    // Process-wide pending action: survives activity recreation and waits until JS
    // calls getPendingAction(). Holds only a short normalized id, never a Context.
    private static String pendingAction;

    private volatile boolean destroyed = false;

    public static void queuePendingAction(String action) {
        String normalized = ShortcutAction.normalize(action);
        if (normalized == null) return;
        synchronized (PENDING_LOCK) {
            pendingAction = normalized;
        }
    }

    public static String consumePendingAction() {
        synchronized (PENDING_LOCK) {
            String action = pendingAction;
            pendingAction = null;
            return action;
        }
    }

    public static void clearPendingAction() {
        synchronized (PENDING_LOCK) {
            pendingAction = null;
        }
    }

    /**
     * Delivers a warm-start shortcut: emits the event when JS is listening,
     * otherwise keeps it pending for the next getPendingAction() call.
     */
    public void deliverShortcut(String action) {
        String normalized = ShortcutAction.normalize(action);
        if (normalized == null) return;
        try {
            if (!destroyed && hasListeners(EVENT_SHORTCUT)) {
                JSObject data = new JSObject();
                data.put("action", normalized);
                notifyListeners(EVENT_SHORTCUT, data);
                return;
            }
        } catch (Throwable ignored) {
            // Fall through to pending delivery.
        }
        queuePendingAction(normalized);
    }

    @PluginMethod
    public void getPendingAction(PluginCall call) {
        if (call == null) return;
        try {
            JSObject out = new JSObject();
            String action = consumePendingAction();
            out.put("action", action == null ? JSONObject.NULL : action);
            call.resolve(out);
        } catch (Throwable t) {
            try {
                JSObject fallback = new JSObject();
                fallback.put("action", JSONObject.NULL);
                fallback.put("error", "Unable to read shortcut action");
                call.resolve(fallback);
            } catch (Throwable ignored) {}
        }
    }

    @Override
    protected void handleOnDestroy() {
        destroyed = true;
        super.handleOnDestroy();
    }
}
