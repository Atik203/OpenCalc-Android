package app.opencalc.calculator;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * OpenCalc settings backup / restore via Android's Storage Access Framework.
 *
 * JS API:
 *   Backup.exportJson({ filename, content }) -> { ok: true, uri } | { ok: true, canceled: true } | { ok: false, error }
 *   Backup.importJson()                       -> { ok: true, content, name } | { ok: true, canceled: true } | { ok: false, error }
 *
 * Both use ACTION_CREATE_DOCUMENT / ACTION_OPEN_DOCUMENT so the user picks the
 * destination / source with the system file picker and no storage permission is
 * needed. Payloads are capped at 2 MB and every failure resolves a plain error
 * object instead of throwing into the WebView.
 */
@CapacitorPlugin(name = "Backup")
public class BackupPlugin extends Plugin {

    private static final int MAX_BYTES = 2 * 1024 * 1024; // 2 MB
    private static final String MIME_JSON = "application/json";
    private static final String STATE_PENDING_MODE = "pendingMode";
    private static final String MODE_EXPORT = "export";
    private static final String MODE_IMPORT = "import";

    private static final class PendingOp {
        final String mode;
        final PluginCall call;
        final String content; // only for export

        PendingOp(String mode, PluginCall call, String content) {
            this.mode = mode;
            this.call = call;
            this.content = content;
        }
    }

    private final Object lock = new Object();
    private PendingOp pending;
    // Process-death recovery: only the operation mode survives in the saved state.
    private String restoredMode;

    @PluginMethod
    public void exportJson(PluginCall call) {
        try {
            String content = call.getString("content");
            if (content == null) {
                resolveError(call, "Missing backup content");
                return;
            }
            int bytes = content.getBytes(StandardCharsets.UTF_8).length;
            if (bytes > MAX_BYTES) {
                resolveError(call, "Backup is larger than 2 MB");
                return;
            }
            String rawName = call.getString("filename", "");
            String filename = sanitizeFilename(rawName);

            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(MIME_JSON);
            intent.putExtra(Intent.EXTRA_TITLE, filename);

            launchPicker(call, intent, new PendingOp(MODE_EXPORT, call, content));
        } catch (Throwable t) {
            resolveError(call, "Couldn't start backup export");
        }
    }

    @PluginMethod
    public void importJson(PluginCall call) {
        try {
            // Accept any file type so OEM file pickers don't grey out .json files that
            // providers report as octet-stream; the backup format is validated in JS.
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            launchPicker(call, intent, new PendingOp(MODE_IMPORT, call, null));
        } catch (Throwable t) {
            resolveError(call, "Couldn't start backup import");
        }
    }

