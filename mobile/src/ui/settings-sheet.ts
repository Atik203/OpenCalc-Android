import {
  CHROME_THEMES,
  CHROME_THEME_OPTIONS,
  PERFORMANCE_MODES,
  PERFORMANCE_MODE_OPTIONS,
  SETTINGS_KEY,
  STRENGTH_LABELS,
  WORKBENCH_KEY,
  type ChromeTheme,
  type PerformanceMode,
} from "../lib/constants";
import { backupSummary, formatBackupDate } from "../lib/backup";
import { formatBytes } from "../lib/format";
import {
  PACKAGE_CONFLICT_TITLE,
  formatReleaseApkName,
  installedBuildKindLabel,
  installedSigningMismatch,
} from "../lib/signing";
import { formatLastChecked, isValidSha256 } from "../lib/updates";
import { isPlainObject, normalizeSettings } from "../lib/settings";
import { NATIVE } from "../shell/bridge";
import {
  clearHistory,
  getHistoryCount,
  getModels,
  getState,
  performModelSelection,
  setThemeSafe,
  storageBytes,
} from "../shell/calculator";
import { safeStorageRemove } from "../shell/error-guards";
import { haptic, previewStrength, resetHapticThrottle } from "../shell/haptics";
import { captureActiveModelPrefs, rememberCurrentCalculator } from "../shell/model-prefs";
import {
  applyPerformanceMode,
  effectivePerformanceTier,
  openSystemSoundSettings,
  refreshDeviceProfile,
  systemTouchFeedbackEnabled,
} from "../shell/performance";
import { saveSettings, setSettings, settings } from "../shell/store";
import {
  applyChromeTheme,
  applyImmersive,
  applyKeepAwake,
  applySystemBarsStyle,
  applyUiTextSize,
  chromeThemeLabel,
} from "../shell/theme";
import {
  appInfo,
  checkForUpdates,
  hasUpdateToShow,
  installUpdate,
  isVersionSkipped,
  isVersionSnoozed,
  maybeAutoCheckUpdates,
  saveUpdateApk,
  setUpdateSnoozeVersion,
  syncUpdateIndicators,
  updateBusy,
  updateState,
} from "../shell/updates";
import {
  applyBackupRestore,
  handleBackupCopy,
  handleBackupExport,
  handleBackupImport,
} from "../shell/backup-io";
import {
  BACK_SVG,
  CHECK_SVG,
  CLOSE_SVG,
  copyWithFeedback,
  el,
  shareTextNative,
  showToast,
} from "./dom";
import {
  deleteHistoryEntry,
  getHistoryEntries,
  handleHistoryClearAll,
  insertHistoryAns,
  recallHistoryEntry,
  renderHistoryList,
  renderHistoryView,
  updateHistoryHeader,
} from "./history";
import { closeQuickSheet } from "./quick-sheet";
import { closeResultBar } from "./result-bar";
import { getGearButton, uiHooks, uiState } from "./state";
import { renderWhatsNewView } from "./whats-new";
import { closeTips, openTips } from "./tips";

let backdrop: HTMLDivElement;
let sheet: HTMLElement;
let sheetBody: HTMLElement;
let closeTimer = 0;
let resetArmedUntil = 0;
let resetTimer = 0;
let modelPrefsArmedUntil = 0;
let modelPrefsTimer = 0;

/* ---------------- Settings rendering ---------------- */

function buildSwitchRow(
  key: string,
  label: string,
  desc: string,
  hapticKind?: string,
  checked?: boolean
): HTMLElement {
  const on = checked === undefined ? !!settings[key] : checked;
  const row = el("div", "oc-row");
  const text = el("div", "oc-row-text");
  text.append(el("span", "oc-row-label", label), el("span", "oc-row-desc", desc));
  const sw = el("button", "oc-switch" + (on ? " oc-on" : ""));
  sw.type = "button";
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-checked", String(on));
  sw.setAttribute("aria-label", label);
  sw.dataset.ocAction = "toggle";
  sw.dataset.key = key;
  sw.dataset.ocHaptic = hapticKind || "tick";
  sw.append(el("span", "oc-switch-thumb"));
  row.append(text, sw);
  return row;
}

function buildStrengthRow(): HTMLElement {
  const row = el("div", "oc-row oc-row-col" + (settings.haptics ? "" : " oc-dim"));
  const head = el("div", "oc-row-head");
  head.append(el("span", "oc-row-label", "Haptic strength"));
  head.append(el("span", "oc-value", STRENGTH_LABELS[settings.hapticStrength] || "Standard"));
  const slider = el("input", "oc-slider");
  slider.type = "range";
  slider.min = "1";
  slider.max = "5";
  slider.step = "1";
  slider.value = String(settings.hapticStrength);
  slider.dataset.ocAction = "strength";
  slider.dataset.ocHaptic = "click";
  slider.setAttribute("aria-label", "Haptic strength");
  slider.setAttribute("aria-valuemin", "1");
  slider.setAttribute("aria-valuemax", "5");
  slider.setAttribute("aria-valuenow", String(settings.hapticStrength));
  slider.setAttribute("aria-valuetext", STRENGTH_LABELS[settings.hapticStrength] || "Standard");
  slider.style.setProperty("--fill", ((settings.hapticStrength - 1) / 4) * 100 + "%");
  const scale = el("div", "oc-scale");
  scale.append(el("span", "", "Light"), el("span", "", "Max"));
  row.append(head, slider, scale);
  return row;
}

function buildAppearanceRow(): HTMLElement {
  const row = el("div", "oc-row oc-row-col");
  const head = el("div", "oc-row-head");
  head.append(
    el("span", "oc-row-label", "Appearance"),
    el("span", "oc-value", chromeThemeLabel(settings.chromeTheme))
  );
  const grid = el("div", "oc-theme-grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Appearance");
  CHROME_THEME_OPTIONS.forEach(function (opt) {
    const selected = settings.chromeTheme === opt.id;
    const b = el("button", "oc-theme-opt" + (selected ? " oc-selected" : ""));
    b.type = "button";
    b.dataset.ocAction = "chrome-theme";
    b.dataset.id = opt.id;
    b.dataset.ocHaptic = "click";
    b.setAttribute("aria-pressed", String(selected));
    b.setAttribute("aria-label", opt.label + " appearance");
    const sw = el("span", "oc-theme-preview");
    sw.dataset.theme = opt.id;
    sw.setAttribute("aria-hidden", "true");
    const card = el("span", "oc-theme-preview-card");
    card.append(el("span", "oc-theme-preview-row"), el("span", "oc-theme-preview-dot"));
    sw.append(el("span", "oc-theme-preview-bg"), card);
    b.append(sw, el("span", "oc-theme-opt-label", opt.label));
    grid.append(b);
  });
  row.append(head, grid);
  return row;
}

function performanceModeLabel(id: string): string {
  for (let i = 0; i < PERFORMANCE_MODE_OPTIONS.length; i++) {
    if (PERFORMANCE_MODE_OPTIONS[i].id === id) return PERFORMANCE_MODE_OPTIONS[i].label;
  }
  return "Auto";
}

