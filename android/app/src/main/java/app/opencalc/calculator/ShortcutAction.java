package app.opencalc.calculator;

import java.util.Locale;

/**
 * Pure-Java mapping between launcher shortcut intents and the normalized
 * action ids consumed by the JS shell (v2.2.0).
 *
 * Kept free of Android imports so it can be unit tested on the plain JVM.
 */
public final class ShortcutAction {

    public static final String ACTION_SHORTCUT_HISTORY = "app.opencalc.calculator.action.SHORTCUT_HISTORY";
    public static final String ACTION_SHORTCUT_QUICK_SWITCH = "app.opencalc.calculator.action.SHORTCUT_QUICK_SWITCH";
    public static final String ACTION_SHORTCUT_CHECK_UPDATES = "app.opencalc.calculator.action.SHORTCUT_CHECK_UPDATES";
    public static final String EXTRA_SHORTCUT_ACTION = "app.opencalc.calculator.extra.SHORTCUT_ACTION";

    public static final String ID_HISTORY = "history";
    public static final String ID_QUICK_SWITCH = "quick_switch";
    public static final String ID_CHECK_UPDATES = "check_updates";

    private ShortcutAction() {}

    /** Maps a raw shortcut intent action to a normalized id, or null when unknown/absent. */
    public static String fromAction(String action) {
        if (action == null) return null;
        switch (action) {
            case ACTION_SHORTCUT_HISTORY:
                return ID_HISTORY;
            case ACTION_SHORTCUT_QUICK_SWITCH:
                return ID_QUICK_SWITCH;
            case ACTION_SHORTCUT_CHECK_UPDATES:
                return ID_CHECK_UPDATES;
            default:
                return null;
        }
    }

    /** Maps a shortcut intent extra (normalized id or raw action string) to an id, or null. */
    public static String fromExtra(String extra) {
        if (extra == null) return null;
        String trimmed = extra.trim();
        if (trimmed.isEmpty()) return null;
        String id = trimmed.toLowerCase(Locale.US);
        switch (id) {
            case ID_HISTORY:
                return ID_HISTORY;
            case ID_QUICK_SWITCH:
                return ID_QUICK_SWITCH;
            case ID_CHECK_UPDATES:
                return ID_CHECK_UPDATES;
            default:
                return fromAction(trimmed);
        }
    }

    /** Accepts a normalized id or a raw shortcut action string; returns null when unknown. */
    public static String normalize(String value) {
        if (value == null) return null;
        String mapped = fromAction(value.trim());
        return mapped != null ? mapped : fromExtra(value);
    }

    /**
     * Resolves the shortcut carried by an intent. A known action string wins;
     * the extra is used when the action is absent or unknown.
     */
    public static String fromIntent(String action, String extra) {
        String mapped = fromAction(action);
        if (mapped != null) return mapped;
        return fromExtra(extra);
    }

    public static boolean isValid(String actionId) {
        return ID_HISTORY.equals(actionId)
                || ID_QUICK_SWITCH.equals(actionId)
                || ID_CHECK_UPDATES.equals(actionId);
    }
}
