import { getModels, getState, setThemeSafe, switchModelSafe } from "../shell/calculator";
import { haptic, resetHapticThrottle } from "../shell/haptics";
import { saveSettings, settings } from "../shell/store";
import type { CalculatorColor, CalculatorModelSpec, GearPressState } from "../types";
import { el, isShown } from "./dom";
import { getGearButton, getSheet, uiState } from "./state";

interface QuickActiveState {
  modelId: string;
  themeId: string;
  spec: CalculatorModelSpec | null;
  colors: CalculatorColor[];
}

const GEAR_LONG_PRESS_MS = 500;
const GEAR_PRESS_SLOP = 10;

let quickBackdrop: HTMLDivElement;
let quickSheet: HTMLElement;
let quickModelsEl: HTMLElement;
let quickEditionsEl: HTMLElement;
let quickEdNameEl: HTMLElement;
let quickSubEl: HTMLElement;
let quickDoneBtn: HTMLButtonElement;
let quickCloseTimer = 0;
let suppressQuickOpenClick = false;
let gearPress: GearPressState | null = null;
let dialog: HTMLDialogElement | null = null;

function isOtherModalOpen(): boolean {
  if (uiState.resultBarOpen || uiState.tipsOpen) return true;
  if (dialog && dialog.open) return true;
  if (isShown(document.getElementById("shortcuts-modal"))) return true;
  if (isShown(document.getElementById("backside-modal"))) return true;
  if (document.querySelector(".dd-menu:not([hidden])")) return true;
  return false;
}

function canOpenQuickSheet(): boolean {
  if (!settings.quickSwitch) return false;
  if (uiState.settingsOpen || uiState.quickSheetOpen) return false;
  if (!getSheet().hidden) return false; // full Settings sheet is still closing
  if (isOtherModalOpen()) return false;
  return true;
}

function quickActiveState(): QuickActiveState {
  const st = getState();
  const models = getModels();
  let modelId: string = st && st.model ? st.model : settings.model;
  let spec =
    models.find(function (m) {
      return m.id === modelId;
    }) || null;
  if (!spec) {
    spec = models[0] || null;
    if (spec) modelId = spec.id;
  }
  const colors = spec && Array.isArray(spec.colors) ? spec.colors : [];
  let themeId: string = st && st.model === modelId ? st.theme : settings.themes[modelId];
  if (
    !colors.some(function (c) {
      return c.id === themeId;
    })
  ) {
    themeId = colors.length ? colors[0].id : themeId || "";
  }
  return { modelId: modelId, themeId: themeId, spec: spec, colors: colors };
}

function buildQuickModels(): void {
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

function renderQuickEditions(active?: QuickActiveState): void {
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
    dot.setAttribute("aria-hidden", "true");
    dot.style.setProperty("--sw-body", c.body || "#222222");
    dot.style.setProperty("--sw-accent", c.accent || "#3d7fe0");
    b.append(dot);
    frag.append(b);
  });
  quickEditionsEl.replaceChildren(frag);
}

