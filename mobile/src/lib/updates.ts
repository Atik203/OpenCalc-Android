export interface ReleaseAsset {
  name?: string;
  [key: string]: any;
}

export function errorText(err: unknown, fallback?: string): string {
  if (err && typeof err === "object" && (err as { message?: unknown }).message) {
    return String((err as { message?: unknown }).message);
  }
  if (err === undefined || err === null || err === "") return fallback || "Update failed";
  return String(err);
}

export function parseVersion(value: unknown): number[] {
  const clean = String(value || "")
    .trim()
    .replace(/^v/i, "")
    .split(/[-+]/)[0];
  const parts = clean.split(".").map(function (p) {
    const n = parseInt(p, 10);
    return isFinite(n) ? n : 0;
  });
  while (parts.length < 3) parts.push(0);
  return parts;
}

export function compareVersions(a: unknown, b: unknown): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

export function formatMB(bytes: number | null | undefined): string {
  if (!bytes) return "";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

export function releaseNotesExcerpt(body: unknown): string {
  const text = String(body || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_>`|-]/g, " ")
    .replace(/\r/g, "")
    .replace(/\n+/g, " · ")
    .replace(/\s+/g, " ")
    .replace(/^[\s·]+|[\s·]+$/g, "");
  return text.length > 190 ? text.slice(0, 187).trim() + "…" : text;
}

// GitHub Releases assets publish `digest: "sha256:<64 hex>"` (v1.2.0+).
export function normalizeSha256(value: unknown): string {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  const prefixed = /^sha256:([0-9a-f]{64})$/.exec(raw);
  if (prefixed) return prefixed[1];
  return /^[0-9a-f]{64}$/.test(raw) ? raw : "";
}

export function isValidSha256(value: unknown): boolean {
  return /^[0-9a-f]{64}$/.test(String(value || ""));
}

export function findApkAsset<T extends ReleaseAsset>(
  assets: T[],
  version: string
): T | undefined {
  const stable = ("OpenCalc-" + version + "-release.apk").toLowerCase();
  return (
    assets.find(function (a) {
      return String((a && a.name) || "").toLowerCase() === stable;
    }) ||
    assets.find(function (a) {
      return /release.*\.apk$/i.test((a && a.name) || "");
    }) ||
    assets.find(function (a) {
      return /\.apk$/i.test((a && a.name) || "") && !/debug/i.test((a && a.name) || "");
    })
  );
}

export function formatLastChecked(ms: unknown): string {
  const value = Number(ms) || 0;
  if (!value) return "Never";
  const diff = Date.now() - value;
  if (diff >= 0 && diff < 45 * 1000) return "Just now";
  if (diff >= 0 && diff < 60 * 60 * 1000) {
    return Math.max(1, Math.round(diff / 60000)) + " min ago";
  }
  if (diff >= 0 && diff < 24 * 60 * 60 * 1000) {
    return Math.max(1, Math.round(diff / 3600000)) + " hr ago";
  }
  try {
    return new Date(value as number).toLocaleString();
  } catch (_) {
    return new Date(value as number).toISOString();
  }
}
