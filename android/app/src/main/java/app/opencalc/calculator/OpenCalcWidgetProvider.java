package app.opencalc.calculator;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;

/**
 * OpenCalc home-screen calculator widget (4x2, resizable down to 3x2).
 *
 * <ul>
 *   <li>Tapping the display opens {@link MainActivity} via an explicit immutable
 *       activity PendingIntent.</li>
 *   <li>Every key sends an explicit immutable broadcast back to this provider
 *       ({@link #ACTION_WIDGET_KEY}) with a unique request code and data URI per
 *       widget id + key index, then the state is persisted and the RemoteViews
 *       refreshed. No key ever opens the app; long-pressing "=" does nothing extra.</li>
 *   <li>Calculator state is stored per widget id in
 *       {@code SharedPreferences("opencalc_widget")} after every key press so it
 *       survives rotation, launcher restarts, app restarts and process death.
 *       The same file stores the theme key ({@link WidgetTheme}).</li>
 *   <li>All calculations happen in the pure-Java {@link WidgetCalc} engine; every
 *       entry point is defensive and never throws into the launcher.</li>
 * </ul>
 */
public class OpenCalcWidgetProvider extends AppWidgetProvider {

    /** Explicit broadcast action sent by widget keys. */
    public static final String ACTION_WIDGET_KEY = "app.opencalc.calculator.action.WIDGET_KEY";
    /** String extra carrying the key token understood by {@link WidgetCalc#press(String)}. */
    public static final String EXTRA_WIDGET_KEY = "key";

    private static final int KIND_NUMBER = 0;
    private static final int KIND_FUNCTION = 1;
    private static final int KIND_OPERATOR = 2;
    private static final int KIND_EQUALS = 3;

    /** Key tokens in visual order: row-major, 5 rows x 4 columns. */
    private static final String[] KEY_TOKENS = {
        WidgetCalc.KEY_CLEAR, WidgetCalc.KEY_BACKSPACE, WidgetCalc.KEY_PERCENT, WidgetCalc.KEY_DIVIDE,
        "7", "8", "9", WidgetCalc.KEY_MULTIPLY,
        "4", "5", "6", WidgetCalc.KEY_SUBTRACT,
        "1", "2", "3", WidgetCalc.KEY_ADD,
        WidgetCalc.KEY_SIGN, "0", WidgetCalc.KEY_DECIMAL, WidgetCalc.KEY_EQUALS
    };

    private static final int[] KEY_VIEW_IDS = {
        R.id.widget_key_ac, R.id.widget_key_back, R.id.widget_key_pct, R.id.widget_key_div,
        R.id.widget_key_7, R.id.widget_key_8, R.id.widget_key_9, R.id.widget_key_mul,
        R.id.widget_key_4, R.id.widget_key_5, R.id.widget_key_6, R.id.widget_key_sub,
        R.id.widget_key_1, R.id.widget_key_2, R.id.widget_key_3, R.id.widget_key_add,
        R.id.widget_key_sign, R.id.widget_key_0, R.id.widget_key_dot, R.id.widget_key_eq
    };

    private static final int[] KEY_KINDS = {
        KIND_FUNCTION, KIND_FUNCTION, KIND_FUNCTION, KIND_OPERATOR,
        KIND_NUMBER, KIND_NUMBER, KIND_NUMBER, KIND_OPERATOR,
        KIND_NUMBER, KIND_NUMBER, KIND_NUMBER, KIND_OPERATOR,
        KIND_NUMBER, KIND_NUMBER, KIND_NUMBER, KIND_OPERATOR,
        KIND_FUNCTION, KIND_NUMBER, KIND_NUMBER, KIND_EQUALS
    };

    private static final String[] STATE_FIELDS = {
        "display", "acc", "pending", "typing", "error", "repeat_op", "repeat_operand", "expr"
    };

    /** Request-code slot for the display's "open app" PendingIntent (keys use 0..19). */
    private static final int REQUEST_SLOT_OPEN = KEY_VIEW_IDS.length;
    private static final int REQUEST_STRIDE = 32;

