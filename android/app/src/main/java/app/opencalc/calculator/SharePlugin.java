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
 */
@CapacitorPlugin(name = "Share")
public class SharePlugin extends Plugin {

    @PluginMethod
    public void shareText(PluginCall call) {
        String raw = call.getString("text");
        String text = raw == null ? "" : raw;
        if (text.isEmpty()) {
            call.reject("Nothing to share");
            return;
        }
        String rawTitle = call.getString("title");
        String title = rawTitle == null ? "" : rawTitle.trim();
        if (title.length() > 120) title = title.substring(0, 120);

        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            if (!title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);

            Intent chooser = Intent.createChooser(send, title.isEmpty() ? "Share result" : title);
            if (getActivity() != null) {
                getActivity().startActivity(chooser);
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(chooser);
            }

            JSObject out = new JSObject();
            out.put("ok", true);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Unable to open share sheet", e);
        }
    }

    @PluginMethod
    public void copyText(PluginCall call) {
        String raw = call.getString("text");
        final String text = raw == null ? "" : raw;
        if (text.isEmpty()) {
            call.reject("Nothing to copy");
            return;
        }
        try {
            ClipboardManager clipboard =
                    (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
            if (clipboard == null) {
                call.reject("Clipboard unavailable");
                return;
            }
            clipboard.setPrimaryClip(ClipData.newPlainText("OpenCalc", text));
            JSObject out = new JSObject();
            out.put("ok", true);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Unable to copy to clipboard", e);
        }
    }
}
