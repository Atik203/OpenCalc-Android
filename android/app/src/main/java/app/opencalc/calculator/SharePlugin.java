package app.opencalc.calculator;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * OpenCalc share + clipboard bridge (v1.3.0).
 *
 * JS API:
 *   Share.shareText({ text: string, title?: string })  -> opens Android's text share sheet
 *   Share.copyText({ text: string })                    -> native ClipboardManager fallback
 *
 * Only plain text is ever shared: no streams, no HTML, no file URIs.
 * Every outcome resolves a JSON object ({ ok: true } or { ok: false, error });
 * methods never throw into the WebView.
 */
@CapacitorPlugin(name = "Share")
public class SharePlugin extends Plugin {

    @PluginMethod
    public void shareText(PluginCall call) {
        if (call == null) return;
        try {
            String raw = call.getString("text");
            String text = raw == null ? "" : raw;
            if (text.isEmpty()) {
                resolveError(call, "Nothing to share");
                return;
            }
            String rawTitle = call.getString("title");
            String title = rawTitle == null ? "" : rawTitle.trim();
            if (title.length() > 120) title = title.substring(0, 120);

            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            if (!title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);

            Intent chooser = Intent.createChooser(send, title.isEmpty() ? "Share result" : title);
            if (getActivity() != null) {
                getActivity().startActivity(chooser);
            } else {
                Context context = getContext();
                if (context == null) {
                    resolveError(call, "Unable to open share sheet");
                    return;
                }
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
            }

            resolveOk(call);
        } catch (Throwable e) {
            resolveError(call, "Unable to open share sheet");
        }
    }

    @PluginMethod
    public void copyText(PluginCall call) {
        if (call == null) return;
        try {
            String raw = call.getString("text");
            final String text = raw == null ? "" : raw;
            if (text.isEmpty()) {
                resolveError(call, "Nothing to copy");
                return;
            }
            Context context = getContext();
            ClipboardManager clipboard =
                    context != null
                            ? (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE)
                            : null;
            if (clipboard == null) {
                resolveError(call, "Clipboard unavailable");
                return;
            }
            clipboard.setPrimaryClip(ClipData.newPlainText("OpenCalc", text));
            resolveOk(call);
        } catch (Throwable e) {
            resolveError(call, "Unable to copy to clipboard");
        }
    }

    private void resolveOk(PluginCall call) {
        if (call == null) return;
        try {
            JSObject out = new JSObject();
            out.put("ok", true);
            call.resolve(out);
        } catch (Throwable ignored) {}
    }

    private void resolveError(PluginCall call, String message) {
        if (call == null) return;
        try {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", message == null ? "Share operation failed" : message);
            call.resolve(out);
        } catch (Throwable ignored) {}
    }
}
