package app.opencalc.calculator;

import java.util.Locale;

/**
 * Pure-Java helpers for updater signing checks and safe APK filenames (v2.2.0).
 *
 * No Android imports: exercised directly by UpdateSecurityTest on the JVM.
 */
public final class UpdateSecurity {

    public static final String CODE_SIGNATURE_MISMATCH = "SIGNATURE_MISMATCH";
    public static final String CODE_APK_NOT_FOUND = "APK_NOT_FOUND";
    public static final String MESSAGE_SIGNATURE_MISMATCH =
            "Package conflict: this update is signed with a different key than the installed OpenCalc build.";

    private static final char[] HEX = "0123456789abcdef".toCharArray();

    private UpdateSecurity() {}

    public static String bytesToHex(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return "";
        char[] out = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xFF;
            out[i * 2] = HEX[v >>> 4];
            out[i * 2 + 1] = HEX[v & 0x0F];
        }
        return new String(out);
    }

    public static String normalizeSha256(String value) {
        if (value == null) return "";
        String v = value.trim().toLowerCase(Locale.US);
        if (v.startsWith("sha256:")) v = v.substring("sha256:".length()).trim();
        return v;
    }

    public static boolean isKnownSha256(String value) {
        String v = normalizeSha256(value);
        if (v.length() != 64) return false;
        for (int i = 0; i < 64; i++) {
            char c = v.charAt(i);
            boolean hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
            if (!hex) return false;
        }
        return true;
    }

    /**
     * True only when both fingerprints are known and differ. If either side is
     * missing/unavailable we return false so the updater falls back to its
     * pre-existing behaviour instead of falsely blocking an install.
     */
    public static boolean isSignatureMismatch(String installedSha256, String apkSha256) {
        String installed = normalizeSha256(installedSha256);
        String apk = normalizeSha256(apkSha256);
        if (!isFingerprint(installed) || !isFingerprint(apk)) return false;
        return !installed.equals(apk);
    }

    // A fingerprint is one SHA-256 hex digest, or several (sorted, comma-joined)
    // for packages signed with multiple certificates.
    private static boolean isFingerprint(String value) {
        if (isKnownSha256(value)) return true;
        if (value == null || value.indexOf(',') < 0) return false;
        String[] parts = value.split(",");
        for (String part : parts) {
            if (!isKnownSha256(part)) return false;
        }
        return true;
    }

    /** Detects Android installer package-conflict / signature-mismatch messages. */
    public static boolean isPackageConflictMessage(String message) {
        if (message == null) return false;
        String m = message.toLowerCase(Locale.US);
        return m.contains("install_failed_update_incompatible")
                || m.contains("package conflict")
                || m.contains("update incompatible")
                || (m.contains("incompatible") && (m.contains("signature") || m.contains("signing")))
                || m.contains("signatures do not match")
                || m.contains("signing key");
    }

    /** Builds the Downloads filename: OpenCalc-&lt;version&gt;-release.apk (sanitized). */
    public static String formatReleaseApkName(String version) {
        String raw = version == null ? "" : version.trim();
        if (raw.startsWith("v") || raw.startsWith("V")) raw = raw.substring(1);
        if (raw.contains("/") || raw.contains("\\") || raw.contains("..")) raw = "";
        StringBuilder safe = new StringBuilder();
        for (int i = 0; i < raw.length() && safe.length() < 32; i++) {
            char c = raw.charAt(i);
            boolean ok = (c >= '0' && c <= '9')
                    || (c >= 'a' && c <= 'z')
                    || (c >= 'A' && c <= 'Z')
                    || c == '.'
                    || c == '_'
                    || c == '-';
            if (ok) safe.append(c);
        }
        while (safe.length() > 0 && safe.charAt(0) == '.') safe.deleteCharAt(0);
        String clean = safe.length() == 0 ? "update" : safe.toString();
        return "OpenCalc-" + clean + "-release.apk";
    }
}
