import { afterEach, describe, expect, it, vi } from "vitest";
import {
  backupFilename,
  backupSummary,
  formatBackupDate,
  mergeBackupSettings,
  mergeBackupWorkbench,
  mergeHistoryLists,
  mergeKeyList,
  parseBackupText,
  safeShallowMerge,
  sanitizeWorkbenchForStore,
  sanitizeWorkbenchSettings,
  stableStringify,
  utf8ByteLength,
  validateBackupShape,
} from "../src/lib/backup";

const minimalBackup = {
  format: "opencalc-backup-v1",
  settings: {},
  workbench: null,
};

describe("utf8ByteLength", () => {
  it("counts UTF-8 bytes", () => {
    expect(utf8ByteLength("")).toBe(0);
    expect(utf8ByteLength("abc")).toBe(3);
    expect(utf8ByteLength("é")).toBe(2);
    expect(utf8ByteLength("😀")).toBe(4);
    expect(utf8ByteLength(null)).toBe(0);
  });
});

describe("sanitizeWorkbenchSettings", () => {
  it("validates known fields, keeps unknown keys and drops unsafe keys", () => {
    const raw = JSON.parse(
      '{"__proto__":{"bad":1},"angle":"RAD","contrast":7,"smallFont":true,"format":"Sci","digits":9,"norm":2,"output":"Math / decimal","polar":true,"engineering":true,"groupDigits":true,"decimalComma":false,"mixed":true,"equationComplex":false,"tableFunctions":2,"sheetAuto":true,"sheetFormula":false,"qrVersion":11,"autoPowerOff":60,"unknownKey":"keep"}'
    );
    const out = sanitizeWorkbenchSettings(raw) as Record<string, unknown>;
    expect(out).toEqual({
      angle: "RAD",
      smallFont: true,
      format: "Sci",
      digits: 9,
      norm: 2,
      output: "Math / decimal",
      polar: true,
      engineering: true,
      groupDigits: true,
      decimalComma: false,
      mixed: true,
      equationComplex: false,
      tableFunctions: 2,
      sheetAuto: true,
      sheetFormula: false,
      qrVersion: 11,
      autoPowerOff: 60,
      unknownKey: "keep",
    });
    expect(Object.prototype.hasOwnProperty.call(out, "__proto__")).toBe(false);
    expect(sanitizeWorkbenchSettings(null)).toEqual({});
    expect(sanitizeWorkbenchSettings([])).toEqual({});
  });

  it("rejects out-of-range known values", () => {
    expect(
      sanitizeWorkbenchSettings({
        contrast: 7,
        digits: 10,
        tableFunctions: 3,
        qrVersion: 4,
        autoPowerOff: 30,
        mixed: "yes",
      })
    ).toEqual({});
  });
});

describe("sanitizeWorkbenchForStore", () => {
  it("sanitizes settings/history/top-level keys and rejects non-plain input", () => {
    const history: unknown[] = [{ i: 0 }, null, "bad"];
    for (let i = 1; i <= 102; i++) history.push({ i });
    const out = sanitizeWorkbenchForStore({
      settings: { angle: "RAD", contrast: 9, mixed: true },
      history,
      model: "fx-991ex",
    }) as Record<string, any>;
    expect(out.settings).toEqual({ angle: "RAD", mixed: true });
    expect(out.model).toBe("fx-991ex");
    expect(out.history).toHaveLength(100);
    expect(out.history[0]).toEqual({ i: 0 });
    expect(out.history[99]).toEqual({ i: 99 });
    expect(sanitizeWorkbenchForStore(null)).toBeNull();
    expect(sanitizeWorkbenchForStore([])).toBeNull();
    const raw = JSON.parse('{"__proto__":{"x":1},"constructor":"bad","model":"m"}');
    expect(sanitizeWorkbenchForStore(raw)).toEqual({ model: "m" });
  });
});

