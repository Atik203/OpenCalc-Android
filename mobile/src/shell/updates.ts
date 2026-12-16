import {
  compareVersions,
  errorText,
  findApkAsset,
  formatMB,
  isValidSha256,
  normalizeSha256,
  releaseNotesExcerpt,
} from "../lib/updates";
import type { AppInfo, UpdateState } from "../types";
import { Cap, NATIVE, callNative, nativeCall } from "./bridge";
import { haptic, resetHapticThrottle } from "./haptics";
import { saveSettings, settings } from "./store";
import { showToast } from "../ui/dom";
import { uiHooks, uiState } from "../ui/state";

const UPDATE_REPO =
  (typeof window.__OC_UPDATE_REPO__ === "string" && window.__OC_UPDATE_REPO__) ||
  "Atik203/OpenCalc-Android";
export const appInfo: AppInfo = {
  versionName: (typeof window.__OC_APP_VERSION__ === "string" && window.__OC_APP_VERSION__) || "2.0.0",
  versionCode: 0,
};
export const updateState: UpdateState = {
  status: "idle", // idle | checking | uptodate | available | error | downloading | installer
  latest: null, // { tag, version, notes, body, apkUrl, apkName, apkSize, publishedAt, sha256, releaseUrl }
  message: "",
  progress: 0,
  needPermission: false,
  verified: false, // true only after the native plugin matched the SHA-256 digest
};
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
// In-memory only: "Remind me later" hides the update dot until the next cold launch.
let updateSnoozeVersion = "";
// A manual check requested while a background check is in flight (e.g. the
// "Check for updates" launcher shortcut right after boot) runs as soon as the
// current check finishes, so the user still gets the manual result feedback.
let pendingManualCheck = false;

let appInfoLoaded = false;
const appInfoWaiters: (() => void)[] = [];

export function markAppInfoLoaded(): void {
  appInfoLoaded = true;
  const waiters = appInfoWaiters.splice(0);
  waiters.forEach(function (resolve) {
    try {
      resolve();
    } catch (_) {}
  });
}

export function whenAppInfoLoaded(): Promise<void> {
  if (appInfoLoaded) return Promise.resolve();
  return new Promise(function (resolve) {
    appInfoWaiters.push(resolve);
  });
}

function runQueuedManualCheck(): void {
  if (!pendingManualCheck) return;
  pendingManualCheck = false;
  checkForUpdates(true);
}

export function setUpdateSnoozeVersion(version: string): void {
  updateSnoozeVersion = version;
}

export function updateBusy(): boolean {
  return updateState.status === "checking" || updateState.status === "downloading";
}

export function isVersionSkipped(version: string): boolean {
  return !!(settings.skippedVersion && version && compareVersions(version, settings.skippedVersion) === 0);
}

export function isVersionSnoozed(version: string): boolean {
  return !!(updateSnoozeVersion && version && compareVersions(version, updateSnoozeVersion) === 0);
}

// True only when a newer, non-skipped, non-snoozed update is ready to show.
export function hasUpdateToShow(): boolean {
  const latest = updateState.latest;
  if (!latest || !latest.version) return false;
  if (
    updateState.status !== "available" &&
    updateState.status !== "downloading" &&
    updateState.status !== "installer"
  ) {
    return false;
  }
  if (compareVersions(latest.version, appInfo.versionName) <= 0) return false;
  if (isVersionSkipped(latest.version) || isVersionSnoozed(latest.version)) return false;
  return true;
}

// Keeps the tiny gear dot and the Settings → Updates heading dot in sync.
export function syncUpdateIndicators(): void {
  const show = hasUpdateToShow();
  try {
    const gearBtn = uiState.gearBtn;
    if (gearBtn) gearBtn.classList.toggle("oc-has-update", show);
  } catch (_) {}
  try {
    const headingDot = document.getElementById("oc-updates-dot");
    if (headingDot) headingDot.hidden = !show;
  } catch (_) {}
}

// Persist every completed attempt (including network failures) so a broken
// connection cannot trigger an automatic request on every launch or sheet open.
function markUpdateCheckCompleted(): void {
  settings.lastUpdateCheck = Date.now();
  saveSettings();
}

export function maybeAutoCheckUpdates(): void {
  if (!settings.autoUpdateCheck) return;
  if (updateBusy()) return;
  const last = Number(settings.lastUpdateCheck) || 0;
  const elapsed = Date.now() - last;
  // Respect the 24 h cache; if the clock moved backwards, allow a fresh check.
  if (last > 0 && elapsed >= 0 && elapsed < UPDATE_CHECK_INTERVAL_MS) return;
  checkForUpdates(false);
}

