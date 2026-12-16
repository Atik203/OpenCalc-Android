package app.opencalc.calculator;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * OpenCalc in-app updater.
 *
 * The JS layer checks the GitHub Releases API for a newer version and passes the
 * release asset's SHA-256 digest; this plugin downloads the release APK into the
 * app cache, verifies the download against that digest and only then hands it to
 * Android's package installer (the user confirms the install in the system dialog,
 * as required by Android for sideloaded updates).
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String ALLOWED_URL_PREFIX =
            "https://github.com/Atik203/OpenCalc-Android/releases/download/";

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        JSObject out = new JSObject();
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            out.put("versionName", info.versionName == null ? "" : info.versionName);
            out.put("versionCode", PackageInfoCompat.getLongVersionCode(info));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Unable to read app version", e);
        }
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject out = new JSObject();
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        out.put("allowed", allowed);
        call.resolve(out);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Unable to open install settings", e);
        }
    }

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
        final String url = call.getString("url");
        if (url == null || !url.startsWith(ALLOWED_URL_PREFIX) || !url.endsWith(".apk")) {
            call.reject("Unsupported update URL");
            return;
        }
        final String sha256 = call.getString("sha256");
        if (!isHex64(sha256)) {
            call.reject("Missing or invalid SHA-256 digest");
            return;
        }
        final byte[] expectedDigest = hexToBytes(sha256);

        new Thread(() -> {
            HttpURLConnection conn = null;
            File tmpFile = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Cannot create update folder");
                File apk = new File(dir, "update.apk");
                File tmp = new File(dir, "update.apk.part");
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
                                JSObject progress = new JSObject();
                                progress.put("percent", percent);
                                notifyListeners("downloadProgress", progress);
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

                JSObject result = new JSObject();
                result.put("ok", true);
                result.put("bytes", done);
                result.put("verified", true);

                if (getActivity() != null) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            launchInstaller(apk);
                            call.resolve(result);
                        } catch (Exception e) {
                            call.reject("Unable to open installer", e);
                        }
                    });
                } else {
                    call.reject("No activity");
                }
            } catch (Exception e) {
                if (conn != null) conn.disconnect();
                if (tmpFile != null && tmpFile.exists()) //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                call.reject(e.getMessage() == null ? "Download failed" : e.getMessage(), e);
            }
        }, "OpenCalcUpdate").start();
    }

    private void launchInstaller(File apk) {
        Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apk
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }
}
