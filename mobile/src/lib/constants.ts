import { isBool, isIntInRange } from "./guards";

export const SETTINGS_KEY = "opencalc-native-v1";
export const WORKBENCH_KEY = "opencalc-workbench-v1";

export const STRENGTH_LABELS = ["", "Light", "Gentle", "Standard", "Strong", "Max"];

// App chrome themes (v1.4.0). Only the page/sheet chrome changes; the
// calculator hardware colours (per model + edition) are never touched here.
export type ChromeTheme = "midnight" | "oled" | "light";
export const CHROME_THEMES: ChromeTheme[] = ["midnight", "oled", "light"];

// Larger shell UI text (v2.1.0). Scales settings/history/sheets/toasts only;
// the calculator hardware (keys, LCD, legends) is never touched.
export type UiTextSize = "normal" | "large";
export const UI_TEXT_SIZES: UiTextSize[] = ["normal", "large"];

// Performance mode (v2.4.0; Balanced/High naming in v2.6.0). Auto resolves to
// Lite, Balanced or High from the phone's RAM/CPU/GPU/WebView specs; the other
// three are manual overrides. Global and Chinese ROMs use the same capability-
// based detection (no brand/region allowlists). Legacy v2.4.x/2.5.0 values
// ("full" -> "high", "mid" -> "balanced") are migrated in normalizeSettings().
export type PerformanceMode = "auto" | "lite" | "balanced" | "high";
export const PERFORMANCE_MODES: PerformanceMode[] = ["auto", "lite", "balanced", "high"];
export const PERFORMANCE_MODE_OPTIONS: Array<{ id: PerformanceMode; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "lite", label: "Lite" },
  { id: "balanced", label: "Balanced" },
  { id: "high", label: "High" },
];
export const LEGACY_PERFORMANCE_MODE_MAP: Record<string, PerformanceMode> = {
  full: "high",
  mid: "balanced",
  standard: "high",
};
export interface ChromeThemeOption {
  id: ChromeTheme;
  label: string;
}
export const CHROME_THEME_OPTIONS: ChromeThemeOption[] = [
  { id: "midnight", label: "Midnight" },
  { id: "oled", label: "OLED Black" },
  { id: "light", label: "Light" },
];
export const CHROME_THEME_META_COLOR: Record<ChromeTheme, string> = {
  midnight: "#0c1018",
  oled: "#000000",
  light: "#eef1f7",
};

// Per-model memory (v1.6.0): the calculator settings remembered for each model.
export type PerModelField =
  | "angle"
  | "contrast"
  | "smallFont"
  | "format"
  | "digits"
  | "norm"
  | "output"
  | "polar"
  | "engineering"
  | "groupDigits"
  | "decimalComma";

export const PER_MODEL_FIELDS: PerModelField[] = [
  "angle",
  "contrast",
  "smallFont",
  "format",
  "digits",
  "norm",
  "output",
  "polar",
  "engineering",
  "groupDigits",
  "decimalComma",
];
export const MODEL_PREF_DEFAULTS: Record<PerModelField, any> = {
  angle: "DEG",
  contrast: 3,
  smallFont: false,
  format: "Norm",
  digits: 3,
  norm: 1,
  output: "Math / exact",
  polar: false,
  engineering: false,
  groupDigits: false,
  decimalComma: false,
};
export const OUTPUT_VALUES = [
  "Math / exact",
  "Math / decimal",
  "Line / exact",
  "Line / decimal",
];

export type FieldValidator = (value: unknown) => boolean;

export const PER_MODEL_VALIDATORS: Record<PerModelField, FieldValidator> = {
  angle: function (v) {
    return v === "DEG" || v === "RAD" || v === "GRA";
  },
  contrast: function (v) {
    return isIntInRange(v, 0, 6);
  },
  smallFont: isBool,
  format: function (v) {
    return v === "Norm" || v === "Fix" || v === "Sci";
  },
  digits: function (v) {
    return isIntInRange(v, 0, 9);
  },
  norm: function (v) {
    return v === 1 || v === 2;
  },
  output: function (v) {
    return OUTPUT_VALUES.indexOf(v as string) !== -1;
  },
  polar: isBool,
  engineering: isBool,
  groupDigits: isBool,
  decimalComma: isBool,
};

export const WORKBENCH_SETTING_VALIDATORS: Record<string, FieldValidator> = Object.assign(
  {},
  PER_MODEL_VALIDATORS,
  {
    mixed: isBool,
    equationComplex: isBool,
    tableFunctions: function (v: unknown) {
      return v === 1 || v === 2;
    },
    sheetAuto: isBool,
    sheetFormula: isBool,
    qrVersion: function (v: unknown) {
      return v === 3 || v === 11;
    },
    autoPowerOff: function (v: unknown) {
      return v === 10 || v === 60;
    },
  }
);

export const BACKUP_FORMAT = "opencalc-backup-v1";
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
