import { describe, expect, it } from "vitest";
import {
  APK_NOT_FOUND_CODE,
  PACKAGE_CONFLICT_TITLE,
  RELEASE_SIGNING_CERT_SHA256,
  SIGNATURE_MISMATCH_CODE,
  formatReleaseApkName,
  installedBuildKindLabel,
  installedSigningMismatch,
  isKnownSha256Hex,
  normalizeSha256Hex,
  parseSignatureMismatch,
} from "../src/lib/signing";

const DEBUG_SHA = "0123456789abcdef".repeat(4);
const OTHER_SHA = "fedcba9876543210".repeat(4);

describe("signing constants", () => {
  it("uses the documented release certificate and error codes", () => {
    expect(RELEASE_SIGNING_CERT_SHA256).toBe(
      "3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a"
    );
    expect(isKnownSha256Hex(RELEASE_SIGNING_CERT_SHA256)).toBe(true);
    expect(SIGNATURE_MISMATCH_CODE).toBe("SIGNATURE_MISMATCH");
    expect(APK_NOT_FOUND_CODE).toBe("APK_NOT_FOUND");
    expect(PACKAGE_CONFLICT_TITLE).toBe("Package conflict — different signing key");
  });
});

describe("normalizeSha256Hex / isKnownSha256Hex", () => {
  it("normalizes case, whitespace and sha256 prefix", () => {
    expect(normalizeSha256Hex("  " + RELEASE_SIGNING_CERT_SHA256.toUpperCase() + " ")).toBe(
      RELEASE_SIGNING_CERT_SHA256
    );
    expect(normalizeSha256Hex("sha256:" + RELEASE_SIGNING_CERT_SHA256)).toBe(
      RELEASE_SIGNING_CERT_SHA256
    );
    expect(normalizeSha256Hex(null)).toBe("");
    expect(normalizeSha256Hex(42)).toBe("");
    expect(isKnownSha256Hex(RELEASE_SIGNING_CERT_SHA256.toUpperCase())).toBe(true);
    expect(isKnownSha256Hex("sha256:" + RELEASE_SIGNING_CERT_SHA256)).toBe(true);
    expect(isKnownSha256Hex(DEBUG_SHA.slice(0, 63))).toBe(false);
    expect(isKnownSha256Hex("z".repeat(64))).toBe(false);
    expect(isKnownSha256Hex("")).toBe(false);
  });
});

describe("installedSigningMismatch", () => {
  it("treats release-signed builds as compatible", () => {
    expect(
      installedSigningMismatch({
        debuggable: false,
        signerSha256: RELEASE_SIGNING_CERT_SHA256,
      })
    ).toBe(false);
    expect(
      installedSigningMismatch({
        debuggable: false,
        signerSha256: "sha256:" + RELEASE_SIGNING_CERT_SHA256.toUpperCase(),
      })
    ).toBe(false);
  });

  it("flags debug builds and other known signing certificates", () => {
    expect(installedSigningMismatch({ debuggable: true, signerSha256: DEBUG_SHA })).toBe(true);
    expect(installedSigningMismatch({ debuggable: true })).toBe(true);
    expect(installedSigningMismatch({ debuggable: false, signerSha256: DEBUG_SHA })).toBe(true);
    expect(installedSigningMismatch({ debuggable: false, signerSha256: OTHER_SHA })).toBe(true);
  });

  it("does not block when signer info is unknown (web mode / older native)", () => {
    expect(installedSigningMismatch(null)).toBe(false);
    expect(installedSigningMismatch({})).toBe(false);
    expect(installedSigningMismatch({ debuggable: false, signerSha256: "" })).toBe(false);
    expect(installedSigningMismatch({ debuggable: false, signerSha256: "unknown" })).toBe(false);
  });

  it("honours a custom release certificate for tests", () => {
    expect(installedSigningMismatch({ signerSha256: DEBUG_SHA }, DEBUG_SHA)).toBe(false);
    expect(installedSigningMismatch({ signerSha256: OTHER_SHA }, DEBUG_SHA)).toBe(true);
  });
});

