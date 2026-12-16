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
 * No-op when the page is opened as a normal web page (window.Capacitor absent).
 */
(function () {
  "use strict";

  const Cap = window.Capacitor;
  if (
    !Cap ||
    typeof Cap.isNativePlatform !== "function" ||
    !Cap.isNativePlatform() ||
    typeof Cap.nativePromise !== "function"
  ) {
    return;
  }

  /* ================================================================== *
   * Native bridge helpers
   * ================================================================== */

  function callNative(plugin, method, options) {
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

  function normalizeSettings(raw) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const bool = function (value, fallback) {
      return typeof value === "boolean" ? value : fallback;
    };
    const num = parseInt(src.hapticStrength, 10);
    const themes =
      src.themes && typeof src.themes === "object" && !Array.isArray(src.themes)
        ? Object.assign({}, src.themes)
        : {};
    const lastCheck =
      typeof src.lastUpdateCheck === "number" && isFinite(src.lastUpdateCheck) && src.lastUpdateCheck > 0
        ? Math.floor(src.lastUpdateCheck)
        : 0;
    const skipped =
      typeof src.skippedVersion === "string" ? src.skippedVersion.trim().replace(/^v/i, "").slice(0, 40) : "";
    const normalized = {
      haptics: bool(src.haptics, true),
      hapticStrength: isFinite(num) ? Math.max(1, Math.min(5, num)) : 3,
      hapticKeyboard: bool(src.hapticKeyboard, true),
      sound: bool(src.sound, true),
      immersive: bool(src.immersive, false),
      rememberCalc: bool(src.rememberCalc, true),
      rememberHistory: bool(src.rememberHistory, true),
      model: typeof src.model === "string" ? src.model : "fx-991ex",
      themes: themes,
      // v1.8.0 update experience
      autoUpdateCheck: bool(src.autoUpdateCheck, true),
      lastUpdateCheck: lastCheck,
      skippedVersion: skipped,
    };
    // Keep unknown/future settings keys (other releases, backup restore) intact.
    return Object.assign({}, src, normalized);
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
  }

  let settings = loadSettings();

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
  // What's new release-notes sub-view (v1.8.0)
  let whatsNewView = false;

  gearBtn.addEventListener("click", function (event) {
    event.stopPropagation();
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
    settingsOpen = true;
    historyView = false;
    whatsNewView = false;
    historyQuery = "";
    historyArmedClearUntil = 0;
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
    versionName: (typeof window.__OC_APP_VERSION__ === "string" && window.__OC_APP_VERSION__) || "1.2.0",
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
    if (typeof Cap.addListener === "function") {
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
    const btn = el("button", "oc-btn oc-btn-primary oc-update-btn", installLabel);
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
        "Downloads the signed APK from GitHub Releases and verifies its SHA-256 digest before Android asks you to confirm the install."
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
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(value).catch(function () {
        return legacyCopy(value);
      });
    }
    return legacyCopy(value);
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

      const delBtn = el("button", "oc-hist-act oc-hist-del");
      delBtn.type = "button";
      delBtn.title = "Delete entry";
      delBtn.setAttribute("aria-label", "Delete entry");
      delBtn.dataset.ocAction = "history-delete";
      delBtn.dataset.index = String(item.index);
      delBtn.dataset.ocHaptic = "tick";
      delBtn.innerHTML = TRASH_SVG;

      side.append(ansBtn, copyBtn, delBtn);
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
    dGroup.append(
      buildSwitchRow("immersive", "Immersive full screen", "Hide the status bar while calculating", "tick")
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
    saveSettings();
    if (key === "immersive") applyImmersive();

    // Audible/tactile confirmation when enabling feedback.
    if ((key === "haptics" || key === "hapticKeyboard") && next) {
      lastHapticAt = -1e9;
      haptic("click");
    }
    renderSettings();
    // Turning auto-check back on may run a background check if the 24 h cache expired.
    if (key === "autoUpdateCheck" && next) maybeAutoCheckUpdates();
  }

  function selectModel(id) {
    const st = getState();
    if (!st || st.model === id) return;
    if (!switchModelSafe(id)) return;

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
    renderSettings();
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
          copyToClipboard(h.text)
            .then(function () {
              showToast("Copied “" + String(h.text).slice(0, 42) + "”");
              lastHapticAt = -1e9;
              haptic("confirm");
            })
            .catch(function () {
              showToast("Couldn't copy to clipboard");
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
   * Back button handling (Android gesture / hardware button)
   * ================================================================== */

  function isShown(node) {
    return !!(node && !node.hidden);
  }

  function handleBack() {
    if (settingsOpen) {
      // First back hides the search keyboard (scoped IME) without leaving History.
      const active = document.activeElement;
      if (active && active.id === "oc-history-search") {
        try {
          active.blur();
        } catch (_) {}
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

  if (typeof Cap.addListener === "function") {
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
    if (target && target.closest("#keypad, .studio-bar, #dialog, #oc-sheet, #oc-settings-btn")) {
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
        if (wantedModel && wantedModel !== st.model) switchModelSafe(wantedModel);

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

    if (!settings.rememberHistory) clearHistory();

    applyImmersive();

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
  });

  boot();
})();
