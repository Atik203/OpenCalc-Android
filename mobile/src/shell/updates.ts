import {
  APK_NOT_FOUND_CODE,
  PACKAGE_CONFLICT_TITLE,
  formatReleaseApkName,
  installedSigningMismatch,
  normalizeSha256Hex,
  parseSignatureMismatch,
  type SignatureMismatchDetails,
} from "../lib/signing";
import {
  compareVersions,
  errorText,
  findApkAsset,
  formatMB,
  isValidSha256,
  normalizeSha256,
  releaseNotesExcerpt,
} from "../lib/updates";
import type { AppInfo, UpdateLatest, UpdateState } from "../types";
import { Cap, NATIVE, callNative, nativeCall } from "./bridge";
import { haptic, resetHapticThrottle } from "./haptics";
import { saveSettings, settings } from "./store";
import { showToast } from "../ui/dom";
import { uiHooks, uiState } from "../ui/state";

const UPDATE_REPO =
  (typeof window.__OC_UPDATE_REPO__ === "string" && window.__OC_UPDATE_REPO__) ||
  "Atik203/OpenCalc-Android";
export const appInfo: AppInfo = {
  versionName: (typeof window.__OC_APP_VERSION__ === "string" && window.__OC_APP_VERSION__) || "2.5.0",
  versionCode: 0,
  debuggable: false,
  signerSha256: "",
};
export const updateState: UpdateState = {
  status: "idle", // idle | checking | uptodate | available | error | downloading | installer
  latest: null, // { tag, version, notes, body, apkUrl, apkName, apkSize, publishedAt, sha256, releaseUrl }
  message: "",
  progress: 0,
  needPermission: false,
  verified: false, // true only after the native plugin matched the SHA-256 digest
  signingMismatch: false,
  mismatchInstalledSha256: "",
  mismatchApkSha256: "",
  apkDownloaded: false, // verified cached APK is available to saveApkToDownloads
  savingApk: false,
  savedApkName: "",
  savedApkLocation: "",
  saveError: "",
};

// Applies getAppVersion() output from the native updater plugin. Tolerates
// missing fields (older native builds / web mode) by keeping safe defaults.
export function applyNativeAppInfo(info: any): void {
  if (!info || typeof info !== "object") return;
  if (info.versionName) {
    appInfo.versionName = String(info.versionName);
    appInfo.versionCode = info.versionCode || 0;
  }
  appInfo.debuggable = info.debuggable === true;
  appInfo.signerSha256 = typeof info.signerSha256 === "string" ? info.signerSha256 : "";
}

// True when the Updates UI should show the package-conflict migration card
// instead of the normal in-app installer.
export function signingMigrationActive(): boolean {
  return !!(updateState.latest && (updateState.signingMismatch || installedSigningMismatch(appInfo)));
}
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
  return (
    updateState.status === "checking" ||
    updateState.status === "downloading" ||
    updateState.savingApk
  );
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

function applySigningMismatch(details: SignatureMismatchDetails): void {
  updateState.signingMismatch = true;
  updateState.mismatchInstalledSha256 =
    details.installedSha256 || normalizeSha256Hex(appInfo.signerSha256);
  updateState.mismatchApkSha256 = details.apkSha256;
  updateState.apkDownloaded = details.cached !== false;
  updateState.status = "available";
  updateState.verified = false;
  updateState.needPermission = false;
  updateState.message = "";
  updateState.progress = 0;
  updateState.savingApk = false;
  updateState.saveError = "";
  resetHapticThrottle();
  haptic("reject");
  syncUpdateIndicators();
  if (uiState.settingsOpen) uiHooks.renderSettings();
  showToast("Package conflict — save the APK and reinstall");
}

export function installUpdate(): void {
  const latest = updateState.latest;
  if (!latest || !latest.apkUrl || updateBusy()) return;
  // Preflight: never try to install the release APK over a debug or
  // differently-signed build; show the migration card instead.
  if (installedSigningMismatch(appInfo)) {
    updateState.signingMismatch = true;
    updateState.status = "available";
    updateState.message = "";
    syncUpdateIndicators();
    if (uiState.settingsOpen) uiHooks.renderSettings();
    return;
  }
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
        // Native resolves a structured SIGNATURE_MISMATCH result after verifying
        // the download when the APK key differs from the installed build.
        const mismatch = parseSignatureMismatch(result);
        if (mismatch) {
          applySigningMismatch(mismatch);
          return;
        }
        if (result && result.ok === false) {
          throw new Error(String(result.error || "Download failed"));
        }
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
      const mismatch = parseSignatureMismatch(err);
      if (mismatch) {
        applySigningMismatch(mismatch);
        return;
      }
      updateState.status = "error";
      updateState.verified = false;
      updateState.message = errorText(err, "Download failed");
      syncUpdateIndicators();
      if (uiState.settingsOpen) uiHooks.renderSettings();
    });
}