function syncQuickModels(active?: QuickActiveState): void {
  const state = active || quickActiveState();
  Array.prototype.forEach.call(quickModelsEl.children, function (b: HTMLElement) {
    const selected = b.dataset.id === state.modelId;
    b.classList.toggle("oc-selected", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
}

function syncQuickEditions(active?: QuickActiveState): void {
  const state = active || quickActiveState();
  Array.prototype.forEach.call(quickEditionsEl.children, function (b: HTMLElement) {
    const selected = b.dataset.id === state.themeId;
    b.classList.toggle("oc-selected", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
}

function syncQuickLabels(active?: QuickActiveState): void {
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

function selectedQuickModelButton(): HTMLElement | null {
  const active = quickActiveState();
  const chips = quickModelsEl.children;
  for (let i = 0; i < chips.length; i++) {
    if ((chips[i] as HTMLElement).dataset.id === active.modelId) return chips[i] as HTMLElement;
  }
  return (chips[0] as HTMLElement) || null;
}

function refreshQuickSheet(rebuildEditions: boolean): void {
  if (quickModelsEl.childElementCount === 0) buildQuickModels();
  const active = quickActiveState();
  syncQuickModels(active);
  if (rebuildEditions) renderQuickEditions(active);
  else syncQuickEditions(active);
  syncQuickLabels(active);
}

export function openQuickSheet(): void {
  if (uiState.quickSheetOpen) return;
  if (uiState.settingsOpen || !getSheet().hidden) return;
  if (isOtherModalOpen()) return;
  uiState.quickSheetOpen = true;
  clearTimeout(quickCloseTimer);
  refreshQuickSheet(true);
  quickBackdrop.hidden = false;
  quickSheet.hidden = false;
  requestAnimationFrame(function () {
    if (!uiState.quickSheetOpen) return;
    quickBackdrop.classList.add("oc-show");
    quickSheet.classList.add("oc-show");
    const target = selectedQuickModelButton() || quickDoneBtn || quickSheet;
    try {
      target.focus({ preventScroll: true });
    } catch (_) {}
  });
}

export function closeQuickSheet(restoreFocus?: boolean): void {
  if (!uiState.quickSheetOpen) return;
  uiState.quickSheetOpen = false;
  quickBackdrop.classList.remove("oc-show");
  quickSheet.classList.remove("oc-show");
  clearTimeout(quickCloseTimer);
  quickCloseTimer = setTimeout(function () {
    if (uiState.quickSheetOpen) return;
    quickBackdrop.hidden = true;
    quickSheet.hidden = true;
  }, 200);
  if (restoreFocus !== false) {
    try {
      getGearButton().focus({ preventScroll: true });
    } catch (_) {}
  }
}

function quickSelectModel(id: string | undefined): void {
  const st = getState();
  const models = getModels();
  const spec = models.find(function (m) {
    return m.id === id;
  });
  if (!spec) return;
  const modelId = id as string;
  if (!st || st.model !== modelId) {
    if (!switchModelSafe(modelId)) return;
    // Restore the edition last used with this model when it still exists.
    const savedTheme = settings.themes[modelId];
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
    settings.model = modelId;
    if (after && after.theme) settings.themes[modelId] = after.theme;
    else if (validSaved) settings.themes[modelId] = savedTheme;
    else if (Array.isArray(spec.colors) && spec.colors.length) settings.themes[modelId] = spec.colors[0].id;
    saveSettings();
    resetHapticThrottle();
    haptic("confirm");
  } else {
    settings.model = modelId;
    if (st && st.theme) settings.themes[modelId] = st.theme;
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

function quickSelectEdition(id: string | undefined): void {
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
  if (!setThemeSafe(id as string)) return;
  const cur = getState();
  if (cur) {
    settings.themes[cur.model] = cur.theme;
    settings.model = cur.model;
  } else {
    settings.themes[active.modelId] = id as string;
    settings.model = active.modelId;
  }
  saveSettings();
  resetHapticThrottle();
  haptic("click");
  const next = quickActiveState();
  syncQuickEditions(next);
  syncQuickLabels(next);
}

function cancelGearPress(): void {
  if (!gearPress) return;
  clearTimeout(gearPress.timer);
  gearPress = null;
}

function gearPointerStart(event: PointerEvent): void {
  if (event.button !== undefined && event.button !== 0) return;
  if (event.isPrimary === false) return;
  uiState.suppressGearClick = false;
  cancelGearPress();
  if (!canOpenQuickSheet()) return;
  const press: GearPressState = {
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
    uiState.suppressGearClick = true;
    suppressQuickOpenClick = true;
    resetHapticThrottle();
    haptic("heavy");
    openQuickSheet();
  }, GEAR_LONG_PRESS_MS);
  gearPress = press;
}

function focusableInQuickSheet(): HTMLElement[] {
  return Array.prototype.slice
    .call(quickSheet.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
    .filter(function (node: HTMLElement) {
      return node.offsetParent !== null;
    }) as HTMLElement[];
}

export function initQuickSheet(): void {
  dialog = document.getElementById("dialog") as HTMLDialogElement | null;

  quickBackdrop = el("div", "oc-quick-backdrop");
  quickBackdrop.id = "oc-quick-backdrop";
  quickBackdrop.hidden = true;
  quickBackdrop.setAttribute("aria-hidden", "true");

  quickSheet = el("section", "oc-quick-sheet");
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

  quickModelsEl = quickSheet.querySelector("#oc-quick-models") as HTMLElement;
  quickEditionsEl = quickSheet.querySelector("#oc-quick-editions") as HTMLElement;
  quickEdNameEl = quickSheet.querySelector("#oc-quick-ed-name") as HTMLElement;
  quickSubEl = quickSheet.querySelector("#oc-quick-sub") as HTMLElement;
  quickDoneBtn = quickSheet.querySelector("#oc-quick-done") as HTMLButtonElement;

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
      const control = target.closest("[data-oc-haptic]") as HTMLElement | null;
      if (!control || (control as HTMLButtonElement).disabled) return;
      resetHapticThrottle();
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
    const actionEl = target.closest("[data-quick-action]") as HTMLElement | null;
    if (actionEl) {
      const action = actionEl.dataset.quickAction;
      if (action === "model") quickSelectModel(actionEl.dataset.id);
      else if (action === "edition") quickSelectEdition(actionEl.dataset.id);
      return;
    }
    if (target.closest("#oc-quick-done")) {
      if (event.detail === 0) {
        resetHapticThrottle();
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

  const gearBtn = getGearButton();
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
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelGearPress();
  });
  window.addEventListener("pagehide", function () {
    cancelGearPress();
    if (quickCloseTimer) {
      clearTimeout(quickCloseTimer);
      quickCloseTimer = 0;
    }
    if (!uiState.quickSheetOpen) {
      quickBackdrop.hidden = true;
      quickSheet.hidden = true;
    }
  });

  window.addEventListener(
    "keydown",
    function (event) {
      if (!uiState.quickSheetOpen) return;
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
}
