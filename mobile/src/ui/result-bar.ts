import { prettyExpression } from "../lib/format";
import { getState } from "../shell/calculator";
import { haptic, resetHapticThrottle } from "../shell/haptics";
import {
  CLOSE_SVG,
  COPY_SVG,
  EXPR_SVG,
  SHARE_SVG,
  copyWithFeedback,
  el,
  shareTextNative,
  showToast,
} from "./dom";
import { getGearButton, uiState } from "./state";

// Exact on-screen result. Math-typed answers put the plain string in
// aria-label/title (their textContent can miss fraction bars), plain answers
// use title/textContent.
function currentResultText(): string {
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

function currentExpressionText(): string {
  let raw = "";
  try {
    const exprEl = document.getElementById("expression") as HTMLInputElement | null;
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

function shareResultText(): string {
  return currentResultText() || currentExpressionText();
}

let resultBarCloseTimer = 0;
let resultBackdrop: HTMLDivElement;
let resultBar: HTMLElement;
let dialog: HTMLDialogElement | null = null;

function updateResultBarContent(): void {
  const resultText = currentResultText();
  const exprText = currentExpressionText();
  const preview = document.getElementById("oc-result-preview");
  const copyResultBtn = document.getElementById("oc-result-copy") as HTMLButtonElement | null;
  const copyExprBtn = document.getElementById("oc-result-copy-expr") as HTMLButtonElement | null;
  const shareBtn = document.getElementById("oc-result-share") as HTMLButtonElement | null;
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

export function openResultBar(): boolean {
  if (uiState.settingsOpen || uiState.resultBarOpen) return false;
  updateResultBarContent();
  if (!currentResultText() && !currentExpressionText()) return false;
  clearTimeout(resultBarCloseTimer);
  uiState.resultBarOpen = true;
  resultBackdrop.hidden = false;
  resultBar.hidden = false;
  requestAnimationFrame(function () {
    if (!uiState.resultBarOpen) return;
    resultBackdrop.classList.add("oc-show");
    resultBar.classList.add("oc-show");
    try {
      resultBar.focus({ preventScroll: true });
    } catch (_) {}
  });
  return true;
}

export function closeResultBar(restoreFocus?: boolean): void {
  if (!uiState.resultBarOpen) return;
  uiState.resultBarOpen = false;
  resultBackdrop.classList.remove("oc-show");
  resultBar.classList.remove("oc-show");
  clearTimeout(resultBarCloseTimer);
  resultBarCloseTimer = setTimeout(function () {
    if (uiState.resultBarOpen) return;
    resultBackdrop.hidden = true;
    resultBar.hidden = true;
  }, 200);
  if (restoreFocus) {
    try {
      getGearButton().focus({ preventScroll: true });
    } catch (_) {}
  }
}

function handleResultAction(action: string | undefined): void {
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

// Long-press on the LCD (the calculator itself is pointer-events:none, so the
// press lands on .screen-bezel). ≈450 ms with movement cancel; never fires
// over the LCD dialog, solar key, settings sheet or while powered off.
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_TOLERANCE = 12;
let lcdPressTimer = 0;
let lcdPressPointerId: number | null = null;
let lcdPressStartX = 0;
let lcdPressStartY = 0;

function cancelLcdLongPress(): void {
  if (lcdPressTimer) {
    clearTimeout(lcdPressTimer);
    lcdPressTimer = 0;
  }
  lcdPressPointerId = null;
}

function lcdLongPressAllowed(): boolean {
  if (uiState.settingsOpen || uiState.resultBarOpen || uiState.quickSheetOpen || uiState.tipsOpen)
    return false;
  const lcd = document.getElementById("lcd");
  if (!lcd || lcd.classList.contains("off")) return false;
  if (dialog && dialog.open) return false;
  if (document.querySelector("dialog[open]")) return false;
  return true;
}

export function initResultBar(): void {
  dialog = document.getElementById("dialog") as HTMLDialogElement | null;

  resultBackdrop = el("div", "oc-result-backdrop");
  resultBackdrop.id = "oc-result-backdrop";
  resultBackdrop.hidden = true;
  resultBackdrop.setAttribute("aria-hidden", "true");

  resultBar = el("section", "oc-result-bar");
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

  resultBackdrop.addEventListener("click", function () {
    closeResultBar(true);
  });

  resultBar.addEventListener(
    "pointerdown",
    function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const control = target.closest("[data-oc-haptic]") as HTMLElement | null;
      if (!control || (control as HTMLButtonElement).disabled) return;
      resetHapticThrottle();
      haptic(control.dataset.ocHaptic || "tick");
    },
    true
  );

  resultBar.addEventListener("click", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    const actionEl = target ? (target.closest("[data-result-action]") as HTMLElement | null) : null;
    if (!actionEl || (actionEl as HTMLButtonElement).disabled) return;
    if (event.detail === 0) {
      resetHapticThrottle();
      haptic(actionEl.dataset.ocHaptic || "tick");
    }
    handleResultAction(actionEl.dataset.resultAction);
  });

  const screenBezel = document.querySelector(".screen-bezel");
  if (screenBezel) {
    screenBezel.addEventListener("pointerdown", function (event) {
      const pe = event as PointerEvent;
      if (pe.pointerType === "mouse" && pe.button !== 0) return;
      if (pe.isPrimary === false) return;
      const target = pe.target instanceof Element ? pe.target : null;
      if (target && target.closest("#dialog, .solar, .solar-wrap, #oc-sheet, #oc-result-bar")) return;
      if (!lcdLongPressAllowed()) return;
      cancelLcdLongPress();
      const pointerId = pe.pointerId;
      lcdPressPointerId = pointerId;
      lcdPressStartX = pe.clientX;
      lcdPressStartY = pe.clientY;
      try {
        pe.preventDefault();
      } catch (_) {}
      lcdPressTimer = setTimeout(function () {
        lcdPressTimer = 0;
        if (lcdPressPointerId !== pointerId) return;
        lcdPressPointerId = null;
        if (!lcdLongPressAllowed()) return;
        if (openResultBar()) {
          resetHapticThrottle();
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
  window.addEventListener("pagehide", function () {
    cancelLcdLongPress();
    if (resultBarCloseTimer) {
      clearTimeout(resultBarCloseTimer);
      resultBarCloseTimer = 0;
    }
  });

  // While the result action bar is open it behaves like a modal: Esc / back
  // dismisses it, calculator shortcuts behind it are blocked, Tab stays inside.
  window.addEventListener(
    "keydown",
    function (event) {
      if (!uiState.resultBarOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeResultBar(true);
        return;
      }
      if (event.key === "Tab") {
        const items = Array.prototype.slice.call(
          resultBar.querySelectorAll("button:not([disabled])")
        ) as HTMLElement[];
        if (items.length) {
          const active = document.activeElement;
          const idx = items.indexOf(active as HTMLElement);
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
}