describe("validateBackupShape", () => {
  it("accepts minimal and full valid backups", () => {
    expect(validateBackupShape(minimalBackup)).toBe(minimalBackup);
    const full = {
      format: "opencalc-backup-v1",
      exportedAt: "2026-12-16T00:00:00.000Z",
      appVersion: "1.8.0",
      settings: { haptics: true },
      workbench: {
        history: [{}],
        vars: { a: 1 },
        userFuncs: { f: "" },
        settings: { angle: "DEG" },
        books: {},
        model: "fx-991ex",
        theme: "light",
      },
    };
    expect(validateBackupShape(full)).toBe(full);
  });

  it("rejects invalid shapes with exact messages", () => {
    expect(() => validateBackupShape(null)).toThrow("This isn't an OpenCalc backup file.");
    expect(() => validateBackupShape([])).toThrow("This isn't an OpenCalc backup file.");
    expect(() => validateBackupShape({ ...minimalBackup, format: "other" })).toThrow(
      "Unsupported backup format. Expected opencalc-backup-v1."
    );
    expect(() => validateBackupShape({ ...minimalBackup, exportedAt: 1 })).toThrow(
      "Backup has an invalid export date."
    );
    expect(() => validateBackupShape({ ...minimalBackup, appVersion: 1 })).toThrow(
      "Backup has an invalid app version."
    );
    expect(() => validateBackupShape({ format: "opencalc-backup-v1", workbench: null })).toThrow(
      "Backup is missing a valid settings section."
    );
    expect(() => validateBackupShape({ format: "opencalc-backup-v1", settings: {} })).toThrow(
      "Backup is missing its workbench section."
    );
    expect(() => validateBackupShape({ ...minimalBackup, workbench: [] })).toThrow(
      "Backup has an invalid workbench section."
    );
    expect(() =>
      validateBackupShape({
        ...minimalBackup,
        workbench: { history: "nope" },
      })
    ).toThrow("Backup history is invalid.");
    expect(() =>
      validateBackupShape({
        ...minimalBackup,
        workbench: { history: [{},"bad"] },
      })
    ).toThrow("Backup history contains an invalid entry.");
    expect(() =>
      validateBackupShape({ ...minimalBackup, workbench: { vars: [] } })
    ).toThrow("Backup vars section is invalid.");
    expect(() =>
      validateBackupShape({ ...minimalBackup, workbench: { userFuncs: "x" } })
    ).toThrow("Backup userFuncs section is invalid.");
    expect(() =>
      validateBackupShape({ ...minimalBackup, workbench: { settings: null } })
    ).toThrow("Backup settings section is invalid.");
    expect(() =>
      validateBackupShape({ ...minimalBackup, workbench: { books: [] } })
    ).toThrow("Backup books section is invalid.");
    expect(() =>
      validateBackupShape({ ...minimalBackup, workbench: { model: 1 } })
    ).toThrow("Backup model is invalid.");
    expect(() =>
      validateBackupShape({ ...minimalBackup, workbench: { theme: 1 } })
    ).toThrow("Backup theme is invalid.");
  });
});

describe("parseBackupText", () => {
  it("rejects empty, oversized and malformed input", () => {
    expect(() => parseBackupText(null)).toThrow("The selected file is empty.");
    expect(() => parseBackupText("   ")).toThrow("The selected file is empty.");
    expect(() => parseBackupText("{" + "a".repeat(2 * 1024 * 1024) + "}")).toThrow(
      "Backup file is larger than 2 MB."
    );
    expect(() => parseBackupText("{not json")).toThrow("This file isn't valid JSON.");
  });

  it("parses valid JSON, including a leading BOM, and validates its shape", () => {
    const text = JSON.stringify(minimalBackup);
    expect(parseBackupText("\uFEFF" + text)).toEqual(minimalBackup);
    expect(() => parseBackupText(JSON.stringify({ ...minimalBackup, settings: [] }))).toThrow(
      "Backup is missing a valid settings section."
    );
  });
});

