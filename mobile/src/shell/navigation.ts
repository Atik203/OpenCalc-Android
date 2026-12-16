import { Cap, callNative } from "./bridge";
import { isShown } from "../ui/dom";
import { closeQuickSheet } from "../ui/quick-sheet";
import { closeResultBar } from "../ui/result-bar";
import { closeSettings, exitHistoryView, renderSettings } from "../ui/settings-sheet";
import { uiState } from "../ui/state";
import { closeTips } from "../ui/tips";

let dialog: HTMLDialogElement | null = null;

export function handleBack(): boolean {
  if (uiState.tipsOpen) {
    closeTips();
    return true;
  }
  if (uiState.resultBarOpen) {
    closeResultBar(true);
    return true;
  }
  if (uiState.quickSheetOpen) {
    closeQuickSheet();
    return true;
  }
  if (uiState.settingsOpen) {
    // First back hides the search keyboard (scoped IME) without leaving History.
    const active = document.activeElement;
    if (active && active.id === "oc-history-search") {
      try {
        (active as HTMLElement).blur();
      } catch (_) {}
      return true;
    }
    if (uiState.pendingRestore && !uiState.historyView && !uiState.whatsNewView) {
      uiState.pendingRestore = null;
      renderSettings();
      return true;
    }
    if (uiState.historyView || uiState.whatsNewView) exitHistoryView();
    else closeSettings();
    return true;
  }

  const shortcuts = document.getElementById("shortcuts-modal");
  if (isShown(shortcuts)) {
    const close = document.getElementById("shortcuts-close") as HTMLElement | null;
    if (close) {
      close.click();
      return true;
    }
  }

  const backside = document.getElementById("backside-modal");
  if (isShown(backside)) {
    const close = document.getElementById("backside-close") as HTMLElement | null;
    if (close) {
      close.click();
      return true;
    }
  }

  const openMenu = document.querySelector(".dd-menu:not([hidden])");
  if (openMenu) {
    const trigger =
      openMenu.parentElement &&
      (openMenu.parentElement.querySelector(".dd-trigger") as HTMLElement | null);
    if (trigger) {
      trigger.click();
      return true;
    }
  }

  if (dialog && dialog.open) {
    const close = document.getElementById("close-dialog") as HTMLElement | null;
    if (close) {
      close.click();
      return true;
    }
  }

  return false;
}

export function installNavigation(): void {
  dialog = document.getElementById("dialog") as HTMLDialogElement | null;
  if (Cap && typeof Cap.addListener === "function") {
    try {
      Cap.addListener("App", "backButton", function () {
        if (handleBack()) return;
        callNative("App", "minimizeApp", {});
      });
    } catch (_) {}
  }
}