function buildSystemHapticsWarning(): HTMLElement | null {
  if (!NATIVE || systemTouchFeedbackEnabled()) return null;
  const row = el("div", "oc-row oc-haptics-warning");
  row.dataset.ocHapticsWarning = "system-touch-off";
  const text = el("div", "oc-row-text");
  text.append(
    el("span", "oc-row-label", "System Touch feedback is off"),
    el(
      "span",
      "oc-row-desc",
      "Android is blocking key vibrations. Turn on Vibrate on tap / Touch feedback in Sound & vibration."
    )
  );
  const btn = el("button", "oc-btn oc-btn-warn", "Open sound settings");
  btn.type = "button";
  btn.dataset.ocAction = "open-sound-settings";
  btn.dataset.ocHaptic = "click";
  btn.setAttribute("aria-label", "Open sound settings");
  row.append(text, btn);
  return row;
}

function effectiveTierLabel(tier: string): string {
  if (tier === "lite") return "Lite";
  if (tier === "balanced") return "Balanced";
  return "High";
}

function buildPerformanceRow(): HTMLElement {
  const row = el("div", "oc-row oc-row-col");
  const head = el("div", "oc-row-head");
  const effective = effectiveTierLabel(effectivePerformanceTier());
  const valueText =
    settings.performanceMode === "auto"
      ? "Auto (" + effective + ")"
      : performanceModeLabel(settings.performanceMode);
  head.append(el("span", "oc-row-label", "Performance mode"), el("span", "oc-value", valueText));
  const grid = el("div", "oc-perf-grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Performance mode");
  PERFORMANCE_MODE_OPTIONS.forEach(function (opt) {
    const selected = settings.performanceMode === opt.id;
    const b = el("button", "oc-perf-opt" + (selected ? " oc-selected" : ""));
    b.type = "button";
    b.textContent = opt.label;
    b.dataset.ocAction = "perf-mode";
    b.dataset.id = opt.id;
    b.dataset.ocHaptic = "click";
    b.setAttribute("aria-pressed", String(selected));
    b.setAttribute("aria-label", opt.label + " performance mode");
    grid.append(b);
  });
  row.append(
    head,
    grid,
    el(
      "span",
      "oc-row-desc oc-perf-desc",
      "Auto picks Lite, Balanced or High from your phone's RAM, CPU, GPU and WebView. Lite is the fastest; High keeps full effects."
    )
  );
  return row;
}

// v2.2.0: shown instead of the normal update card when the installed build is
// signed with a different key (e.g. a debug build) than the release APK.
// Android rejects in-place updates across signing keys
// (INSTALL_FAILED_UPDATE_INCOMPATIBLE), so guide the user through backing up,
// saving the verified APK to Downloads, uninstalling and reinstalling.
function buildMigrationCard(): HTMLElement {
  const latest = updateState.latest!;
  const card = el("div", "oc-update-card oc-migration-card");
  card.dataset.ocMigration = "true";

  const head = el("div", "oc-update-head");
  head.append(el("strong", "", PACKAGE_CONFLICT_TITLE));
  const metaBits: string[] = ["v" + appInfo.versionName + " → " + latest.tag];
  if (latest.apkSize) metaBits.push(latest.apkSize);
  head.append(el("span", "oc-update-meta", metaBits.join(" · ")));
  card.append(head);

  const isDebug = appInfo.debuggable === true;
  card.append(
    el(
      "p",
      "oc-update-notes",
      isDebug
        ? "Your installed OpenCalc is a debug build signed with a different key than the official release APK. Android blocks installing this update in place (INSTALL_FAILED_UPDATE_INCOMPATIBLE), so the in-app installer can't replace it. Follow these steps once to move to the release build without losing your data:"
        : "This update is signed with a different key than your installed OpenCalc build, so Android can't install it in place. Follow these steps once to switch to the official release build without losing your data:"
    )
  );

  const steps = el("ol", "oc-migration-steps");
  steps.dataset.ocMigrationSteps = "true";
  const stepTexts = [
    "Back up your data: tap Back up settings below (or Settings → Storage → Back up settings) and save the JSON file somewhere safe. Uninstalling OpenCalc erases app data.",
    "Tap Save APK to Downloads below. OpenCalc downloads the release APK, verifies its SHA-256 digest and saves it as " +
      formatReleaseApkName(latest.version) +
      ".",
    "Uninstall OpenCalc from your home screen or system settings.",
    "Open Files → Downloads and tap the saved APK to install " + latest.tag + ".",
    "Open OpenCalc, then restore your backup from Settings → Storage → Restore from file.",
  ];
  stepTexts.forEach(function (text) {
    steps.append(el("li", "", text));
  });
  card.append(steps);

  if (isVersionSnoozed(latest.version)) {
    card.append(
      el(
        "p",
        "oc-update-foot oc-update-snoozed",
        "Reminder snoozed until the next launch — you can still save the APK now."
      )
    );
  }

  const downloading = updateState.status === "downloading" && updateState.savingApk;
  const bar = el("div", "oc-update-bar");
  const fill = el("span");
  fill.style.width = (updateState.progress || (downloading ? 2 : 0)) + "%";
  bar.append(fill);
  if (downloading) bar.classList.add("oc-active");
  card.append(bar);

  if (updateState.savedApkName) {
    const saved = el("p", "oc-update-notes oc-update-saved");
    saved.dataset.ocSaved = "true";
    const savedIcon = el("span", "oc-update-verified");
    savedIcon.innerHTML = CHECK_SVG;
    saved.append(savedIcon);
    const location = updateState.savedApkLocation;
    const where =
      location && location !== updateState.savedApkName
        ? " to " + location
        : " to Downloads";
    saved.append(
      document.createTextNode(
        "Saved " +
          updateState.savedApkName +
          where +
          ". After uninstalling OpenCalc, open it from Files / Downloads to install."
      )
    );
    card.append(saved);
  }

  const errorMsg = updateState.saveError || updateState.message;
  if (errorMsg) {
    const errorEl = el("p", "oc-update-hint oc-update-error", errorMsg);
    errorEl.setAttribute("role", "alert");
    errorEl.dataset.ocSaveError = "true";
    card.append(errorEl);
  }

  const actions = el("div", "oc-update-actions");
  let saveLabel = "Save APK to Downloads";
  if (downloading) saveLabel = "Downloading APK… " + Math.round(updateState.progress || 0) + "%";
  else if (updateState.savingApk) saveLabel = "Saving…";
  else if (updateState.savedApkName) saveLabel = "Save APK again";
  const saveBtn = el("button", "oc-btn oc-btn-primary oc-update-btn", saveLabel);
  saveBtn.type = "button";
  saveBtn.dataset.ocAction = "save-apk";
  saveBtn.dataset.ocHaptic = "click";
  saveBtn.disabled =
    updateState.savingApk ||
    updateState.status === "downloading" ||
    updateState.status === "checking";
  actions.append(saveBtn);

  const secondary = el("div", "oc-update-secondary");
  const whatsNewBtn = el("button", "oc-btn", "What's new");
  whatsNewBtn.type = "button";
  whatsNewBtn.dataset.ocAction = "whats-new";
  whatsNewBtn.dataset.ocHaptic = "tick";
  const backupBtn = el("button", "oc-btn", "Back up settings");
  backupBtn.type = "button";
  backupBtn.dataset.ocAction = "backup-export";
  backupBtn.dataset.ocHaptic = "click";
  const remindBtn = el("button", "oc-btn", "Remind me later");
  remindBtn.type = "button";
  remindBtn.dataset.ocAction = "remind-later";
  remindBtn.dataset.ocHaptic = "tick";
  const skipBtn = el("button", "oc-btn", "Skip this version");
  skipBtn.type = "button";
  skipBtn.dataset.ocAction = "skip-version";
  skipBtn.dataset.ocHaptic = "tick";
  secondary.append(whatsNewBtn, backupBtn, remindBtn, skipBtn);
  actions.append(secondary);
  card.append(actions);

  card.append(
    el(
      "p",
      "oc-update-foot",
      "Saving the APK only copies the verified download to your Downloads folder. Android still can't install an APK signed with a different key over the current app."
    )
  );
  return card;
}

