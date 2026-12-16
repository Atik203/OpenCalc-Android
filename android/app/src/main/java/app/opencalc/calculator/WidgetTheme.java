package app.opencalc.calculator;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Shared theme helper for the OpenCalc home-screen widget (v1.7.0).
 *
 * <p>The widget's theme key lives in {@code SharedPreferences("opencalc_widget")},
 * the same file that stores per-widget calculator state. Both
 * {@link OpenCalcWidgetProvider} and {@link OpenCalcWidgetPlugin} go through this
 * class so the persisted value, normalisation and palette stay in one place.
 */
final class WidgetTheme {

    static final String PREFS = "opencalc_widget";
    static final String KEY_THEME = "theme";

    static final String MIDNIGHT = "midnight";
    static final String OLED = "oled";
    static final String LIGHT = "light";

    private WidgetTheme() {}

    /** Invalid or missing themes fall back to midnight. */
    static String normalize(String theme) {
        if (OLED.equals(theme) || LIGHT.equals(theme)) return theme;
        return MIDNIGHT;
    }

    static String read(Context context) {
        if (context == null) return MIDNIGHT;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            return normalize(prefs.getString(KEY_THEME, MIDNIGHT));
        } catch (Exception e) {
            return MIDNIGHT;
        }
    }

    /** Persists the normalised theme and returns it. Never throws. */
    static String write(Context context, String theme) {
        String normalized = normalize(theme);
        if (context != null) {
            try {
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_THEME, normalized)
                        .commit();
            } catch (Exception ignored) {
                // Persisting the theme must never break the UI.
            }
        }
        return normalized;
    }

    static Palette palette(Context context, String theme) {
        switch (normalize(theme)) {
            case OLED:
                return new Palette(
                        context,
                        R.drawable.widget_surface_oled,
                        R.drawable.widget_display_oled,
                        R.drawable.widget_key_oled,
                        R.drawable.widget_key_fn_oled,
                        R.drawable.widget_key_op_oled,
                        R.drawable.widget_key_eq_oled,
                        R.color.widget_oled_value,
                        R.color.widget_oled_expr,
                        R.color.widget_oled_key_text,
                        R.color.widget_oled_fn_text,
                        R.color.widget_oled_op_text,
                        R.color.widget_oled_eq_text);
            case LIGHT:
                return new Palette(
                        context,
                        R.drawable.widget_surface_light,
                        R.drawable.widget_display_light,
                        R.drawable.widget_key_light,
                        R.drawable.widget_key_fn_light,
                        R.drawable.widget_key_op_light,
                        R.drawable.widget_key_eq_light,
                        R.color.widget_light_value,
                        R.color.widget_light_expr,
                        R.color.widget_light_key_text,
                        R.color.widget_light_fn_text,
                        R.color.widget_light_op_text,
                        R.color.widget_light_eq_text);
            case MIDNIGHT:
            default:
                return new Palette(
                        context,
                        R.drawable.widget_surface_midnight,
                        R.drawable.widget_display_midnight,
                        R.drawable.widget_key_midnight,
                        R.drawable.widget_key_fn_midnight,
                        R.drawable.widget_key_op_midnight,
                        R.drawable.widget_key_eq_midnight,
                        R.color.widget_midnight_value,
                        R.color.widget_midnight_expr,
                        R.color.widget_midnight_key_text,
                        R.color.widget_midnight_fn_text,
                        R.color.widget_midnight_op_text,
                        R.color.widget_midnight_eq_text);
        }
    }

    /** Resolved colours and shape drawables for one widget theme. */
    static final class Palette {
        final int surfaceDrawable;
        final int displayDrawable;
        final int keyDrawable;
        final int fnDrawable;
        final int opDrawable;
        final int eqDrawable;
        final int valueTextColor;
        final int exprTextColor;
        final int keyTextColor;
        final int fnTextColor;
        final int opTextColor;
        final int eqTextColor;

        Palette(
                Context context,
                int surfaceDrawable,
                int displayDrawable,
                int keyDrawable,
                int fnDrawable,
                int opDrawable,
                int eqDrawable,
                int valueColorRes,
                int exprColorRes,
                int keyTextColorRes,
                int fnTextColorRes,
                int opTextColorRes,
                int eqTextColorRes) {
            this.surfaceDrawable = surfaceDrawable;
            this.displayDrawable = displayDrawable;
            this.keyDrawable = keyDrawable;
            this.fnDrawable = fnDrawable;
            this.opDrawable = opDrawable;
            this.eqDrawable = eqDrawable;
            this.valueTextColor = color(context, valueColorRes);
            this.exprTextColor = color(context, exprColorRes);
            this.keyTextColor = color(context, keyTextColorRes);
            this.fnTextColor = color(context, fnTextColorRes);
            this.opTextColor = color(context, opTextColorRes);
            this.eqTextColor = color(context, eqTextColorRes);
        }

        private static int color(Context context, int resId) {
            try {
                return context.getColor(resId);
            } catch (Exception e) {
                return 0xFFFFFFFF;
            }
        }
    }
}
