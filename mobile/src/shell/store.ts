import { SETTINGS_KEY } from "../lib/constants";
import { normalizeSettings, type Settings } from "../lib/settings";
import { safeJsonParse, safeStorageGet, safeStorageWriteJson } from "./error-guards";

let settingsSavedHook: (() => void) | null = null;

export function setSettingsSavedHook(hook: (() => void) | null): void {
  settingsSavedHook = hook;
}

export function loadSettings(): Settings {
  try {
    const raw = safeStorageGet(SETTINGS_KEY);
    return normalizeSettings(safeJsonParse(raw));
  } catch (_) {
    return normalizeSettings(null);
  }
}

export let settings: Settings = loadSettings();

export function setSettings(next: Settings): void {
  settings = next;
}

export function saveSettings(): void {
  // Guarded write: a full or restricted WebView storage keeps settings in memory
  // instead of crashing the Settings sheet.
  safeStorageWriteJson(SETTINGS_KEY, settings);
  if (settingsSavedHook) {
    try {
      settingsSavedHook();
    } catch (_) {}
  }
}
