// Device-tier performance scaling (v2.4.0).
//
// "Auto" reads the native Chrome.getDeviceProfile() result (RAM / low-RAM flag /
// cores / API level / WebView / soft SoC hints) and falls back to lightweight
// browser heuristics on the hosted web edition. No brand or region checks, so
// global and Chinese ROMs with identical hardware behave the same.
//
// Lite mode sets html[data-oc-perf="lite"]; see 14-performance.css and
// shell/motion.ts (which skips bounce animations in lite mode).

import { NATIVE, callNative, nativeCall } from "./bridge";
import { settings } from "./store";

export type EffectivePerformance = "lite" | "standard";

export interface DeviceProfile {
  lite: boolean;
  touchFeedbackEnabled: boolean;
  lowRam?: boolean;
  totalMemMb?: number;
  cores?: number;
  sdkInt?: number;
  webViewMajor?: number;
  raw?: any;
}

let nativeProfile: DeviceProfile | null = null;
let profileRequested = false;

function normalizeProfile(raw: any): DeviceProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const lite = raw.lite === true || raw.performanceTier === "lite";
  return {
    lite: lite,
    // Old native mocks / web mode omit this -> assume system feedback is on.
    touchFeedbackEnabled: raw.touchFeedbackEnabled !== false,
    lowRam: raw.lowRam === true,
    totalMemMb: typeof raw.totalMemMb === "number" ? raw.totalMemMb : undefined,
    cores: typeof raw.cores === "number" ? raw.cores : undefined,
    sdkInt: typeof raw.sdkInt === "number" ? raw.sdkInt : undefined,
    webViewMajor: typeof raw.webViewMajor === "number" ? raw.webViewMajor : undefined,
    raw: raw,
  };
}

// Browser-only heuristic for the hosted web edition / browsers.
export function webAutoLite(): boolean {
  try {
    const nav: any = typeof navigator !== "undefined" ? navigator : null;
    if (!nav) return false;
    const memory = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 0;
    if (memory > 0 && memory <= 4) return true;
    const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 0;
    if (cores > 0 && cores <= 2) return true;
  } catch (_) {}
  return false;
}

export function autoPerformanceTier(): EffectivePerformance {
  if (nativeProfile) return nativeProfile.lite ? "lite" : "standard";
  return webAutoLite() ? "lite" : "standard";
}

export function effectivePerformanceTier(): EffectivePerformance {
  if (settings.performanceMode === "lite") return "lite";
  if (settings.performanceMode === "full") return "standard";
  return autoPerformanceTier();
}

export function isLiteMode(): boolean {
  return effectivePerformanceTier() === "lite";
}

export function applyPerformanceMode(): void {
  try {
    document.documentElement.dataset.ocPerf = effectivePerformanceTier();
  } catch (_) {}
}

export function getDeviceProfile(): DeviceProfile | null {
  return nativeProfile;
}

/** Returns true when an applied profile changed Lite/system-haptics state. */
export function setDeviceProfile(raw: any): boolean {
  const normalized = normalizeProfile(raw);
  if (!normalized) return false;
  const changed =
    !nativeProfile ||
    nativeProfile.lite !== normalized.lite ||
    nativeProfile.touchFeedbackEnabled !== normalized.touchFeedbackEnabled;
  nativeProfile = normalized;
  applyPerformanceMode();
  return changed;
}

/**
 * Refresh native device profile (performance tier + system touch-feedback
 * state). Call when the app returns to foreground or Settings opens; the
 * callback runs only when Lite/system-haptics state actually changed.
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
  // Apply synchronously first (manual setting / web heuristic) so the first
  // painted frame already respects Lite mode where possible.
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
}
