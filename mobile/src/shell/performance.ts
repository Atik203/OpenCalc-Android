// Device-tier performance scaling (v2.6.0): Auto / Lite / Balanced / High.
//
// "Auto" reads the native Chrome.getDeviceProfile() result (RAM / low-RAM flag /
// cores / API level / WebView / GPU renderer+vendor / soft SoC hints) and falls
// back to lightweight browser heuristics on the hosted web edition. No brand or
// region checks, so global and Chinese ROMs with identical hardware classify the
// same.
//
//   lite      -> html[data-oc-perf="lite"],     html[data-oc-static="true"]
//   balanced  -> html[data-oc-perf="balanced"], html[data-oc-static="true"]
//   high      -> html[data-oc-perf="high"],     html[data-oc-static="false"]
//
// Balanced + Lite use the pre-rendered chassis texture on .device::before with
// an isolated live LCD layer; High keeps the glossy live DOM (see
// 14-performance.css). Balanced keeps normal shell motion; Lite trims all
// animations/transitions/blur/shadows; High keeps WAAPI key bounce.

import { NATIVE, callNative, nativeCall } from "./bridge";
import { settings } from "./store";

export type EffectivePerformance = "lite" | "balanced" | "high";

// Last Auto tier resolved on this device, cached so the first frame after a
// cold start already uses the static chassis texture instead of repainting the
// live DOM and then switching once Chrome.getDeviceProfile() resolves.
const AUTO_TIER_CACHE_KEY = "opencalc-auto-tier-v1";

export interface DeviceProfile {
  tier: EffectivePerformance;
  // Back-compat convenience flag (true only for Lite).
  lite: boolean;
  touchFeedbackEnabled: boolean;
  lowRam?: boolean;
  totalMemMb?: number;
  cores?: number;
  sdkInt?: number;
  webViewMajor?: number;
  gpuRenderer?: string;
  gpuVendor?: string;
  raw?: any;
}

let nativeProfile: DeviceProfile | null = null;
let profileRequested = false;

function normalizeTier(value: unknown): EffectivePerformance | null {
  if (value === "lite" || value === "balanced" || value === "high") return value;
  if (value === "standard" || value === "full") return "high";
  if (value === "mid") return "balanced";
  return null;
}

function normalizeProfile(raw: any): DeviceProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const tier: EffectivePerformance =
    normalizeTier(raw.performanceTier) || (raw.lite === true ? "lite" : "high");
  return {
    tier: tier,
    lite: tier === "lite",
    // Old native mocks / web mode omit this -> assume system feedback is on.
    touchFeedbackEnabled: raw.touchFeedbackEnabled !== false,
    lowRam: raw.lowRam === true,
    totalMemMb: typeof raw.totalMemMb === "number" ? raw.totalMemMb : undefined,
    cores: typeof raw.cores === "number" ? raw.cores : undefined,
    sdkInt: typeof raw.sdkInt === "number" ? raw.sdkInt : undefined,
    webViewMajor: typeof raw.webViewMajor === "number" ? raw.webViewMajor : undefined,
    gpuRenderer: typeof raw.gpuRenderer === "string" ? raw.gpuRenderer : undefined,
    gpuVendor: typeof raw.gpuVendor === "string" ? raw.gpuVendor : undefined,
    raw: raw,
  };
}

function readCachedAutoTier(): EffectivePerformance | null {
  if (!NATIVE) return null;
  try {
    const value = window.localStorage.getItem(AUTO_TIER_CACHE_KEY);
    return normalizeTier(value);
  } catch (_) {
    return null;
  }
}

function writeCachedAutoTier(tier: EffectivePerformance): void {
  if (!NATIVE) return;
  try {
    window.localStorage.setItem(AUTO_TIER_CACHE_KEY, tier);
  } catch (_) {}
}

