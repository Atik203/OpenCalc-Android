import { saveSettings, settings } from "../shell/store";
import { GEAR_SVG, el, isShown } from "./dom";
import { getGearButton, uiState } from "./state";

// One-time "Tips & gestures" card (v2.1.0).
// Explains the three shell gestures (tap gear, long-press gear, long-press LCD).
// Shown once shortly after boot when no other modal is open; reopenable from
// Settings -> About. Themed through the shared --oc-* chrome tokens.

const AUTO_DELAY_MS = 1300;
const CLOSE_MS = 220;

const TARGET_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/>' +
  "</svg>";

const LCD_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="3.5" y="6" width="17" height="11" rx="2.4"/><path d="M7.5 11.5h9M7.5 14h5"/>' +
  "</svg>";

let tipsBackdrop: HTMLDivElement;
let tipsDialog: HTMLElement;
let gotItBtn: HTMLButtonElement;
let lastFocused: HTMLElement | null = null;
let autoTimer = 0;
let closeTimer = 0;
let initialized = false;

function anyOtherModalOpen(): boolean {
  if (uiState.settingsOpen || uiState.quickSheetOpen || uiState.resultBarOpen) return true;
  if (uiState.sheet && !uiState.sheet.hidden) return true;
  const sheetEl = document.getElementById("oc-sheet");
  if (sheetEl && !sheetEl.hidden) return true;
  const quickEl = document.getElementById("oc-quick-sheet");
  if (quickEl && !quickEl.hidden) return true;
  const resultEl = document.getElementById("oc-result-bar");
  if (resultEl && !resultEl.hidden) return true;
  const dialog = document.getElementById("dialog") as HTMLDialogElement | null;
  if (dialog && dialog.open) return true;
  if (document.querySelector("dialog[open]")) return true;
  if (isShown(document.getElementById("shortcuts-modal"))) return true;
  if (isShown(document.getElementById("backside-modal"))) return true;
  if (document.querySelector(".dd-menu:not([hidden])")) return true;
  return false;
}

function focusableInTips(): HTMLElement[] {
  return Array.prototype.slice
    .call(
      tipsDialog.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    )
    .filter(function (node: HTMLElement) {
      return node.offsetParent !== null;
    }) as HTMLElement[];
}

export function openTips(): void {
  if (!initialized || uiState.tipsOpen) return;
  clearTimeout(autoTimer);
  autoTimer = 0;
  const active = document.activeElement;
  lastFocused = active instanceof HTMLElement && active !== document.body ? active : null;
  uiState.tipsOpen = true;
  clearTimeout(closeTimer);
  tipsBackdrop.hidden = false;
  tipsDialog.hidden = false;
  requestAnimationFrame(function () {
    if (!uiState.tipsOpen) return;
    tipsBackdrop.classList.add("oc-show");
    tipsDialog.classList.add("oc-show");
    try {
      gotItBtn.focus({ preventScroll: true });
    } catch (_) {}
  });
}

export function closeTips(): void {
  if (!uiState.tipsOpen) return;
  uiState.tipsOpen = false;
  tipsBackdrop.classList.remove("oc-show");
  tipsDialog.classList.remove("oc-show");
  clearTimeout(closeTimer);
  closeTimer = window.setTimeout(function () {
    if (uiState.tipsOpen) return;
    tipsBackdrop.hidden = true;
    tipsDialog.hidden = true;
  }, CLOSE_MS);
  // Dismissing (auto-shown or reopened) marks the tips as seen for future launches.
  if (!settings.tipsSeen) {
    settings.tipsSeen = true;
    saveSettings();
  }
  const target = lastFocused;
  lastFocused = null;
  try {
    if (
      target &&
      document.contains(target) &&
      !target.hidden &&
      target.offsetParent !== null &&
      typeof target.focus === "function"
    ) {
      target.focus({ preventScroll: true });
    } else {
      const gear = getGearButton();
      if (gear) gear.focus({ preventScroll: true });
    }
  } catch (_) {}
}

