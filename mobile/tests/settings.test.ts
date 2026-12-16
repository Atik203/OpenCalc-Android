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
import { mergeBackupSettings } from "../src/lib/backup";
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
      tipsSeen: false,
      uiTextSize: "normal",
      performanceMode: "auto",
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
      tipsSeen: "yes",
      uiTextSize: "huge",
      performanceMode: "turbo",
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
    expect(out.tipsSeen).toBe(false);
    expect(out.uiTextSize).toBe("normal");
    expect(out.performanceMode).toBe("auto");
  });

  it("normalizes performanceMode strictly, migrates legacy names and keeps it through backups", () => {
    expect(normalizeSettings({ performanceMode: "lite" }).performanceMode).toBe("lite");
    expect(normalizeSettings({ performanceMode: "balanced" }).performanceMode).toBe("balanced");
    expect(normalizeSettings({ performanceMode: "high" }).performanceMode).toBe("high");
    expect(normalizeSettings({ performanceMode: "auto" }).performanceMode).toBe("auto");
    // v2.4.x/2.5.0 legacy values migrate cleanly.
    expect(normalizeSettings({ performanceMode: "full" }).performanceMode).toBe("high");
    expect(normalizeSettings({ performanceMode: "mid" }).performanceMode).toBe("balanced");
    expect(normalizeSettings({ performanceMode: "standard" }).performanceMode).toBe("high");
    for (const bad of ["LITE", "High", "Balanced", "turbo", "", 1, true, null, {}, []]) {
      expect(normalizeSettings({ performanceMode: bad }).performanceMode).toBe("auto");
    }
    const current = normalizeSettings({ performanceMode: "lite" });
    // Old backups without performanceMode keep the current setting when merging.
    const merged = normalizeSettings(mergeBackupSettings(current, { haptics: false }));
    expect(merged.performanceMode).toBe("lite");
    const incoming = normalizeSettings(
      mergeBackupSettings(current, { performanceMode: "full" })
    );
    expect(incoming.performanceMode).toBe("high");
    const balanced = normalizeSettings(
      mergeBackupSettings(current, { performanceMode: "balanced" })
    );
    expect(balanced.performanceMode).toBe("balanced");
  });

  it("normalizes tipsSeen and uiTextSize strictly", () => {
    const seen = normalizeSettings({ tipsSeen: true, uiTextSize: "large" });
    expect(seen.tipsSeen).toBe(true);
    expect(seen.uiTextSize).toBe("large");

    const explicitNormal = normalizeSettings({ tipsSeen: false, uiTextSize: "normal" });
    expect(explicitNormal.tipsSeen).toBe(false);
    expect(explicitNormal.uiTextSize).toBe("normal");

    // Non-boolean / unknown scale values fall back to defaults, never throw.
    for (const bad of [0, 1, "true", null, undefined, {}, []]) {
      expect(normalizeSettings({ tipsSeen: bad }).tipsSeen).toBe(false);
    }
    for (const bad of ["LARGE", "Large", "xl", "", 1, true, null, {}, []]) {
      expect(normalizeSettings({ uiTextSize: bad }).uiTextSize).toBe("normal");
    }
  });

  it("keeps tipsSeen/uiTextSize through normalization and future upgrades", () => {
    const out = normalizeSettings({
      tipsSeen: true,
      uiTextSize: "large",
      futureThing: "keep-me",
    }) as Record<string, unknown>;
    expect(out.tipsSeen).toBe(true);
    expect(out.uiTextSize).toBe("large");
    expect(out.futureThing).toBe("keep-me");
  });

  it("merges new settings from backups and stays compatible with old backups", () => {
    const current = normalizeSettings({ tipsSeen: false, uiTextSize: "normal" });
    // Old backup (pre-2.1.0) has no tipsSeen/uiTextSize: merging keeps current values.
    const fromOld = normalizeSettings(mergeBackupSettings(current, { haptics: false }));
    expect(fromOld.haptics).toBe(false);
    expect(fromOld.tipsSeen).toBe(false);
    expect(fromOld.uiTextSize).toBe("normal");

    const currentSeen = normalizeSettings({ tipsSeen: true, uiTextSize: "large" });
    const stillMine = normalizeSettings(mergeBackupSettings(currentSeen, { sound: false }));
    expect(stillMine.tipsSeen).toBe(true);
    expect(stillMine.uiTextSize).toBe("large");

    // New backup values win in a merge.
    const fromNew = normalizeSettings(
      mergeBackupSettings(current, { tipsSeen: true, uiTextSize: "large" })
    );
    expect(fromNew.tipsSeen).toBe(true);
    expect(fromNew.uiTextSize).toBe("large");

    // Invalid backup values normalize safely instead of crashing.
    const fromBad = normalizeSettings(
      mergeBackupSettings(current, { tipsSeen: "yes", uiTextSize: "giant" })
    );
    expect(fromBad.tipsSeen).toBe(false);
    expect(fromBad.uiTextSize).toBe("normal");

    // Replace with an old backup yields defaults for the new fields.
    const replaced = normalizeSettings({ haptics: false });
    expect(replaced.tipsSeen).toBe(false);
    expect(replaced.uiTextSize).toBe("normal");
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
