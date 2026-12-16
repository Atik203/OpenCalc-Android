package app.opencalc.calculator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * JVM unit tests for updater signing / filename helpers (v2.2.0).
 */
public class UpdateSecurityTest {

    private static final String RELEASE_SHA =
            "3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a";
    private static final String DEBUG_SHA =
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    @Test
    public void bytesToHex_formatsLowercaseAndHandlesEdgeCases() {
        assertEquals("", UpdateSecurity.bytesToHex(null));
        assertEquals("", UpdateSecurity.bytesToHex(new byte[0]));
        assertEquals("00ff7f80", UpdateSecurity.bytesToHex(new byte[] { 0x00, (byte) 0xFF, 0x7F, (byte) 0x80 }));
        byte[] releaseBytes = new byte[32];
        for (int i = 0; i < 32; i++) releaseBytes[i] = (byte) i;
        assertEquals(
                "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
                UpdateSecurity.bytesToHex(releaseBytes)
        );
    }

    @Test
    public void normalizeSha256_trimsLowercasesAndStripsPrefix() {
        assertEquals("", UpdateSecurity.normalizeSha256(null));
        assertEquals("", UpdateSecurity.normalizeSha256("   "));
        assertEquals(RELEASE_SHA, UpdateSecurity.normalizeSha256("  " + RELEASE_SHA.toUpperCase() + " "));
        assertEquals(RELEASE_SHA, UpdateSecurity.normalizeSha256("sha256:" + RELEASE_SHA));
        assertEquals(RELEASE_SHA, UpdateSecurity.normalizeSha256(" SHA256: " + RELEASE_SHA.toUpperCase()));
    }

    @Test
    public void isKnownSha256_validatesLengthAndHexCharacters() {
        assertTrue(UpdateSecurity.isKnownSha256(RELEASE_SHA));
        assertTrue(UpdateSecurity.isKnownSha256(DEBUG_SHA.toUpperCase()));
        assertTrue(UpdateSecurity.isKnownSha256("sha256:" + RELEASE_SHA));
        assertFalse(UpdateSecurity.isKnownSha256(null));
        assertFalse(UpdateSecurity.isKnownSha256(""));
        assertFalse(UpdateSecurity.isKnownSha256(RELEASE_SHA.substring(0, 63)));
        assertFalse(UpdateSecurity.isKnownSha256(RELEASE_SHA + "0"));
        assertFalse(UpdateSecurity.isKnownSha256("z".repeat(64)));
    }

    @Test
    public void isSignatureMismatch_comparesKnownFingerprintsOnly() {
        assertFalse(UpdateSecurity.isSignatureMismatch(RELEASE_SHA, RELEASE_SHA));
        assertFalse(UpdateSecurity.isSignatureMismatch(RELEASE_SHA.toUpperCase(), "sha256:" + RELEASE_SHA));
        assertTrue(UpdateSecurity.isSignatureMismatch(DEBUG_SHA, RELEASE_SHA));
        assertTrue(UpdateSecurity.isSignatureMismatch(RELEASE_SHA, DEBUG_SHA));
        // Unknown / unavailable fingerprints fall back instead of blocking.
        assertFalse(UpdateSecurity.isSignatureMismatch("", RELEASE_SHA));
        assertFalse(UpdateSecurity.isSignatureMismatch(RELEASE_SHA, null));
        assertFalse(UpdateSecurity.isSignatureMismatch(null, null));
        assertFalse(UpdateSecurity.isSignatureMismatch("unknown", RELEASE_SHA));
    }

    @Test
    public void isPackageConflictMessage_recognisesInstallerConflictText() {
        assertTrue(UpdateSecurity.isPackageConflictMessage("INSTALL_FAILED_UPDATE_INCOMPATIBLE"));
        assertTrue(UpdateSecurity.isPackageConflictMessage("Package conflict with existing package"));
        assertTrue(UpdateSecurity.isPackageConflictMessage("Update incompatible: signatures do not match"));
        assertTrue(UpdateSecurity.isPackageConflictMessage("incompatible signing certificate"));
        assertTrue(UpdateSecurity.isPackageConflictMessage("different signing key"));
        assertFalse(UpdateSecurity.isPackageConflictMessage(null));
        assertFalse(UpdateSecurity.isPackageConflictMessage(""));
        assertFalse(UpdateSecurity.isPackageConflictMessage("Download failed (HTTP 404)"));
        assertFalse(UpdateSecurity.isPackageConflictMessage("Checksum mismatch"));
    }

    @Test
    public void formatReleaseApkName_buildsSafeDownloadsFilename() {
        assertEquals("OpenCalc-2.2.0-release.apk", UpdateSecurity.formatReleaseApkName("2.2.0"));
        assertEquals("OpenCalc-2.2.0-release.apk", UpdateSecurity.formatReleaseApkName("v2.2.0"));
        assertEquals("OpenCalc-2.2.0-rc1-release.apk", UpdateSecurity.formatReleaseApkName(" 2.2.0-rc1 "));
        assertEquals("OpenCalc-update-release.apk", UpdateSecurity.formatReleaseApkName(null));
        assertEquals("OpenCalc-update-release.apk", UpdateSecurity.formatReleaseApkName("   "));
        assertEquals("OpenCalc-update-release.apk", UpdateSecurity.formatReleaseApkName("../../evil"));
        assertEquals(
                "OpenCalc-update-release.apk",
                UpdateSecurity.formatReleaseApkName("2.0.0/bad name?.apk")
        );
        String longVersion = UpdateSecurity.formatReleaseApkName("1".repeat(80));
        assertTrue(longVersion.startsWith("OpenCalc-"));
        assertTrue(longVersion.endsWith("-release.apk"));
        assertFalse(longVersion.contains("/"));
        assertFalse(longVersion.contains(".."));
        assertEquals("SIGNATURE_MISMATCH", UpdateSecurity.CODE_SIGNATURE_MISMATCH);
        assertEquals("APK_NOT_FOUND", UpdateSecurity.CODE_APK_NOT_FOUND);
    }
}