    private void launchPicker(PluginCall call, Intent intent, PendingOp op) {
        synchronized (lock) {
            if (pending != null || restoredMode != null) {
                resolveError(call, "A file picker is already open");
                return;
            }
            pending = op;
        }
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            clearPending(op);
            resolveError(call, "No activity available");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                Activity current = getActivity();
                if (current == null || current.isFinishing() || current.isDestroyed()) {
                    clearPending(op);
                    resolveError(call, "No activity available");
                    return;
                }
                startActivityForResult(call, intent, "onFilePickerResult");
            } catch (Throwable t) {
                clearPending(op);
                resolveError(call, "Couldn't open file picker");
            }
        });
    }

    @ActivityCallback
    private void onFilePickerResult(PluginCall call, ActivityResult result) {
        PendingOp op;
        synchronized (lock) {
            op = pending;
            pending = null;
            if (op == null && restoredMode != null) {
                op = new PendingOp(restoredMode, call, null);
                restoredMode = null;
            }
        }
        if (op == null) {
            if (call != null) resolveCanceled(call);
            return;
        }
        PluginCall target = op.call != null ? op.call : call;
        if (target == null) return;

        try {
            if (result == null || result.getResultCode() != Activity.RESULT_OK) {
                resolveCanceled(target);
                return;
            }
            Intent data = result.getData();
            Uri uri = data != null ? data.getData() : null;
            if (uri == null) {
                resolveCanceled(target);
                return;
            }
            if (MODE_EXPORT.equals(op.mode)) {
                if (op.content == null) {
                    resolveError(target, "Export was interrupted. Please try again.");
                    return;
                }
                final String content = op.content;
                new Thread(() -> writeToUri(target, uri, content), "OpenCalcBackupExport").start();
            } else if (MODE_IMPORT.equals(op.mode)) {
                new Thread(() -> readFromUri(target, uri), "OpenCalcBackupImport").start();
            } else {
                resolveError(target, "Unknown backup request");
            }
        } catch (Throwable t) {
            resolveError(target, "File operation failed");
        }
    }

    private void writeToUri(PluginCall call, Uri uri, String content) {
        try {
            OutputStream out = openOutputStream(uri);
            if (out == null) {
                resolveError(call, "Couldn't open the selected file for writing");
                return;
            }
            try (OutputStream stream = out) {
                stream.write(content.getBytes(StandardCharsets.UTF_8));
                stream.flush();
            }
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("uri", uri.toString());
            call.resolve(res);
        } catch (Throwable t) {
            resolveError(call, "Couldn't write the backup file");
        }
    }

    private OutputStream openOutputStream(Uri uri) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        try {
            OutputStream out = resolver.openOutputStream(uri, "wt");
            if (out != null) return out;
        } catch (Exception ignored) {
            // Some providers don't support truncate mode; fall back to plain write.
        }
        return resolver.openOutputStream(uri, "w");
    }

    private void readFromUri(PluginCall call, Uri uri) {
        try {
            long hintedSize = querySize(uri);
            if (hintedSize > MAX_BYTES) {
                resolveError(call, "File is larger than 2 MB");
                return;
            }
            ContentResolver resolver = getContext().getContentResolver();
            InputStream in = resolver.openInputStream(uri);
            if (in == null) {
                resolveError(call, "Couldn't open the selected file");
                return;
            }
            String content;
            try (InputStream stream = in) {
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int total = 0;
                int read;
                while ((read = stream.read(chunk)) != -1) {
                    total += read;
                    if (total > MAX_BYTES) {
                        resolveError(call, "File is larger than 2 MB");
                        return;
                    }
                    buffer.write(chunk, 0, read);
                }
                content = new String(buffer.toByteArray(), StandardCharsets.UTF_8);
            }
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("content", content);
            String name = queryDisplayName(uri);
            res.put("name", name == null ? "" : name);
            call.resolve(res);
        } catch (Throwable t) {
            resolveError(call, "Couldn't read the selected file");
        }
    }

    private long querySize(Uri uri) {
        Cursor cursor = null;
        try {
            ContentResolver resolver = getContext().getContentResolver();
            cursor = resolver.query(uri, new String[] { OpenableColumns.SIZE }, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.SIZE);
                if (index >= 0 && !cursor.isNull(index)) return cursor.getLong(index);
            }
        } catch (Throwable ignored) {
            // Size is only a hint; the streaming read enforces the hard cap.
        } finally {
            if (cursor != null) {
                try {
                    cursor.close();
                } catch (Throwable ignored) {}
            }
        }
        return -1;
    }

    private String queryDisplayName(Uri uri) {
        Cursor cursor = null;
        try {
            ContentResolver resolver = getContext().getContentResolver();
            cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (index >= 0 && !cursor.isNull(index)) {
                    String name = cursor.getString(index);
                    if (name != null && !name.isEmpty()) return name;
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (cursor != null) {
                try {
                    cursor.close();
                } catch (Throwable ignored) {}
            }
        }
        String last = uri.getLastPathSegment();
        return last == null ? "" : last;
    }

    private void clearPending(PendingOp op) {
        synchronized (lock) {
            if (pending == op) pending = null;
        }
    }

    private void resolveCanceled(PluginCall call) {
        if (call == null) return;
        try {
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("canceled", true);
            call.resolve(res);
        } catch (Throwable ignored) {}
    }

    private void resolveError(PluginCall call, String message) {
        if (call == null) return;
        try {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("error", message == null ? "Backup operation failed" : message);
            call.resolve(res);
        } catch (Throwable ignored) {}
    }

    private String sanitizeFilename(String raw) {
        String name = raw == null ? "" : raw.trim();
        if (name.isEmpty()) return defaultBackupName();
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) name = name.substring(slash + 1);
        name = name.replaceAll("[\\p{Cntrl}<>:\"|?*]", "_").trim();
        while (name.startsWith(".")) name = name.substring(1);
        if (name.isEmpty()) return defaultBackupName();
        if (name.length() > 80) name = name.substring(0, 80);
        if (!name.toLowerCase(Locale.US).endsWith(".json")) name = name + ".json";
        return name;
    }

    private String defaultBackupName() {
        String day = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date());
        return "opencalc-backup-" + day + ".json";
    }

    @Override
    protected Bundle saveInstanceState() {
        String mode;
        synchronized (lock) {
            mode = pending != null ? pending.mode : restoredMode;
        }
        if (mode == null) return null;
        // Deliberately do not persist the export payload in the Bundle (it can be up to 2 MB).
        Bundle state = new Bundle();
        state.putString(STATE_PENDING_MODE, mode);
        return state;
    }

    @Override
    protected void restoreState(Bundle state) {
        super.restoreState(state);
        if (state == null) return;
        String mode = state.getString(STATE_PENDING_MODE);
        if (MODE_EXPORT.equals(mode) || MODE_IMPORT.equals(mode)) {
            synchronized (lock) {
                restoredMode = mode;
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        PendingOp op;
        synchronized (lock) {
            op = pending;
            pending = null;
            restoredMode = null;
        }
        if (op != null && op.call != null) resolveCanceled(op.call);
        super.handleOnDestroy();
    }
}
