import type { PendingRestore } from "../types";

export interface UiState {
  gearBtn: HTMLButtonElement | null;
  sheet: HTMLElement | null;
  sheetBody: HTMLElement | null;

  settingsOpen: boolean;
  historyView: boolean;
  historyQuery: string;
  historyArmedClearUntil: number;
  historyClearTimer: number;
  pendingRestore: PendingRestore | null;
  whatsNewView: boolean;

  resultBarOpen: boolean;
  quickSheetOpen: boolean;
  tipsOpen: boolean;
  suppressGearClick: boolean;
}

export const uiState: UiState = {
  gearBtn: null,
  sheet: null,
  sheetBody: null,

  settingsOpen: false,
  historyView: false,
  historyQuery: "",
  historyArmedClearUntil: 0,
  historyClearTimer: 0,
  pendingRestore: null,
  whatsNewView: false,

  resultBarOpen: false,
  quickSheetOpen: false,
  tipsOpen: false,
  suppressGearClick: false,
};

// Cross-module UI callbacks registered by the owning UI modules during init.
export const uiHooks = {
  renderSettings: function (): void {},
  closeSettings: function (): void {},
  leaveHistoryForCalculator: function (): void {},
};

export function getGearButton(): HTMLButtonElement {
  return uiState.gearBtn as HTMLButtonElement;
}

export function getSheet(): HTMLElement {
  return uiState.sheet as HTMLElement;
}

export function getSheetBody(): HTMLElement {
  return uiState.sheetBody as HTMLElement;
}