describe("installedBuildKindLabel", () => {
  it("labels debug and differently-signed builds and leaves release builds unlabeled", () => {
    expect(installedBuildKindLabel({ debuggable: true, signerSha256: DEBUG_SHA })).toBe(
      "Debug build"
    );
    expect(installedBuildKindLabel({ debuggable: false, signerSha256: DEBUG_SHA })).toBe(
      "Different signing key"
    );
    expect(
      installedBuildKindLabel({ debuggable: false, signerSha256: RELEASE_SIGNING_CERT_SHA256 })
    ).toBe("");
    expect(installedBuildKindLabel(null)).toBe("");
  });
});

describe("formatReleaseApkName", () => {
  it("matches the native Downloads filename rules", () => {
    expect(formatReleaseApkName("2.2.0")).toBe("OpenCalc-2.2.0-release.apk");
    expect(formatReleaseApkName("v2.2.0")).toBe("OpenCalc-2.2.0-release.apk");
    expect(formatReleaseApkName(" 2.2.0-rc1 ")).toBe("OpenCalc-2.2.0-rc1-release.apk");
    expect(formatReleaseApkName(null)).toBe("OpenCalc-update-release.apk");
    expect(formatReleaseApkName("")).toBe("OpenCalc-update-release.apk");
    expect(formatReleaseApkName("../../evil")).toBe("OpenCalc-update-release.apk");
    expect(formatReleaseApkName("2.0.0/bad name?.apk")).toBe("OpenCalc-update-release.apk");
  });
});

describe("parseSignatureMismatch", () => {
  it("reads resolved structured mismatch results", () => {
    const details = parseSignatureMismatch({
      ok: false,
      code: "SIGNATURE_MISMATCH",
      installedSha256: DEBUG_SHA.toUpperCase(),
      apkSha256: RELEASE_SIGNING_CERT_SHA256,
      error: "Package conflict: ...",
      cached: true,
    });
    expect(details).toEqual({
      installedSha256: DEBUG_SHA,
      apkSha256: RELEASE_SIGNING_CERT_SHA256,
      message: "Package conflict: ...",
      cached: true,
    });
  });

  it("reads rejected Capacitor errors with data payloads", () => {
    const details = parseSignatureMismatch({
      code: "SIGNATURE_MISMATCH",
      message: "Package conflict — different signing key",
      data: {
        ok: false,
        code: "SIGNATURE_MISMATCH",
        installedSha256: DEBUG_SHA,
        apkSha256: RELEASE_SIGNING_CERT_SHA256,
        cached: false,
      },
    });
    expect(details).toEqual({
      installedSha256: DEBUG_SHA,
      apkSha256: RELEASE_SIGNING_CERT_SHA256,
      message: "Package conflict — different signing key",
      cached: false,
    });
  });

  it("maps plain installer package-conflict messages", () => {
    const details = parseSignatureMismatch(
      new Error("INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package signatures do not match")
    );
    expect(details).not.toBeNull();
    expect(details!.installedSha256).toBe("");
    expect(details!.apkSha256).toBe("");
    expect(details!.cached).toBe(true);
    expect(details!.message).toContain("INSTALL_FAILED_UPDATE_INCOMPATIBLE");
  });

  it("ignores ordinary download errors and malformed payloads", () => {
    expect(parseSignatureMismatch(null)).toBeNull();
    expect(parseSignatureMismatch("Package conflict")).toBeNull();
    expect(parseSignatureMismatch({ ok: false, error: "Download failed (HTTP 404)" })).toBeNull();
    expect(parseSignatureMismatch(new Error("Checksum mismatch"))).toBeNull();
    expect(parseSignatureMismatch({ code: "OTHER", message: "Network error" })).toBeNull();
  });
});
