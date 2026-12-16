import { readStoredWorkbench } from "./shell/backup-io";
import { nativeCall } from "./shell/bridge";
import {
  clearHistory,
  getModels,
  getState,
  saveAppState,
  setThemeSafe,
  switchModelSafe,
} from "./shell/calculator";
import { installHaptics } from "./shell/haptics";
import {
  initPerModelMemoryAtBoot,
  installPerModelApi,
  installPerModelHooks,
  perModelRuntime,
} from "./shell/model-prefs";
import { installMotion } from "./shell/motion";
import { installNavigation } from "./shell/navigation";
import { saveSettings, setSettingsSavedHook, settings } from "./shell/store";
import {
  applyChromeTheme,
  applyImmersive,
  applyKeepAwake,
  applyUiTextSize,
  installWidgetThemeSync,
  maybeSyncWidgetTheme,
  requestWebWakeLock,
  syncWidgetTheme,
} from "./shell/theme";
import {
  appInfo,
  installUpdateProgressListener,
  maybeAutoCheckUpdates,
  syncUpdateIndicators,
} from "./shell/updates";
import { initA11y } from "./ui/a11y";
import { initChrome, mountBrandGear } from "./ui/chrome";
import { initQuickSheet } from "./ui/quick-sheet";
import { initResultBar } from "./ui/result-bar";
import {
  initSettingsSheet,
  installSheetModalKeyboard,
  installTouchPolish,
} from "./ui/settings-sheet";
import { uiHooks, uiState } from "./ui/state";
import { initTips, scheduleTipsAfterBoot } from "./ui/tips";

function boot(): void {
  // Real installed version/build straight from Android's PackageManager.
  nativeCall("AppUpdater", "getAppVersion", {})
    .then(function (info: any) {
      if (info && info.versionName) {
        appInfo.versionName = String(info.versionName);
        appInfo.versionCode = info.versionCode || 0;
        if (uiState.settingsOpen) uiHooks.renderSettings();
      }
    })
    .catch(function () {})
    .then(function () {
      syncUpdateIndicators();
      // Background check only after the installed version is known (silent, offline-safe).
      maybeAutoCheckUpdates();
    });

  // Suppress per-model snapshots while restoring the model/edition so workbench
  // settings from the previous session aren't attributed to the wrong model.
  perModelRuntime.busy = true;
  try {
    if (settings.rememberCalc) {
      const st = getState();
      if (st) {
        const models = getModels();
        const wantedModel =
          models.length &&
          models.some(function (m) {
            return m.id === settings.model;
          })
            ? settings.model
            : st.model;
        if (wantedModel && wantedModel !== st.model) {
          // switchModel() resets the working session (history, mode, ans, ...) as if
          // the user had switched calculators. When boot restores the remembered
          // model, instead keep the workbench data that was just loaded for it.
          const rawWorkbench = readStoredWorkbench();
          const workbenchModel =
            rawWorkbench && typeof rawWorkbench.model === "string" ? rawWorkbench.model : null;
          const keepWorkbench = !workbenchModel || workbenchModel === wantedModel;
          const preserved = keepWorkbench
            ? {
                history: Array.isArray(st.history) ? st.history : [],
                ans: st.ans,
                mode: st.mode,
                base: st.base,
                books: st.books,
                vars: st.vars,
                userFuncs: st.userFuncs,
              }
            : null;
          perModelRuntime.switchModelWrapping++;
          try {
            switchModelSafe(wantedModel);
          } finally {
            perModelRuntime.switchModelWrapping--;
          }
          if (preserved) {
            const switched = getState();
            if (switched) {
              switched.history = preserved.history;
              switched.ans = preserved.ans;
              switched.mode = preserved.mode;
              switched.base = preserved.base;
              switched.books = preserved.books;
              switched.vars = preserved.vars;
              switched.userFuncs = preserved.userFuncs;
              try {
                if (typeof indicators === "function") indicators();
              } catch (_) {}
              saveAppState();
            }
          }
        }

        const cur = getState();
        if (cur) {
          const spec = models.find(function (m) {
            return m.id === cur.model;
          });
          const wantedTheme = settings.themes[cur.model];
          if (
            spec &&
            wantedTheme &&
            wantedTheme !== cur.theme &&
            (spec.colors as any[]).some(function (c) {
              return c.id === wantedTheme;
            })
          ) {
            setThemeSafe(wantedTheme);
          }
          const after = getState();
          settings.model = after ? after.model : cur.model;
          if (after && after.theme) settings.themes[after.model] = after.theme;
          saveSettings();
        }
      }
    }
  } finally {
    perModelRuntime.busy = false;
  }

  initPerModelMemoryAtBoot();

  if (!settings.rememberHistory) clearHistory();

  applyImmersive();
  applyKeepAwake();

  // Push the saved chrome theme to the home-screen widget (defaults to midnight).
  syncWidgetTheme();

  // Keep settings in sync if the model/edition changes from anywhere else.
  try {
    const observer = new MutationObserver(function () {
      // Safety net: if anything rewrote #brand-text, put the gear back as the "O".
      mountBrandGear();
      syncUpdateIndicators();
      if (!settings.rememberCalc) return;
      const st = getState();
      if (!st) return;
      if (settings.model !== st.model || settings.themes[st.model] !== st.theme) {
        settings.model = st.model;
        settings.themes[st.model] = st.theme;
        saveSettings();
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-model", "data-theme"] });
  } catch (_) {}

  // One-time tips card ~1.3 s after boot (skips this session if another modal is open).
  scheduleTipsAfterBoot();
}

// --- Shell initialization (preserves the original top-level boot order) ---

applyChromeTheme();
applyUiTextSize();
installWidgetThemeSync();
setSettingsSavedHook(maybeSyncWidgetTheme);

initA11y();
installHaptics();
installMotion();
initChrome();
initSettingsSheet();
installUpdateProgressListener();
initResultBar();
initQuickSheet();
initTips();
installNavigation();
installSheetModalKeyboard();
installTouchPolish();

installPerModelHooks();
installPerModelApi();

document.addEventListener("visibilitychange", function () {
  if (document.hidden && !settings.rememberHistory) clearHistory();
  else if (!document.hidden) requestWebWakeLock();
});

boot();
