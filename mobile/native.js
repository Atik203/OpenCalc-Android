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

  /* ================================================================== *
   * Settings store (persisted in WebView localStorage)
   * ================================================================== */

  const SETTINGS_KEY = "opencalc-native-v1";
  const WORKBENCH_KEY = "opencalc-workbench-v1";

  const STRENGTH_LABELS = ["", "Light", "Gentle", "Standard", "Strong", "Max"];

  function normalizeSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const bool = function (value, fallback) {
      return typeof value === "boolean" ? value : fallback;
    };
    const num = parseInt(src.hapticStrength, 10);
    const themes =
      src.themes && typeof src.themes === "object" && !Array.isArray(src.themes)
        ? Object.assign({}, src.themes)
        : {};
    return {
      haptics: bool(src.haptics, true),
      hapticStrength: isFinite(num) ? Math.max(1, Math.min(5, num)) : 3,
      hapticKeyboard: bool(src.hapticKeyboard, true),
      sound: bool(src.sound, true),
      immersive: bool(src.immersive, false),
      rememberCalc: bool(src.rememberCalc, true),
      rememberHistory: bool(src.rememberHistory, true),
      model: typeof src.model === "string" ? src.model : "fx-991ex",
      themes: themes,
    };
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
    "<div>" +
    '<h2 id="oc-sheet-title">Settings</h2>' +
    '<p class="oc-sheet-sub">OpenCalc 991-EX</p>' +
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

  gearBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    openSettings();
  });

  backdrop.addEventListener("click", function () {
    closeSettings();
  });

  function openSettings() {
    if (settingsOpen) return;
    settingsOpen = true;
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
  }

  function closeSettings() {
    if (!settingsOpen) return;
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

  function renderSettings() {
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
    const hBtn = el("button", "oc-btn", "Clear");
    hBtn.type = "button";
    hBtn.dataset.ocAction = "clear-history";
    hBtn.dataset.ocHaptic = "click";
    hBtn.disabled = historyCount === 0;
    hRow.append(hText, hBtn);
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

    /* ---- About ---- */
    frag.append(el("h3", "oc-sec-title", "About"));
    const aGroup = el("div", "oc-group");
    const aRow = el("div", "oc-row");
    const aText = el("div", "oc-row-text");
    aText.append(
      el("span", "oc-row-label", "OpenCalc 991-EX · 1.0.0"),
      el(
        "span",
        "oc-row-desc",
        "Four Casio models, native haptics, fully offline. No network, accounts or ads."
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
      case "reset-data":
        handleResetClick();
        break;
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
      closeSettings();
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
        closeSettings();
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