// Wait ~1.3 s after boot, then show once if tips haven't been seen and no other
// modal/sheet is open. If something is open, skip this session (tipsSeen stays
// false so the tips can appear on the next launch).
export function scheduleTipsAfterBoot(delayMs?: number): void {
  if (!initialized) return;
  clearTimeout(autoTimer);
  const delay = typeof delayMs === "number" && delayMs >= 0 ? delayMs : AUTO_DELAY_MS;
  autoTimer = window.setTimeout(function () {
    autoTimer = 0;
    if (settings.tipsSeen || uiState.tipsOpen) return;
    if (anyOtherModalOpen()) return;
    openTips();
  }, delay);
}

export function initTips(): void {
  if (initialized) return;
  initialized = true;

  tipsBackdrop = el("div", "oc-tips-backdrop");
  tipsBackdrop.id = "oc-tips-backdrop";
  tipsBackdrop.hidden = true;
  tipsBackdrop.setAttribute("aria-hidden", "true");

  tipsDialog = el("section", "oc-tips");
  tipsDialog.id = "oc-tips";
  tipsDialog.hidden = true;
  tipsDialog.tabIndex = -1;
  tipsDialog.setAttribute("role", "dialog");
  tipsDialog.setAttribute("aria-modal", "true");
  tipsDialog.setAttribute("aria-labelledby", "oc-tips-title");
  tipsDialog.setAttribute("aria-describedby", "oc-tips-sub");
  tipsDialog.innerHTML =
    '<div class="oc-tips-head">' +
    '<span class="oc-tips-badge" aria-hidden="true">' +
    GEAR_SVG +
    "</span>" +
    '<div class="oc-tips-head-text">' +
    '<h2 id="oc-tips-title">Tips &amp; gestures</h2>' +
    '<p class="oc-tips-sub" id="oc-tips-sub">Three quick shortcuts for everyday use.</p>' +
    "</div>" +
    "</div>" +
    '<ul class="oc-tips-list">' +
    '<li class="oc-tips-item">' +
    '<span class="oc-tips-icon" aria-hidden="true">' +
    GEAR_SVG +
    "</span>" +
    '<div class="oc-tips-item-text">' +
    "<strong>Tap CASI⚙</strong>" +
    "<span>Open Settings for models, themes, updates, backup and more.</span>" +
    "</div>" +
    "</li>" +
    '<li class="oc-tips-item">' +
    '<span class="oc-tips-icon" aria-hidden="true">' +
    TARGET_SVG +
    "</span>" +
    '<div class="oc-tips-item-text">' +
    "<strong>Long-press CASI⚙</strong>" +
    "<span>Open Quick switch to change the calculator model or edition.</span>" +
    "</div>" +
    "</li>" +
    '<li class="oc-tips-item">' +
    '<span class="oc-tips-icon" aria-hidden="true">' +
    LCD_SVG +
    "</span>" +
    '<div class="oc-tips-item-text">' +
    "<strong>Long-press LCD</strong>" +
    "<span>Open result actions to copy or share the result and expression.</span>" +
    "</div>" +
    "</li>" +
    "</ul>" +
    '<button type="button" class="oc-btn oc-btn-primary oc-tips-got-it" id="oc-tips-got-it" data-oc-action="tips-close" data-oc-haptic="click">Got it</button>';

  document.body.append(tipsBackdrop, tipsDialog);
  gotItBtn = tipsDialog.querySelector("#oc-tips-got-it") as HTMLButtonElement;

  tipsBackdrop.addEventListener("click", function () {
    closeTips();
  });

  tipsDialog.addEventListener("click", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    if (target && target.closest('[data-oc-action="tips-close"]')) closeTips();
  });

  window.addEventListener(
    "keydown",
    function (event) {
      if (!uiState.tipsOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
        closeTips();
        return;
      }
      if (event.key === "Tab") {
        const items = focusableInTips();
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          const inside = !!active && tipsDialog.contains(active);
          if (event.shiftKey && (active === first || active === tipsDialog || !inside)) {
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
}
