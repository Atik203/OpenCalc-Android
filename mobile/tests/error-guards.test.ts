import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isBenignErrorMessage,
  isBenignRejection,
  safeJsonParse,
  safeRun,
  safeStorageGet,
  safeStorageReadJson,
  safeStorageRemove,
  safeStorageSet,
  safeStorageWriteJson,
  scheduleIdle,
} from "../src/shell/error-guards";

const originalStorage = (globalThis as any).localStorage;

function installStorage(stub: any): void {
  Object.defineProperty(globalThis, "localStorage", {
    value: stub,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  if (originalStorage === undefined) {
    try {
      delete (globalThis as any).localStorage;
    } catch (_) {}
  } else {
    installStorage(originalStorage);
  }
  vi.useRealTimers();
});

describe("safeRun", () => {
  it("returns true on success and false without rethrowing on failure", () => {
    let ran = 0;
    expect(
      safeRun("ok", () => {
        ran++;
      })
    ).toBe(true);
    expect(ran).toBe(1);
    expect(
      safeRun("boom", () => {
        throw new Error("boom");
      })
    ).toBe(false);
  });
});

describe("safe JSON parsing", () => {
  it("parses valid JSON and returns null for corrupt or empty input", () => {
    expect(safeJsonParse('{"a":1}')).toEqual({ a: 1 });
    expect(safeJsonParse("[1,2]")).toEqual([1, 2]);
    expect(safeJsonParse("{not json")).toBeNull();
    expect(safeJsonParse("")).toBeNull();
    expect(safeJsonParse(null)).toBeNull();
    expect(safeJsonParse(undefined)).toBeNull();
    expect(safeJsonParse("null")).toBeNull();
  });
});

describe("safe storage helpers", () => {
  it("reads, writes and removes values through localStorage", () => {
    const map = new Map<string, string>();
    installStorage({
      getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
      setItem: (key: string, value: string) => void map.set(key, String(value)),
      removeItem: (key: string) => void map.delete(key),
    });

    expect(safeStorageSet("k", "v")).toBe(true);
    expect(safeStorageGet("k")).toBe("v");
    expect(safeStorageWriteJson("j", { a: 1 })).toBe(true);
    expect(safeStorageReadJson("j")).toEqual({ a: 1 });
    expect(safeStorageRemove("k")).toBe(true);
    expect(safeStorageGet("k")).toBeNull();
    expect(safeStorageReadJson("missing")).toBeNull();
  });

  it("swallows QuotaExceededError / SecurityError and corrupt JSON", () => {
    installStorage({
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        const err = new Error("quota");
        err.name = "QuotaExceededError";
        throw err;
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(safeStorageGet("k")).toBeNull();
    expect(safeStorageSet("k", "v")).toBe(false);
    expect(safeStorageWriteJson("k", { a: 1 })).toBe(false);
    expect(safeStorageRemove("k")).toBe(false);
    expect(safeStorageReadJson("k")).toBeNull();
  });

  it("handles missing localStorage and non-serializable values", () => {
    installStorage(undefined);
    expect(safeStorageGet("k")).toBeNull();
    expect(safeStorageSet("k", "v")).toBe(false);

    const map = new Map<string, string>();
    installStorage({
      getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
      setItem: (key: string, value: string) => void map.set(key, String(value)),
      removeItem: (key: string) => void map.delete(key),
    });
    map.set("bad", "{corrupt");
    expect(safeStorageReadJson("bad")).toBeNull();
    const cyclic: any = {};
    cyclic.self = cyclic;
    expect(safeStorageWriteJson("cyclic", cyclic)).toBe(false);
  });
});

describe("benign error classification", () => {
  it("matches ResizeObserver loop noise and AbortError rejections only", () => {
    expect(isBenignErrorMessage("ResizeObserver loop limit exceeded")).toBe(true);
    expect(
      isBenignErrorMessage("ResizeObserver loop completed with undelivered notifications.")
    ).toBe(true);
    expect(isBenignErrorMessage("TypeError: cannot read properties of null")).toBe(false);
    expect(isBenignErrorMessage("")).toBe(false);
    expect(isBenignErrorMessage(null)).toBe(false);

    expect(isBenignRejection({ name: "AbortError" })).toBe(true);
    expect(isBenignRejection({ message: "ResizeObserver loop limit exceeded" })).toBe(true);
    expect(isBenignRejection(new Error("boom"))).toBe(false);
    expect(isBenignRejection("oops")).toBe(false);
    expect(isBenignRejection(null)).toBe(false);
  });
});

describe("scheduleIdle", () => {
  it("falls back to setTimeout, runs once and swallows failures", () => {
    vi.useFakeTimers();
    let runs = 0;
    scheduleIdle("idle-ok", () => {
      runs++;
    });
    scheduleIdle("idle-throw", () => {
      throw new Error("ignored");
    });
    vi.runAllTimers();
    expect(runs).toBe(1);
  });
});
