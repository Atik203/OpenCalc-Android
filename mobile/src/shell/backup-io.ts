import {
  BACKUP_FORMAT,
  MAX_BACKUP_BYTES,
  SETTINGS_KEY,
  WORKBENCH_KEY,
} from "../lib/constants";
import {
  backupFilename,
  mergeBackupSettings,
  mergeBackupWorkbench,
  parseBackupText,
  sanitizeWorkbenchForStore,
  utf8ByteLength,
} from "../lib/backup";
import { isPlainObject, normalizeSettings } from "../lib/settings";
import type { Settings } from "../lib/settings";
import { NATIVE, nativeCall } from "./bridge";
import { saveAppState } from "./calculator";
import {
  safeJsonParse,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from "./error-guards";
import { haptic, resetHapticThrottle } from "./haptics";
import { captureActiveModelPrefs } from "./model-prefs";
import { loadSettings, setSettings, settings } from "./store";
import { appInfo } from "./updates";
import { copyToClipboard, showToast } from "../ui/dom";
import { uiHooks, uiState } from "../ui/state";

export function readRawSetting(key: string): string | null {
  return safeStorageGet(key);
}

export function readStoredWorkbench(): Record<string, any> | null {
  try {
    const parsed = safeJsonParse<any>(safeStorageGet(WORKBENCH_KEY));
    return isPlainObject(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

export function createBackupJson(): string {
  try {
    saveAppState();
  } catch (_) {}
  if (settings.rememberModelPrefs) {
    try {
      captureActiveModelPrefs();
    } catch (_) {}
  }
  const payload = {
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    appVersion: appInfo.versionName,
    settings: normalizeSettings(settings),
    workbench: readStoredWorkbench(),
  };
  const json = JSON.stringify(payload);
  if (utf8ByteLength(json) > MAX_BACKUP_BYTES) {
    throw new Error("Backup is larger than 2 MB. Clear some history and try again.");
  }
  return json;
}

// Web-edition fallbacks (no native SAF picker): Blob download + file input.
function webExportBackupFile(filename: string, content: string): Promise<any> {
  return new Promise(function (resolve, reject) {
    try {
      const blob = new Blob([content], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename || backupFilename();
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try {
          a.remove();
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 1500);
      resolve({ ok: true, uri: "download:" + a.download });
    } catch (err) {
      reject(err);
    }
  });
}

function webImportBackupFile(): Promise<any> {
  return new Promise(function (resolve) {
    try {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json,text/plain";
      input.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(input);
      let settled = false;
      let focusTimer = 0;
      const finish = function (value: any) {
        if (settled) return;
        settled = true;
        clearTimeout(focusTimer);
        try {
          window.removeEventListener("focus", onFocus);
        } catch (_) {}
        setTimeout(function () {
          try {
            input.remove();
          } catch (_) {}
        }, 100);
        resolve(value);
      };
      const onFocus = function () {
        clearTimeout(focusTimer);
        focusTimer = setTimeout(function () {
          if (!settled && (!input.files || !input.files.length)) finish({ ok: true, canceled: true });
        }, 700);
      };
      input.addEventListener("change", function () {
        const file = input.files && input.files[0];
        if (!file) {
          finish({ ok: true, canceled: true });
          return;
        }
        if (file.size > MAX_BACKUP_BYTES) {
          finish({ ok: false, error: "File is larger than 2 MB" });
          return;
        }
        const reader = new FileReader();
        reader.onerror = function () {
          finish({ ok: false, error: "Couldn't read backup file" });
        };
        reader.onload = function () {
          finish({ ok: true, content: String(reader.result || ""), name: file.name || "" });
        };
        reader.readAsText(file);
      });
      input.addEventListener("cancel", function () {
        finish({ ok: true, canceled: true });
      });
      try {
        window.addEventListener("focus", onFocus);
      } catch (_) {}
      input.click();
    } catch (_) {
      resolve({ ok: false, error: "Couldn't open file picker" });
    }
  });
}

let backupImportBusy = false;
let backupExportBusy = false;

export function handleBackupExport(): void {
  if (backupExportBusy) return;
  let json: string;
  try {
    json = createBackupJson();
  } catch (err: any) {
    showToast(String((err && err.message) || "Couldn't create backup"));
    return;
  }
  backupExportBusy = true;
  (NATIVE
    ? nativeCall("Backup", "exportJson", { filename: backupFilename(), content: json })
    : webExportBackupFile(backupFilename(), json)
  )
    .then(function (res: any) {
      backupExportBusy = false;
      if (res && res.ok && res.canceled) {
        showToast("Backup canceled");
        return;
      }
      if (res && res.ok) {
        showToast("Backup saved");
        resetHapticThrottle();
        haptic("confirm");
        return;
      }
      showToast("Couldn't save backup — use Copy instead");
    })
    .catch(function () {
      backupExportBusy = false;
      showToast("Couldn't open file picker — use Copy instead");
    });
}

export function handleBackupCopy(): void {
  let json: string;
  try {
    json = createBackupJson();
  } catch (err: any) {
    showToast(String((err && err.message) || "Couldn't create backup"));
    return;
  }
  copyToClipboard(json)
    .then(function () {
      showToast("Backup copied");
      resetHapticThrottle();
      haptic("confirm");
    })
    .catch(function () {
      showToast("Couldn't copy to clipboard");
    });
}

export function handleBackupImport(): void {
  if (backupImportBusy) return;
  backupImportBusy = true;
  (NATIVE ? nativeCall("Backup", "importJson", {}) : webImportBackupFile())
    .then(function (res: any) {
      backupImportBusy = false;
      if (res && res.ok && res.canceled) {
        showToast("Restore canceled");
        return;
      }
      if (!res || !res.ok) {
        showToast((res && res.error) || "Couldn't open backup file");
        return;
      }
      let backup;
      try {
        backup = parseBackupText(res.content);
      } catch (err: any) {
        showToast(String((err && err.message) || "Invalid backup file"));
        return;
      }
      uiState.pendingRestore = { backup: backup, fileName: typeof res.name === "string" ? res.name : "" };
      if (uiState.settingsOpen) uiHooks.renderSettings();
    })
    .catch(function () {
      backupImportBusy = false;
      showToast("Couldn't open file picker");
    });
}

export function applyBackupRestore(mode: string): void {
  const pending = uiState.pendingRestore;
  if (!pending || !pending.backup) return;
  const backup = pending.backup;
  let nextSettings: Settings;
  let nextWorkbench: Record<string, any> | null;
  try {
    if (mode === "replace") {
      nextSettings = normalizeSettings(backup.settings);
      nextWorkbench =
        backup.workbench === null ? null : sanitizeWorkbenchForStore(backup.workbench);
    } else {
      const currentSettings = loadSettings();
      nextSettings = normalizeSettings(mergeBackupSettings(currentSettings, backup.settings));
      const currentWorkbench = readStoredWorkbench();
      nextWorkbench = mergeBackupWorkbench(currentWorkbench, backup.workbench);
    }
  } catch (_) {
    showToast("Couldn't restore this backup");
    return;
  }

  const prevSettingsRaw = readRawSetting(SETTINGS_KEY);
  const prevWorkbenchRaw = readRawSetting(WORKBENCH_KEY);
  let stored = false;
  try {
    const settingsJson = JSON.stringify(nextSettings);
    const workbenchJson = nextWorkbench === null ? null : JSON.stringify(nextWorkbench);
    const settingsOk = safeStorageSet(SETTINGS_KEY, settingsJson);
    let workbenchOk = true;
    if (settingsOk) {
      if (workbenchJson === null) {
        // Removing is best-effort: a storage that rejects writes may still allow removal.
        safeStorageRemove(WORKBENCH_KEY);
      } else {
        workbenchOk = safeStorageSet(WORKBENCH_KEY, workbenchJson);
      }
    }
    stored = settingsOk && workbenchOk;
  } catch (_) {
    stored = false;
  }
  if (!stored) {
    if (prevSettingsRaw === null) safeStorageRemove(SETTINGS_KEY);
    else safeStorageSet(SETTINGS_KEY, prevSettingsRaw);
    if (prevWorkbenchRaw === null) safeStorageRemove(WORKBENCH_KEY);
    else safeStorageSet(WORKBENCH_KEY, prevWorkbenchRaw);
    showToast("Couldn't save backup — storage may be full");
    return;
  }

  setSettings(nextSettings);
  uiState.pendingRestore = null;
  try {
    const active = document.activeElement;
    if (active && typeof (active as HTMLElement).blur === "function") (active as HTMLElement).blur();
  } catch (_) {}
  try {
    uiHooks.closeSettings();
  } catch (_) {}
  try {
    location.reload();
  } catch (_) {}
}
