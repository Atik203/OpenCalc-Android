package app.opencalc.calculator;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * OpenCalc in-app updater.
 *
 * The JS layer checks the GitHub Releases API for a newer version and passes the
 * release asset's SHA-256 digest; this plugin downloads the release APK into the
 * app cache, verifies the download against that digest and only then hands it to
 * Android's package installer (the user confirms the install in the system dialog,
 * as required by Android for sideloaded updates).
 *
 * v2.2.0 signing safety:
 * - getAppVersion() also returns { debuggable, signerSha256 }.
 * - Before launching the installer the downloaded APK's signing certificate is
 *   compared with the installed app's certificate. On a mismatch the cached APK is
 *   kept and { ok:false, code:"SIGNATURE_MISMATCH", installedSha256, apkSha256, ... }
 *   is resolved instead of opening an installer that Android would reject with
 *   INSTALL_FAILED_UPDATE_INCOMPATIBLE.
 * - downloadAndInstall({ ..., install:false }) downloads + verifies without launching
 *   the installer (used by the migration flow).
 * - saveApkToDownloads() copies the verified cached APK to Downloads via MediaStore
 *   (API 29+) or the Storage Access Framework (API 26-28).
 *
 * Every PluginCall is resolved with a JSON object; nothing throws into the WebView.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String ALLOWED_URL_PREFIX =
            "https://github.com/Atik203/OpenCalc-Android/releases/download/";
    private static final String MIME_APK = "application/vnd.android.package-archive";
    private static final String CACHE_SUBDIR = "updates";
    private static final String CACHE_APK_NAME = "update.apk";

    private static final class PendingApkSave {
        final File apk;
        final String fileName;
        final PluginCall call;

        PendingApkSave(File apk, String fileName, PluginCall call) {
            this.apk = apk;
            this.fileName = fileName;
            this.call = call;
        }
    }

    private final Object saveLock = new Object();
    private PendingApkSave pendingSave;

    /* ================================================================== *
     * Version / permission helpers
     * ================================================================== */

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        if (call == null) return;
        JSObject out = new JSObject();
        try {
            Context context = getContext();
            if (context == null) {
                out.put("ok", false);
                out.put("error", "App context unavailable");
                out.put("versionName", "");
                out.put("versionCode", 0);
                out.put("debuggable", false);
                out.put("signerSha256", "");
                resolve(call, out);
                return;
            }
            String packageName = context.getPackageName();
            PackageManager pm = context.getPackageManager();
            PackageInfo info = pm.getPackageInfo(packageName, 0);
            out.put("versionName", info.versionName == null ? "" : info.versionName);
            out.put("versionCode", PackageInfoCompat.getLongVersionCode(info));
            ApplicationInfo appInfo = info.applicationInfo != null
                    ? info.applicationInfo
                    : context.getApplicationInfo();
            out.put("debuggable", appInfo != null && (appInfo.flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
            String signer = installedSignerSha256(context);
            out.put("signerSha256", signer == null ? "" : signer);
            out.put("ok", true);
            resolve(call, out);
        } catch (Throwable e) {
            try {
                JSObject fallback = new JSObject();
                fallback.put("ok", false);
                fallback.put("error", "Unable to read app version");
                fallback.put("versionName", "");
                fallback.put("versionCode", 0);
                fallback.put("debuggable", false);
                fallback.put("signerSha256", "");
                resolve(call, fallback);
            } catch (Throwable ignored) {}
        }
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        if (call == null) return;
        JSObject out = new JSObject();
        try {
            Context context = getContext();
            boolean allowed = false;
            if (context != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    allowed = context.getPackageManager().canRequestPackageInstalls();
                } else {
                    allowed = true;
                }
            }
            out.put("allowed", allowed);
            resolve(call, out);
        } catch (Throwable e) {
            try {
                out.put("allowed", false);
                out.put("ok", false);
                out.put("error", "Unable to check install permission");
                resolve(call, out);
            } catch (Throwable ignored) {}
        }
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (call == null) return;
        JSObject out = new JSObject();
        try {
            Context context = getContext();
            if (context == null) {
                out.put("ok", false);
                out.put("error", "App context unavailable");
                resolve(call, out);
                return;
            }
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            out.put("ok", true);
        } catch (Throwable e) {
            out.put("ok", false);
            out.put("error", "Unable to open install settings");
        }
        resolve(call, out);
    }

    /* ================================================================== *
     * Download + verify + install
     * ================================================================== */

    private static boolean isHex64(String value) {
        if (value == null || value.length() != 64) return false;
        for (int i = 0; i < 64; i++) {
            char c = value.charAt(i);
            boolean hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
            if (!hex) return false;
        }
        return true;
    }

    private static byte[] hexToBytes(String hex) {
        byte[] out = new byte[hex.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        if (call == null) return;
        final String url;
        final String sha256;
        final boolean shouldInstall;
        final Context context;
        try {
            url = call.getString("url");
            sha256 = call.getString("sha256");
            Boolean installOpt = call.getBoolean("install", Boolean.TRUE);
            shouldInstall = installOpt == null || installOpt.booleanValue();
            context = getContext();
        } catch (Throwable t) {
            resolveDownloadError(call, "Download failed");
            return;
        }
        if (url == null || !url.startsWith(ALLOWED_URL_PREFIX) || !url.endsWith(".apk")) {
            resolveDownloadError(call, "Unsupported update URL");
            return;
        }
        if (!isHex64(sha256)) {
            resolveDownloadError(call, "Missing or invalid SHA-256 digest");
            return;
        }
        if (context == null) {
            resolveDownloadError(call, "App context unavailable");
            return;
        }
        final Context appContext = context.getApplicationContext();
        final byte[] expectedDigest = hexToBytes(sha256);

        new Thread(() -> {
            HttpURLConnection conn = null;
            File tmpFile = null;
            try {
                File dir = new File(appContext.getCacheDir(), CACHE_SUBDIR);
                if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Cannot create update folder");
                File apk = new File(dir, CACHE_APK_NAME);
                File tmp = new File(dir, CACHE_APK_NAME + ".part");
                tmpFile = tmp;
                if (tmp.exists()) //noinspection ResultOfMethodCallIgnored
                    tmp.delete();

                URL current = new URL(url);
                boolean connected = false;
                for (int redirects = 0; redirects < 6; redirects++) {
                    conn = (HttpURLConnection) current.openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("Accept", "application/octet-stream");
                    conn.setRequestProperty("User-Agent", "OpenCalc-Android-Updater");
                    int code = conn.getResponseCode();
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (location == null) throw new IllegalStateException("Bad redirect");
                        current = new URL(location);
                        String proto = current.getProtocol();
                        String host = current.getHost();
                        if (!"https".equals(proto) || host == null || !(host.endsWith("github.com") || host.endsWith("githubusercontent.com"))) {
                            throw new IllegalStateException("Unexpected download host");
                        }
                        continue;
                    }
                    if (code != 200) throw new IllegalStateException("Download failed (HTTP " + code + ")");
                    connected = true;
                    break;
                }
                if (!connected || conn == null) throw new IllegalStateException("Download failed");

                long total = conn.getContentLengthLong();
                long done = 0;
                long lastPercent = -5;
                byte[] buffer = new byte[16384];
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        done += read;
                        if (total > 0) {
                            long percent = done * 100 / total;
                            if (percent >= lastPercent + 5) {
                                lastPercent = percent;
                                try {
                                    JSObject progress = new JSObject();
                                    progress.put("percent", percent);
                                    notifyListeners("downloadProgress", progress);
                                } catch (Throwable ignored) {
                                    // Progress UI is best-effort.
                                }
                            }
                        }
                    }
                    out.flush();
                } finally {
                    conn.disconnect();
                }
                if (done <= 0) throw new IllegalStateException("Empty download");

                byte[] actualDigest = digest.digest();
                if (!MessageDigest.isEqual(expectedDigest, actualDigest)) {
                    // Never keep an unverified payload around, and remove any older cached APK too.
                    //noinspection ResultOfMethodCallIgnored
                    tmp.delete();
                    //noinspection ResultOfMethodCallIgnored
                    if (apk.exists()) apk.delete();
                    throw new IllegalStateException(
                            "Checksum mismatch: downloaded APK failed SHA-256 verification");
                }

                if (apk.exists() && !apk.delete()) throw new IllegalStateException("Cannot replace old update");
                if (!tmp.renameTo(apk)) throw new IllegalStateException("Cannot store update");
                tmpFile = null;

                if (!shouldInstall) {
                    // Verify-only mode for the signing-mismatch migration flow:
                    // keep the verified APK in the cache for saveApkToDownloads().
                    JSObject result = new JSObject();
                    result.put("ok", true);
                    result.put("verified", true);
                    result.put("bytes", done);
                    result.put("cached", true);
                    resolve(call, result);
                    return;
                }

                // Preflight signature check: compare the downloaded APK's signing
                // certificate with the currently installed package.
                String installedSha = installedSignerSha256(appContext);
                String apkSha = archiveSignerSha256(appContext, apk.getAbsolutePath());
                if (UpdateSecurity.isSignatureMismatch(installedSha, apkSha)) {
                    // Keep the verified cached APK so the user can save it to Downloads;
                    // do not open an installer that would fail with a package conflict.
                    resolve(call, signatureMismatchResult(installedSha, apkSha, true));
                    return;
                }

                JSObject result = new JSObject();
                result.put("ok", true);
                result.put("bytes", done);
                result.put("verified", true);

                Activity activity = null;
                try {
                    activity = getActivity();
                } catch (Throwable ignored) {}
                if (activity != null) {
                    final Activity targetActivity = activity;
                    try {
                        targetActivity.runOnUiThread(() -> {
                            try {
                                launchInstaller(appContext, apk);
                                resolve(call, result);
                            } catch (Throwable e) {
                                if (UpdateSecurity.isPackageConflictMessage(e.getMessage())) {
                                    resolve(call, signatureMismatchResult(installedSha, apkSha, true));
                                } else {
                                    resolveDownloadError(call, "Unable to open installer");
                                }
                            }
                        });
                    } catch (Throwable e) {
                        // Activity went away between checks; fall back to app context.
                        try {
                            launchInstaller(appContext, apk);
                            resolve(call, result);
                        } catch (Throwable e2) {
                            if (UpdateSecurity.isPackageConflictMessage(e2.getMessage())) {
                                resolve(call, signatureMismatchResult(installedSha, apkSha, true));
                            } else {
                                resolveDownloadError(call, "Unable to open installer");
                            }
                        }
                    }
                } else {
                    try {
                        launchInstaller(appContext, apk);
                        resolve(call, result);
                    } catch (Throwable e) {
                        if (UpdateSecurity.isPackageConflictMessage(e.getMessage())) {
                            resolve(call, signatureMismatchResult(installedSha, apkSha, true));
                        } else {
                            resolveDownloadError(call, "Unable to open installer");
                        }
                    }
                }
            } catch (Throwable e) {
                if (conn != null) {
                    try {
                        conn.disconnect();
                    } catch (Throwable ignored) {}
                }
                if (tmpFile != null && tmpFile.exists()) //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                resolveDownloadError(call, e.getMessage() == null ? "Download failed" : e.getMessage());
            }
        }, "OpenCalcUpdate").start();
    }

    private void launchInstaller(Context context, File apk) {
        Uri uri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                apk
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, MIME_APK);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }

    /* ================================================================== *
     * Save verified APK to Downloads (signing-mismatch migration flow)
     * ================================================================== */

    @PluginMethod
    public void saveApkToDownloads(PluginCall call) {
        if (call == null) return;
        try {
            Context context = getContext();
            if (context == null) {
                resolveSaveError(call, "App context unavailable");
                return;
            }
            final File apk = cachedApkFile(context);
            if (apk == null || !apk.isFile() || apk.length() <= 0) {
                resolveSaveErrorCode(
                        call,
                        UpdateSecurity.CODE_APK_NOT_FOUND,
                        "No downloaded update APK found. Download the update first."
                );
                return;
            }
            String version = "";
            try {
                String rawVersion = call.getString("version", "");
                version = rawVersion == null ? "" : rawVersion;
            } catch (Throwable ignored) {}
            if (version.trim().isEmpty()) {
                version = archiveVersionName(context, apk.getAbsolutePath());
            }
            final String fileName = UpdateSecurity.formatReleaseApkName(version);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                final Context appContext = context.getApplicationContext();
                new Thread(() -> saveViaMediaStore(appContext, apk, fileName, call), "OpenCalcSaveApk").start();
                return;
            }

            // Android 8.0-9 (API 26-28): Storage Access Framework create-document picker.
            if (getActivity() == null || getActivity().isFinishing() || getActivity().isDestroyed()) {
                resolveSaveError(call, "No activity available");
                return;
            }
            final PendingApkSave op;
            synchronized (saveLock) {
                if (pendingSave != null) {
                    resolveSaveError(call, "A save is already in progress");
                    return;
                }
                op = new PendingApkSave(apk, fileName, call);
                pendingSave = op;
            }
            final Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(MIME_APK);
            intent.putExtra(Intent.EXTRA_TITLE, fileName);
            final Activity activity = getActivity();
            activity.runOnUiThread(() -> {
                try {
                    Activity current = getActivity();
                    if (current == null || current.isFinishing() || current.isDestroyed()) {
                        clearPendingSave(op);
                        resolveSaveError(call, "No activity available");
                        return;
                    }
                    startActivityForResult(call, intent, "onSaveApkResult");
                } catch (Throwable t) {
                    clearPendingSave(op);
                    resolveSaveError(call, "Couldn't open save dialog");
                }
            });
        } catch (Throwable t) {
            resolveSaveError(call, "Couldn't save update APK");
        }
    }

    @ActivityCallback
    private void onSaveApkResult(PluginCall call, ActivityResult result) {
        PendingApkSave op;
        synchronized (saveLock) {
            op = pendingSave;
            pendingSave = null;
        }
        if (op == null) {
            if (call != null) resolveSaveCanceled(call);
            return;
        }
        final PluginCall target = op.call != null ? op.call : call;
        if (target == null) return;
        try {
            if (result == null || result.getResultCode() != Activity.RESULT_OK) {
                resolveSaveCanceled(target);
                return;
            }
            Intent data = result.getData();
            Uri uri = data != null ? data.getData() : null;
            if (uri == null) {
                resolveSaveCanceled(target);
                return;
            }
            Context context = getContext();
            if (context == null) {
                resolveSaveError(target, "App context unavailable");
                return;
            }
            final Context appContext = context.getApplicationContext();
            new Thread(() -> writeApkToUri(appContext, target, op, uri), "OpenCalcSaveApkWrite").start();
        } catch (Throwable t) {
            resolveSaveError(target, "Couldn't save update APK");
        }
    }

    private void writeApkToUri(Context context, PluginCall call, PendingApkSave op, Uri uri) {
        try {
            OutputStream out = context.getContentResolver().openOutputStream(uri, "w");
            if (out == null) {
                resolveSaveError(call, "Couldn't open the selected file for writing");
                return;
            }
            try (InputStream in = new FileInputStream(op.apk); OutputStream stream = out) {
                copyStream(in, stream);
                stream.flush();
            }
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("uri", uri.toString());
            res.put("displayName", op.fileName);
            res.put("location", op.fileName);
            resolve(call, res);
        } catch (Throwable t) {
            resolveSaveError(call, "Couldn't save the APK file");
        }
    }

    private void saveViaMediaStore(Context context, File apk, String fileName, PluginCall call) {
        Uri uri = null;
        try {
            ContentResolver resolver = context.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
            values.put(MediaStore.Downloads.MIME_TYPE, MIME_APK);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                resolveSaveError(call, "Couldn't create the Downloads file");
                return;
            }
            OutputStream out = resolver.openOutputStream(uri);
            if (out == null) {
                safeDeleteUri(resolver, uri);
                resolveSaveError(call, "Couldn't write to Downloads");
                return;
            }
            try (InputStream in = new FileInputStream(apk); OutputStream stream = out) {
                copyStream(in, stream);
                stream.flush();
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
            String actualName = queryDisplayName(resolver, uri, fileName);
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("uri", uri.toString());
            res.put("displayName", actualName);
            res.put("location", Environment.DIRECTORY_DOWNLOADS + "/" + actualName);
            resolve(call, res);
        } catch (Throwable t) {
            if (uri != null) {
                try {
                    context.getContentResolver().delete(uri, null, null);
                } catch (Throwable ignored) {}
            }
            resolveSaveError(call, "Couldn't save the APK to Downloads");
        }
    }

    private static void safeDeleteUri(ContentResolver resolver, Uri uri) {
        try {
            resolver.delete(uri, null, null);
        } catch (Throwable ignored) {}
    }

    private static void copyStream(InputStream in, OutputStream out) throws Exception {
        byte[] buffer = new byte[16384];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
    }

    private static String queryDisplayName(ContentResolver resolver, Uri uri, String fallback) {
        Cursor cursor = null;
        try {
            cursor = resolver.query(
                    uri,
                    new String[] { MediaStore.Downloads.DISPLAY_NAME },
                    null,
                    null,
                    null
            );
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(MediaStore.Downloads.DISPLAY_NAME);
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
        return fallback;
    }

    private static File cachedApkFile(Context context) {
        try {
            return new File(new File(context.getCacheDir(), CACHE_SUBDIR), CACHE_APK_NAME);
        } catch (Throwable ignored) {
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    private static String archiveVersionName(Context context, String apkPath) {
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo info = pm.getPackageArchiveInfo(apkPath, 0);
            if (info != null && info.versionName != null) return info.versionName;
        } catch (Throwable ignored) {}
        return "";
    }

    /* ================================================================== *
     * Signing certificate fingerprint helpers
     * ================================================================== */

    private static String installedSignerSha256(Context context) {
        if (context == null) return "";
        return packageSignerSha256(context, context.getPackageName(), null);
    }

    private static String archiveSignerSha256(Context context, String apkPath) {
        if (context == null || apkPath == null) return "";
        return packageSignerSha256(context, null, apkPath);
    }

    @SuppressWarnings("deprecation")
    private static String packageSignerSha256(Context context, String packageName, String apkPath) {
        try {
            PackageManager pm = context.getPackageManager();
            Signature[] signatures = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = apkPath != null
                        ? pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNING_CERTIFICATES)
                        : pm.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES);
                if (info != null && info.signingInfo != null) {
                    SigningInfo signingInfo = info.signingInfo;
                    signatures = signingInfo.getApkContentsSigners();
                    if (signatures == null || signatures.length == 0) {
                        signatures = signingInfo.getSigningCertificateHistory();
                    }
                }
            } else {
                PackageInfo info = apkPath != null
                        ? pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNATURES)
                        : pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES);
                if (info != null) signatures = info.signatures;
            }
            return signerSetSha256(signatures);
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static String signerSetSha256(Signature[] signatures) {
        if (signatures == null || signatures.length == 0) return "";
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            List<String> hashes = new ArrayList<>();
            for (Signature signature : signatures) {
                if (signature == null) continue;
                byte[] der = signature.toByteArray();
                if (der == null || der.length == 0) continue;
                digest.reset();
                String hex = UpdateSecurity.bytesToHex(digest.digest(der));
                if (!hex.isEmpty() && !hashes.contains(hex)) hashes.add(hex);
            }
            if (hashes.isEmpty()) return "";
            if (hashes.size() == 1) return hashes.get(0);
            Collections.sort(hashes);
            StringBuilder joined = new StringBuilder();
            for (String hash : hashes) {
                if (joined.length() > 0) joined.append(',');
                joined.append(hash);
            }
            return joined.toString();
        } catch (Throwable ignored) {
            return "";
        }
    }

    /* ================================================================== *
     * Result helpers + lifecycle cleanup
     * ================================================================== */

    private static JSObject signatureMismatchResult(String installedSha, String apkSha, boolean cached) {
        JSObject out = new JSObject();
        out.put("ok", false);
        out.put("code", UpdateSecurity.CODE_SIGNATURE_MISMATCH);
        out.put("installedSha256", installedSha == null ? "" : installedSha);
        out.put("apkSha256", apkSha == null ? "" : apkSha);
        out.put("error", UpdateSecurity.MESSAGE_SIGNATURE_MISMATCH);
        out.put("message", UpdateSecurity.MESSAGE_SIGNATURE_MISMATCH);
        out.put("cached", cached);
        return out;
    }

    private void resolveDownloadError(PluginCall call, String message) {
        if (call == null) return;
        try {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", message == null ? "Download failed" : message);
            resolve(call, out);
        } catch (Throwable ignored) {}
    }

    private void resolveSaveError(PluginCall call, String message) {
        resolveSaveErrorCode(call, null, message);
    }

    private void resolveSaveErrorCode(PluginCall call, String code, String message) {
        if (call == null) return;
        try {
            JSObject res = new JSObject();
            res.put("ok", false);
            if (code != null) res.put("code", code);
            res.put("error", message == null ? "Couldn't save update APK" : message);
            resolve(call, res);
        } catch (Throwable ignored) {}
    }

    private void resolveSaveCanceled(PluginCall call) {
        if (call == null) return;
        try {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("canceled", true);
            res.put("error", "Save canceled");
            resolve(call, res);
        } catch (Throwable ignored) {}
    }

    private static void resolve(PluginCall call, JSObject data) {
        if (call == null) return;
        try {
            call.resolve(data);
        } catch (Throwable ignored) {}
    }

    private void clearPendingSave(PendingApkSave op) {
        synchronized (saveLock) {
            if (pendingSave == op) pendingSave = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        PendingApkSave op;
        synchronized (saveLock) {
            op = pendingSave;
            pendingSave = null;
        }
        if (op != null && op.call != null) resolveSaveCanceled(op.call);
        super.handleOnDestroy();
    }
}