function buildUpdateCard(): HTMLElement {
  if (
    updateState.latest &&
    (updateState.signingMismatch || installedSigningMismatch(appInfo))
  ) {
    return buildMigrationCard();
  }
  const latest = updateState.latest!;
  const card = el("div", "oc-update-card");
  const status = updateState.status;
  const head = el("div", "oc-update-head");
  head.append(
    el(
      "strong",
      "",
      status === "installer" ? "Installer opened" : "Update available · " + latest.tag
    )
  );
  const metaBits: string[] = [];
  if (latest.apkSize) metaBits.push(latest.apkSize);
  if (latest.version && status !== "installer") metaBits.push("you have v" + appInfo.versionName);
  if (metaBits.length) head.append(el("span", "oc-update-meta", metaBits.join(" · ")));
  card.append(head);

  if (status === "installer") {
    if (updateState.verified) {
      const badge = el("span", "oc-update-verified");
      badge.innerHTML = CHECK_SVG;
      badge.append(document.createTextNode("Verified download"));
      card.append(badge);
    }
    card.append(
      el(
        "p",
        "oc-update-notes",
        updateState.verified
          ? "SHA-256 checksum matched the GitHub release digest. Confirm the installation in the Android dialog that just opened. Your settings and history stay intact — reopen OpenCalc after it finishes."
          : "Confirm the installation in the Android dialog that just opened. Your settings and history stay intact — reopen OpenCalc after it finishes."
      )
    );
    return card;
  }

  if (latest.notes) card.append(el("p", "oc-update-notes", latest.notes));

  const digestOk = isValidSha256(latest.sha256);
  if (!digestOk) {
    card.append(
      el(
        "p",
        "oc-update-hint",
        "This release does not publish a valid SHA-256 digest, so OpenCalc blocked the download to avoid installing an unverified APK. Check again later or download from GitHub Releases."
      )
    );
  }

  if (updateState.needPermission) {
    card.append(
      el(
        "p",
        "oc-update-hint",
        "Allow “Install unknown apps” for OpenCalc on the screen that just opened, come back here and tap Install update again."
      )
    );
  }

  if (isVersionSnoozed(latest.version)) {
    card.append(
      el(
        "p",
        "oc-update-foot oc-update-snoozed",
        "Reminder snoozed until the next launch — you can still install now."
      )
    );
  }

  const bar = el("div", "oc-update-bar");
  const fill = el("span");
  fill.style.width = (updateState.progress || (status === "downloading" ? 2 : 0)) + "%";
  bar.append(fill);
  if (status === "downloading") bar.classList.add("oc-active");
  card.append(bar);

  const actions = el("div", "oc-update-actions");
  const installLabel = !digestOk
    ? "Install blocked"
    : status === "downloading"
      ? "Downloading… " + Math.round(updateState.progress || 0) + "%"
      : status === "error" && updateState.message
        ? "Install update (retry)"
        : "Install update";
  let finalInstallLabel = installLabel;
  if (!NATIVE && digestOk) {
    finalInstallLabel = installLabel
      .replace("Install update", "Download APK")
      .replace("Install blocked", "Download blocked");
  }
  const btn = el("button", "oc-btn oc-btn-primary oc-update-btn", finalInstallLabel);
  btn.type = "button";
  btn.dataset.ocAction = "install-update";
  btn.dataset.ocHaptic = "click";
  btn.disabled = status === "downloading" || !digestOk;
  actions.append(btn);

  const secondary = el("div", "oc-update-secondary");
  const whatsNewBtn = el("button", "oc-btn", "What's new");
  whatsNewBtn.type = "button";
  whatsNewBtn.dataset.ocAction = "whats-new";
  whatsNewBtn.dataset.ocHaptic = "tick";
  const remindBtn = el("button", "oc-btn", "Remind me later");
  remindBtn.type = "button";
  remindBtn.dataset.ocAction = "remind-later";
  remindBtn.dataset.ocHaptic = "tick";
  remindBtn.disabled = status === "downloading";
  const skipBtn = el("button", "oc-btn", "Skip this version");
  skipBtn.type = "button";
  skipBtn.dataset.ocAction = "skip-version";
  skipBtn.dataset.ocHaptic = "tick";
  skipBtn.disabled = status === "downloading";
  secondary.append(whatsNewBtn, remindBtn, skipBtn);
  actions.append(secondary);
  card.append(actions);

  card.append(
    el(
      "p",
      "oc-update-foot",
      NATIVE
        ? "Downloads the signed APK from GitHub Releases and verifies its SHA-256 digest before Android asks you to confirm the install."
        : "Opens the GitHub Release page to download the signed APK for Android."
    )
  );
  return card;
}

/* ---------------- Settings UI builders ---------------- */

function buildBackupRow(): HTMLElement {
  const row = el("div", "oc-row oc-row-col oc-backup-row");
  const text = el("div", "oc-row-text");
  text.append(
    el("span", "oc-row-label", "Back up settings"),
    el("span", "oc-row-desc", "Save settings, history and variables to a JSON file")
  );
  const actions = el("div", "oc-row-actions oc-backup-actions");
  const saveBtn = el("button", "oc-btn", "Save file");
  saveBtn.type = "button";
  saveBtn.dataset.ocAction = "backup-export";
  saveBtn.dataset.ocHaptic = "click";
  const copyBtn = el("button", "oc-btn", "Copy");
  copyBtn.type = "button";
  copyBtn.title = "Copy backup as text";
  copyBtn.setAttribute("aria-label", "Copy backup as text");
  copyBtn.dataset.ocAction = "backup-copy";
  copyBtn.dataset.ocHaptic = "click";
  actions.append(saveBtn, copyBtn);
  row.append(text, actions);
  return row;
}

function buildRestoreRow(): HTMLElement {
  const row = el("div", "oc-row");
  const text = el("div", "oc-row-text");
  text.append(
    el("span", "oc-row-label", "Restore settings"),
    el("span", "oc-row-desc", "Open a backup file, then replace or merge your data")
  );
  const btn = el("button", "oc-btn", "Restore from file");
  btn.type = "button";
  btn.dataset.ocAction = "backup-import";
  btn.dataset.ocHaptic = "click";
  row.append(text, btn);
  return row;
}