export function checkForUpdates(manual?: boolean): void {
  if (updateBusy()) {
    if (manual && updateState.status === "checking") pendingManualCheck = true;
    return;
  }
  const quiet = !manual;
  const previousStatus = updateState.status;
  const previousMessage = updateState.message;
  updateState.status = "checking";
  updateState.needPermission = false;
  updateState.verified = false;
  updateState.message = "";
  syncUpdateIndicators();
  if (uiState.settingsOpen) uiHooks.renderSettings();

  fetch("https://api.github.com/repos/" + UPDATE_REPO + "/releases/latest", {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (release: any) {
      const tag = String((release && release.tag_name) || "");
      if (!tag) throw new Error("No release tag");
      const version = tag.replace(/^v/i, "");
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const apk = findApkAsset(assets, version);
      if (compareVersions(tag, appInfo.versionName) > 0 && apk) {
        const digest = normalizeSha256(apk.digest);
        updateState.status = "available";
        updateState.latest = {
          tag: tag,
          version: version,
          notes: releaseNotesExcerpt(release.body),
          body: String((release && release.body) || ""),
          apkUrl: apk.browser_download_url,
          apkName: apk.name as string,
          apkSize: formatMB(apk.size),
          publishedAt: release.published_at || "",
          // Empty when the asset has no valid digest: install stays blocked.
          sha256: digest,
          releaseUrl:
            typeof release.html_url === "string" && /^https:\/\//i.test(release.html_url)
              ? release.html_url
              : "",
        };
      } else {
        updateState.status = "uptodate";
        updateState.latest = null;
      }
      updateState.message = "";
      markUpdateCheckCompleted();
      if (manual) {
        resetHapticThrottle();
        showToast(updateState.status === "available" ? "Update available: " + tag : "You're up to date");
      }
      syncUpdateIndicators();
      if (uiState.settingsOpen) uiHooks.renderSettings();
      runQueuedManualCheck();
    })
    .catch(function (err) {
      markUpdateCheckCompleted();
      if (quiet) {
        // Background auto-check: swallow offline/network errors with no error row.
        updateState.status = previousStatus === "checking" ? "idle" : previousStatus;
        updateState.message = previousMessage;
      } else {
        updateState.status = "error";
        updateState.message = errorText(err, "Update check failed");
      }
      syncUpdateIndicators();
      if (uiState.settingsOpen) uiHooks.renderSettings();
      runQueuedManualCheck();
    });
}

export function installUpdate(): void {
  const latest = updateState.latest;
  if (!latest || !latest.apkUrl || updateBusy()) return;
  if (!isValidSha256(latest.sha256)) {
    updateState.status = "available";
    updateState.message = "This release has no valid SHA-256 digest, so the update cannot be verified.";
    if (uiState.settingsOpen) uiHooks.renderSettings();
    return;
  }
  if (!NATIVE) {
    // Web edition: open the GitHub release / APK download instead of the native installer.
    const target = latest.releaseUrl || latest.apkUrl;
    try {
      window.open(target, "_blank", "noopener");
    } catch (_) {
      try {
        window.location.href = target;
      } catch (_) {}
    }
    showToast("Opening GitHub release…");
    return;
  }
  nativeCall("AppUpdater", "canInstall", {})
    .then(function (res: any) {
      if (!res || !res.allowed) {
        updateState.needPermission = true;
        if (uiState.settingsOpen) uiHooks.renderSettings();
        callNative("AppUpdater", "openInstallSettings", {});
        return;
      }
      updateState.needPermission = false;
      updateState.status = "downloading";
      updateState.progress = 0;
      updateState.message = "";
      updateState.verified = false;
      if (uiState.settingsOpen) uiHooks.renderSettings();
      return nativeCall("AppUpdater", "downloadAndInstall", {
        url: latest.apkUrl,
        sha256: latest.sha256,
      }).then(function (result: any) {
        // Never claim a verified download unless the native digest check passed.
        if (!result || result.verified !== true) {
          throw new Error("Download could not be verified (checksum missing)");
        }
        updateState.status = "installer";
        updateState.verified = true;
        resetHapticThrottle();
        haptic("confirm");
        syncUpdateIndicators();
        if (uiState.settingsOpen) uiHooks.renderSettings();
      });
    })
    .catch(function (err) {
      updateState.status = "error";
      updateState.verified = false;
      updateState.message = errorText(err, "Download failed");
      syncUpdateIndicators();
      if (uiState.settingsOpen) uiHooks.renderSettings();
    });
}

let progressListenerInstalled = false;

// Download progress events from the native updater plugin.
export function installUpdateProgressListener(): void {
  if (progressListenerInstalled) return;
  try {
    if (Cap && typeof Cap.addListener === "function") {
      Cap.addListener("AppUpdater", "downloadProgress", function (data: any) {
        const percent = Math.max(0, Math.min(100, Math.round((data && data.percent) || 0)));
        updateState.progress = percent;
        if (uiState.settingsOpen && updateState.status === "downloading") {
          const sheet = uiState.sheet as HTMLElement;
          if (!sheet) return;
          const btn = sheet.querySelector('[data-oc-action="install-update"]') as HTMLElement | null;
          if (btn) btn.textContent = "Downloading… " + percent + "%";
          const bar = sheet.querySelector(".oc-update-bar > span") as HTMLElement | null;
          if (bar) bar.style.width = percent + "%";
        }
      });
      progressListenerInstalled = true;
    }
  } catch (_) {}
}
