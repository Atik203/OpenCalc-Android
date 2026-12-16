import { describe, expect, it } from "vitest";
import {
  isBool,
  isIntInRange,
  isPlainObject,
  isUnsafeKey,
  normalizeSettings,
  sanitizeModelPrefEntry,
  sanitizeModelPrefs,
} from "../src/lib/settings";
import { PER_MODEL_FIELDS } from "../src/lib/constants";

describe("normalizeSettings", () => {
  it("returns the full default settings object for null input", () => {
    expect(normalizeSettings(null)).toEqual({
      haptics: true,
      hapticStrength: 3,
      hapticKeyboard: true,
      sound: true,
      quickSwitch: true,
      immersive: false,
      chromeTheme: "midnight",
      keepAwake: false,
      rememberCalc: true,
      rememberHistory: true,
      model: "fx-991ex",
      themes: {},
      rememberModelPrefs: true,
      modelPrefs: {},
      autoUpdateCheck: true,
      lastUpdateCheck: 0,
      skippedVersion: "",
    });
  });

  it("falls back for invalid values and clamps haptic strength", () => {
    const out = normalizeSettings({
      haptics: "no",
      hapticStrength: 99,
      hapticKeyboard: 0,
      sound: null,
      quickSwitch: "yes",
      immersive: 1,
      chromeTheme: "blue",
      keepAwake: "true",
      rememberCalc: 0,
      rememberHistory: "x",
      model: 42,
      themes: ["light"],
      rememberModelPrefs: "n",
      modelPrefs: [],
      autoUpdateCheck: "yes",
      lastUpdateCheck: -5,
      skippedVersion: 123,
    });
    expect(out.haptics).toBe(true);
    expect(out.hapticStrength).toBe(5);
    expect(out.hapticKeyboard).toBe(true);
    expect(out.sound).toBe(true);
    expect(out.quickSwitch).toBe(true);
    expect(out.immersive).toBe(false);
    expect(out.chromeTheme).toBe("midnight");
    expect(out.keepAwake).toBe(false);
    expect(out.rememberCalc).toBe(true);
    expect(out.rememberHistory).toBe(true);
    expect(out.model).toBe("fx-991ex");
    expect(out.themes).toEqual({});
    expect(out.rememberModelPrefs).toBe(true);
    expect(out.modelPrefs).toEqual({});
    expect(out.autoUpdateCheck).toBe(true);
    expect(out.lastUpdateCheck).toBe(0);
    expect(out.skippedVersion).toBe("");
  });

  it("parses, clamps and floors numeric fields and cleans skippedVersion", () => {
    expect(normalizeSettings({ hapticStrength: "0" }).hapticStrength).toBe(1);
    expect(normalizeSettings({ hapticStrength: "4.9" }).hapticStrength).toBe(4);
    expect(normalizeSettings({ hapticStrength: "abc" }).hapticStrength).toBe(3);
    expect(normalizeSettings({ lastUpdateCheck: 1700000000123.9 }).lastUpdateCheck).toBe(
      1700000000123
    );
    expect(normalizeSettings({ skippedVersion: "  v1.9.0  " }).skippedVersion).toBe("1.9.0");
    expect(normalizeSettings({ skippedVersion: "V" + "a".repeat(60) }).skippedVersion).toBe(
      "a".repeat(40)
    );
  });

  it("preserves unknown keys and drops unsafe keys in settings and themes", () => {
    const raw = JSON.parse(
      '{"__proto__":{"x":1},"constructor":"bad","prototype":"bad","futureThing":7,"haptics":false,"themes":{"__proto__":"bad","constructor":"bad","fx-991ex":"light","ok":1}}'
    );
    const out = normalizeSettings(raw) as Record<string, unknown>;
    expect(out.futureThing).toBe(7);
    expect(out.haptics).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(out, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(out, "constructor")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(out, "prototype")).toBe(false);
    expect(out.themes).toEqual({ "fx-991ex": "light", ok: 1 });
    expect(Object.prototype.hasOwnProperty.call(out.themes as object, "__proto__")).toBe(false);
  });

  it("keeps valid themes, chromeTheme and modelPrefs", () => {
    const out = normalizeSettings({
      chromeTheme: "light",
      model: "fx-991cw",
      themes: { "fx-991cw": "black-white" },
      modelPrefs: { "fx-991cw": { angle: "RAD", bogus: 1 } },
    });
    expect(out.chromeTheme).toBe("light");
    expect(out.model).toBe("fx-991cw");
    expect(out.themes).toEqual({ "fx-991cw": "black-white" });
    expect(out.modelPrefs).toEqual({ "fx-991cw": { bogus: 1, angle: "RAD" } });
  });
});

