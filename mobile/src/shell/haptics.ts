import { NATIVE, callNative } from "./bridge";
import { settings } from "./store";
import { uiState } from "../ui/state";
import { announceError, announceResult } from "../ui/a11y";

const TICK_KEYS = new Set(["shift", "alpha", "up", "down", "left", "right", "menu", "optn"]);
const HEAVY_KEYS = new Set(["ac", "on"]);
const TOOLBAR_SELECTOR =
  ".studio-bar button, .dd-menu button, #dialog button, .shortcuts-close, .backside-close, .backside-trigger";

let lastHapticAt = -1e9;

export function resetHapticThrottle(): void {
  lastHapticAt = -1e9;
}

function rawHaptic(kind: string): void {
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

export function haptic(kind: string): void {
  if (!settings.haptics) return;
  const now = performance.now();
  // pointerdown + click can arrive back-to-back on some devices; never double-fire.
  if (now - lastHapticAt < 14) return;
  lastHapticAt = now;
  rawHaptic(kind);
}

let previewTimer = 0;
export function previewStrength(): void {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(function () {
    if (!settings.haptics) return;
    lastHapticAt = performance.now();
    rawHaptic("click");
  }, 40);
}

export function installHaptics(): void {
  // Press feedback fires on pointerdown, like a physical key.
  document.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest("#oc-sheet")) return; // sheet handles its own controls

      const keyButton = target.closest("#keypad button[data-key]") as HTMLElement | null;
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
  const dialog = document.getElementById("dialog") as HTMLDialogElement | null;
  const answerEl = document.getElementById("answer");
  let resultTimer = 0;

  function resultState(): string {
    const answer = answerEl ? (answerEl.textContent as string).trim() : "";
    const panel = dialog && dialog.open ? dialog.dataset.panel || "open" : "";
    return answer + "\u0001" + panel;
  }

  function resultIsError(): boolean {
    if (dialog && dialog.open) {
      const panel = dialog.dataset.panel || "";
      const titleEl = document.getElementById("dialog-title");
      const title = titleEl ? titleEl.textContent || "" : "";
      if (panel === "error" || /ERROR/i.test(title)) return true;
    }
    return !!(answerEl && /ERROR/i.test(answerEl.textContent as string));
  }

  // Spoken text for the finished result: prefer the calculator's readable
  // aria-label/title (fractions, roots, base-N) over rendered notation.
  function resultAnnouncementText(): string {
    if (!answerEl) return "";
    const aria = answerEl.getAttribute("aria-label");
    if (aria && aria.trim()) return aria.trim();
    const title = answerEl.title;
    if (title && title.trim()) return title.trim();
    return String(answerEl.textContent || "").trim();
  }

  function errorAnnouncementText(): string {
    if (dialog && dialog.open) {
      const titleEl = document.getElementById("dialog-title");
      const title = titleEl ? String(titleEl.textContent || "").trim() : "";
      if (title) return title;
    }
    return resultAnnouncementText() || "Error";
  }

  function scheduleResultCheck(before: string): void {
    clearTimeout(resultTimer);
    resultTimer = setTimeout(function () {
      if (resultState() === before) return;
      if (resultIsError()) {
        haptic("reject");
        announceError(errorAnnouncementText());
      } else if (answerEl && (answerEl.textContent as string).trim()) {
        haptic("confirm");
        announceResult(resultAnnouncementText());
      }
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
      if (uiState.settingsOpen) return; // window capture handler deals with modal keys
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
          (active as HTMLElement).matches &&
          (active as HTMLElement).matches("#keypad button, #dialog button, .studio-bar button") &&
          !(active as HTMLElement).matches('#keypad button[data-key="equals"]');
        if (!otherButton) scheduleResultCheck(resultState());
      }
    },
    true
  );

  try {
    window.addEventListener("pagehide", function () {
      clearTimeout(previewTimer);
      clearTimeout(resultTimer);
    });
  } catch (_) {}
}