function buildRestoreConfirmCard(): HTMLElement {
  const backup = uiState.pendingRestore && uiState.pendingRestore.backup;
  if (!backup) return buildRestoreRow();
  const info = backupSummary(backup);
  const models = getModels();
  const modelSpec = models.find(function (m) {
    return m.id === info.model;
  });
  const modelLabel = info.model
    ? modelSpec
      ? modelSpec.name + " (" + info.model + ")"
      : info.model
    : "Unknown";
  const card = el("div", "oc-restore-card");
  const head = el("div", "oc-restore-head");
  head.append(
    el("strong", "", "Restore this backup?"),
    el("span", "oc-restore-meta", uiState.pendingRestore!.fileName || "JSON backup")
  );
  card.append(head);

  const rows = el("div", "oc-restore-rows");
  const addRow = function (label: string, value: string) {
    const row = el("div", "oc-restore-row");
    row.append(el("span", "", label), el("strong", "", value));
    rows.append(row);
  };
  addRow("Exported", formatBackupDate(info.exportedAt));
  addRow("App version", info.appVersion ? "v" + info.appVersion.replace(/^v/i, "") : "Unknown");
  addRow("Model", modelLabel);
  addRow("History", info.historyCount + (info.historyCount === 1 ? " entry" : " entries"));
  addRow(
    "Data",
    info.varCount +
      (info.varCount === 1 ? " variable" : " variables") +
      " · " +
      info.funcCount +
      (info.funcCount === 1 ? " function" : " functions")
  );
  card.append(rows);

  card.append(
    el(
      "p",
      "oc-restore-explain",
      "Replace overwrites all current settings, history, variables and functions with the backup. Merge keeps your data and adds the backup's: backup settings, variables and functions win on conflicts, history is combined with duplicates skipped (max 100 entries), and your existing history stays first."
    )
  );

  const actions = el("div", "oc-restore-actions");
  const cancelBtn = el("button", "oc-btn", "Cancel");
  cancelBtn.type = "button";
  cancelBtn.dataset.ocAction = "backup-restore-cancel";
  cancelBtn.dataset.ocHaptic = "tick";
  const replaceBtn = el("button", "oc-btn oc-btn-danger", "Replace");
  replaceBtn.type = "button";
  replaceBtn.dataset.ocAction = "backup-restore-replace";
  replaceBtn.dataset.ocHaptic = "tick";
  const mergeBtn = el("button", "oc-btn oc-btn-primary", "Merge");
  mergeBtn.type = "button";
  mergeBtn.dataset.ocAction = "backup-restore-merge";
  mergeBtn.dataset.ocHaptic = "click";
  actions.append(cancelBtn, replaceBtn, mergeBtn);
  card.append(actions);
  return card;
}

function modelPrefsCount(): number {
  return isPlainObject(settings.modelPrefs) ? Object.keys(settings.modelPrefs).length : 0;
}

function buildResetModelPrefsRow(): HTMLElement {
  const count = modelPrefsCount();
  const armed = Date.now() < modelPrefsArmedUntil;
  const row = el("div", "oc-row");
  const text = el("div", "oc-row-text");
  text.append(
    el("span", "oc-row-label", "Per-model preferences"),
    el(
      "span",
      "oc-row-desc",
      count
        ? count + (count === 1 ? " model has saved preferences" : " models have saved preferences")
        : "No saved model preferences"
    )
  );
  const btn = el(
    "button",
    "oc-btn oc-btn-danger" + (armed ? " oc-armed" : ""),
    armed ? "Tap again to clear" : "Reset"
  );
  btn.type = "button";
  btn.dataset.ocAction = "reset-model-prefs";
  btn.dataset.ocHaptic = "tick";
  btn.disabled = count === 0;
  row.append(text, btn);
  return row;
}

