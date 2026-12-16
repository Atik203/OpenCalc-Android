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
import { installGlobalErrorGuards, safeRun, scheduleIdle } from "./shell/error-guards";
import { installHaptics } from "./shell/haptics";
import {
  initPerModelMemoryAtBoot,
  installPerModelApi,
  installPerModelHooks,
  perModelRuntime,
} from "./shell/model-prefs";
import { installMotion } from "./shell/motion";
import { initPerformance, refreshDeviceProfile } from "./shell/performance";
import { installNavigation } from "./shell/navigation";
import { installShortcuts } from "./shell/shortcuts";
import { saveSettings, setSettingsSavedHook, settings } from "./shell/store";
import {
  applyChromeTheme,
  applyImmersive,
  applyKeepAwake,
  applyUiTextSize,
  installWidgetThemeSync,
  maybeSyncWidgetTheme,
  releaseWebWakeLock,
  requestWebWakeLock,
  syncWidgetTheme,
} from "./shell/theme";
import {
  applyNativeAppInfo,
  installUpdateProgressListener,
  markAppInfoLoaded,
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

// Keep the model/theme settings in sync if they change from anywhere else.
// Deferred until after first paint so it never competes with boot.
function installSettingsObserver(): void {
  try {
    const observer = new MutationObserver(function () {
      // Safety net: if anything rewrote #brand-text, put the gear back as the "O".
      try {
        mountBrandGear();
      } catch (_) {}
      try {
        syncUpdateIndicators();
      } catch (_) {}
      if (!settings.rememberCalc) return;
      try {
        const st = getState();
        if (!st) return;
        if (settings.model !== st.model || settings.themes[st.model] !== st.theme) {
          settings.model = st.model;
          settings.themes[st.model] = st.theme;
          saveSettings();
        }
      } catch (_) {}
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-model", "data-theme"] });
  } catch (_) {}
}

function boot(): void {
  // Real installed version/build straight from Android's PackageManager.
  safeRun("boot:app-version", function () {
    let versionRequest: Promise<any>;
    try {
      versionRequest = nativeCall("AppUpdater", "getAppVersion", {});
    } catch (_) {
      versionRequest = Promise.resolve(null);
    }
    versionRequest
      .then(function (info: any) {
        if (info && typeof info === "object") {
          applyNativeAppInfo(info);
          if (uiState.settingsOpen) uiHooks.renderSettings();
        }
      })
      .catch(function () {})
      .then(function () {
        markAppInfoLoaded();
        safeRun("boot:update-indicators", syncUpdateIndicators);
        // Background check only after the installed version is known (silent, offline-safe).
        safeRun("boot:auto-update-check", maybeAutoCheckUpdates);
      });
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
  } catch (_) {
    // Keep booting with the calculator defaults if restoring fails.
  } finally {
    perModelRuntime.busy = false;
  }

  // Per-model preference seeding can run after the first paint.
  scheduleIdle("boot:per-model-seeding", initPerModelMemoryAtBoot);

  if (!settings.rememberHistory) {
    safeRun("boot:clear-history", clearHistory);
  }

  safeRun("boot:immersive", applyImmersive);
  safeRun("boot:keep-awake", applyKeepAwake);

  // Push the saved chrome theme to the home-screen widget (defaults to midnight)
  // after first paint; widget sync is optional and must not delay launch.
  scheduleIdle("boot:widget-theme", function () {
    syncWidgetTheme();
  });

  // Post-paint: keep settings synced on external model/theme changes.
  scheduleIdle("boot:settings-observer", installSettingsObserver);

  // One-time tips card ~1.3 s after boot (skips this session if another modal is open).
  scheduleTipsAfterBoot();
}

// --- Shell initialization (preserves the original top-level boot order) ---

installGlobalErrorGuards();

safeRun("init:performance", function () {
  initPerformance(function () {
    try {
      if (uiState.settingsOpen) uiHooks.renderSettings();
    } catch (_) {}
  });
});
safeRun("init:theme", applyChromeTheme);
safeRun("init:text-size", applyUiTextSize);
safeRun("init:widget-sync", installWidgetThemeSync);
safeRun("init:settings-hook", function () {
  setSettingsSavedHook(maybeSyncWidgetTheme);
});

safeRun("init:a11y", initA11y);
safeRun("init:haptics", installHaptics);
safeRun("init:motion", installMotion);
safeRun("init:chrome", initChrome);
safeRun("init:settings-sheet", initSettingsSheet);
safeRun("init:update-listener", installUpdateProgressListener);
safeRun("init:result-bar", initResultBar);
safeRun("init:quick-sheet", initQuickSheet);
safeRun("init:tips", initTips);
safeRun("init:navigation", installNavigation);
safeRun("init:sheet-keyboard", installSheetModalKeyboard);
safeRun("init:touch-polish", installTouchPolish);

safeRun("init:per-model-hooks", installPerModelHooks);
safeRun("init:per-model-api", installPerModelApi);

safeRun("init:visibility", function () {
  document.addEventListener("visibilitychange", function () {
    safeRun("visibility:change", function () {
      if (document.hidden) {
        if (!settings.rememberHistory) clearHistory();
        releaseWebWakeLock();
      } else {
        requestWebWakeLock();
        // Re-read system touch-feedback / performance profile after returning
        // from Android Settings (e.g. after enabling Vibrate on tap).
        refreshDeviceProfile(function () {
          try {
            if (uiState.settingsOpen) uiHooks.renderSettings();
          } catch (_) {}
        });
      }
    });
  });
  window.addEventListener("pagehide", function () {
    safeRun("pagehide:cleanup", function () {
      releaseWebWakeLock();
    });
  });
});

safeRun("boot", boot);
safeRun("init:shortcuts", installShortcuts);
