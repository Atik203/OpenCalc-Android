// Launcher app shortcut handler (v2.2.0).
// Native side: Shortcuts.getPendingAction() for cold starts / missed events and
// the "shortcut" listener event for warm starts while JS is running.
// Web mode (no Capacitor bridge): safe no-op.

import {
  createShortcutDeduper,
  extractShortcutAction,
  type ShortcutAction,
} from "../lib/shortcuts";
import { Cap, NATIVE, nativeCall } from "./bridge";
import { safeRun } from "./error-guards";
import { checkForUpdates, whenAppInfoLoaded } from "./updates";
import { closeQuickSheet, openQuickSheet } from "../ui/quick-sheet";
import { closeResultBar } from "../ui/result-bar";
import { closeSettings, openSettingsHistory, openSettingsUpdates } from "../ui/settings-sheet";
import { uiState } from "../ui/state";
import { closeTips } from "../ui/tips";

let installed = false;
const acceptAction = createShortcutDeduper();

// Closes calculator overlays that would otherwise block the launcher shortcut
// destination (dialog, open menus, shortcuts/backside modals). Settings and the
// quick sheet are handled by each action below.
function dismissCalculatorOverlays(): void {
  safeRun("shortcuts:dismiss-overlays", function () {
    if (uiState.tipsOpen) closeTips();
    if (uiState.resultBarOpen) closeResultBar(false);

    try {
      const dialog = document.getElementById("dialog") as HTMLDialogElement | null;
      if (dialog && dialog.open) {
        const close = document.getElementById("close-dialog") as HTMLElement | null;
        if (close) close.click();
        else {
          try {
            dialog.close();
          } catch (_) {}
        }
      }
    } catch (_) {}

    try {
      const openMenu = document.querySelector(".dd-menu:not([hidden])");
      if (openMenu && openMenu.parentElement) {
        const trigger = openMenu.parentElement.querySelector(".dd-trigger") as HTMLElement | null;
        if (trigger) trigger.click();
      }
    } catch (_) {}

    try {
      const modals: [string, string][] = [
        ["shortcuts-modal", "shortcuts-close"],
        ["backside-modal", "backside-close"],
      ];
      modals.forEach(function (pair) {
        const modal = document.getElementById(pair[0]);
        if (modal && !modal.hidden) {
          const close = document.getElementById(pair[1]) as HTMLElement | null;
          if (close) close.click();
          else modal.hidden = true;
        }
      });
    } catch (_) {}
  });
}

// Handles one shortcut payload ({ action } or a raw string). Each action is
// consumed once; unknown/null payloads and back-to-back duplicates are ignored.
export function handleShortcutAction(input: unknown): boolean {
  const action: ShortcutAction | null = extractShortcutAction(input);
  if (!action) return false;
  if (!acceptAction(action)) return false;

  switch (action) {
    case "history":
      safeRun("shortcuts:history", function () {
        if (uiState.quickSheetOpen) closeQuickSheet(false);
        dismissCalculatorOverlays();
        openSettingsHistory();
      });
      return true;

    case "quick_switch":
      safeRun("shortcuts:quick-switch", function () {
        if (uiState.quickSheetOpen) return;
        if (uiState.settingsOpen) closeSettings(true);
        dismissCalculatorOverlays();
        openQuickSheet();
      });
      return true;

    case "check_updates":
      safeRun("shortcuts:check-updates", function () {
        if (uiState.quickSheetOpen) closeQuickSheet(false);
        dismissCalculatorOverlays();
        openSettingsUpdates();
        // Wait until the installed version/signing info is known so the manual
        // check compares against the real installed build, not the fallback.
        whenAppInfoLoaded()
          .then(function () {
            safeRun("shortcuts:check-updates-run", function () {
              checkForUpdates(true);
            });
          })
          .catch(function () {});
      });
      return true;

    default:
      return false;
  }
}

export function installShortcuts(): void {
  if (installed) return;
  installed = true;

  try {
    if (Cap && typeof Cap.addListener === "function") {
      Cap.addListener("Shortcuts", "shortcut", function (data: any) {
        safeRun("shortcuts:event", function () {
          handleShortcutAction(data);
        });
      });
    }
  } catch (_) {}

  if (!NATIVE) return;
  try {
    nativeCall("Shortcuts", "getPendingAction", {})
      .then(function (res: any) {
        if (res && res.action != null) {
          safeRun("shortcuts:pending", function () {
            handleShortcutAction(res.action);
          });
        }
      })
      .catch(function () {});
  } catch (_) {}
}