describe("backup metadata", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds the dated backup filename and formats backup dates", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 12, 0, 0));
    expect(backupFilename()).toBe("opencalc-backup-20260105.json");
    vi.setSystemTime(new Date(2026, 11, 31, 12, 0, 0));
    expect(backupFilename()).toBe("opencalc-backup-20261231.json");
    expect(formatBackupDate("")).toBe("Unknown");
    expect(formatBackupDate(null)).toBe("Unknown");
    expect(formatBackupDate(0)).toBe("Unknown");
    expect(formatBackupDate("not-a-date")).toBe("not-a-date");
    const iso = "2026-12-16T10:30:00.000Z";
    const expected = new Date(iso).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    expect(formatBackupDate(iso)).toBe(expected);
  });

  it("summarizes backup metadata and counts", () => {
    const backup = {
      format: "opencalc-backup-v1",
      exportedAt: "2026-01-01T00:00:00Z",
      appVersion: "1.8.0",
      settings: { model: "fx-991ex" },
      workbench: {
        history: [{}, {}],
        vars: { a: 1, b: 2 },
        userFuncs: { f1: "x", f2: "  ", f3: "", f4: null, f5: undefined, f6: 0, f7: false, f8: 1 },
      },
    };
    expect(backupSummary(backup)).toEqual({
      exportedAt: "2026-01-01T00:00:00Z",
      appVersion: "1.8.0",
      model: "fx-991ex",
      historyCount: 2,
      varCount: 2,
      funcCount: 4,
    });
    expect(
      backupSummary({
        format: "opencalc-backup-v1",
        exportedAt: 1,
        settings: {},
        workbench: { model: "fx-991cw", history: [], vars: {} },
      })
    ).toEqual({
      exportedAt: "",
      appVersion: "",
      model: "fx-991cw",
      historyCount: 0,
      varCount: 0,
      funcCount: 0,
    });
    expect(
      backupSummary({ format: "opencalc-backup-v1", settings: {}, workbench: null })
    ).toEqual({
      exportedAt: "",
      appVersion: "",
      model: "",
      historyCount: 0,
      varCount: 0,
      funcCount: 0,
    });
  });
});

