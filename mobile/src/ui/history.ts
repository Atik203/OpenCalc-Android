import {
  clearHistory,
  getHistoryCount,
  getState,
  saveAppState,
} from "../shell/calculator";
import type { HistoryEntry } from "../types";
import {
  CLOCK_SVG,
  CLOSE_SVG,
  COPY_SVG,
  SEARCH_SVG,
  SHARE_SVG,
  TRASH_SVG,
  el,
  showToast,
} from "./dom";
import { getSheetBody, uiHooks, uiState } from "./state";

export function getHistoryEntries(): HistoryEntry[] {
  const st = getState();
  return st && Array.isArray(st.history) ? st.history : [];
}

export function updateHistoryHeader(): void {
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

export function renderHistoryView(): void {
  const sheetBody = getSheetBody();
  sheetBody.dataset.view = "history";
  updateHistoryHeader();

  const total = getHistoryEntries().length;
  const frag = document.createDocumentFragment();

  const searchWrap = el("div", "oc-history-search");
  const searchIcon = el("span", "oc-history-search-icon");
  searchIcon.setAttribute("aria-hidden", "true");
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
  input.value = uiState.historyQuery;
  const clearSearch = el("button", "oc-history-search-clear");
  clearSearch.type = "button";
  clearSearch.id = "oc-history-search-clear";
  clearSearch.setAttribute("aria-label", "Clear search");
  clearSearch.dataset.ocAction = "history-search-clear";
  clearSearch.dataset.ocHaptic = "tick";
  clearSearch.innerHTML = CLOSE_SVG;
  if (!uiState.historyQuery) clearSearch.hidden = true;
  searchWrap.append(searchIcon, input, clearSearch);
  frag.append(searchWrap);

  const meta = el("p", "oc-history-meta");
  meta.id = "oc-history-meta";
  meta.setAttribute("aria-live", "polite");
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

export function renderHistoryList(): void {
  const list = document.getElementById("oc-history-list");
  if (!list) return;
  const st = getState();
  const entries = getHistoryEntries();
  const currentMode = st ? st.mode : 0;
  const q = uiState.historyQuery.trim().toLowerCase();

  const filtered: { h: HistoryEntry; index: number }[] = [];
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
      meta.textContent =
        entries.length +
        (entries.length === 1 ? " calculation · newest first" : " calculations · newest first");
    }
  }

  const clearSearch = document.getElementById("oc-history-search-clear");
  if (clearSearch) clearSearch.hidden = !uiState.historyQuery;

  const foot = document.getElementById("oc-history-foot");
  if (foot) foot.hidden = entries.length === 0;
  const clearAll = document.getElementById("oc-history-clear-all") as HTMLButtonElement | null;
  if (clearAll) {
    const armed = Date.now() < uiState.historyArmedClearUntil;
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
        el("span", "", "No history entry contains “" + uiState.historyQuery.trim().slice(0, 40) + "”.")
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

    const shareBtn = el("button", "oc-hist-act oc-hist-share");
    shareBtn.type = "button";
    shareBtn.title = "Share result";
    shareBtn.setAttribute("aria-label", "Share result");
    shareBtn.dataset.ocAction = "history-share";
    shareBtn.dataset.index = String(item.index);
    shareBtn.dataset.ocHaptic = "click";
    shareBtn.innerHTML = SHARE_SVG;

    const delBtn = el("button", "oc-hist-act oc-hist-del");
    delBtn.type = "button";
    delBtn.title = "Delete entry";
    delBtn.setAttribute("aria-label", "Delete entry");
    delBtn.dataset.ocAction = "history-delete";
    delBtn.dataset.index = String(item.index);
    delBtn.dataset.ocHaptic = "tick";
    delBtn.innerHTML = TRASH_SVG;

    side.append(ansBtn, copyBtn, shareBtn, delBtn);
    row.append(main, side);
    list.append(row);
  });
}

// Replays an entry exactly like the calculator's own ▲ history recall.
export function recallHistoryEntry(index: number): boolean {
  const st = getState();
  if (!st || !Array.isArray(st.history)) return false;
  const h = st.history[index];
  if (!h) return false;
  if (typeof h.replay !== "string" || h.mode !== st.mode) return false;
  try {
    const exprEl = document.getElementById("expression") as HTMLInputElement | null;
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

export function insertHistoryAns(index: number): void {
  const st = getState();
  if (!st || !Array.isArray(st.history)) return;
  const h = st.history[index];
  if (!h) return;
  try {
    st.ans = h.value;
    saveAppState();
  } catch (_) {}
  uiHooks.leaveHistoryForCalculator();
  setTimeout(function () {
    try {
      const ansBtn = document.querySelector(
        '#keypad button[data-key="ans"], #keypad button[data-key="es_ans"]'
      ) as HTMLButtonElement | null;
      if (ansBtn) ansBtn.click();
    } catch (_) {}
  }, 40);
}

export function deleteHistoryEntry(index: number): void {
  const st = getState();
  if (!st || !Array.isArray(st.history) || index < 0 || index >= st.history.length) return;
  st.history.splice(index, 1);
  saveAppState();
  uiHooks.renderSettings();
}

export function handleHistoryClearAll(): void {
  const now = Date.now();
  if (now < uiState.historyArmedClearUntil) {
    clearTimeout(uiState.historyClearTimer);
    uiState.historyArmedClearUntil = 0;
    clearHistory();
    uiState.historyQuery = "";
    const input = document.getElementById("oc-history-search") as HTMLInputElement | null;
    if (input) input.value = "";
    uiHooks.renderSettings();
    showToast("History cleared");
    return;
  }
  uiState.historyArmedClearUntil = now + 3200;
  renderHistoryList();
  clearTimeout(uiState.historyClearTimer);
  uiState.historyClearTimer = setTimeout(function () {
    uiState.historyArmedClearUntil = 0;
    if (uiState.settingsOpen && uiState.historyView) renderHistoryList();
  }, 3300);
}