    /* ================================================================== *
     * AppWidgetProvider callbacks
     * ================================================================== */

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null || appWidgetManager == null || appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            updateWidgetSafely(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        if (context == null || appWidgetManager == null) return;
        updateWidgetSafely(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        super.onDeleted(context, appWidgetIds);
        if (context == null || appWidgetIds == null) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(WidgetTheme.PREFS, Context.MODE_PRIVATE);
            SharedPreferences.Editor editor = prefs.edit();
            for (int appWidgetId : appWidgetIds) {
                String prefix = widgetPrefix(appWidgetId);
                for (String field : STATE_FIELDS) {
                    editor.remove(prefix + field);
                }
            }
            editor.commit();
        } catch (Exception ignored) {
            // Cleanup is best-effort; never crash the host.
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            String action = intent == null ? null : intent.getAction();
            if (ACTION_WIDGET_KEY.equals(action)) {
                int appWidgetId = intent.getIntExtra(
                        AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
                String key = intent.getStringExtra(EXTRA_WIDGET_KEY);
                if (context != null
                        && appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID
                        && key != null) {
                    handleKey(context, appWidgetId, key);
                }
                return;
            }
        } catch (Exception ignored) {
            return;
        }
        try {
            super.onReceive(context, intent);
        } catch (Exception ignored) {
            // Malformed system broadcasts must never crash the app process.
        }
    }

    /* ================================================================== *
     * Key handling + state persistence
     * ================================================================== */

    private static void handleKey(Context context, int appWidgetId, String key) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(WidgetTheme.PREFS, Context.MODE_PRIVATE);
            WidgetCalc calc = loadState(prefs, appWidgetId);
            calc.press(key);
            saveState(prefs, appWidgetId, calc);
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            manager.updateAppWidget(appWidgetId, buildRemoteViews(context, prefs, appWidgetId, calc));
        } catch (Exception ignored) {
            // Never throw into the launcher / widget host.
        }
    }

    private static void updateWidgetSafely(Context context, AppWidgetManager manager, int appWidgetId) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(WidgetTheme.PREFS, Context.MODE_PRIVATE);
            WidgetCalc calc = loadState(prefs, appWidgetId);
            manager.updateAppWidget(appWidgetId, buildRemoteViews(context, prefs, appWidgetId, calc));
        } catch (Exception ignored) {
            // Keep other widgets updating even if one id is stale.
        }
    }

    /**
     * Re-renders every widget instance with the persisted theme. Called by
     * {@link OpenCalcWidgetPlugin} after the app's chrome theme changes.
     *
     * @return number of widget instances that were refreshed (0 if none / on error)
     */
    public static int refreshAllWidgets(Context context) {
        if (context == null) return 0;
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName provider = new ComponentName(context, OpenCalcWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(provider);
            if (ids == null || ids.length == 0) return 0;
            SharedPreferences prefs = context.getSharedPreferences(WidgetTheme.PREFS, Context.MODE_PRIVATE);
            for (int appWidgetId : ids) {
                try {
                    WidgetCalc calc = loadState(prefs, appWidgetId);
                    manager.updateAppWidget(appWidgetId, buildRemoteViews(context, prefs, appWidgetId, calc));
                } catch (Exception ignored) {
                    // Skip a stale id and keep refreshing the rest.
                }
            }
            return ids.length;
        } catch (Exception e) {
            return 0;
        }
    }

    private static String widgetPrefix(int appWidgetId) {
        return "w" + appWidgetId + "_";
    }

    private static WidgetCalc loadState(SharedPreferences prefs, int appWidgetId) {
        String prefix = widgetPrefix(appWidgetId);
        try {
            return WidgetCalc.fromSnapshot(
                    prefs.getString(prefix + "display", null),
                    prefs.getString(prefix + "acc", null),
                    prefs.getString(prefix + "pending", ""),
                    prefs.getBoolean(prefix + "typing", false),
                    prefs.getBoolean(prefix + "error", false),
                    prefs.getString(prefix + "repeat_op", ""),
                    prefs.getString(prefix + "repeat_operand", null),
                    prefs.getString(prefix + "expr", ""));
        } catch (Exception e) {
            return new WidgetCalc();
        }
    }

    private static void saveState(SharedPreferences prefs, int appWidgetId, WidgetCalc calc) {
        String prefix = widgetPrefix(appWidgetId);
        // commit() so the state is on disk before the broadcast receiver returns and the
        // process can be killed; the file holds only a handful of tiny keys per widget.
        prefs.edit()
                .putString(prefix + "display", calc.displayText())
                .putString(prefix + "acc", calc.getAccumulatorText())
                .putString(prefix + "pending", calc.getPendingOperatorText())
                .putBoolean(prefix + "typing", calc.isTyping())
                .putBoolean(prefix + "error", calc.isError())
                .putString(prefix + "repeat_op", calc.getRepeatOperatorText())
                .putString(prefix + "repeat_operand", calc.getRepeatOperandText())
                .putString(prefix + "expr", calc.getExpressionPrefix())
                .commit();
    }

    /* ================================================================== *
     * RemoteViews construction
     * ================================================================== */

    private static RemoteViews buildRemoteViews(
            Context context, SharedPreferences prefs, int appWidgetId, WidgetCalc calc) {
        String theme = WidgetTheme.normalize(prefs.getString(WidgetTheme.KEY_THEME, WidgetTheme.MIDNIGHT));
        WidgetTheme.Palette palette = WidgetTheme.palette(context, theme);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.opencalc_widget);

        views.setInt(R.id.widget_root, "setBackgroundResource", palette.surfaceDrawable);
        views.setInt(R.id.widget_display, "setBackgroundResource", palette.displayDrawable);
        views.setTextColor(R.id.widget_value, palette.valueTextColor);
        views.setTextColor(R.id.widget_expr, palette.exprTextColor);
        views.setTextViewText(R.id.widget_value, calc.displayText());
        views.setTextViewText(R.id.widget_expr, calc.expressionText());

        // Display -> open the calculator. Only this view launches the app.
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setAction(Intent.ACTION_MAIN);
        openIntent.addCategory(Intent.CATEGORY_LAUNCHER);
        openIntent.setData(Uri.parse("opencalc://widget/" + appWidgetId + "/open"));
        openIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
                context,
                requestCode(appWidgetId, REQUEST_SLOT_OPEN),
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_display, openPending);

        for (int i = 0; i < KEY_TOKENS.length; i++) {
            int viewId = KEY_VIEW_IDS[i];
            int kind = KEY_KINDS[i];
            int background = palette.keyDrawable;
            int textColor = palette.keyTextColor;
            if (kind == KIND_FUNCTION) {
                background = palette.fnDrawable;
                textColor = palette.fnTextColor;
            } else if (kind == KIND_OPERATOR) {
                background = palette.opDrawable;
                textColor = palette.opTextColor;
            } else if (kind == KIND_EQUALS) {
                background = palette.eqDrawable;
                textColor = palette.eqTextColor;
            }
            views.setInt(viewId, "setBackgroundResource", background);
            views.setTextColor(viewId, textColor);

            Intent keyIntent = new Intent(context, OpenCalcWidgetProvider.class);
            keyIntent.setAction(ACTION_WIDGET_KEY);
            keyIntent.setData(Uri.parse("opencalc://widget/" + appWidgetId + "/key/" + i));
            keyIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            keyIntent.putExtra(EXTRA_WIDGET_KEY, KEY_TOKENS[i]);
            PendingIntent keyPending = PendingIntent.getBroadcast(
                    context,
                    requestCode(appWidgetId, i),
                    keyIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(viewId, keyPending);
        }
        return views;
    }

    /** Unique request code per (appWidgetId, key index); the display uses slot 20. */
    private static int requestCode(int appWidgetId, int slot) {
        return appWidgetId * REQUEST_STRIDE + slot;
    }
}