function saveCachedApkToDownloads(latest: UpdateLatest): void {
  if (updateState.savingApk) return;
  updateState.savingApk = true;
  updateState.saveError = "";
  if (uiState.settingsOpen) uiHooks.renderSettings();
  nativeCall("AppUpdater", "saveApkToDownloads", {
    version: latest.version,
    filename: formatReleaseApkName(latest.version),
  })
    .then(function (res: any) {
      updateState.savingApk = false;
      if (res && res.canceled) {
        updateState.saveError = "Save canceled";
        if (uiState.settingsOpen) uiHooks.renderSettings();
        return;
      }
      if (!res || !res.ok) {
        if (res && res.code === APK_NOT_FOUND_CODE) updateState.apkDownloaded = false;
        updateState.saveError = String((res && res.error) || "Couldn't save update APK");
        if (uiState.settingsOpen) uiHooks.renderSettings();
        return;
      }
      const name = String(res.displayName || formatReleaseApkName(latest.version));
      const location = String(res.location || res.uri || "Downloads");
      updateState.savedApkName = name;
      updateState.savedApkLocation = location;
      updateState.saveError = "";
      resetHapticThrottle();
      haptic("confirm");
      showToast("Saved " + name + " to Downloads");
      if (uiState.settingsOpen) uiHooks.renderSettings();
    })
    .catch(function (err: any) {
      updateState.savingApk = false;
      updateState.saveError = errorText(err, "Couldn't save update APK");
      if (uiState.settingsOpen) uiHooks.renderSettings();
    });
}

// Migration flow (package conflict / different signing key):
// downloads + verifies the release APK without launching the installer
// (install:false), then copies the cached APK to Downloads.
export function saveUpdateApk(): void {
  const latest = updateState.latest;
  if (!latest || !latest.apkUrl || updateState.savingApk) return;
  if (updateState.status === "checking" || updateState.status === "downloading") return;
  updateState.saveError = "";
  updateState.savedApkName = "";
  updateState.savedApkLocation = "";

  if (!NATIVE) {
    updateState.saveError = "Saving the APK is only available in the Android app.";
    if (uiState.settingsOpen) uiHooks.renderSettings();
    return;
  }
  if (updateState.apkDownloaded) {
    saveCachedApkToDownloads(latest);
    return;
  }
  if (!isValidSha256(latest.sha256)) {
    updateState.saveError =
      "This release has no valid SHA-256 digest, so the APK can't be verified before saving.";
    if (uiState.settingsOpen) uiHooks.renderSettings();
    return;
  }
  const restoreStatus = updateState.status;
  updateState.savingApk = true;
  updateState.status = "downloading";
  updateState.progress = 0;
  updateState.message = "";
  syncUpdateIndicators();
  if (uiState.settingsOpen) uiHooks.renderSettings();

  nativeCall("AppUpdater", "downloadAndInstall", {
    url: latest.apkUrl,
    sha256: latest.sha256,
    install: false,
  })
    .then(function (result: any) {
      const mismatch = parseSignatureMismatch(result);
      if (mismatch) {
        applySigningMismatch(mismatch);
        if (mismatch.cached) saveCachedApkToDownloads(latest);
        return;
      }
      if (result && result.ok === false) {
        throw new Error(String(result.error || "Download failed"));
      }
      if (!result || result.verified !== true) {
        throw new Error("Download could not be verified (checksum missing)");
      }
      updateState.apkDownloaded = true;
      updateState.savingApk = false;
      updateState.status = restoreStatus;
      syncUpdateIndicators();
      saveCachedApkToDownloads(latest);
    })
    .catch(function (err: any) {
      const mismatch = parseSignatureMismatch(err);
      if (mismatch) {
        applySigningMismatch(mismatch);
        if (mismatch.cached) saveCachedApkToDownloads(latest);
        return;
      }
      updateState.savingApk = false;
      updateState.status = restoreStatus;
      updateState.saveError = errorText(err, "Download failed");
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
          const saveBtn = sheet.querySelector('[data-oc-action="save-apk"]') as HTMLElement | null;
          if (saveBtn) saveBtn.textContent = "Downloading APK… " + percent + "%";
          const bar = sheet.querySelector(".oc-update-bar > span") as HTMLElement | null;
          if (bar) bar.style.width = percent + "%";
        }
      });
      progressListenerInstalled = true;
    }
  } catch (_) {}
}
