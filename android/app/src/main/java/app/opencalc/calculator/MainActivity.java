package app.opencalc.calculator;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    // True once onCreate has completed. BridgeActivity.load() invokes
    // onNewIntent(getIntent()) during super.onCreate(); ignoring that pass lets
    // onCreate capture cold-start shortcuts exactly once.
    private boolean shortcutDispatchReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HapticEnginePlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(ChromePlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(OpenCalcWidgetPlugin.class);
        registerPlugin(ShortcutsPlugin.class);
        super.onCreate(savedInstanceState);
        shortcutDispatchReady = true;

        try {
            EdgeToEdge.enable(this);

            // This calculator never needs the system keyboard: every key is on-screen
            // (the LCD input uses inputmode="none"). Keep the IME hidden and never let
            // it resize the full-screen calculator layout.
            getWindow().setSoftInputMode(
                    WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
                            | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
            );
            configureWebView();
        } catch (Throwable ignored) {
            // Never let chrome or WebView tuning prevent the calculator from starting.
        }

        hideSystemKeyboard();

        // Cold start only: a recreated activity (e.g. after process death) keeps its
        // intent, so handling it again here would re-fire the shortcut.
        if (savedInstanceState == null) {
            try {
                handleShortcutIntent(getIntent());
            } catch (Throwable ignored) {}
        }
    }

    private void configureWebView() {
        try {
            Bridge bridge = getBridge();
            WebView webView = bridge != null ? bridge.getWebView() : null;
            if (webView == null) return;

            // Match the WebView backing colour to the app/splash background so the
            // first frame never flashes white before the CSS theme paints.
            try {
                webView.setBackgroundColor(getColor(R.color.app_background));
            } catch (Throwable ignored) {}

            // Let CSS control typography exactly. The calculator scales every label with
            // container-query units (cqw); Android WebView normally clamps fonts below 8px,
            // which distorts small legends and makes them overlap on narrow windows
            // (split-screen, floating window, or whenever the viewport is compact).
            WebSettings settings = webView.getSettings();
            if (settings != null) {
                settings.setMinimumFontSize(1);
                settings.setMinimumLogicalFontSize(1);
                settings.setTextZoom(100);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent == null) return;
        try {
            setIntent(intent);
        } catch (Throwable ignored) {}
        if (!shortcutDispatchReady) return;
        try {
            handleShortcutIntent(intent);
        } catch (Throwable ignored) {}
    }

    private void handleShortcutIntent(Intent intent) {
        if (intent == null) return;
        String action = ShortcutAction.fromIntent(
                intent.getAction(),
                intent.getStringExtra(ShortcutAction.EXTRA_SHORTCUT_ACTION)
        );
        if (action == null) return;
        ShortcutsPlugin plugin = findShortcutsPlugin();
        if (plugin != null) plugin.deliverShortcut(action);
        else ShortcutsPlugin.queuePendingAction(action);
    }

    private ShortcutsPlugin findShortcutsPlugin() {
        try {
            Bridge bridge = getBridge();
            if (bridge == null) return null;
            PluginHandle handle = bridge.getPlugin("Shortcuts");
            if (handle == null) return null;
            Plugin plugin = handle.getInstance();
            return plugin instanceof ShortcutsPlugin ? (ShortcutsPlugin) plugin : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        hideSystemKeyboard();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemKeyboard();
    }

    private void hideSystemKeyboard() {
        try {
            View target = getCurrentFocus();
            if (target == null && getBridge() != null) target = getBridge().getWebView();
            InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null && target != null) {
                imm.hideSoftInputFromWindow(target.getWindowToken(), 0);
            }
        } catch (Exception ignored) {
            // Never let keyboard handling interfere with app startup.
        }
    }
}
