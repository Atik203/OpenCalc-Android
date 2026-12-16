import { SETTINGS_KEY } from "../lib/constants";
import { normalizeSettings, type Settings } from "../lib/settings";

let settingsSavedHook: (() => void) | null = null;

export function setSettingsSavedHook(hook: (() => void) | null): void {
  settingsSavedHook = hook;
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) : null);
  } catch (_) {
    return normalizeSettings(null);
  }
}

export let settings: Settings = loadSettings();

export function setSettings(next: Settings): void {
  settings = next;
}

export function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (_) {
    /* storage unavailable: keep in-memory settings */
  }
  if (settingsSavedHook) settingsSavedHook();
}
