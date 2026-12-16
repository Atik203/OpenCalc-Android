import { NATIVE, nativeCall } from "../shell/bridge";
import { haptic, resetHapticThrottle } from "../shell/haptics";

// Solid cog that takes the place of the final "O" in the CASIO wordmark (CASI⚙).
// Filled shape + currentColor so it matches the heavy brand lettering and the
// brand colour of every model / colour edition.
export const GEAR_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<path fill="currentColor" fill-rule="evenodd" d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94L14.4 2.81c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41L9.25 5.35c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>' +
  "</svg>";

export const CLOSE_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M6 6l12 12M18 6L6 18"/>' +
  "</svg>";

export const BACK_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M14.5 5.5 8 12l6.5 6.5"/>' +
  "</svg>";

export const SEARCH_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4.4 4.4"/>' +
  "</svg>";

export const COPY_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="8.5" y="8.5" width="11" height="12" rx="2.2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/>' +
  "</svg>";

export const TRASH_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7M10.2 11v4.5M13.8 11v4.5"/>' +
  "</svg>";

export const SHARE_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/>' +
  '<path d="m8.3 10.7 7.4-4.3M8.3 13.3l7.4 4.3"/>' +
  "</svg>";

export const EXPR_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M5 7h14M5 12h9M5 17h11"/>' +
  "</svg>";

export const CLOCK_SVG =
  '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.1 2"/>' +
  "</svg>";

export const CHECK_SVG =
  '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="m5 12.5 4.5 4.5L19 7.5"/>' +
  "</svg>";

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: any
): HTMLElementTagNameMap[K];
export function el(tag: string, cls?: string, text?: any): HTMLElement {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function isShown(node: HTMLElement | null | undefined): boolean {
  return !!(node && !node.hidden);
}

let toastEl: HTMLElement | null = null;
let toastTimer = 0;

export function showToast(message: string): void {
  if (!toastEl) {
    toastEl = el("div", "oc-toast");
    toastEl.id = "oc-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    toastEl.setAttribute("aria-atomic", "true");
    document.body.append(toastEl);
  }
  toastEl.textContent = message;
  toastEl.classList.add("oc-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    (toastEl as HTMLElement).classList.remove("oc-show");
  }, 1900);
}

export function legacyCopy(value: string): Promise<void> {
  return new Promise(function (resolve, reject) {
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (ok) resolve();
      else reject(new Error("Copy failed"));
    } catch (err) {
      reject(err);
    }
  });
}

export function copyToClipboard(text: unknown): Promise<any> {
  const value = String(text == null ? "" : text);
  if (!value) return Promise.reject(new Error("Nothing to copy"));
  // Last-resort native clipboard (SharePlugin.copyText) when both the async
  // Clipboard API and execCommand fallback are unavailable.
  const viaNative = function (): Promise<any> {
    if (!NATIVE) return Promise.reject(new Error("Copy failed"));
    return nativeCall("Share", "copyText", { text: value }).then(function (res) {
      if (res && res.ok === false) throw new Error("Copy failed");
      return res;
    });
  };
  const viaLegacy = function (): Promise<any> {
    return legacyCopy(value).catch(viaNative);
  };
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    return navigator.clipboard.writeText(value).catch(viaLegacy);
  }
  return viaLegacy();
}

export function shareTextNative(text: unknown, title?: string): Promise<any> {
  const value = String(text == null ? "" : text);
  if (!value) return Promise.reject(new Error("Nothing to share"));
  if (!NATIVE) {
    const shareTitle = title || "OpenCalc result";
    const copyFallback = function (): Promise<any> {
      return copyToClipboard(value).then(function () {
        showToast("Copied “" + value.slice(0, 42) + "”");
        resetHapticThrottle();
        haptic("confirm");
        return { ok: true, copied: true };
      });
    };
    if (typeof (navigator as any).share === "function") {
      return Promise.resolve()
        .then(function () {
          return (navigator as any).share({ text: value, title: shareTitle });
        })
        .then(function () {
          return { ok: true, shared: true };
        })
        .catch(function (err: any) {
          if (err && err.name === "AbortError") return { ok: true, canceled: true };
          return copyFallback();
        });
    }
    return copyFallback();
  }
  return nativeCall("Share", "shareText", {
    text: value,
    title: title || "OpenCalc result",
  }).then(function (res: any) {
    if (res && res.ok === false) throw new Error(res.error || "Share failed");
    return res;
  });
}

export function copyWithFeedback(text: unknown): Promise<boolean> {
  const value = String(text == null ? "" : text);
  if (!value) {
    showToast("Nothing to copy");
    return Promise.resolve(false);
  }
  return copyToClipboard(value)
    .then(function () {
      showToast("Copied “" + value.slice(0, 42) + "”");
      resetHapticThrottle();
      haptic("confirm");
      return true;
    })
    .catch(function () {
      showToast("Couldn't copy to clipboard");
      return false;
    });
}
