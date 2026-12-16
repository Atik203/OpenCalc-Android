import { settings } from "../shell/store";
import { syncUpdateIndicators } from "../shell/updates";
import { GEAR_SVG, el } from "./dom";
import { uiState } from "./state";

let deviceEl: Element | null = null;
let gearBtn: HTMLButtonElement | null = null;

// Sound toggle (wraps the calculator's error beep).
function wrapErrorSound(): void {
  try {
    if (typeof window.playErrorSound !== "function") return;
    if (window.playErrorSound.__ocWrapped) return;
    const original = window.playErrorSound;
    const wrapped: any = function (this: any) {
      if (settings.sound && original) return original.apply(this, arguments);
    };
    wrapped.__ocWrapped = true;
    window.playErrorSound = wrapped;
  } catch (_) {}
}

// The gear takes the place of the final "O" in the CASIO wordmark (CASI⚙).
// It inherits the brand colour/typography of the active model + edition, so it
// always matches the calculator's finish and never adds a separate button.
export function mountBrandGear(): void {
  if (!gearBtn) return;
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

export function initChrome(): void {
  wrapErrorSound();

  deviceEl = document.querySelector(".device");
  const btn = el("button", "oc-settings-btn");
  btn.type = "button";
  btn.id = "oc-settings-btn";
  btn.setAttribute("aria-label", "Open settings");
  btn.setAttribute("aria-haspopup", "dialog");
  btn.setAttribute("aria-controls", "oc-sheet");
  btn.setAttribute("aria-expanded", "false");
  btn.title = "Settings";
  btn.innerHTML = GEAR_SVG;
  gearBtn = btn;
  uiState.gearBtn = btn;

  // syncHardwareChrome() rewrites #brand-text on every model/edition switch; wrap it
  // so the gear is mounted again synchronously right after the wordmark is rebuilt.
  try {
    if (typeof window.syncHardwareChrome === "function" && !window.syncHardwareChrome.__ocWrapped) {
      const originalSync = window.syncHardwareChrome;
      const wrappedSync: any = function (this: any) {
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
}