describe("settings guards", () => {
  it("checks plain objects, unsafe keys, booleans and integer ranges", () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject(null)).toBe(false);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject("x")).toBe(false);
    expect(isUnsafeKey("__proto__")).toBe(true);
    expect(isUnsafeKey("constructor")).toBe(true);
    expect(isUnsafeKey("prototype")).toBe(true);
    expect(isUnsafeKey("toString")).toBe(false);
    expect(isBool(true)).toBe(true);
    expect(isBool(false)).toBe(true);
    expect(isBool(0)).toBe(false);
    expect(isBool("true")).toBe(false);
    expect(isIntInRange(0, 0, 6)).toBe(true);
    expect(isIntInRange(6, 0, 6)).toBe(true);
    expect(isIntInRange(3.5, 0, 6)).toBe(false);
    expect(isIntInRange(-1, 0, 6)).toBe(false);
    expect(isIntInRange(7, 0, 6)).toBe(false);
    expect(isIntInRange(NaN, 0, 6)).toBe(false);
    expect(isIntInRange(Infinity, 0, 6)).toBe(false);
    expect(isIntInRange("3", 0, 6)).toBe(false);
  });
});

describe("model preference sanitizers", () => {
  it("keeps unknown keys, validates known fields and strips unsafe keys", () => {
    const entry = JSON.parse(
      '{"custom":"x","__proto__":"bad","angle":"RAD","contrast":99,"smallFont":true,"format":"Sci","digits":9,"norm":2,"output":"Line / decimal","polar":true,"engineering":false,"groupDigits":true,"decimalComma":true}'
    );
    const clean = sanitizeModelPrefEntry(entry) as Record<string, unknown>;
    expect(clean).toEqual({
      custom: "x",
      angle: "RAD",
      smallFont: true,
      format: "Sci",
      digits: 9,
      norm: 2,
      output: "Line / decimal",
      polar: true,
      engineering: false,
      groupDigits: true,
      decimalComma: true,
    });
    expect(Object.prototype.hasOwnProperty.call(clean, "__proto__")).toBe(false);
    expect(sanitizeModelPrefEntry(null)).toBeNull();
    expect(sanitizeModelPrefEntry([])).toBeNull();
    expect(sanitizeModelPrefEntry("x")).toBeNull();
  });

  it("drops invalid model fields but keeps valid ones", () => {
    const clean = sanitizeModelPrefEntry({
      angle: "GON",
      contrast: -1,
      smallFont: "true",
      format: "Std",
      digits: 10,
      norm: 3,
      output: "Bad",
      polar: 1,
      engineering: "false",
      groupDigits: 0,
      decimalComma: null,
    });
    expect(clean).toEqual({});
  });

  it("sanitizes the modelPrefs map and drops empty or unsafe entries", () => {
    const longId = "a".repeat(65);
    const raw = JSON.parse(
      '{"":{"angle":"DEG"},"__proto__":{"angle":"RAD"},"constructor":{"angle":"RAD"},"' +
        longId +
        '":{"smallFont":true},"fx-991ex":{"angle":"RAD","bogus":1,"contrast":9},"fx-991cw":{},"fx-82ms":{"angle":"GON"}}'
    );
    expect(sanitizeModelPrefs(raw)).toEqual({ "fx-991ex": { bogus: 1, angle: "RAD" } });
    expect(sanitizeModelPrefs(null)).toEqual({});
    expect(sanitizeModelPrefs([])).toEqual({});
  });

  it("exposes all 11 per-model fields", () => {
    expect(PER_MODEL_FIELDS).toEqual([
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
    ]);
  });
});
