import { afterEach, describe, expect, it, vi } from "vitest";
import {
  compareVersions,
  errorText,
  findApkAsset,
  formatLastChecked,
  formatMB,
  isValidSha256,
  normalizeSha256,
  parseVersion,
  releaseNotesExcerpt,
} from "../src/lib/updates";

const HEX64 = "0123456789abcdef".repeat(4);

describe("parseVersion", () => {
  it("parses v-prefixed, partial and prerelease versions", () => {
    expect(parseVersion("v1.8.0")).toEqual([1, 8, 0]);
    expect(parseVersion("1.2")).toEqual([1, 2, 0]);
    expect(parseVersion("2")).toEqual([2, 0, 0]);
    expect(parseVersion("v1.9.0-beta.1+build")).toEqual([1, 9, 0]);
    expect(parseVersion("1.x.3")).toEqual([1, 0, 3]);
    expect(parseVersion("")).toEqual([0, 0, 0]);
    expect(parseVersion(null)).toEqual([0, 0, 0]);
  });
});

describe("compareVersions", () => {
  it("orders versions numerically and treats missing parts as zero", () => {
    expect(compareVersions("1.8.0", "1.8.0")).toBe(0);
    expect(compareVersions("v1.9.0", "1.8.9")).toBe(1);
    expect(compareVersions("1.8", "1.8.0")).toBe(0);
    expect(compareVersions("1.10.0", "1.9.0")).toBe(1);
    expect(compareVersions("0.9.9", "1.0.0")).toBe(-1);
    expect(compareVersions("1.8.0-beta", "1.8.0")).toBe(0);
  });
});

describe("formatMB", () => {
  it("formats megabytes with two decimals and empty for falsy", () => {
    expect(formatMB(0)).toBe("");
    expect(formatMB(undefined)).toBe("");
    expect(formatMB(5 * 1024 * 1024)).toBe("5.00 MB");
    expect(formatMB(1234567)).toBe("1.18 MB");
  });
});

describe("releaseNotesExcerpt", () => {
  it("flattens markdown, removes code fences and truncates excerpts longer than 190 characters", () => {
    expect(releaseNotesExcerpt("# Title\n- item one\n- item two")).toBe(
      "Title · item one · item two"
    );
    expect(releaseNotesExcerpt("Intro\n```\ncode here\n```\nOutro")).toBe("Intro · · Outro");
    const long = releaseNotesExcerpt("a".repeat(200));
    expect(long).toBe("a".repeat(187) + "…");
    expect(long.length).toBe(188);
    const trimmed = releaseNotesExcerpt("a".repeat(186) + "     " + "bcdefghijklmnop");
    expect(trimmed).toBe("a".repeat(186) + "…");
  });
});

describe("SHA-256 helpers", () => {
  it("normalizes and validates bare and prefixed digests", () => {
    expect(normalizeSha256("sha256:" + HEX64)).toBe(HEX64);
    expect(normalizeSha256("  SHA256:" + HEX64.toUpperCase() + " ")).toBe(HEX64);
    expect(normalizeSha256(HEX64)).toBe(HEX64);
    expect(normalizeSha256("sha256:" + HEX64.slice(0, 63))).toBe("");
    expect(normalizeSha256("sha512:" + HEX64)).toBe("");
    expect(normalizeSha256("z".repeat(64))).toBe("");
    expect(normalizeSha256(null)).toBe("");
    expect(isValidSha256(HEX64)).toBe(true);
    expect(isValidSha256(HEX64.toUpperCase())).toBe(false);
    expect(isValidSha256("sha256:" + HEX64)).toBe(false);
    expect(isValidSha256(HEX64.slice(0, 63))).toBe(false);
    expect(isValidSha256(null)).toBe(false);
  });
});

describe("findApkAsset", () => {
  it("prefers the exact release APK name case-insensitively", () => {
    const assets = [
      { name: "OpenCalc-1.0.0-release.apk" },
      { name: "opencalc-1.9.0-release.apk" },
    ];
    expect(findApkAsset(assets, "1.9.0")).toBe(assets[1]);
  });

  it("falls back to any release APK, then any non-debug APK", () => {
    const release = { name: "OpenCalc-2.0.0-release.apk" };
    expect(findApkAsset([{ name: "notes.txt" }, release, { name: "app-debug.apk" }], "1.9.0")).toBe(
      release
    );
    const universal = { name: "OpenCalc-universal.apk" };
    expect(findApkAsset([{ name: "OpenCalc-debug.apk" }, universal], "1.9.0")).toBe(universal);
  });

  it("returns undefined when only debug or non-apk assets exist", () => {
    expect(
      findApkAsset([{ name: "OpenCalc-debug.apk" }, { name: "readme.md" }, {}], "1.9.0")
    ).toBeUndefined();
    expect(findApkAsset([], "1.9.0")).toBeUndefined();
  });
});

describe("errorText", () => {
  it("prefers error.message and falls back for empty values", () => {
    expect(errorText({ message: "boom" }, "fallback")).toBe("boom");
    expect(errorText("oops", "fallback")).toBe("oops");
    expect(errorText(null, "fallback")).toBe("fallback");
    expect(errorText("", undefined)).toBe("Update failed");
    expect(errorText(0, "fallback")).toBe("0");
  });
});

describe("formatLastChecked", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats relative times deterministically", () => {
    vi.useFakeTimers();
    const now = new Date("2026-12-16T12:00:00Z").getTime();
    vi.setSystemTime(now);
    expect(formatLastChecked(0)).toBe("Never");
    expect(formatLastChecked(undefined)).toBe("Never");
    expect(formatLastChecked(now - 10_000)).toBe("Just now");
    expect(formatLastChecked(now - 44_999)).toBe("Just now");
    expect(formatLastChecked(now - 45_000)).toBe("1 min ago");
    expect(formatLastChecked(now - 5 * 60_000)).toBe("5 min ago");
    expect(formatLastChecked(now - 60 * 60_000)).toBe("1 hr ago");
    expect(formatLastChecked(now - 23 * 60 * 60_000)).toBe("23 hr ago");
    expect(formatLastChecked(now + 1000)).toBe(new Date(now + 1000).toLocaleString());
  });
});
