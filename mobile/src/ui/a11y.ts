// Screen-reader live region for calculation results (v2.1.0).
// The toast already announces status messages; this separate, visually hidden
// polite region announces only finished results / errors (pressed "="), never
// every keypress. Repeated identical messages are re-announced by clearing the
// region briefly so assistive tech detects a fresh update.

let liveEl: HTMLElement | null = null;
let lastMessage = "";
let replayTimer = 0;

function ensureLiveRegion(): HTMLElement {
  if (liveEl && document.contains(liveEl)) return liveEl;
  let node = document.getElementById("oc-sr-live");
  if (!node) {
    node = document.createElement("div");
    node.id = "oc-sr-live";
    node.className = "oc-sr-only";
    node.setAttribute("role", "status");
    node.setAttribute("aria-live", "polite");
    node.setAttribute("aria-atomic", "true");
    document.body.append(node);
  }
  liveEl = node;
  return node;
}

export function initA11y(): void {
  ensureLiveRegion();
}

export function announce(message: string): void {
  const text = String(message == null ? "" : message).trim();
  if (!text) return;
  const node = ensureLiveRegion();
  clearTimeout(replayTimer);
  if (text === lastMessage) {
    node.textContent = "";
    replayTimer = window.setTimeout(function () {
      node.textContent = text;
    }, 40);
  } else {
    node.textContent = text;
  }
  lastMessage = text;
}

export function announceResult(resultText: string): void {
  const value = String(resultText == null ? "" : resultText).trim();
  if (!value) return;
  announce("Result: " + value);
}

export function announceError(errorText?: string): void {
  const value = String(errorText == null ? "" : errorText).trim() || "Error";
  announce("Error: " + value);
}
