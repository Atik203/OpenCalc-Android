package app.opencalc.calculator;

import android.content.Context;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HapticEnginePlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(ChromePlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(OpenCalcWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // This calculator never needs the system keyboard: every key is on-screen
        // (the LCD input uses inputmode="none"). Keep the IME hidden and never let
        // it resize the full-screen calculator layout.
        getWindow().setSoftInputMode(
                WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
                        | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
        );

        // Let CSS control typography exactly. The calculator scales every label with
        // container-query units (cqw); Android WebView normally clamps fonts below 8px,
        // which distorts small legends and makes them overlap on narrow windows
        // (split-screen, floating window, or whenever the viewport is compact).
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setMinimumFontSize(1);
            settings.setMinimumLogicalFontSize(1);
            settings.setTextZoom(100);
        }

        hideSystemKeyboard();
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
