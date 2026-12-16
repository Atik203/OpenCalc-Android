// GitHub latest-release helpers. Pure logic lives here so it can be unit-tested
// without a DOM; the client component only calls fetchLatestRelease().

export const REPO = "Atik203/OpenCalc-Android";
export const RELEASES_LATEST_URL = `https://github.com/${REPO}/releases/latest`;
export const FALLBACK_APK = RELEASES_LATEST_URL;
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;

export const INITIAL_VERSION = "v2.0.0";
export const INITIAL_HERO_APK_SIZE = "· 1.97 MB";
export const INITIAL_INSTALL_APK_SIZE = "≈ 2 MB";

export interface GitHubAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

export interface GitHubRelease {
  tag_name?: string;
  assets?: GitHubAsset[];
}

export interface ReleaseState {
  /** Version label shown in the hero eyebrow. */
  version: string;
  /** Download href for every [data-download-apk] link. */
  apkHref: string;
  /** Formatted size once a release asset has been resolved, e.g. "· 2.03 MB". */
  apkSize: string | null;
}

export const INITIAL_RELEASE_STATE: ReleaseState = {
  version: INITIAL_VERSION,
  apkHref: FALLBACK_APK,
  apkSize: null,
};

export function formatApkSize(bytes: number): string {
  return "· " + (bytes / 1048576).toFixed(2) + " MB";
}

export function selectApkAsset(assets: GitHubAsset[]): GitHubAsset | undefined {
  const releaseApk = assets.find((asset) => /release.*\.apk$/i.test(asset.name ?? ""));
  if (releaseApk) return releaseApk;
  return assets.find(
    (asset) => /\.apk$/i.test(asset.name ?? "") && !/debug/i.test(asset.name ?? ""),
  );
}

/**
 * Mirrors the original inline script: a missing tag is ignored, a missing APK
 * still updates the version label, and a sized APK updates href + size labels.
 */
export function applyRelease(current: ReleaseState, release: GitHubRelease): ReleaseState {
  const tag = String(release.tag_name ?? "").trim();
  if (!tag) return current;

  const next: ReleaseState = { ...current, version: tag };
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const apk = selectApkAsset(assets);
  if (!apk) return next;

  if (typeof apk.browser_download_url === "string" && apk.browser_download_url) {
    next.apkHref = apk.browser_download_url;
  }
  if (apk.size) {
    next.apkSize = formatApkSize(apk.size);
  }
  return next;
}

export function releaseFallbackState(): ReleaseState {
  return { ...INITIAL_RELEASE_STATE, apkHref: FALLBACK_APK };
}

export async function fetchLatestRelease(): Promise<ReleaseState> {
  try {
    const response = await fetch(LATEST_RELEASE_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const release = (await response.json()) as GitHubRelease;
    return applyRelease(INITIAL_RELEASE_STATE, release);
  } catch {
    return releaseFallbackState();
  }
}