describe("backup merge helpers", () => {
  it("merges shallow objects while skipping unsafe keys", () => {
    const base = JSON.parse('{"a":1,"__proto__":{"bad":1},"constructor":"x","b":2}');
    const extra = JSON.parse('{"b":3,"c":4,"__proto__":{"bad":2},"prototype":"y"}');
    const out = safeShallowMerge(base, extra) as Record<string, unknown>;
    expect(out).toEqual({ a: 1, b: 3, c: 4 });
    expect(Object.prototype.hasOwnProperty.call(out, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(out, "prototype")).toBe(false);
    expect(safeShallowMerge(null, { a: 1 })).toEqual({ a: 1 });
    expect(safeShallowMerge("x", [])).toEqual({});
  });

  it("merges key lists in order without duplicates or unsafe keys", () => {
    const a = JSON.parse('{"a":1,"__proto__":1,"b":2}');
    const b = JSON.parse('{"b":3,"c":4,"constructor":1}');
    expect(mergeKeyList(a, b)).toEqual(["a", "b", "c"]);
    expect(mergeKeyList(null, { x: 1 })).toEqual(["x"]);
    expect(mergeKeyList([], "bad")).toEqual([]);
  });

  it("merges nested themes and modelPrefs with the backup winning conflicts", () => {
    const current = {
      a: 1,
      themes: { "fx-991ex": "light", "fx-991cw": "oled" },
      modelPrefs: {
        m1: { angle: "DEG", contrast: 3 },
        m2: { smallFont: false },
        m3: { polar: false },
      },
    };
    const incoming = {
      a: 2,
      b: 3,
      themes: { "fx-991ex": "midnight", new: "light" },
      modelPrefs: {
        m1: { angle: "RAD" },
        m2: { contrast: 5 },
        m3: "bad",
        m4: { norm: 2 },
      },
    };
    const out = mergeBackupSettings(current, incoming) as Record<string, any>;
    expect(out.a).toBe(2);
    expect(out.b).toBe(3);
    expect(out.themes).toEqual({ "fx-991ex": "midnight", "fx-991cw": "oled", new: "light" });
    expect(out.modelPrefs).toEqual({
      m1: { angle: "RAD", contrast: 3 },
      m2: { smallFont: false, contrast: 5 },
      m3: { polar: false },
      m4: { norm: 2 },
    });
  });

  it("produces deterministic JSON independent of key order", () => {
    expect(stableStringify({ b: 1, a: [2, { d: 4, c: 3 }], u: undefined })).toBe(
      '{"a":[2,{"c":3,"d":4}],"b":1,"u":null}'
    );
    expect(stableStringify(null)).toBe("null");
    expect(stableStringify(undefined)).toBe("null");
    expect(stableStringify("x")).toBe('"x"');
  });

  it("merges history lists with stable dedupe, current first and a cap of 100", () => {
    const current = [
      { label: "1+1", text: "2", mode: 0, value: 2 },
      { label: "2+2", text: "4" },
      null,
      "bad",
    ];
    const backup = [
      { text: "2", mode: 0, value: 2, label: "1+1" },
      { label: "3+3", text: "6" },
    ];
    expect(mergeHistoryLists(current, backup)).toEqual([
      { label: "1+1", text: "2", mode: 0, value: 2 },
      { label: "2+2", text: "4" },
      { label: "3+3", text: "6" },
    ]);
    const manyCurrent = Array.from({ length: 60 }, (_, i) => ({ i }));
    const manyBackup = Array.from({ length: 60 }, (_, i) => ({ i: i + 60 }));
    const capped = mergeHistoryLists(manyCurrent, manyBackup);
    expect(capped).toHaveLength(100);
    expect(capped[0]).toEqual({ i: 0 });
    expect(capped[60]).toEqual({ i: 60 });
    expect(capped[99]).toEqual({ i: 99 });
  });

  it("merges workbench data recursively per section and handles non-plain inputs", () => {
    const current = {
      history: [{ label: "a", text: "1" }],
      vars: { x: 1, y: 2 },
      settings: { angle: "DEG", contrast: 7 },
      model: "fx-991ex",
      books: { b1: "x" },
      extra: [1, 2],
    };
    const incoming = {
      history: [
        { label: "a", text: "1" },
        { label: "b", text: "2" },
      ],
      vars: { y: 9, z: 3 },
      settings: { angle: "RAD", mixed: true, contrast: 99 },
      model: "fx-991cw",
      books: { b2: "y" },
      extra: [3],
      userFuncs: { f: "x" },
    };
    const out = mergeBackupWorkbench(current, incoming) as Record<string, any>;
    expect(out.history).toEqual([
      { label: "a", text: "1" },
      { label: "b", text: "2" },
    ]);
    expect(out.vars).toEqual({ x: 1, y: 9, z: 3 });
    expect(out.settings).toEqual({ angle: "RAD", mixed: true });
    expect(out.model).toBe("fx-991cw");
    expect(out.books).toEqual({ b1: "x", b2: "y" });
    expect(out.extra).toEqual([3]);
    expect(out.userFuncs).toEqual({ f: "x" });
    expect(mergeBackupWorkbench(null, null)).toBeNull();
    expect(mergeBackupWorkbench({ model: "m", history: [{ a: 1 }] }, null)).toEqual({
      model: "m",
      history: [{ a: 1 }],
    });
    expect(mergeBackupWorkbench(null, { model: "m2" })).toEqual({ model: "m2" });
  });
});
