/*!
 * OpenCalc native shell (Capacitor Android)
 *
 *  - Native haptics via bundled `HapticEngine` plugin (system-tuned pulses scaled by
 *    the user's strength setting 1-5, semantic CONFIRM/REJECT on results).
 *  - Keyboard haptics (physical / Bluetooth keyboards), toggles for haptics & sound.
 *  - In-app Settings sheet (gear button): calculator model + edition, haptics on/off,
 *    haptic strength, keyboard haptics, sound effects, immersive full screen,
 *    remember calculator, history policy, clear history, storage usage, reset data.
 *  - Android back gesture/button: closes sheet/overlays/menus/dialogs, then minimizes.
 *  - Touch polish (long-press menu suppressed on controls).
 *
 * The same shell also powers the hosted web edition (site/web/index.html).
 * When window.Capacitor is absent it runs in web mode: settings, themes,
 * history browser, quick switcher, per-model memory, share/copy and
 * backup/restore work with browser APIs (navigator.share / clipboard /
 * Blob download / file input / Wake Lock); native-only plugins (haptics
 * engine, system bars, widget, APK installer) degrade gracefully.
 */
(function () {
  "use strict";

  const Cap = window.Capacitor || null;
  const NATIVE = !!(
    Cap &&
    typeof Cap.isNativePlatform === "function" &&
    Cap.isNativePlatform() &&
    typeof Cap.nativePromise === "function"
  );

  /* ================================================================== *
   * Native bridge helpers
   * ================================================================== */

  function callNative(plugin, method, options) {
    if (!NATIVE) return null;
    try {
      const result = Cap.nativePromise(plugin, method, options || {});
      if (result && typeof result.catch === "function") result.catch(function () {});
      return result;
    } catch (_) {
      return null;
    }
  }

  // Promise-returning wrapper for calls whose result we need in JS.
  function nativeCall(plugin, method, options) {
    return new Promise(function (resolve, reject) {
      if (!NATIVE) {
        reject(new Error("Native bridge unavailable on the web"));
        return;
      }
      try {
        const result = Cap.nativePromise(plugin, method, options || {});
        if (result && typeof result.then === "function") result.then(resolve, reject);
        else resolve(result);
      } catch (err) {
        reject(err);
      }
    });
  }

  /* ================================================================== *
   * Settings store (persisted in WebView localStorage)
   * ================================================================== */

  const SETTINGS_KEY = "opencalc-native-v1";
  const WORKBENCH_KEY = "opencalc-workbench-v1";

  const STRENGTH_LABELS = ["", "Light", "Gentle", "Standard", "Strong", "Max"];

  // App chrome themes (v1.4.0). Only the page/sheet chrome changes; the
  // calculator hardware colours (per model + edition) are never touched here.
  const CHROME_THEMES = ["midnight", "oled", "light"];
  const CHROME_THEME_OPTIONS = [
    { id: "midnight", label: "Midnight" },
    { id: "oled", label: "OLED Black" },
    { id: "light", label: "Light" },
  ];
  const CHROME_THEME_META_COLOR = {
    midnight: "#0c1018",
    oled: "#000000",
    light: "#eef1f7",
  };

  // Per-model memory (v1.6.0): the calculator settings remembered for each model.
  const PER_MODEL_FIELDS = [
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
  ];
  const MODEL_PREF_DEFAULTS = {
    angle: "DEG",
    contrast: 3,
    smallFont: false,
    format: "Norm",
    digits: 3,
    norm: 1,
    output: "Math / exact",
    polar: false,
    engineering: false,
    groupDigits: false,
    decimalComma: false,
  };
  const OUTPUT_VALUES = ["Math / exact", "Math / decimal", "Line / exact", "Line / decimal"];

  function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function isUnsafeKey(key) {
    return key === "__proto__" || key === "constructor" || key === "prototype";
  }

  function isBool(value) {
    return typeof value === "boolean";
  }

  function isIntInRange(value, min, max) {
    return (
      typeof value === "number" &&
      isFinite(value) &&
      Math.floor(value) === value &&
      value >= min &&
      value <= max
    );
  }

  const PER_MODEL_VALIDATORS = {
    angle: function (v) {
      return v === "DEG" || v === "RAD" || v === "GRA";
    },
    contrast: function (v) {
      return isIntInRange(v, 0, 6);
    },
    smallFont: isBool,
    format: function (v) {
      return v === "Norm" || v === "Fix" || v === "Sci";
    },
    digits: function (v) {
      return isIntInRange(v, 0, 9);
    },
    norm: function (v) {
      return v === 1 || v === 2;
    },
    output: function (v) {
      return OUTPUT_VALUES.indexOf(v) !== -1;
    },
    polar: isBool,
    engineering: isBool,
    groupDigits: isBool,
    decimalComma: isBool,
  };

  const WORKBENCH_SETTING_VALIDATORS = Object.assign({}, PER_MODEL_VALIDATORS, {
    mixed: isBool,
    equationComplex: isBool,
    tableFunctions: function (v) {
      return v === 1 || v === 2;
    },
    sheetAuto: isBool,
    sheetFormula: isBool,
    qrVersion: function (v) {
      return v === 3 || v === 11;
    },
    autoPowerOff: function (v) {
      return v === 10 || v === 60;
    },
  });

  function sanitizeModelPrefEntry(entry) {
    if (!isPlainObject(entry)) return null;
    const clean = {};
    Object.keys(entry).forEach(function (key) {
      if (isUnsafeKey(key)) return;
      if (PER_MODEL_FIELDS.indexOf(key) === -1) clean[key] = entry[key];
    });
    PER_MODEL_FIELDS.forEach(function (field) {
      if (
        Object.prototype.hasOwnProperty.call(entry, field) &&
        PER_MODEL_VALIDATORS[field](entry[field])
      ) {
        clean[field] = entry[field];
      }
    });
    return clean;
  }

  function sanitizeModelPrefs(raw) {
    const out = {};
    if (!isPlainObject(raw)) return out;
    Object.keys(raw).forEach(function (modelId) {
      if (!modelId || modelId.length > 64 || isUnsafeKey(modelId)) return;
      const entry = sanitizeModelPrefEntry(raw[modelId]);
      if (entry && Object.keys(entry).length) out[modelId] = entry;
    });
    return out;
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const bool = function (value, fallback) {
      return typeof value === "boolean" ? value : fallback;
    };
    const num = parseInt(src.hapticStrength, 10);
    const themes = {};
    if (isPlainObject(src.themes)) {
      Object.keys(src.themes).forEach(function (key) {
        if (!isUnsafeKey(key)) themes[key] = src.themes[key];
      });
    }
    const lastCheck =
      typeof src.lastUpdateCheck === "number" && isFinite(src.lastUpdateCheck) && src.lastUpdateCheck > 0
        ? Math.floor(src.lastUpdateCheck)
        : 0;
    const skipped =
      typeof src.skippedVersion === "string" ? src.skippedVersion.trim().replace(/^v/i, "").slice(0, 40) : "";
    // Preserve unknown/future keys so settings survive app upgrades, downgrades and
    // backup round-trips. Known keys are normalized below and take precedence.
    const out = {};
    Object.keys(src).forEach(function (key) {
      if (isUnsafeKey(key)) return;
      out[key] = src[key];
    });
    out.haptics = bool(src.haptics, true);
    out.hapticStrength = isFinite(num) ? Math.max(1, Math.min(5, num)) : 3;
    out.hapticKeyboard = bool(src.hapticKeyboard, true);
    out.sound = bool(src.sound, true);
    out.quickSwitch = bool(src.quickSwitch, true);
    out.immersive = bool(src.immersive, false);
    out.chromeTheme = CHROME_THEMES.indexOf(src.chromeTheme) !== -1 ? src.chromeTheme : "midnight";
    out.keepAwake = bool(src.keepAwake, false);
    out.rememberCalc = bool(src.rememberCalc, true);
    out.rememberHistory = bool(src.rememberHistory, true);
    out.model = typeof src.model === "string" ? src.model : "fx-991ex";
    out.themes = themes;
    out.rememberModelPrefs = bool(src.rememberModelPrefs, true);
    out.modelPrefs = sanitizeModelPrefs(src.modelPrefs);
    // v1.8.0 update experience
    out.autoUpdateCheck = bool(src.autoUpdateCheck, true);
    out.lastUpdateCheck = lastCheck;
    out.skippedVersion = skipped;
    return out;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return normalizeSettings(raw ? JSON.parse(raw) : null);
    } catch (_) {
      return normalizeSettings(null);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (_) {
      /* storage unavailable: keep in-memory settings */
    }
    maybeSyncWidgetTheme();
  }

  let settings = loadSettings();

  /* ================================================================== *
   * App chrome theme + native system bars (v1.4.0)
   * ================================================================== */

  function currentChromeTheme() {
    return CHROME_THEMES.indexOf(settings.chromeTheme) !== -1 ? settings.chromeTheme : "midnight";
  }

  function chromeThemeLabel(id) {
    for (let i = 0; i < CHROME_THEME_OPTIONS.length; i++) {
      if (CHROME_THEME_OPTIONS[i].id === id) return CHROME_THEME_OPTIONS[i].label;
    }
    return "Midnight";
  }

  function applyChromeTheme() {
    const theme = currentChromeTheme();
    try {
      document.documentElement.dataset.ocTheme = theme;
    } catch (_) {}
    try {
      const color = CHROME_THEME_META_COLOR[theme] || CHROME_THEME_META_COLOR.midnight;
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta && document.head) {
        meta = document.createElement("meta");
        meta.name = "theme-color";
        document.head.appendChild(meta);
      }
      if (meta) meta.setAttribute("content", color);
    } catch (_) {}
  }

  function systemBarStyle() {
    // SystemBars style describes the bar CONTENT: LIGHT = dark icons for a
    // light page, DARK = light icons for a dark page.
    return currentChromeTheme() === "light" ? "LIGHT" : "DARK";
  }

  function applySystemBarsStyle() {
    callNative("SystemBars", "setStyle", { style: systemBarStyle() });
  }

  // Web fallback for Keep screen awake: Screen Wake Lock API (supported in
  // Chromium/Android browsers over HTTPS; silently unavailable elsewhere).
  let webWakeLock = null;
  let webWakeLockPending = false;

  function releaseWebWakeLock() {
    webWakeLockPending = false;
    try {
      if (webWakeLock && typeof webWakeLock.release === "function") webWakeLock.release();
    } catch (_) {}
    webWakeLock = null;
  }

  function requestWebWakeLock() {
    if (NATIVE || !settings.keepAwake) return;
    if (document.visibilityState !== "visible") return;
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== "function") return;
    if (webWakeLock || webWakeLockPending) return;
    webWakeLockPending = true;
    try {
      navigator.wakeLock
        .request("screen")
        .then(function (sentinel) {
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

  function applyKeepAwake() {
    if (NATIVE) {
      callNative("Chrome", "setKeepAwake", { enabled: !!settings.keepAwake });
      return;
    }
    if (settings.keepAwake) requestWebWakeLock();
    else releaseWebWakeLock();
  }

  function selectChromeTheme(id) {
    if (CHROME_THEMES.indexOf(id) === -1 || settings.chromeTheme === id) return;
    settings.chromeTheme = id;
    saveSettings();
    applyChromeTheme();
    applySystemBarsStyle();
    renderSettings();
  }

  // Set the root attribute as early as possible (before the shell UI mounts
  // and before first paint) so the saved theme never flashes the wrong palette.
  applyChromeTheme();

  /* ================================================================== *
   * Home-screen widget theme sync (v1.7.0)
   * Pushes the chrome theme (settings.chromeTheme || "midnight") to the
   * native OpenCalcWidget plugin. Other features can rely on saveSettings(),
   * dispatch `oc-theme-changed` on window/document (event.detail: theme
   * string, { theme }, or omitted), or call window.syncWidgetTheme(theme?).
   * ================================================================== */

  let lastWidgetTheme = null;

  function normalizeWidgetTheme(value) {
    return value === "oled" || value === "light" || value === "midnight" ? value : "midnight";
  }

  function syncWidgetTheme(nextTheme) {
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

  function maybeSyncWidgetTheme() {
    try {
      syncWidgetTheme(settings.chromeTheme || "midnight");
    } catch (_) {}
  }

  try {
    window.syncWidgetTheme = syncWidgetTheme;
  } catch (_) {}

  try {
    // Capture phase on window sees `oc-theme-changed` dispatched on window, document
    // or any element exactly once.
    window.addEventListener(
      "oc-theme-changed",
      function (event) {
        const detail = event && event.detail;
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

  /* ================================================================== *
   * Access to the calculator app's own state (same-page globals)
   * ================================================================== */

  function getModels() {
    try {
      return typeof CALCULATOR_MODELS !== "undefined" && Array.isArray(CALCULATOR_MODELS)
        ? CALCULATOR_MODELS
        : [];
    } catch (_) {
      return [];
    }
  }

  function getState() {
    try {
      return typeof state !== "undefined" && state ? state : null;
    } catch (_) {
      return null;
    }
  }

  function switchModelSafe(id) {
    try {
      if (typeof switchModel === "function") {
        switchModel(id);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function setThemeSafe(id) {
    try {
      if (typeof setTheme === "function") {
        setTheme(id);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function saveAppState() {
    try {
      if (typeof save === "function") save();
    } catch (_) {}
  }

  function getHistoryCount() {
    const st = getState();
    if (st && Array.isArray(st.history)) return st.history.length;
    try {
      const raw = localStorage.getItem(WORKBENCH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.history)) return parsed.history.length;
      }
    } catch (_) {}
    return 0;
  }

  function clearHistory() {
    const st = getState();
    if (st && Array.isArray(st.history) && st.history.length) {
      st.history = [];
      saveAppState();
    }
    try {
      const raw = localStorage.getItem(WORKBENCH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.history) && parsed.history.length) {
          parsed.history = [];
          localStorage.setItem(WORKBENCH_KEY, JSON.stringify(parsed));
        }
      }
    } catch (_) {}
  }

  function storageBytes() {
    let total = 0;
    try {
      [WORKBENCH_KEY, SETTINGS_KEY].forEach(function (key) {
        const value = localStorage.getItem(key);
        if (value) total += value.length * 2; // localStorage stores UTF-16 code units
      });
    } catch (_) {}
    return total;
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function rememberCurrentCalculator() {
    const st = getState();
    if (!st) return;
    settings.model = st.model;
    settings.themes[st.model] = st.theme;
    if (settings.rememberModelPrefs) captureActiveModelPrefs();
    saveSettings();
  }

  /* ================================================================== *
   * Haptics
   * ================================================================== */

  const TICK_KEYS = new Set(["shift", "alpha", "up", "down", "left", "right", "menu", "optn"]);
  const HEAVY_KEYS = new Set(["ac", "on"]);
  const TOOLBAR_SELECTOR =
    ".studio-bar button, .dd-menu button, #dialog button, .shortcuts-close, .backside-close, .backside-trigger";

  let lastHapticAt = -1e9;

  function rawHaptic(kind) {
    if (!NATIVE) {
      // Web best-effort fallback: Vibration API where supported (Android Chrome).
      try {
        if (typeof navigator.vibrate === "function") {
          const t = (settings.hapticStrength - 1) / 4;
          const ms =
            kind === "heavy" ? 24 + 14 * t : kind === "tick" ? 8 + 7 * t : 15 + 12 * t;
          navigator.vibrate(Math.max(1, Math.round(ms)));
        }
      } catch (_) {}
      return;
    }
    callNative("HapticEngine", "play", { kind: kind, strength: settings.hapticStrength });
  }

  function haptic(kind) {
    if (!settings.haptics) return;
    const now = performance.now();
    // pointerdown + click can arrive back-to-back on some devices; never double-fire.
    if (now - lastHapticAt < 14) return;
    lastHapticAt = now;
    rawHaptic(kind);
  }

  let previewTimer = 0;
  function previewStrength() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(function () {
      if (!settings.haptics) return;
      lastHapticAt = performance.now();
      rawHaptic("click");
    }, 40);
  }

  // Press feedback fires on pointerdown, like a physical key.
  document.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest("#oc-sheet")) return; // sheet handles its own controls

      const keyButton = target.closest("#keypad button[data-key]");
      if (keyButton) {
        const key = keyButton.dataset.key || "";
        if (TICK_KEYS.has(key)) haptic("tick");
        else if (HEAVY_KEYS.has(key)) haptic("heavy");
        else haptic("click");
        return;
      }

      if (target.closest("#oc-settings-btn, " + TOOLBAR_SELECTOR)) haptic("tick");
    },
    true
  );

  // Equals -> confirm / reject once the result is on screen.
  const dialog = document.getElementById("dialog");
  const answerEl = document.getElementById("answer");
  let resultTimer = 0;

  function resultState() {
    const answer = answerEl ? answerEl.textContent.trim() : "";
    const panel = dialog && dialog.open ? dialog.dataset.panel || "open" : "";
    return answer + "\u0001" + panel;
  }

  function resultIsError() {
    if (dialog && dialog.open) {
      const panel = dialog.dataset.panel || "";
      const titleEl = document.getElementById("dialog-title");
      const title = titleEl ? titleEl.textContent || "" : "";
      if (panel === "error" || /ERROR/i.test(title)) return true;
    }
    return !!(answerEl && /ERROR/i.test(answerEl.textContent));
  }

  function scheduleResultCheck(before) {
    clearTimeout(resultTimer);
    resultTimer = setTimeout(function () {
      if (resultState() === before) return;
      if (resultIsError()) haptic("reject");
      else if (answerEl && answerEl.textContent.trim()) haptic("confirm");
    }, 70);
  }

  // Capture phase runs before the calculator's own click handler (pre-"=" state).
  document.addEventListener(
    "click",
    function (event) {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (!target.closest('#keypad button[data-key="equals"]')) return;
      scheduleResultCheck(resultState());
    },
    true
  );

  // Physical / Bluetooth keyboard haptics.
  const KEYBOARD_TICK = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "Escape",
    "F1",
    "F2",
    "F3",
    "Tab",
  ]);
  const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "OS"]);

  document.addEventListener(
    "keydown",
    function (event) {
      if (settingsOpen) return; // window capture handler deals with modal keys
      if (!settings.haptics || !settings.hapticKeyboard) return;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key;
      if (!key || MODIFIER_KEYS.has(key)) return;

      const target = event.target;
      if (
        target instanceof Element &&
        target.id !== "expression" &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }

      if (KEYBOARD_TICK.has(key)) {
        haptic("tick");
        return;
      }

      haptic("click");
      if (key === "Enter" || key === "=") {
        const active = document.activeElement;
        const otherButton =
          active &&
          active.matches &&
          active.matches("#keypad button, #dialog button, .studio-bar button") &&
          !active.matches('#keypad button[data-key="equals"]');
        if (!otherButton) scheduleResultCheck(resultState());
      }
    },
    true
  );

  /* ================================================================== *
   * Sound toggle (wraps the calculator's error beep)
   * ================================================================== */

  (function wrapErrorSound() {
    try {
      if (typeof window.playErrorSound !== "function") return;
      if (window.playErrorSound.__ocWrapped) return;
      const original = window.playErrorSound;
      const wrapped = function () {
        if (settings.sound && original) return original.apply(this, arguments);
      };
      wrapped.__ocWrapped = true;
      window.playErrorSound = wrapped;
    } catch (_) {}
  })();

  /* ================================================================== *
   * System UI (edge-to-edge immersive toggle)
   * ================================================================== */

  function applyImmersive() {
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
   * Injected UI: gear button + settings sheet
   * ================================================================== */

  // Solid cog that takes the place of the final "O" in the CASIO wordmark (CASI⚙).
  // Filled shape + currentColor so it matches the heavy brand lettering and the
  // brand colour of every model / colour edition.
  const GEAR_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="currentColor" fill-rule="evenodd" d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94L14.4 2.81c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41L9.25 5.35c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>' +
    "</svg>";

  const CLOSE_SVG =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M6 6l12 12M18 6L6 18"/>' +
    "</svg>";

  const BACK_SVG =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M14.5 5.5 8 12l6.5 6.5"/>' +
    "</svg>";

  const SEARCH_SVG =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4.4 4.4"/>' +
    "</svg>";

  const COPY_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="8.5" y="8.5" width="11" height="12" rx="2.2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/>' +
    "</svg>";

  const TRASH_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7M10.2 11v4.5M13.8 11v4.5"/>' +
    "</svg>";

  const SHARE_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/>' +
    '<path d="m8.3 10.7 7.4-4.3M8.3 13.3l7.4 4.3"/>' +
    "</svg>";

  const EXPR_SVG =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M5 7h14M5 12h9M5 17h11"/>' +
    "</svg>";

  const CLOCK_SVG =
    '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.1 2"/>' +
    "</svg>";

  const CHECK_SVG =
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="m5 12.5 4.5 4.5L19 7.5"/>' +
    "</svg>";

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // The gear takes the place of the final "O" in the CASIO wordmark (CASI⚙).
  // It inherits the brand colour/typography of the active model + edition, so it
  // always matches the calculator's finish and never adds a separate button.
  const deviceEl = document.querySelector(".device");
  const gearBtn = el("button", "oc-settings-btn");
  gearBtn.type = "button";
  gearBtn.id = "oc-settings-btn";
  gearBtn.setAttribute("aria-label", "Settings");
  gearBtn.setAttribute("aria-haspopup", "dialog");
  gearBtn.setAttribute("aria-expanded", "false");
  gearBtn.title = "Settings";
  gearBtn.innerHTML = GEAR_SVG;

  function mountBrandGear() {
    const brand = document.getElementById("brand-text");
    if (!brand) {
      if (deviceEl && gearBtn.parentElement !== deviceEl) deviceEl.append(gearBtn);
      return;
    }
    if (gearBtn.parentElement === brand) return;
    const label = (brand.textContent || "").replace(/\s+/g, "");
    const base = /o$/i.test(label) ? label.slice(0, -1) : label;
    brand.textContent = "";
    brand.append(document.createTextNode(base), gearBtn);
  }

  // syncHardwareChrome() rewrites #brand-text on every model/edition switch; wrap it
  // so the gear is mounted again synchronously right after the wordmark is rebuilt.
  try {
    if (typeof window.syncHardwareChrome === "function" && !window.syncHardwareChrome.__ocWrapped) {
      const originalSync = window.syncHardwareChrome;
      const wrappedSync = function () {
        const result = originalSync.apply(this, arguments);
        mountBrandGear();
        try {
          syncUpdateIndicators();
        } catch (_) {}
        return result;
      };
      wrappedSync.__ocWrapped = true;
      window.syncHardwareChrome = wrappedSync;
    }
  } catch (_) {}
  mountBrandGear();

  const backdrop = el("div", "oc-sheet-backdrop");
  backdrop.id = "oc-backdrop";
  backdrop.hidden = true;

  const sheet = el("section", "oc-sheet");
  sheet.id = "oc-sheet";
  sheet.hidden = true;
  sheet.tabIndex = -1;
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "oc-sheet-title");
  sheet.innerHTML =
    '<header class="oc-sheet-head">' +
    '<div class="oc-head-left">' +
    '<button type="button" class="oc-icon-btn oc-back-btn" id="oc-history-back" aria-label="Back to settings" data-oc-action="history-back" data-oc-haptic="tick" hidden>' +
    BACK_SVG +
    "</button>" +
    "<div>" +
    '<h2 id="oc-sheet-title">Settings</h2>' +
    '<p class="oc-sheet-sub" id="oc-sheet-sub">OpenCalc 991-EX</p>' +
    "</div>" +
    "</div>" +
    '<button type="button" class="oc-icon-btn" id="oc-sheet-close" aria-label="Close settings" data-oc-action="close" data-oc-haptic="tick">' +
    CLOSE_SVG +
    "</button>" +
    "</header>" +
    '<div class="oc-sheet-body" id="oc-sheet-body"></div>';

  document.body.append(backdrop, sheet);
  const sheetBody = sheet.querySelector("#oc-sheet-body");

  let settingsOpen = false;
  let closeTimer = 0;
  let resetArmedUntil = 0;
  let resetTimer = 0;
  // History browser (v1.2.0)
  let historyView = false;
  let historyQuery = "";
  let historyArmedClearUntil = 0;
  let historyClearTimer = 0;
  // Settings backup / restore + per-model memory (v1.6.0)
  let pendingRestore = null;
  let backupImportBusy = false;
  let backupExportBusy = false;
  let modelPrefsArmedUntil = 0;
  let modelPrefsTimer = 0;
  // What's new release-notes sub-view (v1.8.0)
  let whatsNewView = false;

  gearBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    // A pointer click synthesised by the long-press gesture must not also open
    // Settings. Keyboard activation (Enter/Space) reports detail === 0 and is
    // never suppressed.
    if (suppressGearClick && event.detail !== 0) {
      suppressGearClick = false;
      event.preventDefault();
      return;
    }
    suppressGearClick = false;
    if (quickSheetOpen) return;
    openSettings();
  });

  backdrop.addEventListener("click", function () {
    closeSettings();
  });

  function blurSheetInputs() {
    try {
      const active = document.activeElement;
      if (active && sheet.contains(active) && typeof active.blur === "function") active.blur();
    } catch (_) {}
  }

  function openSettings() {
    if (settingsOpen) return;
    closeResultBar(false);
    if (quickSheetOpen) closeQuickSheet(false);
    settingsOpen = true;
    historyView = false;
    whatsNewView = false;
    historyQuery = "";
    historyArmedClearUntil = 0;
    pendingRestore = null;
    modelPrefsArmedUntil = 0;
    clearTimeout(modelPrefsTimer);
    clearTimeout(closeTimer);
    renderSettings();
    backdrop.hidden = false;
    sheet.hidden = false;
    gearBtn.setAttribute("aria-expanded", "true");
    requestAnimationFrame(function () {
      if (!settingsOpen) return;
      backdrop.classList.add("oc-show");
      sheet.classList.add("oc-show");
      try {
        sheet.focus({ preventScroll: true });
      } catch (_) {}
    });
    // Quietly look for a newer GitHub release (respects the auto-check toggle and 24 h cache).
    maybeAutoCheckUpdates();
  }

  function closeSettings() {
    if (!settingsOpen) return;
    blurSheetInputs();
    settingsOpen = false;
    gearBtn.setAttribute("aria-expanded", "false");
    backdrop.classList.remove("oc-show");
    sheet.classList.remove("oc-show");
    clearTimeout(closeTimer);
    closeTimer = setTimeout(function () {
      if (settingsOpen) return;
      backdrop.hidden = true;
      sheet.hidden = true;
    }, 200);
    try {
      gearBtn.focus({ preventScroll: true });
    } catch (_) {}
  }

  function exitHistoryView() {
    if (!historyView && !whatsNewView) return;
    blurSheetInputs();
    historyView = false;
    whatsNewView = false;
    historyQuery = "";
    historyArmedClearUntil = 0;
    clearTimeout(historyClearTimer);
    renderSettings();
  }

  function leaveHistoryForCalculator() {
    blurSheetInputs();
    historyView = false;
    whatsNewView = false;
    historyQuery = "";
    historyArmedClearUntil = 0;
    clearTimeout(historyClearTimer);
    closeSettings();
  }

  /* ================================================================== *
   * App version & GitHub release updater
   * ================================================================== */

  const UPDATE_REPO = (typeof window.__OC_UPDATE_REPO__ === "string" && window.__OC_UPDATE_REPO__) || "Atik203/OpenCalc-Android";
  const appInfo = {
    versionName: (typeof window.__OC_APP_VERSION__ === "string" && window.__OC_APP_VERSION__) || "1.8.0",
    versionCode: 0,
  };
  const updateState = {
    status: "idle", // idle | checking | uptodate | available | error | downloading | installer
    latest: null, // { tag, version, notes, body, apkUrl, apkName, apkSize, publishedAt, sha256, releaseUrl }
    message: "",
    progress: 0,
    needPermission: false,
    verified: false, // true only after the native plugin matched the SHA-256 digest
  };
  const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
  // In-memory only: "Remind me later" hides the update dot until the next cold launch.
  let updateSnoozeVersion = "";

  function updateBusy() {
    return updateState.status === "checking" || updateState.status === "downloading";
  }

  function errorText(err, fallback) {
    if (err && typeof err === "object" && err.message) return String(err.message);
    if (err === undefined || err === null || err === "") return fallback || "Update failed";
    return String(err);
  }

  function parseVersion(value) {
    const clean = String(value || "")
      .trim()
      .replace(/^v/i, "")
      .split(/[-+]/)[0];
    const parts = clean.split(".").map(function (p) {
      const n = parseInt(p, 10);
      return isFinite(n) ? n : 0;
    });
    while (parts.length < 3) parts.push(0);
    return parts;
  }

  function compareVersions(a, b) {
    const pa = parseVersion(a);
    const pb = parseVersion(b);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i] || 0;
      const y = pb[i] || 0;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  function formatMB(bytes) {
    if (!bytes) return "";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function releaseNotesExcerpt(body) {
    const text = String(body || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#*_>`|-]/g, " ")
      .replace(/\r/g, "")
      .replace(/\n+/g, " · ")
      .replace(/\s+/g, " ")
      .replace(/^[\s·]+|[\s·]+$/g, "");
    return text.length > 190 ? text.slice(0, 187).trim() + "…" : text;
  }

  // GitHub Releases assets publish `digest: "sha256:<64 hex>"` (v1.2.0+).
  function normalizeSha256(value) {
    const raw = String(value || "").trim().toLowerCase();
    const prefixed = /^sha256:([0-9a-f]{64})$/.exec(raw);
    if (prefixed) return prefixed[1];
    return /^[0-9a-f]{64}$/.test(raw) ? raw : "";
  }

  function isValidSha256(value) {
    return /^[0-9a-f]{64}$/.test(String(value || ""));
  }

  function findApkAsset(assets, version) {
    const stable = ("OpenCalc-" + version + "-release.apk").toLowerCase();
    return (
      assets.find(function (a) {
        return String((a && a.name) || "").toLowerCase() === stable;
      }) ||
      assets.find(function (a) {
        return /release.*\.apk$/i.test((a && a.name) || "");
      }) ||
      assets.find(function (a) {
        return /\.apk$/i.test((a && a.name) || "") && !/debug/i.test((a && a.name) || "");
      })
    );
  }

  function isVersionSkipped(version) {
    return !!(settings.skippedVersion && version && compareVersions(version, settings.skippedVersion) === 0);
  }

  function isVersionSnoozed(version) {
    return !!(updateSnoozeVersion && version && compareVersions(version, updateSnoozeVersion) === 0);
  }

  // True only when a newer, non-skipped, non-snoozed update is ready to show.
  function hasUpdateToShow() {
    const latest = updateState.latest;
    if (!latest || !latest.version) return false;
    if (
      updateState.status !== "available" &&
      updateState.status !== "downloading" &&
      updateState.status !== "installer"
    ) {
      return false;
    }
    if (compareVersions(latest.version, appInfo.versionName) <= 0) return false;
    if (isVersionSkipped(latest.version) || isVersionSnoozed(latest.version)) return false;
    return true;
  }

  // Keeps the tiny gear dot and the Settings → Updates heading dot in sync.
  function syncUpdateIndicators() {
    const show = hasUpdateToShow();
    try {
      gearBtn.classList.toggle("oc-has-update", show);
    } catch (_) {}
    try {
      const headingDot = document.getElementById("oc-updates-dot");
      if (headingDot) headingDot.hidden = !show;
    } catch (_) {}
  }

  function formatLastChecked(ms) {
    const value = Number(ms) || 0;
    if (!value) return "Never";
    const diff = Date.now() - value;
    if (diff >= 0 && diff < 45 * 1000) return "Just now";
    if (diff >= 0 && diff < 60 * 60 * 1000) {
      return Math.max(1, Math.round(diff / 60000)) + " min ago";
    }
    if (diff >= 0 && diff < 24 * 60 * 60 * 1000) {
      return Math.max(1, Math.round(diff / 3600000)) + " hr ago";
    }
    try {
      return new Date(value).toLocaleString();
    } catch (_) {
      return new Date(value).toISOString();
    }
  }

  // Persist every completed attempt (including network failures) so a broken
  // connection cannot trigger an automatic request on every launch or sheet open.
  function markUpdateCheckCompleted() {
    settings.lastUpdateCheck = Date.now();
    saveSettings();
  }

  function maybeAutoCheckUpdates() {
    if (!settings.autoUpdateCheck) return;
    if (updateBusy()) return;
    const last = Number(settings.lastUpdateCheck) || 0;
    const elapsed = Date.now() - last;
    // Respect the 24 h cache; if the clock moved backwards, allow a fresh check.
    if (last > 0 && elapsed >= 0 && elapsed < UPDATE_CHECK_INTERVAL_MS) return;
    checkForUpdates(false);
  }

  function checkForUpdates(manual) {
    if (updateBusy()) return;
    const quiet = !manual;
    const previousStatus = updateState.status;
    const previousMessage = updateState.message;
    updateState.status = "checking";
    updateState.needPermission = false;
    updateState.verified = false;
    updateState.message = "";
    syncUpdateIndicators();
    if (settingsOpen) renderSettings();

    fetch("https://api.github.com/repos/" + UPDATE_REPO + "/releases/latest", {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (release) {
        const tag = String((release && release.tag_name) || "");
        if (!tag) throw new Error("No release tag");
        const version = tag.replace(/^v/i, "");
        const assets = Array.isArray(release.assets) ? release.assets : [];
        const apk = findApkAsset(assets, version);
        if (compareVersions(tag, appInfo.versionName) > 0 && apk) {
          const digest = normalizeSha256(apk.digest);
          updateState.status = "available";
          updateState.latest = {
            tag: tag,
            version: version,
            notes: releaseNotesExcerpt(release.body),
            body: String((release && release.body) || ""),
            apkUrl: apk.browser_download_url,
            apkName: apk.name,
            apkSize: formatMB(apk.size),
            publishedAt: release.published_at || "",
            // Empty when the asset has no valid digest: install stays blocked.
            sha256: digest,
            releaseUrl:
              typeof release.html_url === "string" && /^https:\/\//i.test(release.html_url)
                ? release.html_url
                : "",
          };
        } else {
          updateState.status = "uptodate";
          updateState.latest = null;
        }
        updateState.message = "";
        markUpdateCheckCompleted();
        if (manual) {
          lastHapticAt = -1e9;
          showToast(updateState.status === "available" ? "Update available: " + tag : "You're up to date");
        }
        syncUpdateIndicators();
        if (settingsOpen) renderSettings();
      })
      .catch(function (err) {
        markUpdateCheckCompleted();
        if (quiet) {
          // Background auto-check: swallow offline/network errors with no error row.
          updateState.status = previousStatus === "checking" ? "idle" : previousStatus;
          updateState.message = previousMessage;
        } else {
          updateState.status = "error";
          updateState.message = errorText(err, "Update check failed");
        }
        syncUpdateIndicators();
        if (settingsOpen) renderSettings();
      });
  }

  function installUpdate() {
    const latest = updateState.latest;
    if (!latest || !latest.apkUrl || updateBusy()) return;
    if (!isValidSha256(latest.sha256)) {
      updateState.status = "available";
      updateState.message = "This release has no valid SHA-256 digest, so the update cannot be verified.";
      if (settingsOpen) renderSettings();
      return;
    }
    if (!NATIVE) {
      // Web edition: open the GitHub release / APK download instead of the native installer.
      const target = latest.releaseUrl || latest.apkUrl;
      try {
        window.open(target, "_blank", "noopener");
      } catch (_) {
        try {
          window.location.href = target;
        } catch (_) {}
      }
      showToast("Opening GitHub release…");
      return;
    }
    nativeCall("AppUpdater", "canInstall", {})
      .then(function (res) {
        if (!res || !res.allowed) {
          updateState.needPermission = true;
          if (settingsOpen) renderSettings();
          callNative("AppUpdater", "openInstallSettings", {});
          return;
        }
        updateState.needPermission = false;
        updateState.status = "downloading";
        updateState.progress = 0;
        updateState.message = "";
        updateState.verified = false;
        if (settingsOpen) renderSettings();
        return nativeCall("AppUpdater", "downloadAndInstall", {
          url: latest.apkUrl,
          sha256: latest.sha256,
        }).then(function (result) {
          // Never claim a verified download unless the native digest check passed.
          if (!result || result.verified !== true) {
            throw new Error("Download could not be verified (checksum missing)");
          }
          updateState.status = "installer";
          updateState.verified = true;
          lastHapticAt = -1e9;
          haptic("confirm");
          syncUpdateIndicators();
          if (settingsOpen) renderSettings();
        });
      })
      .catch(function (err) {
        updateState.status = "error";
        updateState.verified = false;
        updateState.message = errorText(err, "Download failed");
        syncUpdateIndicators();
        if (settingsOpen) renderSettings();
      });
  }

  // Download progress events from the native updater plugin.
  try {
    if (Cap && typeof Cap.addListener === "function") {
      Cap.addListener("AppUpdater", "downloadProgress", function (data) {
        const percent = Math.max(0, Math.min(100, Math.round((data && data.percent) || 0)));
        updateState.progress = percent;
        if (settingsOpen && updateState.status === "downloading") {
          const btn = sheet.querySelector('[data-oc-action="install-update"]');
          if (btn) btn.textContent = "Downloading… " + percent + "%";
          const bar = sheet.querySelector(".oc-update-bar > span");
          if (bar) bar.style.width = percent + "%";
        }
      });
    }
  } catch (_) {}

  /* ---------------- Settings rendering ---------------- */

  function buildSwitchRow(key, label, desc, hapticKind) {
    const on = !!settings[key];
    const row = el("div", "oc-row");
    const text = el("div", "oc-row-text");
    text.append(el("span", "oc-row-label", label), el("span", "oc-row-desc", desc));
    const sw = el("button", "oc-switch" + (on ? " oc-on" : ""));
    sw.type = "button";
    sw.setAttribute("role", "switch");
    sw.setAttribute("aria-checked", String(on));
    sw.setAttribute("aria-label", label);
    sw.dataset.ocAction = "toggle";
    sw.dataset.key = key;
    sw.dataset.ocHaptic = hapticKind || "tick";
    sw.append(el("span", "oc-switch-thumb"));
    row.append(text, sw);
    return row;
  }

  function buildStrengthRow() {
    const row = el("div", "oc-row oc-row-col" + (settings.haptics ? "" : " oc-dim"));
    const head = el("div", "oc-row-head");
    head.append(el("span", "oc-row-label", "Haptic strength"));
    head.append(el("span", "oc-value", STRENGTH_LABELS[settings.hapticStrength] || "Standard"));
    const slider = el("input", "oc-slider");
    slider.type = "range";
    slider.min = "1";
    slider.max = "5";
    slider.step = "1";
    slider.value = String(settings.hapticStrength);
    slider.dataset.ocAction = "strength";
    slider.dataset.ocHaptic = "click";
    slider.setAttribute("aria-label", "Haptic strength");
    slider.style.setProperty("--fill", ((settings.hapticStrength - 1) / 4) * 100 + "%");
    const scale = el("div", "oc-scale");
    scale.append(el("span", "", "Light"), el("span", "", "Max"));
    row.append(head, slider, scale);
    return row;
  }

  function buildAppearanceRow() {
    const row = el("div", "oc-row oc-row-col");
    const head = el("div", "oc-row-head");
    head.append(
      el("span", "oc-row-label", "Appearance"),
      el("span", "oc-value", chromeThemeLabel(settings.chromeTheme))
    );
    const grid = el("div", "oc-theme-grid");
    CHROME_THEME_OPTIONS.forEach(function (opt) {
      const selected = settings.chromeTheme === opt.id;
      const b = el("button", "oc-theme-opt" + (selected ? " oc-selected" : ""));
      b.type = "button";
      b.dataset.ocAction = "chrome-theme";
      b.dataset.id = opt.id;
      b.dataset.ocHaptic = "click";
      b.setAttribute("aria-pressed", String(selected));
      b.setAttribute("aria-label", opt.label + " appearance");
      const sw = el("span", "oc-theme-preview");
      sw.dataset.theme = opt.id;
      sw.setAttribute("aria-hidden", "true");
      const card = el("span", "oc-theme-preview-card");
      card.append(el("span", "oc-theme-preview-row"), el("span", "oc-theme-preview-dot"));
      sw.append(el("span", "oc-theme-preview-bg"), card);
      b.append(sw, el("span", "oc-theme-opt-label", opt.label));
      grid.append(b);
    });
    row.append(head, grid);
    return row;
  }

  function buildUpdateCard() {
    const latest = updateState.latest;
    const card = el("div", "oc-update-card");
    const status = updateState.status;
    const head = el("div", "oc-update-head");
    head.append(
      el(
        "strong",
        "",
        status === "installer" ? "Installer opened" : "Update available · " + latest.tag
      )
    );
    const metaBits = [];
    if (latest.apkSize) metaBits.push(latest.apkSize);
    if (latest.version && status !== "installer") metaBits.push("you have v" + appInfo.versionName);
    if (metaBits.length) head.append(el("span", "oc-update-meta", metaBits.join(" · ")));
    card.append(head);

    if (status === "installer") {
      if (updateState.verified) {
        const badge = el("span", "oc-update-verified");
        badge.innerHTML = CHECK_SVG;
        badge.append(document.createTextNode("Verified download"));
        card.append(badge);
      }
      card.append(
        el(
          "p",
          "oc-update-notes",
          updateState.verified
            ? "SHA-256 checksum matched the GitHub release digest. Confirm the installation in the Android dialog that just opened. Your settings and history stay intact — reopen OpenCalc after it finishes."
            : "Confirm the installation in the Android dialog that just opened. Your settings and history stay intact — reopen OpenCalc after it finishes."
        )
      );
      return card;
    }

    if (latest.notes) card.append(el("p", "oc-update-notes", latest.notes));

    const digestOk = isValidSha256(latest.sha256);
    if (!digestOk) {
      card.append(
        el(
          "p",
          "oc-update-hint",
          "This release does not publish a valid SHA-256 digest, so OpenCalc blocked the download to avoid installing an unverified APK. Check again later or download from GitHub Releases."
        )
      );
    }

    if (updateState.needPermission) {
      card.append(
        el(
          "p",
          "oc-update-hint",
          "Allow “Install unknown apps” for OpenCalc on the screen that just opened, come back here and tap Install update again."
        )
      );
    }

    if (isVersionSnoozed(latest.version)) {
      card.append(
        el(
          "p",
          "oc-update-foot oc-update-snoozed",
          "Reminder snoozed until the next launch — you can still install now."
        )
      );
    }

    const bar = el("div", "oc-update-bar");
    const fill = el("span");
    fill.style.width = (updateState.progress || (status === "downloading" ? 2 : 0)) + "%";
    bar.append(fill);
    if (status === "downloading") bar.classList.add("oc-active");
    card.append(bar);

    const actions = el("div", "oc-update-actions");
    const installLabel = !digestOk
      ? "Install blocked"
      : status === "downloading"
        ? "Downloading… " + Math.round(updateState.progress || 0) + "%"
        : status === "error" && updateState.message
          ? "Install update (retry)"
          : "Install update";
    let finalInstallLabel = installLabel;
    if (!NATIVE && digestOk) {
      finalInstallLabel = installLabel
        .replace("Install update", "Download APK")
        .replace("Install blocked", "Download blocked");
    }
    const btn = el("button", "oc-btn oc-btn-primary oc-update-btn", finalInstallLabel);
    btn.type = "button";
    btn.dataset.ocAction = "install-update";
    btn.dataset.ocHaptic = "click";
    btn.disabled = status === "downloading" || !digestOk;
    actions.append(btn);

    const secondary = el("div", "oc-update-secondary");
    const whatsNewBtn = el("button", "oc-btn", "What's new");
    whatsNewBtn.type = "button";
    whatsNewBtn.dataset.ocAction = "whats-new";
    whatsNewBtn.dataset.ocHaptic = "tick";
    const remindBtn = el("button", "oc-btn", "Remind me later");
    remindBtn.type = "button";
    remindBtn.dataset.ocAction = "remind-later";
    remindBtn.dataset.ocHaptic = "tick";
    remindBtn.disabled = status === "downloading";
    const skipBtn = el("button", "oc-btn", "Skip this version");
    skipBtn.type = "button";
    skipBtn.dataset.ocAction = "skip-version";
    skipBtn.dataset.ocHaptic = "tick";
    skipBtn.disabled = status === "downloading";
    secondary.append(whatsNewBtn, remindBtn, skipBtn);
    actions.append(secondary);
    card.append(actions);

    card.append(
      el(
        "p",
        "oc-update-foot",
        NATIVE
          ? "Downloads the signed APK from GitHub Releases and verifies its SHA-256 digest before Android asks you to confirm the install."
          : "Opens the GitHub Release page to download the signed APK for Android."
      )
    );
    return card;
  }

  /* ================================================================== *
   * What's new — safe markdown-ish release notes renderer (v1.8.0)
   * Builds DOM nodes only (never assigns raw HTML), so release notes
   * cannot inject markup or scripts.
   * ================================================================== */

  function appendInlineMarkdown(parent, text) {
    const src = String(text || "");
    const re =
      /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g;
    let last = 0;
    let match;
    while ((match = re.exec(src))) {
      if (match.index > last) parent.append(document.createTextNode(src.slice(last, match.index)));
      if (match[1] !== undefined) {
        parent.append(el("code", "oc-md-code", match[1]));
      } else if (match[2] !== undefined) {
        let safe = false;
        try {
          const parsed = new URL(match[3]);
          safe = parsed.protocol === "https:" || parsed.protocol === "http:";
        } catch (_) {}
        if (safe) {
          const link = el("a", "oc-md-link", match[2]);
          link.href = match[3];
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          parent.append(link);
        } else {
          parent.append(document.createTextNode(match[0]));
        }
      } else if (match[4] !== undefined) {
        parent.append(el("strong", "", match[4]));
      } else if (match[5] !== undefined) {
        parent.append(el("strong", "", match[5]));
      } else if (match[6] !== undefined) {
        parent.append(el("em", "", match[6]));
      } else if (match[8] !== undefined) {
        if (match[7]) parent.append(document.createTextNode(match[7]));
        parent.append(el("em", "", match[8]));
      }
      last = re.lastIndex;
    }
    if (last < src.length) parent.append(document.createTextNode(src.slice(last)));
  }

  function renderMarkdownBlocks(container, markdown) {
    const src = String(markdown || "")
      .replace(/\r\n?/g, "\n")
      .slice(0, 20000);
    const lines = src.split("\n");
    let i = 0;
    let paragraph = [];
    let listEl = null;
    let listType = "";

    function flushParagraph() {
      if (!paragraph.length) return;
      const p = el("p", "oc-md-p");
      paragraph.forEach(function (line, idx) {
        const hardBreak = / {2,}$|\\$/.test(line);
        const content = line.replace(/ {2,}$/, "").replace(/\\$/, "");
        appendInlineMarkdown(p, content);
        if (idx < paragraph.length - 1) {
          if (hardBreak) p.append(el("br"));
          else p.append(document.createTextNode(" "));
        }
      });
      container.append(p);
      paragraph = [];
    }

    function closeList() {
      listEl = null;
      listType = "";
    }

    while (i < lines.length) {
      const line = lines[i];

      if (/^\s*```/.test(line)) {
        flushParagraph();
        closeList();
        const codeLines = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const pre = el("pre", "oc-md-pre");
        pre.append(el("code", "", codeLines.join("\n")));
        container.append(pre);
        continue;
      }

      if (!line.trim()) {
        flushParagraph();
        closeList();
        i++;
        continue;
      }

      const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) {
        flushParagraph();
        closeList();
        const level = heading[1].length;
        const tag = level === 1 ? "h3" : level === 2 ? "h4" : "h5";
        const h = el(tag, "oc-md-h oc-md-h" + Math.min(level, 4));
        appendInlineMarkdown(h, heading[2]);
        container.append(h);
        i++;
        continue;
      }

      if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
        flushParagraph();
        closeList();
        container.append(el("hr", "oc-md-hr"));
        i++;
        continue;
      }

      if (/^\s{0,3}>\s?/.test(line)) {
        flushParagraph();
        closeList();
        const quoteLines = [];
        while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
          i++;
        }
        const quote = el("blockquote", "oc-md-quote");
        const qp = el("p", "oc-md-p");
        quoteLines.forEach(function (ql, idx) {
          if (idx) qp.append(el("br"));
          appendInlineMarkdown(qp, ql);
        });
        quote.append(qp);
        container.append(quote);
        continue;
      }

      const ul = /^\s{0,3}[-*•]\s+(.*)$/.exec(line);
      if (ul) {
        flushParagraph();
        if (!listEl || listType !== "ul") {
          listEl = el("ul", "oc-md-list");
          listType = "ul";
          container.append(listEl);
        }
        const li = el("li");
        appendInlineMarkdown(li, ul[1]);
        listEl.append(li);
        i++;
        continue;
      }

      const ol = /^\s{0,3}\d+[.)]\s+(.*)$/.exec(line);
      if (ol) {
        flushParagraph();
        if (!listEl || listType !== "ol") {
          listEl = el("ol", "oc-md-list oc-md-ol");
          listType = "ol";
          container.append(listEl);
        }
        const li = el("li");
        appendInlineMarkdown(li, ol[1]);
        listEl.append(li);
        i++;
        continue;
      }

      closeList();
      paragraph.push(line);
      i++;
    }
    flushParagraph();
  }

  function renderWhatsNewView() {
    sheetBody.dataset.view = "whatsnew";
    const latest = updateState.latest;
    const version = latest && latest.version ? latest.version : appInfo.versionName;
    const titleEl = document.getElementById("oc-sheet-title");
    const subEl = document.getElementById("oc-sheet-sub");
    const backBtn = document.getElementById("oc-history-back");
    if (titleEl) titleEl.textContent = "What's new";
    if (subEl) subEl.textContent = "OpenCalc v" + version;
    if (backBtn) backBtn.hidden = false;

    const frag = document.createDocumentFragment();
    const wrap = el("div", "oc-whatsnew");
    const md = el("div", "oc-md");
    const bodyText = latest ? String(latest.body || "").trim() : "";
    if (bodyText) {
      renderMarkdownBlocks(md, bodyText);
    } else if (latest && latest.notes) {
      md.append(el("p", "oc-md-p", latest.notes));
    } else {
      md.append(el("p", "oc-md-p", "No release notes were published for this version."));
    }
    wrap.append(md);
    if (latest && latest.releaseUrl && /^https:\/\//i.test(latest.releaseUrl)) {
      const foot = el("p", "oc-whatsnew-foot");
      const link = el("a", "oc-md-link", "View release on GitHub");
      link.href = latest.releaseUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      foot.append(link);
      wrap.append(foot);
    }
    frag.append(wrap);
    sheetBody.replaceChildren(frag);
    sheetBody.scrollTop = 0;
  }

  /* ================================================================== *
   * History browser (v1.2.0)
   * ================================================================== */

  let toastEl = null;
  let toastTimer = 0;

  function showToast(message) {
    if (!toastEl) {
      toastEl = el("div", "oc-toast");
      toastEl.id = "oc-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.append(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add("oc-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("oc-show");
    }, 1900);
  }

  function legacyCopy(value) {
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement("textarea");
        ta.value = value;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        if (ok) resolve();
        else reject(new Error("Copy failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function copyToClipboard(text) {
    const value = String(text == null ? "" : text);
    if (!value) return Promise.reject(new Error("Nothing to copy"));
    // Last-resort native clipboard (SharePlugin.copyText) when both the async
    // Clipboard API and execCommand fallback are unavailable.
    const viaNative = function () {
      if (!NATIVE) return Promise.reject(new Error("Copy failed"));
      return nativeCall("Share", "copyText", { text: value }).then(function (res) {
        if (res && res.ok === false) throw new Error("Copy failed");
        return res;
      });
    };
    const viaLegacy = function () {
      return legacyCopy(value).catch(viaNative);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(value).catch(viaLegacy);
    }
    return viaLegacy();
  }

  function getHistoryEntries() {
    const st = getState();
    return st && Array.isArray(st.history) ? st.history : [];
  }

  function updateHistoryHeader() {
    const count = getHistoryCount();
    const titleEl = document.getElementById("oc-sheet-title");
    const subEl = document.getElementById("oc-sheet-sub");
    const backBtn = document.getElementById("oc-history-back");
    if (titleEl) titleEl.textContent = "History";
    if (subEl) {
      subEl.textContent = count
        ? count + " saved " + (count === 1 ? "calculation" : "calculations")
        : "No saved calculations";
    }
    if (backBtn) backBtn.hidden = false;
  }

  function renderHistoryView() {
    sheetBody.dataset.view = "history";
    updateHistoryHeader();

    const total = getHistoryEntries().length;
    const frag = document.createDocumentFragment();

    const searchWrap = el("div", "oc-history-search");
    const searchIcon = el("span", "oc-history-search-icon");
    searchIcon.innerHTML = SEARCH_SVG;
    const input = el("input", "oc-history-input");
    input.id = "oc-history-search";
    input.type = "search";
    input.inputMode = "search";
    input.enterKeyHint = "search";
    input.placeholder = "Search expression or result";
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", "Search history");
    input.value = historyQuery;
    const clearSearch = el("button", "oc-history-search-clear");
    clearSearch.type = "button";
    clearSearch.id = "oc-history-search-clear";
    clearSearch.setAttribute("aria-label", "Clear search");
    clearSearch.dataset.ocAction = "history-search-clear";
    clearSearch.dataset.ocHaptic = "tick";
    clearSearch.innerHTML = CLOSE_SVG;
    if (!historyQuery) clearSearch.hidden = true;
    searchWrap.append(searchIcon, input, clearSearch);
    frag.append(searchWrap);

    const meta = el("p", "oc-history-meta");
    meta.id = "oc-history-meta";
    frag.append(meta);

    const list = el("div", "oc-history-list");
    list.id = "oc-history-list";
    frag.append(list);

    const foot = el("div", "oc-history-foot");
    foot.id = "oc-history-foot";
    const hint = el("span", "oc-history-hint", "Tap an entry to put it back on the calculator.");
    const clearAll = el("button", "oc-btn", "Clear all");
    clearAll.type = "button";
    clearAll.id = "oc-history-clear-all";
    clearAll.dataset.ocAction = "history-clear-all";
    clearAll.dataset.ocHaptic = "tick";
    clearAll.disabled = total === 0;
    foot.append(hint, clearAll);
    frag.append(foot);

    sheetBody.replaceChildren(frag);
    sheetBody.scrollTop = 0;
    renderHistoryList();
  }

  function renderHistoryList() {
    const list = document.getElementById("oc-history-list");
    if (!list) return;
    const st = getState();
    const entries = getHistoryEntries();
    const currentMode = st ? st.mode : 0;
    const q = historyQuery.trim().toLowerCase();

    const filtered = [];
    entries.forEach(function (h, index) {
      if (!h) return;
      const label = String(h.label || h.replay || "");
      const result = String(h.text || "");
      if (q && label.toLowerCase().indexOf(q) === -1 && result.toLowerCase().indexOf(q) === -1) return;
      filtered.push({ h: h, index: index });
    });

    const meta = document.getElementById("oc-history-meta");
    if (meta) {
      if (!entries.length) {
        meta.hidden = true;
      } else if (q) {
        meta.hidden = false;
        meta.textContent =
          filtered.length + " of " + entries.length + (filtered.length === 1 ? " match" : " matches");
      } else {
        meta.hidden = false;
        meta.textContent = entries.length + (entries.length === 1 ? " calculation · newest first" : " calculations · newest first");
      }
    }

    const clearSearch = document.getElementById("oc-history-search-clear");
    if (clearSearch) clearSearch.hidden = !historyQuery;

    const foot = document.getElementById("oc-history-foot");
    if (foot) foot.hidden = entries.length === 0;
    const clearAll = document.getElementById("oc-history-clear-all");
    if (clearAll) {
      const armed = Date.now() < historyArmedClearUntil;
      clearAll.disabled = entries.length === 0;
      clearAll.textContent = armed ? "Tap again to clear all" : "Clear all";
      clearAll.classList.toggle("oc-armed", armed);
      clearAll.classList.toggle("oc-btn-danger", armed);
    }

    list.replaceChildren();

    if (!filtered.length) {
      const empty = el("div", "oc-hist-empty");
      const icon = el("div", "oc-hist-empty-icon");
      icon.innerHTML = CLOCK_SVG;
      empty.append(icon);
      if (!entries.length) {
        empty.append(
          el("strong", "", "No calculations yet"),
          el(
            "span",
            "",
            "Results you calculate on the keypad appear here. Tap an entry later to put it back on the calculator."
          )
        );
      } else {
        empty.append(
          el("strong", "", "No matches"),
          el("span", "", "No history entry contains “" + historyQuery.trim().slice(0, 40) + "”.")
        );
      }
      list.append(empty);
      return;
    }

    filtered.forEach(function (item) {
      const h = item.h;
      const replayable = typeof h.replay === "string" && h.mode === currentMode;
      const row = el("div", "oc-hist-row" + (replayable ? "" : " oc-hist-static"));
      row.dataset.index = String(item.index);

      const main = el("button", "oc-hist-main");
      main.type = "button";
      main.dataset.ocAction = replayable ? "history-recall" : "history-noop";
      main.dataset.index = String(item.index);
      main.dataset.ocHaptic = replayable ? "click" : "tick";
      if (!replayable) main.setAttribute("aria-disabled", "true");
      main.setAttribute(
        "aria-label",
        "Replay " + String(h.label || h.replay || "calculation") + ", result " + String(h.text || "")
      );

      main.append(
        el("span", "oc-hist-expr", String(h.label || h.replay || "—")),
        el("span", "oc-hist-result", String(h.text || ""))
      );

      const chips = el("span", "oc-hist-chips");
      if (h.angle) chips.append(el("span", "oc-chip", String(h.angle)));
      if (h.base != null && Number(h.base) !== 10) chips.append(el("span", "oc-chip", "Base " + h.base));
      if (!replayable) chips.append(el("span", "oc-chip oc-chip-warn", "Other mode"));
      if (chips.childNodes.length) main.append(chips);

      const side = el("div", "oc-hist-side");

      const ansBtn = el("button", "oc-hist-act oc-hist-ans", "Ans");
      ansBtn.type = "button";
      ansBtn.title = "Insert result as Ans";
      ansBtn.setAttribute("aria-label", "Insert result as Ans");
      ansBtn.dataset.ocAction = "history-ans";
      ansBtn.dataset.index = String(item.index);
      ansBtn.dataset.ocHaptic = "click";
      if (h.value === undefined || h.value === null) ansBtn.disabled = true;

      const copyBtn = el("button", "oc-hist-act");
      copyBtn.type = "button";
      copyBtn.title = "Copy result";
      copyBtn.setAttribute("aria-label", "Copy result");
      copyBtn.dataset.ocAction = "history-copy";
      copyBtn.dataset.index = String(item.index);
      copyBtn.dataset.ocHaptic = "tick";
      copyBtn.innerHTML = COPY_SVG;

      const shareBtn = el("button", "oc-hist-act oc-hist-share");
      shareBtn.type = "button";
      shareBtn.title = "Share result";
      shareBtn.setAttribute("aria-label", "Share result");
      shareBtn.dataset.ocAction = "history-share";
      shareBtn.dataset.index = String(item.index);
      shareBtn.dataset.ocHaptic = "click";
      shareBtn.innerHTML = SHARE_SVG;

      const delBtn = el("button", "oc-hist-act oc-hist-del");
      delBtn.type = "button";
      delBtn.title = "Delete entry";
      delBtn.setAttribute("aria-label", "Delete entry");
      delBtn.dataset.ocAction = "history-delete";
      delBtn.dataset.index = String(item.index);
      delBtn.dataset.ocHaptic = "tick";
      delBtn.innerHTML = TRASH_SVG;

      side.append(ansBtn, copyBtn, shareBtn, delBtn);
      row.append(main, side);
      list.append(row);
    });
  }

  // Replays an entry exactly like the calculator's own ▲ history recall.
  function recallHistoryEntry(index) {
    const st = getState();
    const h = st && Array.isArray(st.history) ? st.history[index] : null;
    if (!h) return false;
    if (typeof h.replay !== "string" || h.mode !== st.mode) return false;
    try {
      const exprEl = document.getElementById("expression");
      if (
        !exprEl ||
        typeof replayableHistory !== "function" ||
        typeof entryNotation !== "function" ||
        typeof writeScreen !== "function"
      ) {
        return false;
      }
      const list = replayableHistory();
      const pos = list.indexOf(h);
      if (pos >= 0) {
        try {
          historyPos = pos;
        } catch (_) {}
      }
      exprEl.value = entryNotation(h.replay);
      try {
        lastValue = h.value;
      } catch (_) {}
      try {
        done = true;
      } catch (_) {}
      try {
        exInputBase = null;
      } catch (_) {}
      try {
        pendingSegments = [];
      } catch (_) {}
      if (st.mode === 2 && Number.isInteger(h.value)) {
        if (h.base != null) st.base = h.base;
        if (typeof showValue === "function") showValue(h.value);
      } else {
        writeScreen(h.text, true, h.base);
      }
      if (typeof setCaret === "function") setCaret(exprEl.value.length);
      if (typeof indicators === "function") indicators();
      saveAppState();
      return true;
    } catch (_) {
      return false;
    }
  }

  function insertHistoryAns(index) {
    const st = getState();
    const h = st && Array.isArray(st.history) ? st.history[index] : null;
    if (!h) return;
    try {
      st.ans = h.value;
      saveAppState();
    } catch (_) {}
    leaveHistoryForCalculator();
    setTimeout(function () {
      try {
        const ansBtn = document.querySelector('#keypad button[data-key="ans"], #keypad button[data-key="es_ans"]');
        if (ansBtn) ansBtn.click();
      } catch (_) {}
    }, 40);
  }

  function deleteHistoryEntry(index) {
    const st = getState();
    if (!st || !Array.isArray(st.history) || index < 0 || index >= st.history.length) return;
    st.history.splice(index, 1);
    saveAppState();
    renderSettings();
  }

  function handleHistoryClearAll() {
    const now = Date.now();
    if (now < historyArmedClearUntil) {
      clearTimeout(historyClearTimer);
      historyArmedClearUntil = 0;
      clearHistory();
      historyQuery = "";
      const input = document.getElementById("oc-history-search");
      if (input) input.value = "";
      renderSettings();
      showToast("History cleared");
      return;
    }
    historyArmedClearUntil = now + 3200;
    renderHistoryList();
    clearTimeout(historyClearTimer);
    historyClearTimer = setTimeout(function () {
      historyArmedClearUntil = 0;
      if (settingsOpen && historyView) renderHistoryList();
    }, 3300);
  }

  /* ================================================================== *
   * Share / Copy Result (v1.3.0)
   * ================================================================== */

  // Converts the app's internal entry notation into readable plain text for
  // copying/sharing: sqrt⟪9⟫ -> sqrt(9), ⟪1⟫/⟪2⟫ -> 1/2.
  function prettyExpression(raw) {
    let text = String(raw == null ? "" : raw).trim();
    if (!text) return "";
    try {
      if (
        typeof entryNotation === "function" &&
        !(typeof isMathLive === "function" && isMathLive())
      ) {
        text = String(entryNotation(text));
      }
    } catch (_) {}
    return text
      .replace(/\b(sqrt|cbrt|abs|Abs)⟪□⟫/g, "$1(")
      // Natural fraction template ⟪1⟫/⟪2⟫ reads best as 1/2.
      .replace(
        /⟪(-?\d+(?:\.\d+)?)⟫\s*\/\s*⟪(-?\d+(?:\.\d+)?)⟫/g,
        "$1/$2"
      )
      .replace(/⟪/g, "(")
      .replace(/⟫/g, ")")
      .replace(/□/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Exact on-screen result. Math-typed answers put the plain string in
  // aria-label/title (their textContent can miss fraction bars), plain answers
  // use title/textContent.
  function currentResultText() {
    try {
      const answerEl = document.getElementById("answer");
      if (!answerEl) return "";
      const aria = answerEl.getAttribute("aria-label");
      if (aria && aria.trim()) return aria.trim();
      const title = answerEl.title;
      if (title && title.trim()) return title.trim();
      return String(answerEl.textContent || "").trim();
    } catch (_) {
      return "";
    }
  }

  function currentExpressionText() {
    let raw = "";
    try {
      const exprEl = document.getElementById("expression");
      raw = exprEl ? String(exprEl.value || "") : "";
    } catch (_) {
      raw = "";
    }
    if (raw.trim()) return prettyExpression(raw);
    // After "=" some flows clear the input; fall back to the history entry
    // that produced the result currently on screen.
    try {
      if (typeof done !== "undefined" && done) {
        const st = getState();
        const entries = st && Array.isArray(st.history) ? st.history : [];
        const latest = entries[0];
        const curResult = currentResultText();
        if (latest && curResult && String(latest.text) === curResult) {
          return prettyExpression(latest.label || latest.replay || "");
        }
      }
    } catch (_) {}
    return "";
  }

  function shareResultText() {
    return currentResultText() || currentExpressionText();
  }

  function shareTextNative(text, title) {
    const value = String(text == null ? "" : text);
    if (!value) return Promise.reject(new Error("Nothing to share"));
    if (!NATIVE) {
      const shareTitle = title || "OpenCalc result";
      const copyFallback = function () {
        return copyToClipboard(value).then(function () {
          showToast("Copied “" + value.slice(0, 42) + "”");
          lastHapticAt = -1e9;
          haptic("confirm");
          return { ok: true, copied: true };
        });
      };
      if (typeof navigator.share === "function") {
        return Promise.resolve()
          .then(function () {
            return navigator.share({ text: value, title: shareTitle });
          })
          .then(function () {
            return { ok: true, shared: true };
          })
          .catch(function (err) {
            if (err && err.name === "AbortError") return { ok: true, canceled: true };
            return copyFallback();
          });
      }
      return copyFallback();
    }
    return nativeCall("Share", "shareText", {
      text: value,
      title: title || "OpenCalc result",
    }).then(function (res) {
      if (res && res.ok === false) throw new Error(res.error || "Share failed");
      return res;
    });
  }

  function copyWithFeedback(text) {
    const value = String(text == null ? "" : text);
    if (!value) {
      showToast("Nothing to copy");
      return Promise.resolve(false);
    }
    return copyToClipboard(value)
      .then(function () {
        showToast("Copied “" + value.slice(0, 42) + "”");
        lastHapticAt = -1e9;
        haptic("confirm");
        return true;
      })
      .catch(function () {
        showToast("Couldn't copy to clipboard");
        return false;
      });
  }

  let resultBarOpen = false;
  let resultBarCloseTimer = 0;

  const resultBackdrop = el("div", "oc-result-backdrop");
  resultBackdrop.id = "oc-result-backdrop";
  resultBackdrop.hidden = true;

  const resultBar = el("section", "oc-result-bar");
  resultBar.id = "oc-result-bar";
  resultBar.hidden = true;
  resultBar.tabIndex = -1;
  resultBar.setAttribute("role", "dialog");
  resultBar.setAttribute("aria-modal", "true");
  resultBar.setAttribute("aria-label", "Result actions");
  resultBar.innerHTML =
    '<div class="oc-result-grip" aria-hidden="true"></div>' +
    '<div class="oc-result-head">' +
    '<span class="oc-result-title">Result actions</span>' +
    '<button type="button" class="oc-icon-btn oc-result-close" aria-label="Close result actions" data-result-action="close" data-oc-haptic="tick">' +
    CLOSE_SVG +
    "</button>" +
    "</div>" +
    '<p class="oc-result-preview" id="oc-result-preview"></p>' +
    '<div class="oc-result-actions">' +
    '<button type="button" class="oc-result-action" id="oc-result-copy" data-result-action="copy-result" data-oc-haptic="click">' +
    COPY_SVG +
    "<span>Copy result</span></button>" +
    '<button type="button" class="oc-result-action" id="oc-result-copy-expr" data-result-action="copy-expression" data-oc-haptic="click">' +
    EXPR_SVG +
    "<span>Copy expression</span></button>" +
    '<button type="button" class="oc-result-action oc-result-action-primary" id="oc-result-share" data-result-action="share-result" data-oc-haptic="click">' +
    SHARE_SVG +
    "<span>Share result</span></button>" +
    "</div>";
  document.body.append(resultBackdrop, resultBar);

  function updateResultBarContent() {
    const resultText = currentResultText();
    const exprText = currentExpressionText();
    const preview = document.getElementById("oc-result-preview");
    const copyResultBtn = document.getElementById("oc-result-copy");
    const copyExprBtn = document.getElementById("oc-result-copy-expr");
    const shareBtn = document.getElementById("oc-result-share");
    const previewText =
      exprText && resultText && exprText !== resultText
        ? exprText + " = " + resultText
        : resultText || exprText || "Nothing on the display yet";
    if (preview) {
      preview.textContent = previewText;
      preview.title = previewText;
    }
    if (copyResultBtn) copyResultBtn.disabled = !resultText;
    if (copyExprBtn) copyExprBtn.disabled = !exprText;
    if (shareBtn) shareBtn.disabled = !(resultText || exprText);
  }

  function openResultBar() {
    if (settingsOpen || resultBarOpen) return false;
    updateResultBarContent();
    if (!currentResultText() && !currentExpressionText()) return false;
    clearTimeout(resultBarCloseTimer);
    resultBarOpen = true;
    resultBackdrop.hidden = false;
    resultBar.hidden = false;
    requestAnimationFrame(function () {
      if (!resultBarOpen) return;
      resultBackdrop.classList.add("oc-show");
      resultBar.classList.add("oc-show");
      try {
        resultBar.focus({ preventScroll: true });
      } catch (_) {}
    });
    return true;
  }

  function closeResultBar(restoreFocus) {
    if (!resultBarOpen) return;
    resultBarOpen = false;
    resultBackdrop.classList.remove("oc-show");
    resultBar.classList.remove("oc-show");
    clearTimeout(resultBarCloseTimer);
    resultBarCloseTimer = setTimeout(function () {
      if (resultBarOpen) return;
      resultBackdrop.hidden = true;
      resultBar.hidden = true;
    }, 200);
    if (restoreFocus) {
      try {
        gearBtn.focus({ preventScroll: true });
      } catch (_) {}
    }
  }

  function handleResultAction(action) {
    switch (action) {
      case "close":
        closeResultBar(true);
        break;
      case "copy-result": {
        const text = currentResultText();
        if (!text) {
          showToast("No result to copy yet");
          break;
        }
        copyWithFeedback(text).then(function (ok) {
          if (ok) closeResultBar(true);
        });
        break;
      }
      case "copy-expression": {
        const text = currentExpressionText();
        if (!text) {
          showToast("No expression to copy yet");
          break;
        }
        copyWithFeedback(text).then(function (ok) {
          if (ok) closeResultBar(true);
        });
        break;
      }
      case "share-result": {
        const text = shareResultText();
        if (!text) {
          showToast("Nothing to share yet");
          break;
        }
        closeResultBar(true);
        shareTextNative(text, "OpenCalc result").catch(function () {
          showToast("Couldn't open share sheet");
        });
        break;
      }
      default:
        break;
    }
  }

  resultBackdrop.addEventListener("click", function () {
    closeResultBar(true);
  });

  resultBar.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const control = target.closest("[data-oc-haptic]");
      if (!control || control.disabled) return;
      lastHapticAt = -1e9;
      haptic(control.dataset.ocHaptic || "tick");
    },
    true
  );

  resultBar.addEventListener("click", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    const actionEl = target ? target.closest("[data-result-action]") : null;
    if (!actionEl || actionEl.disabled) return;
    if (event.detail === 0) {
      lastHapticAt = -1e9;
      haptic(actionEl.dataset.ocHaptic || "tick");
    }
    handleResultAction(actionEl.dataset.resultAction);
  });

  // Long-press on the LCD (the calculator itself is pointer-events:none, so the
  // press lands on .screen-bezel). ≈450 ms with movement cancel; never fires
  // over the LCD dialog, solar key, settings sheet or while powered off.
  const LONG_PRESS_MS = 450;
  const LONG_PRESS_MOVE_TOLERANCE = 12;
  let lcdPressTimer = 0;
  let lcdPressPointerId = null;
  let lcdPressStartX = 0;
  let lcdPressStartY = 0;

  function cancelLcdLongPress() {
    if (lcdPressTimer) {
      clearTimeout(lcdPressTimer);
      lcdPressTimer = 0;
    }
    lcdPressPointerId = null;
  }

  function lcdLongPressAllowed() {
    if (settingsOpen || resultBarOpen || quickSheetOpen) return false;
    const lcd = document.getElementById("lcd");
    if (!lcd || lcd.classList.contains("off")) return false;
    const dlg = document.getElementById("dialog");
    if (dlg && dlg.open) return false;
    if (document.querySelector("dialog[open]")) return false;
    return true;
  }

  const screenBezel = document.querySelector(".screen-bezel");
  if (screenBezel) {
    screenBezel.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.isPrimary === false) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target && target.closest("#dialog, .solar, .solar-wrap, #oc-sheet, #oc-result-bar")) return;
      if (!lcdLongPressAllowed()) return;
      cancelLcdLongPress();
      const pointerId = event.pointerId;
      lcdPressPointerId = pointerId;
      lcdPressStartX = event.clientX;
      lcdPressStartY = event.clientY;
      try {
        event.preventDefault();
      } catch (_) {}
      lcdPressTimer = setTimeout(function () {
        lcdPressTimer = 0;
        if (lcdPressPointerId !== pointerId) return;
        lcdPressPointerId = null;
        if (!lcdLongPressAllowed()) return;
        if (openResultBar()) {
          lastHapticAt = -1e9;
          haptic("heavy");
        }
      }, LONG_PRESS_MS);
    });
  }

  window.addEventListener(
    "pointermove",
    function (event) {
      if (lcdPressPointerId === null || event.pointerId !== lcdPressPointerId) return;
      const dx = event.clientX - lcdPressStartX;
      const dy = event.clientY - lcdPressStartY;
      if (dx * dx + dy * dy > LONG_PRESS_MOVE_TOLERANCE * LONG_PRESS_MOVE_TOLERANCE) {
        cancelLcdLongPress();
      }
    },
    true
  );
  window.addEventListener(
    "pointerup",
    function (event) {
      if (lcdPressPointerId !== null && event.pointerId === lcdPressPointerId) cancelLcdLongPress();
    },
    true
  );
  window.addEventListener(
    "pointercancel",
    function (event) {
      if (lcdPressPointerId !== null && event.pointerId === lcdPressPointerId) cancelLcdLongPress();
    },
    true
  );
  window.addEventListener("blur", cancelLcdLongPress);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelLcdLongPress();
  });

  // While the result action bar is open it behaves like a modal: Esc / back
  // dismisses it, calculator shortcuts behind it are blocked, Tab stays inside.
  window.addEventListener(
    "keydown",
    function (event) {
      if (!resultBarOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeResultBar(true);
        return;
      }
      if (event.key === "Tab") {
        const items = Array.prototype.slice.call(resultBar.querySelectorAll("button:not([disabled])"));
        if (items.length) {
          const active = document.activeElement;
          const idx = items.indexOf(active);
          if (event.shiftKey) {
            if (idx <= 0) {
              event.preventDefault();
              items[items.length - 1].focus();
            }
          } else if (idx === -1 || idx === items.length - 1) {
            event.preventDefault();
            items[0].focus();
          }
        }
        event.stopImmediatePropagation();
        return;
      }
      const isButtonKey = event.key === "Enter" || event.key === " " || event.key === "Spacebar";
      if (!isButtonKey) event.preventDefault();
      event.stopImmediatePropagation();
    },
    true
  );

  function renderSettings() {
    syncUpdateIndicators();
    // Header switches between Settings and the History browser (v1.2.0) /
    // What's new release notes (v1.8.0).
    const titleEl = document.getElementById("oc-sheet-title");
    const subEl = document.getElementById("oc-sheet-sub");
    const backBtn = document.getElementById("oc-history-back");
    if (whatsNewView) {
      renderWhatsNewView();
      return;
    }
    if (historyView) {
      if (sheetBody.dataset.view === "history" && document.getElementById("oc-history-list")) {
        updateHistoryHeader();
        renderHistoryList();
        return;
      }
      renderHistoryView();
      return;
    }
    if (titleEl) titleEl.textContent = "Settings";
    if (subEl) subEl.textContent = "OpenCalc 991-EX";
    if (backBtn) backBtn.hidden = true;
    sheetBody.dataset.view = "settings";

    const scroll = sheetBody.scrollTop;
    const frag = document.createDocumentFragment();
    const models = getModels();
    const st = getState();
    const curModelId = st ? st.model : settings.model;
    const curThemeId = st ? st.theme : "";
    const modelSpec = models.find(function (m) {
      return m.id === curModelId;
    });

    /* ---- Calculator ---- */
    frag.append(el("h3", "oc-sec-title", "Calculator"));
    const calcGroup = el("div", "oc-group");
    const modelGrid = el("div", "oc-models");
    models.forEach(function (m) {
      const b = el("button", "oc-model" + (m.id === curModelId ? " oc-selected" : ""));
      b.type = "button";
      b.dataset.ocAction = "model";
      b.dataset.id = m.id;
      b.dataset.ocHaptic = "click";
      b.setAttribute("aria-pressed", String(m.id === curModelId));
      b.append(el("strong", "", m.name), el("small", "", m.subtitle || ""));
      modelGrid.append(b);
    });
    calcGroup.append(modelGrid);

    if (modelSpec && Array.isArray(modelSpec.colors) && modelSpec.colors.length) {
      const editions = el("div", "oc-editions");
      modelSpec.colors.forEach(function (c) {
        const selected = c.id === curThemeId;
        const b = el("button", "oc-edition" + (selected ? " oc-selected" : ""));
        b.type = "button";
        b.dataset.ocAction = "edition";
        b.dataset.id = c.id;
        b.dataset.ocHaptic = "click";
        b.setAttribute("aria-pressed", String(selected));
        const sw = el("span", "oc-swatch");
        sw.style.setProperty("--sw-body", c.body || "#222222");
        sw.style.setProperty("--sw-accent", c.accent || "#3d7fe0");
        const txt = el("span", "oc-edition-text");
        txt.append(el("strong", "", c.short || c.label || c.id), el("small", "", c.caption || ""));
        b.append(sw, txt);
        editions.append(b);
      });
      calcGroup.append(editions);
    }
    frag.append(calcGroup);

    // Per-model memory toggle (v1.6.0), right after the model/edition picker.
    const prefGroup = el("div", "oc-group oc-pref-group");
    prefGroup.append(
      buildSwitchRow(
        "rememberModelPrefs",
        "Remember settings per calculator",
        settings.rememberModelPrefs
          ? "Keep angle, format and display preferences for each model"
          : "Off — saved preferences are kept but no longer applied",
        "tick"
      )
    );
    frag.append(prefGroup);

    /* ---- Feedback ---- */
    frag.append(el("h3", "oc-sec-title", "Feedback"));
    const fbGroup = el("div", "oc-group");
    fbGroup.append(
      buildSwitchRow("haptics", "Haptic feedback", "Vibrate when you press calculator keys", "tick")
    );
    fbGroup.append(buildStrengthRow());
    fbGroup.append(
      buildSwitchRow(
        "hapticKeyboard",
        "Keyboard haptics",
        "Also vibrate for physical or Bluetooth keyboard keys",
        "tick"
      )
    );
    fbGroup.append(
      buildSwitchRow("sound", "Sound effects", "Error beep when a calculation cannot be evaluated", "tick")
    );
    fbGroup.append(
      buildSwitchRow(
        "quickSwitch",
        "Quick model switch",
        "Long-press the gear to switch model or edition",
        "tick"
      )
    );
    frag.append(fbGroup);

    /* ---- Storage ---- */
    frag.append(el("h3", "oc-sec-title", "Storage"));
    const stGroup = el("div", "oc-group");
    stGroup.append(
      buildSwitchRow(
        "rememberCalc",
        "Remember calculator",
        "Reopen with the selected model and edition",
        "tick"
      )
    );
    stGroup.append(
      buildSwitchRow(
        "rememberHistory",
        "Remember history",
        "Keep recent calculations between launches",
        "tick"
      )
    );

    // Backup & restore (v1.6.0)
    if (pendingRestore) {
      stGroup.append(buildRestoreConfirmCard());
    } else {
      stGroup.append(buildBackupRow());
      stGroup.append(buildRestoreRow());
    }

    const historyCount = getHistoryCount();
    const hRow = el("div", "oc-row");
    const hText = el("div", "oc-row-text");
    hText.append(
      el("span", "oc-row-label", "Calculation history"),
      el(
        "span",
        "oc-row-desc",
        historyCount
          ? historyCount + (historyCount === 1 ? " entry saved" : " entries saved")
          : "No entries saved"
      )
    );
    const hActions = el("div", "oc-row-actions");
    const browseBtn = el("button", "oc-btn", "Browse");
    browseBtn.type = "button";
    browseBtn.dataset.ocAction = "browse-history";
    browseBtn.dataset.ocHaptic = "click";
    hActions.append(browseBtn);
    const hBtn = el("button", "oc-btn", "Clear");
    hBtn.type = "button";
    hBtn.dataset.ocAction = "clear-history";
    hBtn.dataset.ocHaptic = "click";
    hBtn.disabled = historyCount === 0;
    hActions.append(hBtn);
    hRow.append(hText, hActions);
    stGroup.append(hRow);

    stGroup.append(buildResetModelPrefsRow());

    const resetArmed = Date.now() < resetArmedUntil;
    const rRow = el("div", "oc-row");
    const rText = el("div", "oc-row-text");
    rText.append(
      el("span", "oc-row-label", "App data"),
      el("span", "oc-row-desc", formatBytes(storageBytes()) + " stored on this device")
    );
    const rBtn = el(
      "button",
      "oc-btn oc-btn-danger" + (resetArmed ? " oc-armed" : ""),
      resetArmed ? "Tap again to erase" : "Reset"
    );
    rBtn.type = "button";
    rBtn.dataset.ocAction = "reset-data";
    rBtn.dataset.ocHaptic = "tick";
    rRow.append(rText, rBtn);
    stGroup.append(rRow);
    frag.append(stGroup);

    /* ---- Display ---- */
    frag.append(el("h3", "oc-sec-title", "Display"));
    const dGroup = el("div", "oc-group");
    dGroup.append(buildAppearanceRow());
    dGroup.append(
      buildSwitchRow("immersive", "Immersive full screen", "Hide the status bar while calculating", "tick")
    );
    dGroup.append(
      buildSwitchRow(
        "keepAwake",
        "Keep screen awake",
        "Prevent the screen from turning off while calculating",
        "tick"
      )
    );
    frag.append(dGroup);

    /* ---- Updates ---- */
    const updatesTitle = el("h3", "oc-sec-title oc-sec-title-update", "Updates");
    const updatesDot = el("span", "oc-sec-dot");
    updatesDot.id = "oc-updates-dot";
    updatesDot.hidden = !hasUpdateToShow();
    updatesTitle.append(updatesDot);
    frag.append(updatesTitle);
    const uGroup = el("div", "oc-group");
    const busy = updateBusy();
    const versionText =
      "v" + appInfo.versionName + (appInfo.versionCode ? " (build " + appInfo.versionCode + ")" : "");

    const uRow = el("div", "oc-row");
    const uText = el("div", "oc-row-text");
    uText.append(
      el("span", "oc-row-label", "Installed version"),
      el("span", "oc-row-desc", versionText + " · Channel: GitHub latest")
    );
    const checkBtn = el(
      "button",
      "oc-btn",
      updateState.status === "checking" ? "Checking…" : updateState.status === "available" ? "Recheck" : "Check"
    );
    checkBtn.type = "button";
    checkBtn.dataset.ocAction = "check-updates";
    checkBtn.dataset.ocHaptic = "click";
    checkBtn.disabled = busy || updateState.status === "downloading";
    uRow.append(uText, checkBtn);
    uGroup.append(uRow);

    uGroup.append(
      buildSwitchRow(
        "autoUpdateCheck",
        "Check for updates automatically",
        "Once a day in the background; manual checks still work",
        "tick"
      )
    );

    const lastRow = el("div", "oc-row");
    const lastText = el("div", "oc-row-text");
    lastText.append(
      el("span", "oc-row-label", "Last checked"),
      el("span", "oc-row-desc", formatLastChecked(settings.lastUpdateCheck))
    );
    lastRow.append(lastText);
    uGroup.append(lastRow);

    const latest = updateState.latest;
    const latestSkipped = !!(latest && latest.version && isVersionSkipped(latest.version));

    if (updateState.status === "uptodate" || updateState.status === "checking") {
      const row = el("div", "oc-row");
      const t = el("div", "oc-row-text");
      t.append(
        el(
          "span",
          "oc-row-label",
          updateState.status === "checking" ? "Checking for updates…" : "You're up to date"
        ),
        el(
          "span",
          "oc-row-desc",
          updateState.status === "checking"
            ? "Looking for the latest release on GitHub."
            : "v" + appInfo.versionName + " is the newest release."
        )
      );
      row.append(t);
      uGroup.append(row);
    } else if (latestSkipped && latest) {
      const row = el("div", "oc-row");
      const t = el("div", "oc-row-text");
      t.append(
        el("span", "oc-row-label", "v" + latest.version + " skipped"),
        el("span", "oc-row-desc", "This version won't be offered automatically.")
      );
      const showBtn = el("button", "oc-btn", "Unskip");
      showBtn.type = "button";
      showBtn.dataset.ocAction = "unskip-version";
      showBtn.dataset.ocHaptic = "click";
      showBtn.setAttribute("aria-label", "Unskip v" + latest.version);
      row.append(t, showBtn);
      uGroup.append(row);
    } else if (updateState.status === "error" && updateState.latest) {
      const row = el("div", "oc-row");
      const t = el("div", "oc-row-text");
      const verifyFailed = /checksum|verif|digest/i.test(updateState.message || "");
      t.append(
        el("span", "oc-row-label", verifyFailed ? "Update verification failed" : "Update download failed"),
        el("span", "oc-row-desc", (updateState.message || "Check your connection and try again.") + " Tap “Install update” to retry.")
      );
      row.append(t);
      uGroup.append(row);
      uGroup.append(buildUpdateCard());
    } else if (updateState.status === "error") {
      const row = el("div", "oc-row");
      const t = el("div", "oc-row-text");
      t.append(
        el("span", "oc-row-label", "Couldn't check for updates"),
        el("span", "oc-row-desc", "You may be offline. Tap Check to try again.")
      );
      row.append(t);
      uGroup.append(row);
    } else if (updateState.status === "available" || updateState.status === "downloading" || updateState.status === "installer") {
      uGroup.append(buildUpdateCard());
    }
    frag.append(uGroup);

    /* ---- About ---- */
    frag.append(el("h3", "oc-sec-title", "About"));
    const aGroup = el("div", "oc-group");
    const aRow = el("div", "oc-row");
    const aText = el("div", "oc-row-text");
    aText.append(
      el("span", "oc-row-label", "OpenCalc 991-EX · v" + appInfo.versionName),
      el(
        "span",
        "oc-row-desc",
        "Four Casio models, native haptics, GitHub updates, fully offline. No ads or accounts. Original web design: Azizul Haque Nafis."
      )
    );
    aRow.append(aText);
    aGroup.append(aRow);
    frag.append(aGroup);

    sheetBody.replaceChildren(frag);
    sheetBody.scrollTop = scroll;
  }

  /* ---------------- Settings actions ---------------- */

  function toggleSetting(key) {
    if (!(key in settings)) return;
    const next = !settings[key];
    settings[key] = next;

    if (key === "rememberHistory" && !next) clearHistory();
    if (key === "rememberCalc" && next) rememberCurrentCalculator();
    if (key === "rememberModelPrefs" && next) captureActiveModelPrefs();
    saveSettings();
    if (key === "immersive") applyImmersive();
    if (key === "keepAwake") applyKeepAwake();

    // Audible/tactile confirmation when enabling feedback.
    if ((key === "haptics" || key === "hapticKeyboard") && next) {
      lastHapticAt = -1e9;
      haptic("click");
    }
    renderSettings();
    // Turning auto-check back on may run a background check if the 24 h cache expired.
    if (key === "autoUpdateCheck" && next) maybeAutoCheckUpdates();
  }

  function performModelSelection(id) {
    const st = getState();
    if (!st || st.model === id) return false;
    if (!switchModelSafe(id)) return false;

    // Restore the edition previously used with this model (if still available).
    const models = getModels();
    const spec = models.find(function (m) {
      return m.id === id;
    });
    const savedTheme = settings.themes[id];
    if (
      spec &&
      savedTheme &&
      savedTheme !== "black-white" &&
      spec.colors.some(function (c) {
        return c.id === savedTheme;
      })
    ) {
      setThemeSafe(savedTheme);
    }
    const cur = getState();
    settings.model = id;
    if (cur && cur.theme) settings.themes[id] = cur.theme;
    saveSettings();
    return true;
  }

  function selectModel(id) {
    if (performModelSelection(id)) renderSettings();
  }

  function selectEdition(id) {
    const st = getState();
    if (!st || st.theme === id) return;
    if (!setThemeSafe(id)) return;
    const cur = getState();
    if (cur) {
      settings.themes[cur.model] = cur.theme;
      settings.model = cur.model;
    }
    saveSettings();
    renderSettings();
  }

  function handleResetClick() {
    const now = Date.now();
    if (now < resetArmedUntil) {
      clearTimeout(resetTimer);
      resetArmedUntil = 0;
      try {
        localStorage.removeItem(WORKBENCH_KEY);
        localStorage.removeItem(SETTINGS_KEY);
      } catch (_) {}
      settings = normalizeSettings(null);
      applyChromeTheme();
      applySystemBarsStyle();
      applyKeepAwake();
      try {
        location.reload();
      } catch (_) {}
      return;
    }
    resetArmedUntil = now + 3200;
    renderSettings();
    clearTimeout(resetTimer);
    resetTimer = setTimeout(function () {
      resetArmedUntil = 0;
      if (settingsOpen) renderSettings();
    }, 3300);
  }

  function handleSheetAction(actionEl) {
    const action = actionEl.dataset.ocAction;
    switch (action) {
      case "close":
        closeSettings();
        break;
      case "toggle":
        toggleSetting(actionEl.dataset.key);
        break;
      case "model":
        selectModel(actionEl.dataset.id);
        break;
      case "edition":
        selectEdition(actionEl.dataset.id);
        break;
      case "chrome-theme":
        selectChromeTheme(actionEl.dataset.id);
        break;
      case "clear-history":
        clearHistory();
        renderSettings();
        break;
      case "browse-history":
        historyView = true;
        whatsNewView = false;
        historyQuery = "";
        historyArmedClearUntil = 0;
        sheetBody.dataset.view = "";
        renderSettings();
        break;
      case "history-back":
        exitHistoryView();
        break;
      case "history-recall": {
        const idx = parseInt(actionEl.dataset.index, 10);
        if (recallHistoryEntry(idx)) leaveHistoryForCalculator();
        break;
      }
      case "history-noop":
        showToast("This entry belongs to another calculator mode");
        break;
      case "history-ans": {
        const idx = parseInt(actionEl.dataset.index, 10);
        insertHistoryAns(idx);
        break;
      }
      case "history-copy": {
        const idx = parseInt(actionEl.dataset.index, 10);
        const entries = getHistoryEntries();
        const h = entries[idx];
        if (h) {
          copyWithFeedback(h.text);
        }
        break;
      }
      case "history-share": {
        const idx = parseInt(actionEl.dataset.index, 10);
        const entries = getHistoryEntries();
        const h = entries[idx];
        if (h) {
          shareTextNative(h.text, "OpenCalc result").catch(function () {
            showToast("Couldn't open share sheet");
          });
        }
        break;
      }
      case "history-delete": {
        const idx = parseInt(actionEl.dataset.index, 10);
        deleteHistoryEntry(idx);
        break;
      }
      case "history-clear-all":
        handleHistoryClearAll();
        break;
      case "history-search-clear": {
        historyQuery = "";
        const input = document.getElementById("oc-history-search");
        if (input) {
          input.value = "";
          try {
            input.focus({ preventScroll: true });
          } catch (_) {}
        }
        renderHistoryList();
        break;
      }
      case "backup-export":
        handleBackupExport();
        break;
      case "backup-copy":
        handleBackupCopy();
        break;
      case "backup-import":
        handleBackupImport();
        break;
      case "backup-restore-replace":
        applyBackupRestore("replace");
        break;
      case "backup-restore-merge":
        applyBackupRestore("merge");
        break;
      case "backup-restore-cancel":
        pendingRestore = null;
        renderSettings();
        break;
      case "reset-model-prefs":
        handleResetModelPrefs();
        break;
      case "reset-data":
        handleResetClick();
        break;
      case "check-updates":
        checkForUpdates(true);
        break;
      case "install-update":
        installUpdate();
        break;
      case "whats-new":
        whatsNewView = true;
        historyView = false;
        sheetBody.dataset.view = "";
        renderSettings();
        break;
      case "remind-later": {
        const latest = updateState.latest;
        if (!latest) break;
        updateSnoozeVersion = latest.version;
        syncUpdateIndicators();
        renderSettings();
        showToast("We'll remind you next launch");
        break;
      }
      case "skip-version": {
        const latest = updateState.latest;
        if (!latest) break;
        settings.skippedVersion = latest.version;
        saveSettings();
        syncUpdateIndicators();
        renderSettings();
        showToast("Skipped v" + latest.version);
        break;
      }
      case "unskip-version": {
        settings.skippedVersion = "";
        saveSettings();
        syncUpdateIndicators();
        renderSettings();
        showToast("Update restored");
        break;
      }
      default:
        break;
    }
  }

  // Press feedback for sheet controls (toggles, chips, buttons, slider).
  sheet.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const control = target.closest("[data-oc-haptic]");
      if (!control || control.disabled) return;
      // For the strength slider, preview at the current value immediately.
      lastHapticAt = -1e9;
      haptic(control.dataset.ocHaptic || "tick");
    },
    true
  );

  sheet.addEventListener("click", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    const actionEl = target ? target.closest("[data-oc-action]") : null;
    if (!actionEl || actionEl.disabled) return;
    // Keyboard-activated clicks (Enter/Space) have detail === 0; pointer presses
    // already played their haptic in pointerdown.
    if (event.detail === 0) {
      lastHapticAt = -1e9;
      haptic(actionEl.dataset.ocHaptic || "tick");
    }
    if (actionEl.dataset.ocAction === "strength") return; // handled by input/change
    handleSheetAction(actionEl);
  });

  sheet.addEventListener("input", function (event) {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.id === "oc-history-search") {
      historyQuery = target.value || "";
      renderHistoryList();
      return;
    }
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("oc-slider")) return;
    const value = Math.max(1, Math.min(5, parseInt(target.value, 10) || 3));
    if (value === settings.hapticStrength) return;
    settings.hapticStrength = value;
    saveSettings();
    const row = target.closest(".oc-row");
    const valueEl = row ? row.querySelector(".oc-value") : null;
    if (valueEl) valueEl.textContent = STRENGTH_LABELS[value] || "Standard";
    target.style.setProperty("--fill", ((value - 1) / 4) * 100 + "%");
    previewStrength();
  });

  /* ================================================================== *
   * Quick model switcher (v1.5.0): long-press the CASI⚙ gear
   * ================================================================== */

  const GEAR_LONG_PRESS_MS = 500;
  const GEAR_PRESS_SLOP = 10;

  const quickBackdrop = el("div", "oc-quick-backdrop");
  quickBackdrop.id = "oc-quick-backdrop";
  quickBackdrop.hidden = true;

  const quickSheet = el("section", "oc-quick-sheet");
  quickSheet.id = "oc-quick-sheet";
  quickSheet.hidden = true;
  quickSheet.tabIndex = -1;
  quickSheet.setAttribute("role", "dialog");
  quickSheet.setAttribute("aria-modal", "true");
  quickSheet.setAttribute("aria-labelledby", "oc-quick-title");
  quickSheet.innerHTML =
    '<div class="oc-quick-head">' +
    '<div class="oc-quick-head-text">' +
    '<h2 id="oc-quick-title">Quick switch</h2>' +
    '<p class="oc-quick-sub" id="oc-quick-sub"></p>' +
    "</div>" +
    '<button type="button" class="oc-quick-done" id="oc-quick-done" data-oc-haptic="tick">Done</button>' +
    "</div>" +
    '<div class="oc-quick-body">' +
    '<div class="oc-quick-models" id="oc-quick-models" role="group" aria-label="Calculator model"></div>' +
    '<div class="oc-quick-ed-row">' +
    '<div class="oc-quick-ed-head">' +
    '<span class="oc-quick-label">Edition</span>' +
    '<span class="oc-quick-ed-name" id="oc-quick-ed-name"></span>' +
    "</div>" +
    '<div class="oc-quick-editions" id="oc-quick-editions" role="group" aria-label="Colour edition"></div>' +
    "</div>" +
    "</div>" +
    '<p class="oc-quick-hint">Tap ⚙ for all settings</p>';

  document.body.append(quickBackdrop, quickSheet);
  [quickBackdrop, quickSheet].forEach(function (node) {
    node.addEventListener("contextmenu", function (event) {
      event.preventDefault();
    });
  });

  const quickModelsEl = quickSheet.querySelector("#oc-quick-models");
  const quickEditionsEl = quickSheet.querySelector("#oc-quick-editions");
  const quickEdNameEl = quickSheet.querySelector("#oc-quick-ed-name");
  const quickSubEl = quickSheet.querySelector("#oc-quick-sub");
  const quickDoneBtn = quickSheet.querySelector("#oc-quick-done");

  let quickSheetOpen = false;
  let quickCloseTimer = 0;
  let suppressGearClick = false;
  let suppressQuickOpenClick = false;
  let gearPress = null;

  function isOtherModalOpen() {
    if (resultBarOpen) return true;
    if (dialog && dialog.open) return true;
    if (isShown(document.getElementById("shortcuts-modal"))) return true;
    if (isShown(document.getElementById("backside-modal"))) return true;
    if (document.querySelector(".dd-menu:not([hidden])")) return true;
    return false;
  }

  function canOpenQuickSheet() {
    if (!settings.quickSwitch) return false;
    if (settingsOpen || quickSheetOpen) return false;
    if (!sheet.hidden) return false; // full Settings sheet is still closing
    if (isOtherModalOpen()) return false;
    return true;
  }

  function quickActiveState() {
    const st = getState();
    const models = getModels();
    let modelId = st && st.model ? st.model : settings.model;
    let spec =
      models.find(function (m) {
        return m.id === modelId;
      }) || null;
    if (!spec) {
      spec = models[0] || null;
      if (spec) modelId = spec.id;
    }
    const colors = spec && Array.isArray(spec.colors) ? spec.colors : [];
    let themeId = st && st.model === modelId ? st.theme : settings.themes[modelId];
    if (
      !colors.some(function (c) {
        return c.id === themeId;
      })
    ) {
      themeId = colors.length ? colors[0].id : themeId || "";
    }
    return { modelId: modelId, themeId: themeId, spec: spec, colors: colors };
  }

  function buildQuickModels() {
    const frag = document.createDocumentFragment();
    getModels().forEach(function (m) {
      const b = el("button", "oc-quick-model");
      b.type = "button";
      b.dataset.quickAction = "model";
      b.dataset.id = m.id;
      b.setAttribute("aria-pressed", "false");
      b.append(el("strong", "", m.name), el("small", "", m.subtitle || ""));
      frag.append(b);
    });
    quickModelsEl.replaceChildren(frag);
  }

  function renderQuickEditions(active) {
    const state = active || quickActiveState();
    const frag = document.createDocumentFragment();
    state.colors.forEach(function (c) {
      const selected = c.id === state.themeId;
      const b = el("button", "oc-quick-edition" + (selected ? " oc-selected" : ""));
      b.type = "button";
      b.dataset.quickAction = "edition";
      b.dataset.id = c.id;
      b.setAttribute("aria-pressed", String(selected));
      const name = c.short || c.label || c.id;
      b.setAttribute("aria-label", name);
      b.title = c.caption || c.label || name;
      const dot = el("span", "oc-quick-dot");
      dot.style.setProperty("--sw-body", c.body || "#222222");
      dot.style.setProperty("--sw-accent", c.accent || "#3d7fe0");
      b.append(dot);
      frag.append(b);
    });
    quickEditionsEl.replaceChildren(frag);
  }

  function syncQuickModels(active) {
    const state = active || quickActiveState();
    Array.prototype.forEach.call(quickModelsEl.children, function (b) {
      const selected = b.dataset.id === state.modelId;
      b.classList.toggle("oc-selected", selected);
      b.setAttribute("aria-pressed", String(selected));
    });
  }

  function syncQuickEditions(active) {
    const state = active || quickActiveState();
    Array.prototype.forEach.call(quickEditionsEl.children, function (b) {
      const selected = b.dataset.id === state.themeId;
      b.classList.toggle("oc-selected", selected);
      b.setAttribute("aria-pressed", String(selected));
    });
  }

  function syncQuickLabels(active) {
    const state = active || quickActiveState();
    const color = state.colors.find(function (c) {
      return c.id === state.themeId;
    });
    if (quickSubEl) {
      quickSubEl.textContent = state.spec
        ? state.spec.name + (color ? " · " + (color.caption || color.label || color.id) : "")
        : "";
    }
    if (quickEdNameEl) {
      quickEdNameEl.textContent = color ? color.short || color.label || color.id : "";
    }
  }

  function selectedQuickModelButton() {
    const active = quickActiveState();
    const chips = quickModelsEl.children;
    for (let i = 0; i < chips.length; i++) {
      if (chips[i].dataset.id === active.modelId) return chips[i];
    }
    return chips[0] || null;
  }

  function refreshQuickSheet(rebuildEditions) {
    if (quickModelsEl.childElementCount === 0) buildQuickModels();
    const active = quickActiveState();
    syncQuickModels(active);
    if (rebuildEditions) renderQuickEditions(active);
    else syncQuickEditions(active);
    syncQuickLabels(active);
  }

  function openQuickSheet() {
    if (quickSheetOpen) return;
    if (settingsOpen || !sheet.hidden) return;
    if (isOtherModalOpen()) return;
    quickSheetOpen = true;
    clearTimeout(quickCloseTimer);
    refreshQuickSheet(true);
    quickBackdrop.hidden = false;
    quickSheet.hidden = false;
    requestAnimationFrame(function () {
      if (!quickSheetOpen) return;
      quickBackdrop.classList.add("oc-show");
      quickSheet.classList.add("oc-show");
      const target = selectedQuickModelButton() || quickDoneBtn || quickSheet;
      try {
        target.focus({ preventScroll: true });
      } catch (_) {}
    });
  }

  function closeQuickSheet(restoreFocus) {
    if (!quickSheetOpen) return;
    quickSheetOpen = false;
    quickBackdrop.classList.remove("oc-show");
    quickSheet.classList.remove("oc-show");
    clearTimeout(quickCloseTimer);
    quickCloseTimer = setTimeout(function () {
      if (quickSheetOpen) return;
      quickBackdrop.hidden = true;
      quickSheet.hidden = true;
    }, 200);
    if (restoreFocus !== false) {
      try {
        gearBtn.focus({ preventScroll: true });
      } catch (_) {}
    }
  }

  function quickSelectModel(id) {
    const st = getState();
    const models = getModels();
    const spec = models.find(function (m) {
      return m.id === id;
    });
    if (!spec) return;
    if (!st || st.model !== id) {
      if (!switchModelSafe(id)) return;
      // Restore the edition last used with this model when it still exists.
      const savedTheme = settings.themes[id];
      const validSaved =
        typeof savedTheme === "string" &&
        Array.isArray(spec.colors) &&
        spec.colors.some(function (c) {
          return c.id === savedTheme;
        });
      if (validSaved) {
        const now = getState();
        if (!now || now.theme !== savedTheme) setThemeSafe(savedTheme);
      }
      const after = getState();
      settings.model = id;
      if (after && after.theme) settings.themes[id] = after.theme;
      else if (validSaved) settings.themes[id] = savedTheme;
      else if (Array.isArray(spec.colors) && spec.colors.length) settings.themes[id] = spec.colors[0].id;
      saveSettings();
      lastHapticAt = -1e9;
      haptic("confirm");
    } else {
      settings.model = id;
      if (st && st.theme) settings.themes[id] = st.theme;
    }
    const active = quickActiveState();
    syncQuickModels(active);
    renderQuickEditions(active);
    syncQuickLabels(active);
    if (!quickSheet.contains(document.activeElement)) {
      const fallback = selectedQuickModelButton() || quickDoneBtn || quickSheet;
      try {
        fallback.focus({ preventScroll: true });
      } catch (_) {}
    }
  }

  function quickSelectEdition(id) {
    const active = quickActiveState();
    if (!active.spec) return;
    const valid = active.colors.some(function (c) {
      return c.id === id;
    });
    if (!valid) return;
    if (active.themeId === id) {
      syncQuickEditions(active);
      return;
    }
    if (!setThemeSafe(id)) return;
    const cur = getState();
    if (cur) {
      settings.themes[cur.model] = cur.theme;
      settings.model = cur.model;
    } else {
      settings.themes[active.modelId] = id;
      settings.model = active.modelId;
    }
    saveSettings();
    lastHapticAt = -1e9;
    haptic("click");
    const next = quickActiveState();
    syncQuickEditions(next);
    syncQuickLabels(next);
  }

  quickBackdrop.addEventListener("click", function (event) {
    // The click synthesised when the long-press finger lifts can land on the
    // backdrop that just appeared above the gear; never dismiss on that one.
    if (suppressQuickOpenClick && event.detail !== 0) {
      suppressQuickOpenClick = false;
      return;
    }
    closeQuickSheet();
  });

  quickSheet.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const control = target.closest("[data-oc-haptic]");
      if (!control || control.disabled) return;
      lastHapticAt = -1e9;
      haptic(control.dataset.ocHaptic || "tick");
    },
    true
  );

  quickSheet.addEventListener("click", function (event) {
    if (suppressQuickOpenClick && event.detail !== 0) {
      suppressQuickOpenClick = false;
      event.preventDefault();
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const actionEl = target.closest("[data-quick-action]");
    if (actionEl) {
      const action = actionEl.dataset.quickAction;
      if (action === "model") quickSelectModel(actionEl.dataset.id);
      else if (action === "edition") quickSelectEdition(actionEl.dataset.id);
      return;
    }
    if (target.closest("#oc-quick-done")) {
      if (event.detail === 0) {
        lastHapticAt = -1e9;
        haptic("tick");
      }
      closeQuickSheet();
    }
  });

  // A fresh pointer gesture always ends any suppression left over from the
  // previous long-press release.
  document.addEventListener(
    "pointerdown",
    function () {
      suppressQuickOpenClick = false;
    },
    true
  );

  function gearPointerStart(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.isPrimary === false) return;
    suppressGearClick = false;
    cancelGearPress();
    if (!canOpenQuickSheet()) return;
    const press = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      timer: 0,
    };
    press.timer = setTimeout(function () {
      if (gearPress !== press) return;
      gearPress = null;
      press.timer = 0;
      if (!canOpenQuickSheet()) return;
      suppressGearClick = true;
      suppressQuickOpenClick = true;
      lastHapticAt = -1e9;
      haptic("heavy");
      openQuickSheet();
    }, GEAR_LONG_PRESS_MS);
    gearPress = press;
  }

  function cancelGearPress() {
    if (!gearPress) return;
    clearTimeout(gearPress.timer);
    gearPress = null;
  }

  gearBtn.addEventListener("pointerdown", gearPointerStart);
  gearBtn.addEventListener("pointerup", function (event) {
    if (gearPress && gearPress.pointerId === event.pointerId) cancelGearPress();
  });
  gearBtn.addEventListener("pointercancel", function (event) {
    if (gearPress && gearPress.pointerId === event.pointerId) cancelGearPress();
  });
  gearBtn.addEventListener("pointerleave", function (event) {
    if (gearPress && gearPress.pointerId === event.pointerId) cancelGearPress();
  });
  gearBtn.addEventListener("pointermove", function (event) {
    if (!gearPress || gearPress.pointerId !== event.pointerId) return;
    const dx = event.clientX - gearPress.startX;
    const dy = event.clientY - gearPress.startY;
    if (dx * dx + dy * dy > GEAR_PRESS_SLOP * GEAR_PRESS_SLOP) cancelGearPress();
  });
  window.addEventListener("scroll", cancelGearPress, true);
  window.addEventListener("blur", cancelGearPress);

  function focusableInQuickSheet() {
    return Array.prototype.slice
      .call(quickSheet.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter(function (node) {
        return node.offsetParent !== null;
      });
  }

  window.addEventListener(
    "keydown",
    function (event) {
      if (!quickSheetOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
        closeQuickSheet();
        return;
      }
      if (event.key === "Tab") {
        const items = focusableInQuickSheet();
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          const inside = active && quickSheet.contains(active);
          if (event.shiftKey && (active === first || active === quickSheet || !inside)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && (active === last || !inside)) {
            event.preventDefault();
            first.focus();
          }
        }
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
        return;
      }
      // Stop the calculator's document-level shortcuts from firing underneath.
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    },
    true
  );

  /* ================================================================== *
   * Back button handling (Android gesture / hardware button)
   * ================================================================== */

  function isShown(node) {
    return !!(node && !node.hidden);
  }

  function handleBack() {
    if (resultBarOpen) {
      closeResultBar(true);
      return true;
    }
    if (quickSheetOpen) {
      closeQuickSheet();
      return true;
    }
    if (settingsOpen) {
      // First back hides the search keyboard (scoped IME) without leaving History.
      const active = document.activeElement;
      if (active && active.id === "oc-history-search") {
        try {
          active.blur();
        } catch (_) {}
        return true;
      }
      if (pendingRestore && !historyView && !whatsNewView) {
        pendingRestore = null;
        renderSettings();
        return true;
      }
      if (historyView || whatsNewView) exitHistoryView();
      else closeSettings();
      return true;
    }

    const shortcuts = document.getElementById("shortcuts-modal");
    if (isShown(shortcuts)) {
      const close = document.getElementById("shortcuts-close");
      if (close) {
        close.click();
        return true;
      }
    }

    const backside = document.getElementById("backside-modal");
    if (isShown(backside)) {
      const close = document.getElementById("backside-close");
      if (close) {
        close.click();
        return true;
      }
    }

    const openMenu = document.querySelector(".dd-menu:not([hidden])");
    if (openMenu) {
      const trigger =
        openMenu.parentElement && openMenu.parentElement.querySelector(".dd-trigger");
      if (trigger) {
        trigger.click();
        return true;
      }
    }

    if (dialog && dialog.open) {
      const close = document.getElementById("close-dialog");
      if (close) {
        close.click();
        return true;
      }
    }

    return false;
  }

  if (Cap && typeof Cap.addListener === "function") {
    try {
      Cap.addListener("App", "backButton", function () {
        if (handleBack()) return;
        callNative("App", "minimizeApp", {});
      });
    } catch (_) {}
  }

  /* ================================================================== *
   * Modal keyboard handling: keep calculator shortcuts from firing behind
   * the settings sheet, close on Escape, trap Tab inside the sheet.
   * ================================================================== */

  function focusableInSheet() {
    return Array.prototype.slice
      .call(
        sheet.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      )
      .filter(function (node) {
        return node.offsetParent !== null;
      });
  }

  window.addEventListener(
    "keydown",
    function (event) {
      if (!settingsOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const activeEsc = document.activeElement;
        if (activeEsc && activeEsc.id === "oc-history-search") {
          try {
            activeEsc.blur();
          } catch (_) {}
          return;
        }
        if (pendingRestore && !historyView && !whatsNewView) {
          pendingRestore = null;
          renderSettings();
          return;
        }
        if (historyView || whatsNewView) exitHistoryView();
        else closeSettings();
        return;
      }
      if (event.key === "Tab") {
        const items = focusableInSheet();
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          if (event.shiftKey && (active === first || active === sheet)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
          } else if (!sheet.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        }
      }
      // Stop the calculator's document-level shortcuts from firing underneath.
      event.stopPropagation();
    },
    true
  );

  /* ================================================================== *
   * Touch polish
   * ================================================================== */

  document.addEventListener("contextmenu", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    if (
      target &&
      target.closest(
        "#keypad, .studio-bar, .screen-bezel, #lcd, .lcd, #dialog, #oc-sheet, #oc-result-bar, #oc-result-backdrop, #oc-settings-btn"
      )
    ) {
      event.preventDefault();
    }
  });

  // Keep the sheet body from rubber-banding the page when it reaches its ends.
  sheetBody.addEventListener(
    "touchmove",
    function (event) {
      event.stopPropagation();
    },
    { passive: true }
  );

  /* ================================================================== *
   * Settings backup / restore + per-model memory (v1.6.0)
   * ================================================================== */

  const BACKUP_FORMAT = "opencalc-backup-v1";
  const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

  /* ---------------- Backup format & validation ---------------- */

  function utf8ByteLength(text) {
    const value = String(text == null ? "" : text);
    try {
      if (typeof TextEncoder === "function") return new TextEncoder().encode(value).length;
    } catch (_) {}
    try {
      return new Blob([value]).size;
    } catch (_) {}
    return value.length * 3;
  }

  function readRawSetting(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function readStoredWorkbench() {
    try {
      const raw = localStorage.getItem(WORKBENCH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return isPlainObject(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function sanitizeWorkbenchSettings(raw) {
    const out = {};
    if (!isPlainObject(raw)) return out;
    Object.keys(raw).forEach(function (key) {
      if (isUnsafeKey(key)) return;
      if (Object.prototype.hasOwnProperty.call(WORKBENCH_SETTING_VALIDATORS, key)) {
        if (WORKBENCH_SETTING_VALIDATORS[key](raw[key])) out[key] = raw[key];
      } else {
        out[key] = raw[key];
      }
    });
    return out;
  }

  function sanitizeWorkbenchForStore(workbench) {
    if (!isPlainObject(workbench)) return null;
    const out = {};
    Object.keys(workbench).forEach(function (key) {
      if (isUnsafeKey(key)) return;
      out[key] = workbench[key];
    });
    if (isPlainObject(out.settings)) out.settings = sanitizeWorkbenchSettings(out.settings);
    if (Array.isArray(out.history)) out.history = out.history.filter(isPlainObject).slice(0, 100);
    return out;
  }

  function validateBackupShape(data) {
    if (!isPlainObject(data)) throw new Error("This isn't an OpenCalc backup file.");
    if (data.format !== BACKUP_FORMAT) {
      throw new Error("Unsupported backup format. Expected " + BACKUP_FORMAT + ".");
    }
    if (typeof data.exportedAt !== "undefined" && typeof data.exportedAt !== "string") {
      throw new Error("Backup has an invalid export date.");
    }
    if (typeof data.appVersion !== "undefined" && typeof data.appVersion !== "string") {
      throw new Error("Backup has an invalid app version.");
    }
    if (!isPlainObject(data.settings)) {
      throw new Error("Backup is missing a valid settings section.");
    }
    if (!Object.prototype.hasOwnProperty.call(data, "workbench")) {
      throw new Error("Backup is missing its workbench section.");
    }
    const wb = data.workbench;
    if (wb !== null) {
      if (!isPlainObject(wb)) throw new Error("Backup has an invalid workbench section.");
      if (Object.prototype.hasOwnProperty.call(wb, "history")) {
        if (!Array.isArray(wb.history)) throw new Error("Backup history is invalid.");
        for (let i = 0; i < wb.history.length; i++) {
          if (!isPlainObject(wb.history[i])) {
            throw new Error("Backup history contains an invalid entry.");
          }
        }
      }
      ["vars", "userFuncs", "settings", "books"].forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(wb, key) && !isPlainObject(wb[key])) {
          throw new Error("Backup " + key + " section is invalid.");
        }
      });
      if (Object.prototype.hasOwnProperty.call(wb, "model") && typeof wb.model !== "string") {
        throw new Error("Backup model is invalid.");
      }
      if (Object.prototype.hasOwnProperty.call(wb, "theme") && typeof wb.theme !== "string") {
        throw new Error("Backup theme is invalid.");
      }
    }
    return data;
  }

  function parseBackupText(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("The selected file is empty.");
    if (utf8ByteLength(text) > MAX_BACKUP_BYTES) throw new Error("Backup file is larger than 2 MB.");
    let data;
    try {
      data = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (_) {
      throw new Error("This file isn't valid JSON.");
    }
    return validateBackupShape(data);
  }

  function createBackupJson() {
    try {
      saveAppState();
    } catch (_) {}
    if (settings.rememberModelPrefs) {
      try {
        captureActiveModelPrefs();
      } catch (_) {}
    }
    const payload = {
      format: BACKUP_FORMAT,
      exportedAt: new Date().toISOString(),
      appVersion: appInfo.versionName,
      settings: normalizeSettings(settings),
      workbench: readStoredWorkbench(),
    };
    const json = JSON.stringify(payload);
    if (utf8ByteLength(json) > MAX_BACKUP_BYTES) {
      throw new Error("Backup is larger than 2 MB. Clear some history and try again.");
    }
    return json;
  }

  function backupFilename() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return "opencalc-backup-" + y + m + d + ".json";
  }

  function formatBackupDate(value) {
    if (!value) return "Unknown";
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    try {
      return date.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return date.toISOString();
    }
  }

  function backupSummary(backup) {
    const wb = isPlainObject(backup.workbench) ? backup.workbench : null;
    const settingsObj = isPlainObject(backup.settings) ? backup.settings : {};
    const history = wb && Array.isArray(wb.history) ? wb.history : [];
    const vars = wb && isPlainObject(wb.vars) ? wb.vars : {};
    const funcs = wb && isPlainObject(wb.userFuncs) ? wb.userFuncs : {};
    let funcCount = 0;
    Object.keys(funcs).forEach(function (key) {
      const value = funcs[key];
      if (typeof value === "string" ? value.trim() !== "" : value !== null && value !== undefined && value !== "") {
        funcCount++;
      }
    });
    let model = "";
    if (typeof settingsObj.model === "string" && settingsObj.model) model = settingsObj.model;
    else if (wb && typeof wb.model === "string") model = wb.model;
    return {
      exportedAt: typeof backup.exportedAt === "string" ? backup.exportedAt : "",
      appVersion: typeof backup.appVersion === "string" ? backup.appVersion : "",
      model: model,
      historyCount: history.length,
      varCount: Object.keys(vars).length,
      funcCount: funcCount,
    };
  }

  /* ---------------- Backup actions ---------------- */

  // Web-edition fallbacks (no native SAF picker): Blob download + file input.
  function webExportBackupFile(filename, content) {
    return new Promise(function (resolve, reject) {
      try {
        const blob = new Blob([content], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename || backupFilename();
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          try {
            a.remove();
            URL.revokeObjectURL(url);
          } catch (_) {}
        }, 1500);
        resolve({ ok: true, uri: "download:" + a.download });
      } catch (err) {
        reject(err);
      }
    });
  }

  function webImportBackupFile() {
    return new Promise(function (resolve) {
      try {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json,text/plain";
        input.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
        document.body.appendChild(input);
        let settled = false;
        let focusTimer = 0;
        const finish = function (value) {
          if (settled) return;
          settled = true;
          clearTimeout(focusTimer);
          try {
            window.removeEventListener("focus", onFocus);
          } catch (_) {}
          setTimeout(function () {
            try {
              input.remove();
            } catch (_) {}
          }, 100);
          resolve(value);
        };
        const onFocus = function () {
          clearTimeout(focusTimer);
          focusTimer = setTimeout(function () {
            if (!settled && (!input.files || !input.files.length)) finish({ ok: true, canceled: true });
          }, 700);
        };
        input.addEventListener("change", function () {
          const file = input.files && input.files[0];
          if (!file) {
            finish({ ok: true, canceled: true });
            return;
          }
          if (file.size > MAX_BACKUP_BYTES) {
            finish({ ok: false, error: "File is larger than 2 MB" });
            return;
          }
          const reader = new FileReader();
          reader.onerror = function () {
            finish({ ok: false, error: "Couldn't read backup file" });
          };
          reader.onload = function () {
            finish({ ok: true, content: String(reader.result || ""), name: file.name || "" });
          };
          reader.readAsText(file);
        });
        input.addEventListener("cancel", function () {
          finish({ ok: true, canceled: true });
        });
        try {
          window.addEventListener("focus", onFocus);
        } catch (_) {}
        input.click();
      } catch (_) {
        resolve({ ok: false, error: "Couldn't open file picker" });
      }
    });
  }

  function handleBackupExport() {
    if (backupExportBusy) return;
    let json;
    try {
      json = createBackupJson();
    } catch (err) {
      showToast(String((err && err.message) || "Couldn't create backup"));
      return;
    }
    backupExportBusy = true;
    (NATIVE
      ? nativeCall("Backup", "exportJson", { filename: backupFilename(), content: json })
      : webExportBackupFile(backupFilename(), json)
    )
      .then(function (res) {
        backupExportBusy = false;
        if (res && res.ok && res.canceled) {
          showToast("Backup canceled");
          return;
        }
        if (res && res.ok) {
          showToast("Backup saved");
          lastHapticAt = -1e9;
          haptic("confirm");
          return;
        }
        showToast("Couldn't save backup — use Copy instead");
      })
      .catch(function () {
        backupExportBusy = false;
        showToast("Couldn't open file picker — use Copy instead");
      });
  }

  function handleBackupCopy() {
    let json;
    try {
      json = createBackupJson();
    } catch (err) {
      showToast(String((err && err.message) || "Couldn't create backup"));
      return;
    }
    copyToClipboard(json)
      .then(function () {
        showToast("Backup copied");
        lastHapticAt = -1e9;
        haptic("confirm");
      })
      .catch(function () {
        showToast("Couldn't copy to clipboard");
      });
  }

  function handleBackupImport() {
    if (backupImportBusy) return;
    backupImportBusy = true;
    (NATIVE ? nativeCall("Backup", "importJson", {}) : webImportBackupFile())
      .then(function (res) {
        backupImportBusy = false;
        if (res && res.ok && res.canceled) {
          showToast("Restore canceled");
          return;
        }
        if (!res || !res.ok) {
          showToast((res && res.error) || "Couldn't open backup file");
          return;
        }
        let backup;
        try {
          backup = parseBackupText(res.content);
        } catch (err) {
          showToast(String((err && err.message) || "Invalid backup file"));
          return;
        }
        pendingRestore = { backup: backup, fileName: typeof res.name === "string" ? res.name : "" };
        if (settingsOpen) renderSettings();
      })
      .catch(function () {
        backupImportBusy = false;
        showToast("Couldn't open file picker");
      });
  }

  /* ---------------- Merge helpers ---------------- */

  function safeShallowMerge(base, extra) {
    const out = {};
    if (isPlainObject(base)) {
      Object.keys(base).forEach(function (key) {
        if (!isUnsafeKey(key)) out[key] = base[key];
      });
    }
    if (isPlainObject(extra)) {
      Object.keys(extra).forEach(function (key) {
        if (!isUnsafeKey(key)) out[key] = extra[key];
      });
    }
    return out;
  }

  function mergeKeyList(a, b) {
    const seen = Object.create(null);
    const keys = [];
    [a, b].forEach(function (obj) {
      if (!isPlainObject(obj)) return;
      Object.keys(obj).forEach(function (key) {
        if (isUnsafeKey(key) || seen[key]) return;
        seen[key] = true;
        keys.push(key);
      });
    });
    return keys;
  }

  function mergeBackupSettings(current, incoming) {
    const out = safeShallowMerge(current, incoming);
    // Nested maps merge per key with the backup winning on conflicts.
    if (isPlainObject(incoming.themes) && isPlainObject(current.themes)) {
      out.themes = safeShallowMerge(current.themes, incoming.themes);
    }
    if (isPlainObject(incoming.modelPrefs) && isPlainObject(current.modelPrefs)) {
      const merged = {};
      mergeKeyList(current.modelPrefs, incoming.modelPrefs).forEach(function (id) {
        const cur = current.modelPrefs[id];
        const inc = incoming.modelPrefs[id];
        if (isPlainObject(inc)) merged[id] = safeShallowMerge(isPlainObject(cur) ? cur : null, inc);
        else if (isPlainObject(cur)) merged[id] = safeShallowMerge(cur, null);
      });
      out.modelPrefs = merged;
    }
    return out;
  }

  function stableStringify(value) {
    if (value === null || typeof value !== "object") {
      const encoded = JSON.stringify(value);
      return encoded === undefined ? "null" : encoded;
    }
    if (Array.isArray(value)) {
      return "[" + value.map(stableStringify).join(",") + "]";
    }
    const keys = Object.keys(value).sort();
    return (
      "{" +
      keys
        .map(function (key) {
          return JSON.stringify(key) + ":" + stableStringify(value[key]);
        })
        .join(",") +
      "}"
    );
  }

  function mergeHistoryLists(currentList, backupList) {
    const out = [];
    const seen = new Set();
    const combined = [];
    if (Array.isArray(currentList)) combined.push.apply(combined, currentList);
    if (Array.isArray(backupList)) combined.push.apply(combined, backupList);
    for (let i = 0; i < combined.length && out.length < 100; i++) {
      const entry = combined[i];
      if (!isPlainObject(entry)) continue;
      let key;
      try {
        key = stableStringify(entry);
      } catch (_) {
        key = JSON.stringify(entry);
      }
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
    return out;
  }

  function mergeBackupWorkbench(current, incoming) {
    if (!isPlainObject(incoming)) {
      return current === null ? null : sanitizeWorkbenchForStore(current);
    }
    const incomingClean = sanitizeWorkbenchForStore(incoming);
    if (!isPlainObject(current)) return incomingClean;
    const out = sanitizeWorkbenchForStore(current) || {};
    Object.keys(incomingClean).forEach(function (key) {
      if (isUnsafeKey(key)) return;
      if (key === "history" && Array.isArray(incomingClean.history)) {
        out.history = mergeHistoryLists(out.history, incomingClean.history);
      } else if (isPlainObject(incomingClean[key]) && isPlainObject(out[key])) {
        out[key] = safeShallowMerge(out[key], incomingClean[key]);
      } else {
        out[key] = incomingClean[key];
      }
    });
    if (Array.isArray(out.history)) out.history = out.history.slice(0, 100);
    return out;
  }

  function applyBackupRestore(mode) {
    const pending = pendingRestore;
    if (!pending || !pending.backup) return;
    const backup = pending.backup;
    let nextSettings;
    let nextWorkbench;
    try {
      if (mode === "replace") {
        nextSettings = normalizeSettings(backup.settings);
        nextWorkbench =
          backup.workbench === null ? null : sanitizeWorkbenchForStore(backup.workbench);
      } else {
        const currentSettings = loadSettings();
        nextSettings = normalizeSettings(mergeBackupSettings(currentSettings, backup.settings));
        const currentWorkbench = readStoredWorkbench();
        nextWorkbench = mergeBackupWorkbench(currentWorkbench, backup.workbench);
      }
    } catch (_) {
      showToast("Couldn't restore this backup");
      return;
    }

    const prevSettingsRaw = readRawSetting(SETTINGS_KEY);
    const prevWorkbenchRaw = readRawSetting(WORKBENCH_KEY);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSettings));
      if (nextWorkbench === null) localStorage.removeItem(WORKBENCH_KEY);
      else localStorage.setItem(WORKBENCH_KEY, JSON.stringify(nextWorkbench));
    } catch (_) {
      try {
        if (prevSettingsRaw === null) localStorage.removeItem(SETTINGS_KEY);
        else localStorage.setItem(SETTINGS_KEY, prevSettingsRaw);
        if (prevWorkbenchRaw === null) localStorage.removeItem(WORKBENCH_KEY);
        else localStorage.setItem(WORKBENCH_KEY, prevWorkbenchRaw);
      } catch (_) {}
      showToast("Couldn't save backup — storage may be full");
      return;
    }

    settings = nextSettings;
    pendingRestore = null;
    try {
      const active = document.activeElement;
      if (active && typeof active.blur === "function") active.blur();
    } catch (_) {}
    try {
      closeSettings();
    } catch (_) {}
    try {
      location.reload();
    } catch (_) {}
  }

  /* ---------------- Settings UI builders ---------------- */

  function buildBackupRow() {
    const row = el("div", "oc-row oc-row-col oc-backup-row");
    const text = el("div", "oc-row-text");
    text.append(
      el("span", "oc-row-label", "Back up settings"),
      el("span", "oc-row-desc", "Save settings, history and variables to a JSON file")
    );
    const actions = el("div", "oc-row-actions oc-backup-actions");
    const saveBtn = el("button", "oc-btn", "Save file");
    saveBtn.type = "button";
    saveBtn.dataset.ocAction = "backup-export";
    saveBtn.dataset.ocHaptic = "click";
    const copyBtn = el("button", "oc-btn", "Copy");
    copyBtn.type = "button";
    copyBtn.title = "Copy backup as text";
    copyBtn.setAttribute("aria-label", "Copy backup as text");
    copyBtn.dataset.ocAction = "backup-copy";
    copyBtn.dataset.ocHaptic = "click";
    actions.append(saveBtn, copyBtn);
    row.append(text, actions);
    return row;
  }

  function buildRestoreRow() {
    const row = el("div", "oc-row");
    const text = el("div", "oc-row-text");
    text.append(
      el("span", "oc-row-label", "Restore settings"),
      el("span", "oc-row-desc", "Open a backup file, then replace or merge your data")
    );
    const btn = el("button", "oc-btn", "Restore from file");
    btn.type = "button";
    btn.dataset.ocAction = "backup-import";
    btn.dataset.ocHaptic = "click";
    row.append(text, btn);
    return row;
  }

  function buildRestoreConfirmCard() {
    const backup = pendingRestore && pendingRestore.backup;
    if (!backup) return buildRestoreRow();
    const info = backupSummary(backup);
    const models = getModels();
    const modelSpec = models.find(function (m) {
      return m.id === info.model;
    });
    const modelLabel = info.model
      ? modelSpec
        ? modelSpec.name + " (" + info.model + ")"
        : info.model
      : "Unknown";
    const card = el("div", "oc-restore-card");
    const head = el("div", "oc-restore-head");
    head.append(
      el("strong", "", "Restore this backup?"),
      el("span", "oc-restore-meta", pendingRestore.fileName || "JSON backup")
    );
    card.append(head);

    const rows = el("div", "oc-restore-rows");
    const addRow = function (label, value) {
      const row = el("div", "oc-restore-row");
      row.append(el("span", "", label), el("strong", "", value));
      rows.append(row);
    };
    addRow("Exported", formatBackupDate(info.exportedAt));
    addRow("App version", info.appVersion ? "v" + info.appVersion.replace(/^v/i, "") : "Unknown");
    addRow("Model", modelLabel);
    addRow("History", info.historyCount + (info.historyCount === 1 ? " entry" : " entries"));
    addRow(
      "Data",
      info.varCount +
        (info.varCount === 1 ? " variable" : " variables") +
        " · " +
        info.funcCount +
        (info.funcCount === 1 ? " function" : " functions")
    );
    card.append(rows);

    card.append(
      el(
        "p",
        "oc-restore-explain",
        "Replace overwrites all current settings, history, variables and functions with the backup. Merge keeps your data and adds the backup's: backup settings, variables and functions win on conflicts, history is combined with duplicates skipped (max 100 entries), and your existing history stays first."
      )
    );

    const actions = el("div", "oc-restore-actions");
    const cancelBtn = el("button", "oc-btn", "Cancel");
    cancelBtn.type = "button";
    cancelBtn.dataset.ocAction = "backup-restore-cancel";
    cancelBtn.dataset.ocHaptic = "tick";
    const replaceBtn = el("button", "oc-btn oc-btn-danger", "Replace");
    replaceBtn.type = "button";
    replaceBtn.dataset.ocAction = "backup-restore-replace";
    replaceBtn.dataset.ocHaptic = "tick";
    const mergeBtn = el("button", "oc-btn oc-btn-primary", "Merge");
    mergeBtn.type = "button";
    mergeBtn.dataset.ocAction = "backup-restore-merge";
    mergeBtn.dataset.ocHaptic = "click";
    actions.append(cancelBtn, replaceBtn, mergeBtn);
    card.append(actions);
    return card;
  }

  function modelPrefsCount() {
    return isPlainObject(settings.modelPrefs) ? Object.keys(settings.modelPrefs).length : 0;
  }

  function buildResetModelPrefsRow() {
    const count = modelPrefsCount();
    const armed = Date.now() < modelPrefsArmedUntil;
    const row = el("div", "oc-row");
    const text = el("div", "oc-row-text");
    text.append(
      el("span", "oc-row-label", "Per-model preferences"),
      el(
        "span",
        "oc-row-desc",
        count
          ? count + (count === 1 ? " model has saved preferences" : " models have saved preferences")
          : "No saved model preferences"
      )
    );
    const btn = el(
      "button",
      "oc-btn oc-btn-danger" + (armed ? " oc-armed" : ""),
      armed ? "Tap again to clear" : "Reset"
    );
    btn.type = "button";
    btn.dataset.ocAction = "reset-model-prefs";
    btn.dataset.ocHaptic = "tick";
    btn.disabled = count === 0;
    row.append(text, btn);
    return row;
  }

  function handleResetModelPrefs() {
    const now = Date.now();
    if (now < modelPrefsArmedUntil) {
      clearTimeout(modelPrefsTimer);
      modelPrefsArmedUntil = 0;
      settings.modelPrefs = {};
      saveSettings();
      renderSettings();
      showToast("Per-model preferences cleared");
      return;
    }
    modelPrefsArmedUntil = now + 3200;
    renderSettings();
    clearTimeout(modelPrefsTimer);
    modelPrefsTimer = setTimeout(function () {
      modelPrefsArmedUntil = 0;
      if (settingsOpen) renderSettings();
    }, 3300);
  }

  /* ---------------- Per-model memory ---------------- */

  let perModelBusy = false;
  let switchModelWrapping = 0;

  function getBaseModelDefaults() {
    const defaults = Object.assign({}, MODEL_PREF_DEFAULTS);
    try {
      if (typeof baseSettings !== "undefined" && isPlainObject(baseSettings)) {
        PER_MODEL_FIELDS.forEach(function (field) {
          if (PER_MODEL_VALIDATORS[field](baseSettings[field])) defaults[field] = baseSettings[field];
        });
      }
    } catch (_) {}
    return defaults;
  }

  function defaultModelPrefsPatch() {
    const defaults = getBaseModelDefaults();
    const patch = {};
    PER_MODEL_FIELDS.forEach(function (field) {
      if (PER_MODEL_VALIDATORS[field](defaults[field])) patch[field] = defaults[field];
    });
    return patch;
  }

  function storedModelPrefsPatch(modelId) {
    if (!modelId || !isPlainObject(settings.modelPrefs)) return null;
    const entry = settings.modelPrefs[modelId];
    if (!isPlainObject(entry)) return null;
    const patch = {};
    PER_MODEL_FIELDS.forEach(function (field) {
      if (
        Object.prototype.hasOwnProperty.call(entry, field) &&
        PER_MODEL_VALIDATORS[field](entry[field])
      ) {
        patch[field] = entry[field];
      }
    });
    return Object.keys(patch).length ? patch : null;
  }

  function hasStoredModelPrefs(modelId) {
    return !!storedModelPrefsPatch(modelId);
  }

  function currentModelPrefSnapshot() {
    const st = getState();
    if (!st || !isPlainObject(st.settings)) return null;
    const snap = {};
    PER_MODEL_FIELDS.forEach(function (field) {
      if (
        Object.prototype.hasOwnProperty.call(st.settings, field) &&
        PER_MODEL_VALIDATORS[field](st.settings[field])
      ) {
        snap[field] = st.settings[field];
      }
    });
    return snap;
  }

  function captureModelPrefsFor(modelId, force) {
    if (!modelId || typeof modelId !== "string") return;
    const snap = currentModelPrefSnapshot();
    if (!snap) return;
    if (!isPlainObject(settings.modelPrefs)) settings.modelPrefs = {};
    const existing = isPlainObject(settings.modelPrefs[modelId]) ? settings.modelPrefs[modelId] : {};
    const merged = Object.assign({}, existing);
    PER_MODEL_FIELDS.forEach(function (field) {
      if (Object.prototype.hasOwnProperty.call(snap, field)) merged[field] = snap[field];
    });
    if (!force && JSON.stringify(existing) === JSON.stringify(merged)) return;
    settings.modelPrefs[modelId] = merged;
    saveSettings();
  }

  function captureActiveModelPrefs() {
    const st = getState();
    if (!st || !st.model) return;
    captureModelPrefsFor(st.model, true);
  }

  function applyModelPrefsPatch(patch) {
    if (!isPlainObject(patch) || !Object.keys(patch).length) return false;
    const st = getState();
    if (!st || !isPlainObject(st.settings)) return false;
    let applied = false;
    try {
      if (typeof window.applySetting === "function") {
        window.applySetting(patch);
        applied = true;
      }
    } catch (_) {
      applied = false;
    }
    if (!applied) {
      try {
        Object.assign(st.settings, patch);
        if (typeof indicators === "function") indicators();
        if (typeof done !== "undefined" && done && typeof showValue === "function") {
          showValue(lastValue);
        } else if (typeof renderNotation === "function") {
          renderNotation();
        }
        saveAppState();
      } catch (_) {}
    }
    return applied;
  }

  function installPerModelHooks() {
    // Snapshot the active model's preferences after every app save().
    try {
      if (typeof window.save === "function" && !window.save.__ocWrapped) {
        const originalSave = window.save;
        const wrappedSave = function () {
          const result = originalSave.apply(this, arguments);
          try {
            if (!perModelBusy && settings.rememberModelPrefs) captureActiveModelPrefs();
          } catch (_) {}
          return result;
        };
        wrappedSave.__ocWrapped = true;
        window.save = wrappedSave;
      }
    } catch (_) {}

    // Wrap the app's global switchModel so every model switch (Settings sheet, quick
    // switcher or direct app call) captures the outgoing model and applies the
    // incoming model's stored preferences.
    try {
      if (typeof window.switchModel === "function" && !window.switchModel.__ocWrapped) {
        const originalSwitch = window.switchModel;
        const wrappedSwitch = function () {
          if (switchModelWrapping > 0) return originalSwitch.apply(this, arguments);
          const before = getState();
          const outgoing = before ? before.model : null;
          if (settings.rememberModelPrefs && outgoing) {
            try {
              captureModelPrefsFor(outgoing);
            } catch (_) {}
          }
          perModelBusy = true;
          try {
            switchModelWrapping++;
            let result;
            try {
              result = originalSwitch.apply(this, arguments);
            } finally {
              switchModelWrapping--;
            }
            const after = getState();
            if (after && after.model && after.model !== outgoing) {
              try {
                if (settings.rememberModelPrefs) {
                  const stored = storedModelPrefsPatch(after.model);
                  const patch = Object.assign({}, defaultModelPrefsPatch(), stored || {});
                  applyModelPrefsPatch(patch);
                }
              } catch (_) {}
              if (settings.rememberModelPrefs) {
                try {
                  captureModelPrefsFor(after.model, true);
                } catch (_) {}
              }
            }
            return result;
          } finally {
            perModelBusy = false;
          }
        };
        wrappedSwitch.__ocWrapped = true;
        window.switchModel = wrappedSwitch;
      }
    } catch (_) {}
  }

  function initPerModelMemoryAtBoot() {
    if (!settings.rememberModelPrefs) return;
    const st = getState();
    if (!st || !st.model) return;
    const stored = storedModelPrefsPatch(st.model);
    perModelBusy = true;
    try {
      if (stored) {
        applyModelPrefsPatch(Object.assign({}, defaultModelPrefsPatch(), stored));
      }
      // No stored entry yet (first run, or upgrade from an older app): keep the
      // current calculator settings loaded from the workbench and seed them as this
      // model's preferences below. Switching to a never-used model later starts it
      // from the app's defaults so one model's preferences never leak to another.
    } finally {
      perModelBusy = false;
    }
    captureModelPrefsFor(st.model, true);
  }

  installPerModelHooks();

  // Shared hooks for other shell features (e.g. the v1.5 quick model switcher).
  window.OpenCalcPerModel = {
    fields: PER_MODEL_FIELDS.slice(),
    capture: function () {
      captureActiveModelPrefs();
    },
    captureFor: function (modelId) {
      const st = getState();
      captureModelPrefsFor(modelId || (st && st.model), true);
    },
    apply: function (modelId) {
      const st = getState();
      const id = modelId || (st && st.model);
      if (!id) return false;
      const stored = storedModelPrefsPatch(id);
      return applyModelPrefsPatch(Object.assign({}, defaultModelPrefsPatch(), stored || {}));
    },
    hasPrefs: hasStoredModelPrefs,
    switchModel: function (id) {
      return performModelSelection(id);
    },
  };

  /* ================================================================== *
   * Boot
   * ================================================================== */

  function boot() {
    // Real installed version/build straight from Android's PackageManager.
    nativeCall("AppUpdater", "getAppVersion", {})
      .then(function (info) {
        if (info && info.versionName) {
          appInfo.versionName = String(info.versionName);
          appInfo.versionCode = info.versionCode || 0;
          if (settingsOpen) renderSettings();
        }
      })
      .catch(function () {})
      .then(function () {
        syncUpdateIndicators();
        // Background check only after the installed version is known (silent, offline-safe).
        maybeAutoCheckUpdates();
      });

    // Suppress per-model snapshots while restoring the model/edition so workbench
    // settings from the previous session aren't attributed to the wrong model.
    perModelBusy = true;
    try {
      if (settings.rememberCalc) {
        const st = getState();
        if (st) {
          const models = getModels();
          const wantedModel =
            models.length && models.some(function (m) {
              return m.id === settings.model;
            })
              ? settings.model
              : st.model;
          if (wantedModel && wantedModel !== st.model) {
            // switchModel() resets the working session (history, mode, ans, ...) as if
            // the user had switched calculators. When boot restores the remembered
            // model, instead keep the workbench data that was just loaded for it.
            const rawWorkbench = readStoredWorkbench();
            const workbenchModel =
              rawWorkbench && typeof rawWorkbench.model === "string" ? rawWorkbench.model : null;
            const keepWorkbench = !workbenchModel || workbenchModel === wantedModel;
            const preserved = keepWorkbench
              ? {
                  history: Array.isArray(st.history) ? st.history : [],
                  ans: st.ans,
                  mode: st.mode,
                  base: st.base,
                  books: st.books,
                  vars: st.vars,
                  userFuncs: st.userFuncs,
                }
              : null;
            switchModelWrapping++;
            try {
              switchModelSafe(wantedModel);
            } finally {
              switchModelWrapping--;
            }
            if (preserved) {
              const switched = getState();
              if (switched) {
                switched.history = preserved.history;
                switched.ans = preserved.ans;
                switched.mode = preserved.mode;
                switched.base = preserved.base;
                switched.books = preserved.books;
                switched.vars = preserved.vars;
                switched.userFuncs = preserved.userFuncs;
                try {
                  if (typeof indicators === "function") indicators();
                } catch (_) {}
                saveAppState();
              }
            }
          }

          const cur = getState();
          if (cur) {
            const spec = models.find(function (m) {
              return m.id === cur.model;
            });
            const wantedTheme = settings.themes[cur.model];
            if (
              spec &&
              wantedTheme &&
              wantedTheme !== cur.theme &&
              spec.colors.some(function (c) {
                return c.id === wantedTheme;
              })
            ) {
              setThemeSafe(wantedTheme);
            }
            const after = getState();
            settings.model = after ? after.model : cur.model;
            if (after && after.theme) settings.themes[after.model] = after.theme;
            saveSettings();
          }
        }
      }
    } finally {
      perModelBusy = false;
    }

    initPerModelMemoryAtBoot();

    if (!settings.rememberHistory) clearHistory();

    applyImmersive();
    applyKeepAwake();

    // Push the saved chrome theme to the home-screen widget (defaults to midnight).
    syncWidgetTheme();

    // Keep settings in sync if the model/edition changes from anywhere else.
    try {
      const observer = new MutationObserver(function () {
        // Safety net: if anything rewrote #brand-text, put the gear back as the "O".
        mountBrandGear();
        syncUpdateIndicators();
        if (!settings.rememberCalc) return;
        const st = getState();
        if (!st) return;
        if (settings.model !== st.model || settings.themes[st.model] !== st.theme) {
          settings.model = st.model;
          settings.themes[st.model] = st.theme;
          saveSettings();
        }
      });
      observer.observe(document.body, { attributes: true, attributeFilter: ["data-model", "data-theme"] });
    } catch (_) {}
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && !settings.rememberHistory) clearHistory();
    else if (!document.hidden) requestWebWakeLock();
  });

  boot();
})();
