import { SETTINGS_KEY, WORKBENCH_KEY } from "../lib/constants";
import { settings, saveSettings } from "./store";
import type { CalculatorModelSpec, CalculatorState } from "../types";

export function getModels(): CalculatorModelSpec[] {
  try {
    return typeof CALCULATOR_MODELS !== "undefined" && Array.isArray(CALCULATOR_MODELS)
      ? CALCULATOR_MODELS
      : [];
  } catch (_) {
    return [];
  }
}

export function getState(): CalculatorState | null {
  try {
    return typeof state !== "undefined" && state ? state : null;
  } catch (_) {
    return null;
  }
}

export function switchModelSafe(id: string): boolean {
  try {
    if (typeof switchModel === "function") {
      switchModel(id);
      return true;
    }
  } catch (_) {}
  return false;
}

export function setThemeSafe(id: string): boolean {
  try {
    if (typeof setTheme === "function") {
      setTheme(id);
      return true;
    }
  } catch (_) {}
  return false;
}

export function saveAppState(): void {
  try {
    if (typeof save === "function") save();
  } catch (_) {}
}

export function getHistoryCount(): number {
  const st = getState();
  if (st && Array.isArray(st.history)) return st.history.length;
  try {
    const raw = localStorage.getItem(WORKBENCH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.history)) return parsed.history.length;
    }
  } catch (_) {}
  return 0;
}

export function clearHistory(): void {
  const st = getState();
  if (st && Array.isArray(st.history) && st.history.length) {
    st.history = [];
    saveAppState();
  }
  try {
    const raw = localStorage.getItem(WORKBENCH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.history) && parsed.history.length) {
        parsed.history = [];
        localStorage.setItem(WORKBENCH_KEY, JSON.stringify(parsed));
      }
    }
  } catch (_) {}
}

export function storageBytes(): number {
  let total = 0;
  try {
    [WORKBENCH_KEY, SETTINGS_KEY].forEach(function (key) {
      const value = localStorage.getItem(key);
      if (value) total += value.length * 2; // localStorage stores UTF-16 code units
    });
  } catch (_) {}
  return total;
}

export function performModelSelection(id: string): boolean {
  const st = getState();
  if (!st || st.model === id) return false;
  if (!switchModelSafe(id)) return false;

  // Restore the edition previously used with this model (if still available).
  const models = getModels();
  const spec = models.find(function (m) {
    return m.id === id;
  });
  const savedTheme = settings.themes[id];
  if (
    spec &&
    savedTheme &&
    savedTheme !== "black-white" &&
    (spec.colors as any[]).some(function (c) {
      return c.id === savedTheme;
    })
  ) {
    setThemeSafe(savedTheme);
  }
  const cur = getState();
  settings.model = id;
  if (cur && cur.theme) settings.themes[id] = cur.theme;
  saveSettings();
  return true;
}
