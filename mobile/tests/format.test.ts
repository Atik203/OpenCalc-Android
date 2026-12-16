import { afterEach, describe, expect, it } from "vitest";
import { formatBytes, prettyExpression } from "../src/lib/format";

describe("formatBytes", () => {
  it("formats bytes, KB and MB using the original thresholds", () => {
    expect(formatBytes(0)).toBe("0 KB");
    expect(formatBytes(null)).toBe("0 KB");
    expect(formatBytes(undefined)).toBe("0 KB");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.00 MB");
    expect(formatBytes(1234567)).toBe("1.18 MB");
  });
});

describe("prettyExpression", () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).entryNotation;
    delete (globalThis as Record<string, unknown>).isMathLive;
  });

  it("converts internal notation into readable plain text and handles blank input", () => {
    expect(prettyExpression("")).toBe("");
    expect(prettyExpression("   ")).toBe("");
    expect(prettyExpression(null)).toBe("");
    expect(prettyExpression("⟪1⟫/⟪2⟫")).toBe("1/2");
    expect(prettyExpression("sqrt⟪9⟫")).toBe("sqrt(9)");
    expect(prettyExpression("cbrt⟪8⟫ + ⟪1⟫/⟪2⟫")).toBe("cbrt(8) + 1/2");
    expect(prettyExpression("abs⟪-3⟫")).toBe("abs(-3)");
    expect(prettyExpression("⟪-1⟫/⟪2.5⟫")).toBe("-1/2.5");
    expect(prettyExpression("  ⟪1⟫   +   ⟪2⟫  ")).toBe("(1) + (2)");
    expect(prettyExpression("a□b")).toBe("ab");
  });

  it("uses entryNotation unless MathLive is active", () => {
    (globalThis as Record<string, unknown>).entryNotation = (text: string) => "N(" + text + ")";
    expect(prettyExpression("x")).toBe("N(x)");
    (globalThis as Record<string, unknown>).isMathLive = () => true;
    expect(prettyExpression("x")).toBe("x");
  });
});
