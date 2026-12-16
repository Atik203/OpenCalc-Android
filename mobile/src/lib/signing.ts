// Pure helpers for installed-build signing checks and the package-conflict
// (debug build -> release APK) migration flow (v2.2.0).

// Official OpenCalc release signing certificate SHA-256 (matches SECURITY.md).
// Debug builds are signed with the Android debug keystore, which has a
// different certificate, so release APKs cannot install over them.
export const RELEASE_SIGNING_CERT_SHA256 =
  "3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a";

export const SIGNATURE_MISMATCH_CODE = "SIGNATURE_MISMATCH";
export const APK_NOT_FOUND_CODE = "APK_NOT_FOUND";
export const PACKAGE_CONFLICT_TITLE = "Package conflict — different signing key";

export interface SigningInfo {
  debuggable?: boolean;
  signerSha256?: string;
}

export function normalizeSha256Hex(value: unknown): string {
  if (typeof value !== "string") return "";
  let out = value.trim().toLowerCase();
  if (out.startsWith("sha256:")) out = out.slice("sha256:".length).trim();
  return out;
}

export function isKnownSha256Hex(value: unknown): boolean {
  return /^[0-9a-f]{64}$/.test(normalizeSha256Hex(value));
}

// True when the installed build cannot be updated in place by the official
// release APK: either it is a debuggable build, or its signer is known to be a
// different certificate than the release key. Unknown signer info never blocks
// (the native side still compares certificates after download).
export function installedSigningMismatch(
  info: SigningInfo | null | undefined,
  releaseSha256: string = RELEASE_SIGNING_CERT_SHA256
): boolean {
  if (!info) return false;
  if (info.debuggable === true) return true;
  const signer = normalizeSha256Hex(info.signerSha256);
  if (!isKnownSha256Hex(signer)) return false;
  const release = normalizeSha256Hex(releaseSha256);
  if (!isKnownSha256Hex(release)) return false;
  return signer !== release;
}

export function installedBuildKindLabel(info: SigningInfo | null | undefined): string {
  if (!info) return "";
  if (info.debuggable === true) return "Debug build";
  if (installedSigningMismatch(info)) return "Different signing key";
  return "";
}

// Mirrors UpdateSecurity.formatReleaseApkName on the native side.
export function formatReleaseApkName(version: unknown): string {
  let raw = typeof version === "string" ? version.trim() : "";
  if (raw.startsWith("v") || raw.startsWith("V")) raw = raw.slice(1);
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..")) raw = "";
  const safe = raw.replace(/[^0-9A-Za-z._-]/g, "").slice(0, 32);
  return "OpenCalc-" + (safe || "update") + "-release.apk";
}

export interface SignatureMismatchDetails {
  installedSha256: string;
  apkSha256: string;
  message: string;
  cached: boolean;
}

const MISMATCH_MESSAGE_RE =
  /install_failed_update_incompatible|package conflict|update incompatible|incompatible\s+(signature|signing)|signatures do not match|different signing key/i;

// Normalizes both native shapes:
//  - resolved structured result: { ok:false, code:"SIGNATURE_MISMATCH", installedSha256, apkSha256, error }
//  - rejected Capacitor error:   { code:"SIGNATURE_MISMATCH", message, data:{ ...same fields } }
export function parseSignatureMismatch(input: unknown): SignatureMismatchDetails | null {
  if (!input || typeof input !== "object") return null;
  const err = input as Record<string, any>;
  const data: Record<string, any> =
    err.data && typeof err.data === "object" ? (err.data as Record<string, any>) : err;
  const code = String(err.code || data.code || "");
  const rawMessage = err.message || data.message || data.error || "";
  const message = typeof rawMessage === "string" ? rawMessage : "";
  const isMismatch = code === SIGNATURE_MISMATCH_CODE || MISMATCH_MESSAGE_RE.test(message);
  if (!isMismatch) return null;
  return {
    installedSha256: normalizeSha256Hex(data.installedSha256 || err.installedSha256),
    apkSha256: normalizeSha256Hex(data.apkSha256 || err.apkSha256),
    message: message || PACKAGE_CONFLICT_TITLE,
    cached: data.cached !== false && err.cached !== false,
  };
}