export function renderSettings(): void {
  syncUpdateIndicators();
  // Header switches between Settings and the History browser (v1.2.0) /
  // What's new release notes (v1.8.0).
  const titleEl = document.getElementById("oc-sheet-title");
  const subEl = document.getElementById("oc-sheet-sub");
  const backBtn = document.getElementById("oc-history-back");
  if (uiState.whatsNewView) {
    renderWhatsNewView();
    return;
  }
  if (uiState.historyView) {
    if (sheetBody.dataset.view === "history" && document.getElementById("oc-history-list")) {
      updateHistoryHeader();
      renderHistoryList();
      return;
    }
    renderHistoryView();
    return;
  }
  if (titleEl) titleEl.textContent = "Settings";
  if (subEl) subEl.textContent = "OpenCalc 991-EX";
  if (backBtn) backBtn.hidden = true;
  sheetBody.dataset.view = "settings";

  const scroll = sheetBody.scrollTop;
  const frag = document.createDocumentFragment();
  const models = getModels();
  const st = getState();
  const curModelId = st ? st.model : settings.model;
  const curThemeId = st ? st.theme : "";
  const modelSpec = models.find(function (m) {
    return m.id === curModelId;
  });

  /* ---- Calculator ---- */
  frag.append(el("h3", "oc-sec-title", "Calculator"));
  const calcGroup = el("div", "oc-group");
  const modelGrid = el("div", "oc-models");
  models.forEach(function (m) {
    const b = el("button", "oc-model" + (m.id === curModelId ? " oc-selected" : ""));
    b.type = "button";
    b.dataset.ocAction = "model";
    b.dataset.id = m.id;
    b.dataset.ocHaptic = "click";
    b.setAttribute("aria-pressed", String(m.id === curModelId));
    b.append(el("strong", "", m.name), el("small", "", m.subtitle || ""));
    modelGrid.append(b);
  });
  calcGroup.append(modelGrid);

  if (modelSpec && Array.isArray(modelSpec.colors) && modelSpec.colors.length) {
    const editions = el("div", "oc-editions");
    (modelSpec.colors as any[]).forEach(function (c) {
      const selected = c.id === curThemeId;
      const b = el("button", "oc-edition" + (selected ? " oc-selected" : ""));
      b.type = "button";
      b.dataset.ocAction = "edition";
      b.dataset.id = c.id;
      b.dataset.ocHaptic = "click";
      b.setAttribute("aria-pressed", String(selected));
      const sw = el("span", "oc-swatch");
      sw.setAttribute("aria-hidden", "true");
      sw.style.setProperty("--sw-body", c.body || "#222222");
      sw.style.setProperty("--sw-accent", c.accent || "#3d7fe0");
      const txt = el("span", "oc-edition-text");
      txt.append(el("strong", "", c.short || c.label || c.id), el("small", "", c.caption || ""));
      b.append(sw, txt);
      editions.append(b);
    });
    calcGroup.append(editions);
  }
  frag.append(calcGroup);

  // Per-model memory toggle (v1.6.0), right after the model/edition picker.
  const prefGroup = el("div", "oc-group oc-pref-group");
  prefGroup.append(
    buildSwitchRow(
      "rememberModelPrefs",
      "Remember settings per calculator",
      settings.rememberModelPrefs
        ? "Keep angle, format and display preferences for each model"
        : "Off — saved preferences are kept but no longer applied",
      "tick"
    )
  );
  frag.append(prefGroup);

  /* ---- Feedback ---- */
  frag.append(el("h3", "oc-sec-title", "Feedback"));
  const fbGroup = el("div", "oc-group");
  fbGroup.append(
    buildSwitchRow(
      "haptics",
      "Haptic feedback",
      "Vibrate when you press calculator keys",
      "tick"
    )
  );
  if (settings.haptics) {
    const warning = buildSystemHapticsWarning();
    if (warning) fbGroup.append(warning);
  }
  fbGroup.append(buildStrengthRow());
  fbGroup.append(
    buildSwitchRow(
      "hapticKeyboard",
      "Keyboard haptics",
      "Also vibrate for physical or Bluetooth keyboard keys",
      "tick"
    )
  );
  fbGroup.append(
    buildSwitchRow("sound", "Sound effects", "Error beep when a calculation cannot be evaluated", "tick")
  );
  fbGroup.append(
    buildSwitchRow(
      "quickSwitch",
      "Quick model switch",
      "Long-press the gear to switch model or edition",
      "tick"
    )
  );
  frag.append(fbGroup);

  /* ---- Storage ---- */
  frag.append(el("h3", "oc-sec-title", "Storage"));
  const stGroup = el("div", "oc-group");
  stGroup.append(
    buildSwitchRow(
      "rememberCalc",
      "Remember calculator",
      "Reopen with the selected model and edition",
      "tick"
    )
  );
  stGroup.append(
    buildSwitchRow(
      "rememberHistory",
      "Remember history",
      "Keep recent calculations between launches",
      "tick"
    )
  );

  // Backup & restore (v1.6.0)
  if (uiState.pendingRestore) {
    stGroup.append(buildRestoreConfirmCard());
  } else {
    stGroup.append(buildBackupRow());
    stGroup.append(buildRestoreRow());
  }

  const historyCount = getHistoryCount();
  const hRow = el("div", "oc-row");
  const hText = el("div", "oc-row-text");
  hText.append(
    el("span", "oc-row-label", "Calculation history"),
    el(
      "span",
      "oc-row-desc",
      historyCount
        ? historyCount + (historyCount === 1 ? " entry saved" : " entries saved")
        : "No entries saved"
    )
  );
  const hActions = el("div", "oc-row-actions");
  const browseBtn = el("button", "oc-btn", "Browse");
  browseBtn.type = "button";
  browseBtn.dataset.ocAction = "browse-history";
  browseBtn.dataset.ocHaptic = "click";
  hActions.append(browseBtn);
  const hBtn = el("button", "oc-btn", "Clear");
  hBtn.type = "button";
  hBtn.dataset.ocAction = "clear-history";
  hBtn.dataset.ocHaptic = "click";
  hBtn.disabled = historyCount === 0;
  hActions.append(hBtn);
  hRow.append(hText, hActions);
  stGroup.append(hRow);

  stGroup.append(buildResetModelPrefsRow());

  const resetArmed = Date.now() < resetArmedUntil;
  const rRow = el("div", "oc-row");
  const rText = el("div", "oc-row-text");
  rText.append(
    el("span", "oc-row-label", "App data"),
    el("span", "oc-row-desc", formatBytes(storageBytes()) + " stored on this device")
  );
  const rBtn = el(
    "button",
    "oc-btn oc-btn-danger" + (resetArmed ? " oc-armed" : ""),
    resetArmed ? "Tap again to erase" : "Reset"
  );
  rBtn.type = "button";
  rBtn.dataset.ocAction = "reset-data";
  rBtn.dataset.ocHaptic = "tick";
  rRow.append(rText, rBtn);
  stGroup.append(rRow);
  frag.append(stGroup);

  /* ---- Display ---- */
  frag.append(el("h3", "oc-sec-title", "Display"));
  const dGroup = el("div", "oc-group");
  dGroup.append(buildAppearanceRow());
  dGroup.append(buildPerformanceRow());
  dGroup.append(
    buildSwitchRow(
      "uiTextSize",
      "Larger settings text",
      "Scale Settings, history, sheets and toasts (calculator keys stay the same)",
      "tick",
      settings.uiTextSize === "large"
    )
  );
  dGroup.append(
    buildSwitchRow("immersive", "Immersive full screen", "Hide the status bar while calculating", "tick")
  );
  dGroup.append(
    buildSwitchRow(
      "keepAwake",
      "Keep screen awake",
      "Prevent the screen from turning off while calculating",
      "tick"
    )
  );
  frag.append(dGroup);

  /* ---- Updates ---- */
  const updatesTitle = el("h3", "oc-sec-title oc-sec-title-update", "Updates");
  updatesTitle.id = "oc-updates-title";
  const updatesDot = el("span", "oc-sec-dot");
  updatesDot.id = "oc-updates-dot";
  updatesDot.hidden = !hasUpdateToShow();
  updatesTitle.append(updatesDot);
  frag.append(updatesTitle);
  const uGroup = el("div", "oc-group");
  const busy = updateBusy();
  const buildKind = installedBuildKindLabel(appInfo);
  const versionText =
    "v" +
    appInfo.versionName +
    (appInfo.versionCode ? " (build " + appInfo.versionCode + ")" : "") +
    (buildKind ? " · " + buildKind : "");

  const uRow = el("div", "oc-row");
  const uText = el("div", "oc-row-text");
  uText.append(
    el("span", "oc-row-label", "Installed version"),
    el("span", "oc-row-desc", versionText + " · Channel: GitHub latest")
  );
  const checkBtn = el(
    "button",
    "oc-btn",
    updateState.status === "checking" ? "Checking…" : updateState.status === "available" ? "Recheck" : "Check"
  );
  checkBtn.type = "button";
  checkBtn.dataset.ocAction = "check-updates";
  checkBtn.dataset.ocHaptic = "click";
  checkBtn.disabled = busy || updateState.status === "downloading";
  uRow.append(uText, checkBtn);
  uGroup.append(uRow);

  uGroup.append(
    buildSwitchRow(
      "autoUpdateCheck",
      "Check for updates automatically",
      "Once a day in the background; manual checks still work",
      "tick"
    )
  );

  const lastRow = el("div", "oc-row");
  const lastText = el("div", "oc-row-text");
  lastText.append(
    el("span", "oc-row-label", "Last checked"),
    el("span", "oc-row-desc", formatLastChecked(settings.lastUpdateCheck))
  );
  lastRow.append(lastText);
  uGroup.append(lastRow);

  const latest = updateState.latest;
  const latestSkipped = !!(latest && latest.version && isVersionSkipped(latest.version));

  if (updateState.status === "uptodate" || updateState.status === "checking") {
    const row = el("div", "oc-row");
    const t = el("div", "oc-row-text");
    t.append(
      el(
        "span",
        "oc-row-label",
        updateState.status === "checking" ? "Checking for updates…" : "You're up to date"
      ),
      el(
        "span",
        "oc-row-desc",
        updateState.status === "checking"
          ? "Looking for the latest release on GitHub."
          : "v" + appInfo.versionName + " is the newest release."
      )
    );
    row.append(t);
    uGroup.append(row);
  } else if (latestSkipped && latest) {
    const row = el("div", "oc-row");
    const t = el("div", "oc-row-text");
    t.append(
      el("span", "oc-row-label", "v" + latest.version + " skipped"),
      el("span", "oc-row-desc", "This version won't be offered automatically.")
    );
    const showBtn = el("button", "oc-btn", "Unskip");
    showBtn.type = "button";
    showBtn.dataset.ocAction = "unskip-version";
    showBtn.dataset.ocHaptic = "click";
    showBtn.setAttribute("aria-label", "Unskip v" + latest.version);
    row.append(t, showBtn);
    uGroup.append(row);
  } else if (updateState.status === "error" && updateState.latest) {
    const row = el("div", "oc-row");
    const t = el("div", "oc-row-text");
    const verifyFailed = /checksum|verif|digest/i.test(updateState.message || "");
    t.append(
      el("span", "oc-row-label", verifyFailed ? "Update verification failed" : "Update download failed"),
      el(
        "span",
        "oc-row-desc",
        (updateState.message || "Check your connection and try again.") + " Tap “Install update” to retry."
      )
    );
    row.append(t);
    uGroup.append(row);
    uGroup.append(buildUpdateCard());
  } else if (updateState.status === "error") {
    const row = el("div", "oc-row");
    const t = el("div", "oc-row-text");
    t.append(
      el("span", "oc-row-label", "Couldn't check for updates"),
      el("span", "oc-row-desc", "You may be offline. Tap Check to try again.")
    );
    row.append(t);
    uGroup.append(row);
  } else if (
    updateState.status === "available" ||
    updateState.status === "downloading" ||
    updateState.status === "installer"
  ) {
    uGroup.append(buildUpdateCard());
  }
  frag.append(uGroup);

  /* ---- About ---- */
  frag.append(el("h3", "oc-sec-title", "About"));
  const aGroup = el("div", "oc-group");
  const aRow = el("div", "oc-row");
  const aText = el("div", "oc-row-text");
  aText.append(
    el("span", "oc-row-label", "OpenCalc 991-EX · v" + appInfo.versionName),
    el(
      "span",
      "oc-row-desc",
      "Four Casio models, native haptics, GitHub updates, fully offline. No ads or accounts."
    )
  );
  aRow.append(aText);
  aGroup.append(aRow);

  const tipsRow = el("div", "oc-row");
  const tipsText = el("div", "oc-row-text");
  tipsText.append(
    el("span", "oc-row-label", "Tips & gestures"),
    el("span", "oc-row-desc", "See the CASI⚙ and LCD shortcuts again")
  );
  const tipsBtn = el("button", "oc-btn", "Show tips");
  tipsBtn.type = "button";
  tipsBtn.dataset.ocAction = "tips-open";
  tipsBtn.dataset.ocHaptic = "tick";
  tipsBtn.setAttribute("aria-label", "Show tips & gestures");
  tipsRow.append(tipsText, tipsBtn);
  aGroup.append(tipsRow);
  frag.append(aGroup);

  sheetBody.replaceChildren(frag);
  sheetBody.scrollTop = scroll;
}

