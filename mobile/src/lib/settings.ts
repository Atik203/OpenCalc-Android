import {
  CHROME_THEMES,
  LEGACY_PERFORMANCE_MODE_MAP,
  PERFORMANCE_MODES,
  PER_MODEL_FIELDS,
  PER_MODEL_VALIDATORS,
  UI_TEXT_SIZES,
  type ChromeTheme,
  type PerModelField,
  type PerformanceMode,
  type UiTextSize,
} from "./constants";
import { isBool, isIntInRange, isPlainObject, isUnsafeKey } from "./guards";

export { isBool, isIntInRange, isPlainObject, isUnsafeKey };

export type ModelPrefEntry = Record<string, any>;
export type ModelPrefs = Record<string, ModelPrefEntry>;

export interface Settings {
  haptics: boolean;
  hapticStrength: number;
  hapticKeyboard: boolean;
  sound: boolean;
  quickSwitch: boolean;
  immersive: boolean;
  chromeTheme: ChromeTheme;
  keepAwake: boolean;
  rememberCalc: boolean;
  rememberHistory: boolean;
  model: string;
  themes: Record<string, any>;
  rememberModelPrefs: boolean;
  modelPrefs: ModelPrefs;
  autoUpdateCheck: boolean;
  lastUpdateCheck: number;
  skippedVersion: string;
  // v2.1.0 polish
  tipsSeen: boolean;
  uiTextSize: UiTextSize;
  // v2.4.0 device-tier performance scaling
  performanceMode: PerformanceMode;
  [key: string]: any;
}

export function sanitizeModelPrefEntry(entry: unknown): ModelPrefEntry | null {
  if (!isPlainObject(entry)) return null;
  const clean: ModelPrefEntry = {};
  Object.keys(entry).forEach(function (key) {
    if (isUnsafeKey(key)) return;
    if (PER_MODEL_FIELDS.indexOf(key as PerModelField) === -1) clean[key] = entry[key];
  });
  PER_MODEL_FIELDS.forEach(function (field) {
    if (
      Object.prototype.hasOwnProperty.call(entry, field) &&
      PER_MODEL_VALIDATORS[field](entry[field])
    ) {
      clean[field] = entry[field];
    }
  });
  return clean;
}

export function sanitizeModelPrefs(raw: unknown): ModelPrefs {
  const out: ModelPrefs = {};
  if (!isPlainObject(raw)) return out;
  Object.keys(raw).forEach(function (modelId) {
    if (!modelId || modelId.length > 64 || isUnsafeKey(modelId)) return;
    const entry = sanitizeModelPrefEntry(raw[modelId]);
    if (entry && Object.keys(entry).length) out[modelId] = entry;
  });
  return out;
}

export function normalizeSettings(raw: unknown): Settings {
  const src: Record<string, any> =
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, any>) : {};
  const bool = function (value: unknown, fallback: boolean): boolean {
    return typeof value === "boolean" ? value : fallback;
  };
  const num = parseInt(src.hapticStrength as string, 10);
  const themes: Record<string, any> = {};
  if (isPlainObject(src.themes)) {
    Object.keys(src.themes).forEach(function (key) {
      if (!isUnsafeKey(key)) themes[key] = src.themes[key];
    });
  }
  const lastCheck =
    typeof src.lastUpdateCheck === "number" && isFinite(src.lastUpdateCheck) && src.lastUpdateCheck > 0
      ? Math.floor(src.lastUpdateCheck)
      : 0;
  const skipped =
    typeof src.skippedVersion === "string" ? src.skippedVersion.trim().replace(/^v/i, "").slice(0, 40) : "";
  // Preserve unknown/future keys so settings survive app upgrades, downgrades and
  // backup round-trips. Known keys are normalized below and take precedence.
  const out: Record<string, any> = {};
  Object.keys(src).forEach(function (key) {
    if (isUnsafeKey(key)) return;
    out[key] = src[key];
  });
  out.haptics = bool(src.haptics, true);
  out.hapticStrength = isFinite(num) ? Math.max(1, Math.min(5, num)) : 3;
  out.hapticKeyboard = bool(src.hapticKeyboard, true);
  out.sound = bool(src.sound, true);
  out.quickSwitch = bool(src.quickSwitch, true);
  out.immersive = bool(src.immersive, false);
  out.chromeTheme = CHROME_THEMES.indexOf(src.chromeTheme) !== -1 ? src.chromeTheme : "midnight";
  out.keepAwake = bool(src.keepAwake, false);
  out.rememberCalc = bool(src.rememberCalc, true);
  out.rememberHistory = bool(src.rememberHistory, true);
  out.model = typeof src.model === "string" ? src.model : "fx-991ex";
  out.themes = themes;
  out.rememberModelPrefs = bool(src.rememberModelPrefs, true);
  out.modelPrefs = sanitizeModelPrefs(src.modelPrefs);
  // v1.8.0 update experience
  out.autoUpdateCheck = bool(src.autoUpdateCheck, true);
  out.lastUpdateCheck = lastCheck;
  out.skippedVersion = skipped;
  // v2.1.0 polish: one-time tips + larger shell UI text
  out.tipsSeen = bool(src.tipsSeen, false);
  out.uiTextSize =
    UI_TEXT_SIZES.indexOf(src.uiTextSize as UiTextSize) !== -1
      ? (src.uiTextSize as UiTextSize)
      : "normal";
  const rawPerf = typeof src.performanceMode === "string" ? src.performanceMode : "";
  const legacyPerf = Object.prototype.hasOwnProperty.call(LEGACY_PERFORMANCE_MODE_MAP, rawPerf)
    ? LEGACY_PERFORMANCE_MODE_MAP[rawPerf]
    : undefined;
  out.performanceMode =
    PERFORMANCE_MODES.indexOf(rawPerf as PerformanceMode) !== -1
      ? (rawPerf as PerformanceMode)
      : legacyPerf || "auto";
  return out as Settings;
}
