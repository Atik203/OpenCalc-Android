import { describe, expect, it } from "vitest";
import {
  SHORTCUT_ACTION_IDS,
  createShortcutDeduper,
  extractShortcutAction,
  normalizeShortcutAction,
} from "../src/lib/shortcuts";

describe("normalizeShortcutAction", () => {
  it("accepts the three normalized ids", () => {
    expect(normalizeShortcutAction("history")).toBe("history");
    expect(normalizeShortcutAction("quick_switch")).toBe("quick_switch");
    expect(normalizeShortcutAction("check_updates")).toBe("check_updates");
    expect(SHORTCUT_ACTION_IDS).toEqual(["history", "quick_switch", "check_updates"]);
  });

  it("accepts raw Android shortcut actions and trims whitespace", () => {
    expect(normalizeShortcutAction("app.opencalc.calculator.action.SHORTCUT_HISTORY")).toBe(
      "history"
    );
    expect(normalizeShortcutAction(" app.opencalc.calculator.action.SHORTCUT_QUICK_SWITCH ")).toBe(
      "quick_switch"
    );
    expect(normalizeShortcutAction("app.opencalc.calculator.action.SHORTCUT_CHECK_UPDATES")).toBe(
      "check_updates"
    );
    expect(normalizeShortcutAction("  QUICK_SWITCH  ")).toBe("quick_switch");
  });

  it("rejects unknown, empty and non-string values", () => {
    expect(normalizeShortcutAction(null)).toBeNull();
    expect(normalizeShortcutAction(undefined)).toBeNull();
    expect(normalizeShortcutAction("")).toBeNull();
    expect(normalizeShortcutAction("   ")).toBeNull();
    expect(normalizeShortcutAction("unknown")).toBeNull();
    expect(normalizeShortcutAction("app.opencalc.calculator.action.SHORTCUT_OTHER")).toBeNull();
    expect(normalizeShortcutAction(42)).toBeNull();
    expect(normalizeShortcutAction({ action: "history" })).toBeNull();
  });
});

describe("extractShortcutAction", () => {
  it("reads listener payloads and pending-action results", () => {
    expect(extractShortcutAction({ action: "history" })).toBe("history");
    expect(extractShortcutAction({ action: null })).toBeNull();
    expect(extractShortcutAction({ action: "bogus" })).toBeNull();
    expect(extractShortcutAction({ shortcut: "quick_switch" })).toBe("quick_switch");
    expect(extractShortcutAction({ id: "check_updates" })).toBe("check_updates");
    expect(
      extractShortcutAction({ action: "app.opencalc.calculator.action.SHORTCUT_QUICK_SWITCH" })
    ).toBe("quick_switch");
  });

  it("accepts raw strings and ignores malformed payloads", () => {
    expect(extractShortcutAction("history")).toBe("history");
    expect(extractShortcutAction(null)).toBeNull();
    expect(extractShortcutAction(undefined)).toBeNull();
    expect(extractShortcutAction(12)).toBeNull();
    expect(extractShortcutAction({})).toBeNull();
  });
});

describe("createShortcutDeduper", () => {
  it("drops duplicate actions inside the window but allows different actions", () => {
    const accept = createShortcutDeduper(200);
    expect(accept("history", 1000)).toBe(true);
    expect(accept("history", 1050)).toBe(false);
    expect(accept("quick_switch", 1050)).toBe(true);
    expect(accept("history", 1060)).toBe(true);
    expect(accept("history", 1400)).toBe(true);
  });

  it("ignores empty actions and handles backwards clocks without crashing", () => {
    const accept = createShortcutDeduper(200);
    expect(accept(null, 1000)).toBe(false);
    expect(accept(undefined, 1000)).toBe(false);
    expect(accept("history", 1000)).toBe(true);
    expect(accept("history", 900)).toBe(true);
    expect(accept("history", 901)).toBe(false);
  });
});