function blurSheetInputs(): void {
  try {
    const active = document.activeElement;
    if (active && sheet.contains(active) && typeof (active as HTMLElement).blur === "function") {
      (active as HTMLElement).blur();
    }
  } catch (_) {}
}

interface OpenSettingsOptions {
  history?: boolean;
  skipAutoCheck?: boolean;
}

function openSettingsWith(options?: OpenSettingsOptions): void {
  const wantHistory = !!(options && options.history);
  if (uiState.tipsOpen) closeTips();
  if (uiState.settingsOpen) {
    blurSheetInputs();
    uiState.historyView = wantHistory;
    uiState.whatsNewView = false;
    uiState.historyQuery = "";
    uiState.historyArmedClearUntil = 0;
    clearTimeout(uiState.historyClearTimer);
    if (wantHistory) sheetBody.dataset.view = "";
    renderSettings();
    return;
  }
  closeResultBar(false);
  if (uiState.quickSheetOpen) closeQuickSheet(false);
  uiState.settingsOpen = true;
  uiState.historyView = wantHistory;
  uiState.whatsNewView = false;
  uiState.historyQuery = "";
  uiState.historyArmedClearUntil = 0;
  uiState.pendingRestore = null;
  modelPrefsArmedUntil = 0;
  clearTimeout(modelPrefsTimer);
  clearTimeout(closeTimer);
  if (wantHistory) sheetBody.dataset.view = "";
  renderSettings();
  // Refresh system touch-feedback state (e.g. user changed Vibrate on tap in
  // Android Settings); only rebuilds if Lite/Touch feedback actually changed.
  refreshDeviceProfile(function () {
    try {
      if (uiState.settingsOpen) renderSettings();
    } catch (_) {}
  });
  backdrop.hidden = false;
  sheet.hidden = false;
  getGearButton().setAttribute("aria-expanded", "true");
  requestAnimationFrame(function () {
    if (!uiState.settingsOpen) return;
    backdrop.classList.add("oc-show");
    sheet.classList.add("oc-show");
    try {
      sheet.focus({ preventScroll: true });
    } catch (_) {}
  });
  // Quietly look for a newer GitHub release (respects the auto-check toggle and 24 h cache).
  if (!options || !options.skipAutoCheck) maybeAutoCheckUpdates();
}

function openSettings(): void {
  if (uiState.settingsOpen) return;
  openSettingsWith();
}

function scrollToUpdatesSection(): void {
  const run = function (): void {
    try {
      const heading = document.getElementById("oc-updates-title");
      if (heading && typeof heading.scrollIntoView === "function") {
        heading.scrollIntoView({ block: "start" });
      } else if (sheetBody) {
        sheetBody.scrollTop = sheetBody.scrollHeight;
      }
    } catch (_) {}
  };
  try {
    requestAnimationFrame(run);
  } catch (_) {
    setTimeout(run, 0);
  }
}

// Launcher shortcut: open Settings directly on the History browser.
export function openSettingsHistory(): void {
  openSettingsWith({ history: true, skipAutoCheck: true });
}

// Launcher shortcut: open Settings on the Updates section without kicking off
// a quiet background check (the caller starts the manual check itself).
export function openSettingsUpdates(): void {
  openSettingsWith({ skipAutoCheck: true });
  scrollToUpdatesSection();
}

export function closeSettings(immediate?: boolean): void {
  if (!uiState.settingsOpen) return;
  blurSheetInputs();
  uiState.settingsOpen = false;
  getGearButton().setAttribute("aria-expanded", "false");
  backdrop.classList.remove("oc-show");
  sheet.classList.remove("oc-show");
  clearTimeout(closeTimer);
  if (immediate) {
    backdrop.hidden = true;
    sheet.hidden = true;
    return;
  }
  closeTimer = setTimeout(function () {
    if (uiState.settingsOpen) return;
    backdrop.hidden = true;
    sheet.hidden = true;
  }, 200);
  try {
    getGearButton().focus({ preventScroll: true });
  } catch (_) {}
}