// Browser-only heuristic for the hosted web edition / browsers. Kept
// conservative: a 4 GB or dual-core browser gets Lite, 5-6 GB or quad-core
// gets Balanced, everything else High.
export function webAutoTier(): EffectivePerformance {
  try {
    const nav: any = typeof navigator !== "undefined" ? navigator : null;
    if (!nav) return "high";
    const memory = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 0;
    const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 0;
    if ((memory > 0 && memory <= 4) || (cores > 0 && cores <= 2)) return "lite";
    if ((memory > 0 && memory <= 6) || (cores > 0 && cores <= 4)) return "balanced";
  } catch (_) {}
  return "high";
}

export function webAutoLite(): boolean {
  return webAutoTier() === "lite";
}

export function autoPerformanceTier(): EffectivePerformance {
  if (nativeProfile) return nativeProfile.tier;
  // Before the native profile resolves, use the cached Auto tier from this
  // device so the very first frame already matches its tier.
  const cached = readCachedAutoTier();
  if (cached) return cached;
  return webAutoTier();
}

export function effectivePerformanceTier(): EffectivePerformance {
  if (settings.performanceMode === "lite") return "lite";
  if (settings.performanceMode === "balanced") return "balanced";
  if (settings.performanceMode === "high") return "high";
  return autoPerformanceTier();
}

export function isLiteMode(): boolean {
  return effectivePerformanceTier() === "lite";
}

/** Balanced + Lite render the calculator hardware as one static bitmap. */
export function isStaticChassis(): boolean {
  return effectivePerformanceTier() !== "high";
}

export function isHighPerformance(): boolean {
  return effectivePerformanceTier() === "high";
}

export function applyPerformanceMode(): void {
  try {
    const tier = effectivePerformanceTier();
    const root = document.documentElement.dataset;
    root.ocPerf = tier;
    root.ocStatic = tier === "high" ? "false" : "true";
  } catch (_) {}
}

export function getDeviceProfile(): DeviceProfile | null {
  return nativeProfile;
}

/** Returns true when an applied profile changed performance tier or system touch-feedback state. */
export function setDeviceProfile(raw: any): boolean {
  const normalized = normalizeProfile(raw);
  if (!normalized) return false;
  const changed =
    !nativeProfile ||
    nativeProfile.tier !== normalized.tier ||
    nativeProfile.touchFeedbackEnabled !== normalized.touchFeedbackEnabled;
  nativeProfile = normalized;
  writeCachedAutoTier(normalized.tier);
  applyPerformanceMode();
  return changed;
}

/**
 * Refresh native device profile (performance tier + system touch-feedback
 * state). Call when the app returns to foreground or Settings opens; the
 * callback runs only when tier/system-haptics state actually changed.
 */
export function refreshDeviceProfile(onChanged?: () => void): void {
  if (!NATIVE) return;
  try {
    nativeCall("Chrome", "getDeviceProfile")
      .then(function (profile: any) {
        if (setDeviceProfile(profile) && onChanged) {
          try {
            onChanged();
          } catch (_) {}
        }
      })
      .catch(function () {});
  } catch (_) {}
}

export function initPerformance(onProfileApplied?: () => void): void {
  // Apply synchronously first (manual setting / cached auto tier / web
  // heuristic) so the first painted frame already respects the tier.
  applyPerformanceMode();
  if (!NATIVE || profileRequested) return;
  profileRequested = true;
  refreshDeviceProfile(onProfileApplied);
}

/** Android system Touch feedback ("Vibrate on tap"). False means the OS is
 *  discarding USAGE_TOUCH feedback (ignored_for_settings) regardless of the
 *  in-app haptics toggle; web/old mocks default to true. */
export function systemTouchFeedbackEnabled(): boolean {
  return !nativeProfile || nativeProfile.touchFeedbackEnabled !== false;
}

export function openSystemSoundSettings(): void {
  if (!NATIVE) return;
  callNative("Chrome", "openSoundSettings", {});
}

// Test helper: reset cached profile between unit tests (if ever imported).
export function resetPerformanceProfileForTests(): void {
  nativeProfile = null;
  profileRequested = false;
  try {
    window.localStorage.removeItem(AUTO_TIER_CACHE_KEY);
  } catch (_) {}
}
