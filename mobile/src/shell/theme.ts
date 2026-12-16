import {
  CHROME_THEMES,
  CHROME_THEME_META_COLOR,
  CHROME_THEME_OPTIONS,
  type ChromeTheme,
} from "../lib/constants";
import { NATIVE, callNative, nativeCall } from "./bridge";
import { settings } from "./store";

export function currentChromeTheme(): ChromeTheme {
  return CHROME_THEMES.indexOf(settings.chromeTheme) !== -1 ? settings.chromeTheme : "midnight";
}

export function chromeThemeLabel(id: string): string {
  for (let i = 0; i < CHROME_THEME_OPTIONS.length; i++) {
    if (CHROME_THEME_OPTIONS[i].id === id) return CHROME_THEME_OPTIONS[i].label;
  }
  return "Midnight";
}

export function applyChromeTheme(): void {
  const theme = currentChromeTheme();
  try {
    document.documentElement.dataset.ocTheme = theme;
  } catch (_) {}
  try {
    const color = CHROME_THEME_META_COLOR[theme] || CHROME_THEME_META_COLOR.midnight;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = document.createElement("meta");
      (meta as HTMLMetaElement).name = "theme-color";
      document.head.appendChild(meta);
    }
    if (meta) meta.setAttribute("content", color);
  } catch (_) {}
}

export function systemBarStyle(): string {
  // SystemBars style describes the bar CONTENT: LIGHT = dark icons for a
  // light page, DARK = light icons for a dark page.
  return currentChromeTheme() === "light" ? "LIGHT" : "DARK";
}

export function applySystemBarsStyle(): void {
  callNative("SystemBars", "setStyle", { style: systemBarStyle() });
}

// Web fallback for Keep screen awake: Screen Wake Lock API (supported in
// Chromium/Android browsers over HTTPS; silently unavailable elsewhere).
let webWakeLock: any = null;
let webWakeLockPending = false;

export function releaseWebWakeLock(): void {
  webWakeLockPending = false;
  try {
    if (webWakeLock && typeof webWakeLock.release === "function") webWakeLock.release();
  } catch (_) {}
  webWakeLock = null;
}

export function requestWebWakeLock(): void {
  if (NATIVE || !settings.keepAwake) return;
  if (document.visibilityState !== "visible") return;
  const wakeLockApi = (navigator as any).wakeLock;
  if (!wakeLockApi || typeof wakeLockApi.request !== "function") return;
  if (webWakeLock || webWakeLockPending) return;
  webWakeLockPending = true;
  try {
    wakeLockApi
      .request("screen")
      .then(function (sentinel: any) {
        webWakeLockPending = false;
        if (!settings.keepAwake) {
          try {
            sentinel.release();
          } catch (_) {}
          return;
        }
        webWakeLock = sentinel;
        try {
          sentinel.addEventListener("release", function () {
            if (webWakeLock === sentinel) webWakeLock = null;
          });
        } catch (_) {}
      })
      .catch(function () {
        webWakeLockPending = false;
      });
  } catch (_) {
    webWakeLockPending = false;
  }
}

export function applyKeepAwake(): void {
  if (NATIVE) {
    callNative("Chrome", "setKeepAwake", { enabled: !!settings.keepAwake });
    return;
  }
  if (settings.keepAwake) requestWebWakeLock();
  else releaseWebWakeLock();
}

// Larger shell UI text (v2.1.0): scales Settings/history/sheets/toasts only.
// Calculator keys, LCD and legends are never touched.
export function applyUiTextSize(): void {
  try {
    document.documentElement.dataset.ocText = settings.uiTextSize === "large" ? "large" : "normal";
  } catch (_) {}
}

export function applyImmersive(): void {
  // CSS hook: in immersive mode the calculator is allowed to use the full
  // screen (edge-to-edge width + top cutout area, see native.css section 3).
  try {
    document.documentElement.classList.toggle("oc-immersive", !!settings.immersive);
  } catch (_) {}
  // Keep the status/navigation bar icon style in sync with the chrome theme
  // whenever the status bar is shown or hidden.
  applySystemBarsStyle();
  if (settings.immersive) callNative("SystemBars", "hide", { bar: "StatusBar" });
  else callNative("SystemBars", "show", { bar: "StatusBar" });
}

/* ================================================================== *
 * Home-screen widget theme sync (v1.7.0)
 * Pushes the chrome theme (settings.chromeTheme || "midnight") to the
 * native OpenCalcWidget plugin. Other features can rely on saveSettings(),
 * dispatch `oc-theme-changed` on window/document (event.detail: theme
 * string, { theme }, or omitted), or call window.syncWidgetTheme(theme?).
 * ================================================================== */

let lastWidgetTheme: ChromeTheme | null = null;

export function normalizeWidgetTheme(value: unknown): ChromeTheme {
  return value === "oled" || value === "light" || value === "midnight" ? value : "midnight";
}

export function syncWidgetTheme(nextTheme?: string): void {
  if (!NATIVE) return;
  try {
    const theme = normalizeWidgetTheme(
      typeof nextTheme === "string" && nextTheme ? nextTheme : settings.chromeTheme || "midnight"
    );
    if (theme === lastWidgetTheme) return;
    lastWidgetTheme = theme;
    nativeCall("OpenCalcWidget", "setTheme", { theme: theme }).catch(function () {});
  } catch (_) {}
}

export function maybeSyncWidgetTheme(): void {
  try {
    syncWidgetTheme(settings.chromeTheme || "midnight");
  } catch (_) {}
}

export function installWidgetThemeSync(): void {
  try {
    window.syncWidgetTheme = syncWidgetTheme;
  } catch (_) {}

  try {
    // Capture phase on window sees `oc-theme-changed` dispatched on window, document
    // or any element exactly once.
    window.addEventListener(
      "oc-theme-changed",
      function (event) {
        const detail = (event as CustomEvent).detail;
        const theme =
          typeof detail === "string"
            ? detail
            : detail && typeof detail === "object" && typeof detail.theme === "string"
              ? detail.theme
              : undefined;
        syncWidgetTheme(theme);
      },
      true
    );
  } catch (_) {}
}