export function exitHistoryView(): void {
  if (!uiState.historyView && !uiState.whatsNewView) return;
  blurSheetInputs();
  uiState.historyView = false;
  uiState.whatsNewView = false;
  uiState.historyQuery = "";
  uiState.historyArmedClearUntil = 0;
  clearTimeout(uiState.historyClearTimer);
  renderSettings();
}

function leaveHistoryForCalculator(): void {
  blurSheetInputs();
  uiState.historyView = false;
  uiState.whatsNewView = false;
  uiState.historyQuery = "";
  uiState.historyArmedClearUntil = 0;
  clearTimeout(uiState.historyClearTimer);
  closeSettings();
}

/* ---------------- Settings actions ---------------- */

function selectChromeTheme(id: string | undefined): void {
  if (CHROME_THEMES.indexOf(id as ChromeTheme) === -1 || settings.chromeTheme === id) return;
  settings.chromeTheme = id as ChromeTheme;
  saveSettings();
  applyChromeTheme();
  applySystemBarsStyle();
  renderSettings();
}

function selectPerformanceMode(id: string | undefined): void {
  if (PERFORMANCE_MODES.indexOf(id as PerformanceMode) === -1 || settings.performanceMode === id) {
    return;
  }
  settings.performanceMode = id as PerformanceMode;
  saveSettings();
  applyPerformanceMode();
  renderSettings();
}

function toggleSetting(key: string): void {
  if (!(key in settings)) return;
  if (key === "uiTextSize") {
    settings.uiTextSize = settings.uiTextSize === "large" ? "normal" : "large";
    saveSettings();
    applyUiTextSize();
    renderSettings();
    return;
  }
  const next = !settings[key];
  settings[key] = next;

  if (key === "rememberHistory" && !next) clearHistory();
  if (key === "rememberCalc" && next) rememberCurrentCalculator();
  if (key === "rememberModelPrefs" && next) captureActiveModelPrefs();
  saveSettings();
  if (key === "immersive") applyImmersive();
  if (key === "keepAwake") applyKeepAwake();

  // Audible/tactile confirmation when enabling feedback.
  if ((key === "haptics" || key === "hapticKeyboard") && next) {
    resetHapticThrottle();
    haptic("click");
  }
  renderSettings();
  // Turning auto-check back on may run a background check if the 24 h cache expired.
  if (key === "autoUpdateCheck" && next) maybeAutoCheckUpdates();
}

function selectModel(id: string | undefined): void {
  if (performModelSelection(id as string)) renderSettings();
}

function selectEdition(id: string | undefined): void {
  const st = getState();
  if (!st || st.theme === id) return;
  if (!setThemeSafe(id as string)) return;
  const cur = getState();
  if (cur) {
    settings.themes[cur.model] = cur.theme;
    settings.model = cur.model;
  }
  saveSettings();
  renderSettings();
}

function handleResetClick(): void {
  const now = Date.now();
  if (now < resetArmedUntil) {
    clearTimeout(resetTimer);
    resetArmedUntil = 0;
    safeStorageRemove(WORKBENCH_KEY);
    safeStorageRemove(SETTINGS_KEY);
    setSettings(normalizeSettings(null));
    applyChromeTheme();
    applySystemBarsStyle();
    applyKeepAwake();
    try {
      location.reload();
    } catch (_) {}
    return;
  }
  resetArmedUntil = now + 3200;
  renderSettings();
  clearTimeout(resetTimer);
  resetTimer = setTimeout(function () {
    resetArmedUntil = 0;
    if (uiState.settingsOpen) renderSettings();
  }, 3300);
}

function handleResetModelPrefs(): void {
  const now = Date.now();
  if (now < modelPrefsArmedUntil) {
    clearTimeout(modelPrefsTimer);
    modelPrefsArmedUntil = 0;
    settings.modelPrefs = {};
    saveSettings();
    renderSettings();
    showToast("Per-model preferences cleared");
    return;
  }
  modelPrefsArmedUntil = now + 3200;
  renderSettings();
  clearTimeout(modelPrefsTimer);
  modelPrefsTimer = setTimeout(function () {
    modelPrefsArmedUntil = 0;
    if (uiState.settingsOpen) renderSettings();
  }, 3300);
}

function handleSheetAction(actionEl: HTMLElement): void {
  const action = actionEl.dataset.ocAction;
  switch (action) {
    case "close":
      closeSettings();
      break;
    case "toggle":
      toggleSetting(actionEl.dataset.key as string);
      break;
    case "model":
      selectModel(actionEl.dataset.id);
      break;
    case "edition":
      selectEdition(actionEl.dataset.id);
      break;
    case "chrome-theme":
      selectChromeTheme(actionEl.dataset.id);
      break;
    case "perf-mode":
      selectPerformanceMode(actionEl.dataset.id);
      break;
    case "clear-history":
      clearHistory();
      renderSettings();
      break;
    case "browse-history":
      uiState.historyView = true;
      uiState.whatsNewView = false;
      uiState.historyQuery = "";
      uiState.historyArmedClearUntil = 0;
      sheetBody.dataset.view = "";
      renderSettings();
      break;
    case "history-back":
      exitHistoryView();
      break;
    case "history-recall": {
      const idx = parseInt(actionEl.dataset.index as string, 10);
      if (recallHistoryEntry(idx)) leaveHistoryForCalculator();
      break;
    }
    case "history-noop":
      showToast("This entry belongs to another calculator mode");
      break;
    case "history-ans": {
      const idx = parseInt(actionEl.dataset.index as string, 10);
      insertHistoryAns(idx);
      break;
    }
    case "history-copy": {
      const idx = parseInt(actionEl.dataset.index as string, 10);
      const entries = getHistoryEntries();
      const h = entries[idx];
      if (h) {
        copyWithFeedback(h.text);
      }
      break;
    }
    case "history-share": {
      const idx = parseInt(actionEl.dataset.index as string, 10);
      const entries = getHistoryEntries();
      const h = entries[idx];
      if (h) {
        shareTextNative(h.text, "OpenCalc result").catch(function () {
          showToast("Couldn't open share sheet");
        });
      }
      break;
    }
    case "history-delete": {
      const idx = parseInt(actionEl.dataset.index as string, 10);
      deleteHistoryEntry(idx);
      break;
    }
    case "history-clear-all":
      handleHistoryClearAll();
      break;
    case "history-search-clear": {
      uiState.historyQuery = "";
      const input = document.getElementById("oc-history-search") as HTMLInputElement | null;
      if (input) {
        input.value = "";
        try {
          input.focus({ preventScroll: true });
        } catch (_) {}
      }
      renderHistoryList();
      break;
    }
    case "backup-export":
      handleBackupExport();
      break;
    case "backup-copy":
      handleBackupCopy();
      break;
    case "backup-import":
      handleBackupImport();
      break;
    case "backup-restore-replace":
      applyBackupRestore("replace");
      break;
    case "backup-restore-merge":
      applyBackupRestore("merge");
      break;
    case "backup-restore-cancel":
      uiState.pendingRestore = null;
      renderSettings();
      break;
    case "reset-model-prefs":
      handleResetModelPrefs();
      break;
    case "reset-data":
      handleResetClick();
      break;
    case "check-updates":
      checkForUpdates(true);
      break;
    case "install-update":
      installUpdate();
      break;
    case "save-apk":
      saveUpdateApk();
      break;
    case "whats-new":
      uiState.whatsNewView = true;
      uiState.historyView = false;
      sheetBody.dataset.view = "";
      renderSettings();
      break;
    case "tips-open":
      closeSettings();
      openTips();
      break;
    case "open-sound-settings":
      openSystemSoundSettings();
      break;
    case "remind-later": {
      const latest = updateState.latest;
      if (!latest) break;
      setUpdateSnoozeVersion(latest.version);
      syncUpdateIndicators();
      renderSettings();
      showToast("We'll remind you next launch");
      break;
    }
    case "skip-version": {
      const latest = updateState.latest;
      if (!latest) break;
      settings.skippedVersion = latest.version;
      saveSettings();
      syncUpdateIndicators();
      renderSettings();
      showToast("Skipped v" + latest.version);
      break;
    }
    case "unskip-version": {
      settings.skippedVersion = "";
      saveSettings();
      syncUpdateIndicators();
      renderSettings();
      showToast("Update restored");
      break;
    }
    default:
      break;
  }
}

function focusableInSheet(): HTMLElement[] {
  return Array.prototype.slice
    .call(
      sheet.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    )
    .filter(function (node: HTMLElement) {
      return node.offsetParent !== null;
    }) as HTMLElement[];
}

export function installSheetModalKeyboard(): void {
  window.addEventListener(
    "keydown",
    function (event) {
      if (!uiState.settingsOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const activeEsc = document.activeElement;
        if (activeEsc && activeEsc.id === "oc-history-search") {
          try {
            (activeEsc as HTMLElement).blur();
          } catch (_) {}
          return;
        }
        if (uiState.pendingRestore && !uiState.historyView && !uiState.whatsNewView) {
          uiState.pendingRestore = null;
          renderSettings();
          return;
        }
        if (uiState.historyView || uiState.whatsNewView) exitHistoryView();
        else closeSettings();
        return;
      }
      if (event.key === "Tab") {
        const items = focusableInSheet();
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          if (event.shiftKey && (active === first || active === sheet)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
          } else if (!sheet.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        }
      }
      // Stop the calculator's document-level shortcuts from firing underneath.
      event.stopPropagation();
    },
    true
  );
}

export function installTouchPolish(): void {
  document.addEventListener("contextmenu", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    if (
      target &&
      target.closest(
        "#keypad, .studio-bar, .screen-bezel, #lcd, .lcd, #dialog, #oc-sheet, #oc-result-bar, #oc-result-backdrop, #oc-settings-btn, #oc-tips, #oc-tips-backdrop"
      )
    ) {
      event.preventDefault();
    }
  });

  // Keep the sheet body from rubber-banding the page when it reaches its ends.
  sheetBody.addEventListener(
    "touchmove",
    function (event) {
      event.stopPropagation();
    },
    { passive: true }
  );
}

export function initSettingsSheet(): void {
  backdrop = el("div", "oc-sheet-backdrop");
  backdrop.id = "oc-backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-hidden", "true");

  sheet = el("section", "oc-sheet");
  sheet.id = "oc-sheet";
  sheet.hidden = true;
  sheet.tabIndex = -1;
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "oc-sheet-title");
  sheet.innerHTML =
    '<header class="oc-sheet-head">' +
    '<div class="oc-head-left">' +
    '<button type="button" class="oc-icon-btn oc-back-btn" id="oc-history-back" aria-label="Back to settings" data-oc-action="history-back" data-oc-haptic="tick" hidden>' +
    BACK_SVG +
    "</button>" +
    "<div>" +
    '<h2 id="oc-sheet-title">Settings</h2>' +
    '<p class="oc-sheet-sub" id="oc-sheet-sub">OpenCalc 991-EX</p>' +
    "</div>" +
    "</div>" +
    '<button type="button" class="oc-icon-btn" id="oc-sheet-close" aria-label="Close settings" data-oc-action="close" data-oc-haptic="tick">' +
    CLOSE_SVG +
    "</button>" +
    "</header>" +
    '<div class="oc-sheet-body" id="oc-sheet-body"></div>';

  document.body.append(backdrop, sheet);
  sheetBody = sheet.querySelector("#oc-sheet-body") as HTMLElement;
  uiState.sheet = sheet;
  uiState.sheetBody = sheetBody;

  uiHooks.renderSettings = renderSettings;
  uiHooks.closeSettings = closeSettings;
  uiHooks.leaveHistoryForCalculator = leaveHistoryForCalculator;

  const gearBtn = getGearButton();
  gearBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    // A pointer click synthesised by the long-press gesture must not also open
    // Settings. Keyboard activation (Enter/Space) reports detail === 0 and is
    // never suppressed.
    if (uiState.suppressGearClick && event.detail !== 0) {
      uiState.suppressGearClick = false;
      event.preventDefault();
      return;
    }
    uiState.suppressGearClick = false;
    if (uiState.quickSheetOpen) return;
    openSettings();
  });

  backdrop.addEventListener("click", function () {
    closeSettings();
  });

  // Press feedback for sheet controls (toggles, chips, buttons, slider).
  sheet.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const control = target.closest("[data-oc-haptic]") as HTMLElement | null;
      if (!control || (control as HTMLButtonElement).disabled) return;
      // For the strength slider, preview at the current value immediately.
      resetHapticThrottle();
      haptic(control.dataset.ocHaptic || "tick");
    },
    true
  );

  sheet.addEventListener("click", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    const actionEl = target ? (target.closest("[data-oc-action]") as HTMLElement | null) : null;
    if (!actionEl || (actionEl as HTMLButtonElement).disabled) return;
    // Keyboard-activated clicks (Enter/Space) have detail === 0; pointer presses
    // already played their haptic in pointerdown.
    if (event.detail === 0) {
      resetHapticThrottle();
      haptic(actionEl.dataset.ocHaptic || "tick");
    }
    if (actionEl.dataset.ocAction === "strength") return; // handled by input/change
    handleSheetAction(actionEl);
  });

  sheet.addEventListener("input", function (event) {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.id === "oc-history-search") {
      uiState.historyQuery = target.value || "";
      renderHistoryList();
      return;
    }
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("oc-slider")) return;
    const value = Math.max(1, Math.min(5, parseInt(target.value, 10) || 3));
    if (value === settings.hapticStrength) return;
    settings.hapticStrength = value;
    saveSettings();
    const row = target.closest(".oc-row");
    const valueEl = row ? row.querySelector(".oc-value") : null;
    const label = STRENGTH_LABELS[value] || "Standard";
    if (valueEl) valueEl.textContent = label;
    target.setAttribute("aria-valuenow", String(value));
    target.setAttribute("aria-valuetext", label);
    target.style.setProperty("--fill", ((value - 1) / 4) * 100 + "%");
    previewStrength();
  });

  // Release transient armed timers when the page is going away.
  try {
    window.addEventListener("pagehide", function () {
      clearTimeout(closeTimer);
      clearTimeout(resetTimer);
      clearTimeout(modelPrefsTimer);
      clearTimeout(uiState.historyClearTimer);
    });
  } catch (_) {}
}
