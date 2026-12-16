// Defensive helpers shared across the app shell (v2.2.0).
// Every helper is logging-free, never throws and degrades to a safe no-op so a
// failure in one optional subsystem cannot take down the calculator shell.

export function safeRun(label: string, fn: () => void): boolean {
  try {
    fn();
    return true;
  } catch (_) {
    return false;
  }
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined" || !localStorage) return null;
    return localStorage;
  } catch (_) {
    // Accessing localStorage can throw SecurityError in restricted contexts.
    return null;
  }
}

export function safeStorageGet(key: string): string | null {
  try {
    const store = storage();
    if (!store) return null;
    const value = store.getItem(key);
    return typeof value === "string" ? value : null;
  } catch (_) {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch (_) {
    // QuotaExceededError / SecurityError: keep working with in-memory state.
    return false;
  }
}

export function safeStorageRemove(key: string): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.removeItem(key);
    return true;
  } catch (_) {
    return false;
  }
}

export function safeJsonParse<T = unknown>(raw: string | null | undefined): T | null {
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    return JSON.parse(raw) as T;
  } catch (_) {
    return null;
  }
}

export function safeStorageReadJson<T = unknown>(key: string): T | null {
  return safeJsonParse<T>(safeStorageGet(key));
}

export function safeStorageWriteJson(key: string, value: unknown): boolean {
  let json: string;
  try {
    json = JSON.stringify(value);
  } catch (_) {
    return false;
  }
  if (typeof json !== "string") return false;
  return safeStorageSet(key, json);
}

export function scheduleIdle(label: string, fn: () => void, timeoutMs?: number): void {
  const run = function () {
    safeRun(label, fn);
  };
  const timeout = typeof timeoutMs === "number" && timeoutMs > 0 ? timeoutMs : 600;
  try {
    const ric =
      typeof window !== "undefined" ? (window as any).requestIdleCallback : undefined;
    if (typeof ric === "function") {
      ric(run, { timeout: timeout });
      return;
    }
  } catch (_) {}
  try {
    setTimeout(run, 0);
  } catch (_) {}
}

const BENIGN_ERROR_PATTERNS = [
  /^ResizeObserver loop (limit exceeded|completed with undelivered notifications\.?)$/i,
];

export function isBenignErrorMessage(message: unknown): boolean {
  if (typeof message !== "string") return false;
  const text = message.trim();
  if (!text) return false;
  return BENIGN_ERROR_PATTERNS.some(function (re) {
    return re.test(text);
  });
}

export function isBenignRejection(reason: unknown): boolean {
  if (!reason) return false;
  try {
    if (typeof reason === "object") {
      const obj = reason as { name?: unknown; message?: unknown };
      if (obj.name === "AbortError") return true;
      return isBenignErrorMessage(obj.message);
    }
    return isBenignErrorMessage(reason);
  } catch (_) {
    return false;
  }
}

export interface ErrorEventTarget {
  addEventListener(type: string, listener: (event: any) => void): void;
  removeEventListener(type: string, listener: (event: any) => void): void;
}

// Conservative global guards: only benign browser noise (ResizeObserver loop
// notices, aborted requests) is marked handled via preventDefault(); real errors
// are left untouched so they stay visible in tests and diagnostics. Handlers
// are log-free and never throw.
export function installGlobalErrorGuards(target?: ErrorEventTarget | null): () => void {
  let win: ErrorEventTarget | null = target || null;
  if (!win) {
    try {
      if (typeof window !== "undefined" && window && typeof window.addEventListener === "function") {
        win = window as unknown as ErrorEventTarget;
      }
    } catch (_) {
      win = null;
    }
  }
  if (!win) return function () {};

  const onError = function (event: any): void {
    try {
      if (event && isBenignErrorMessage(event.message)) {
        if (typeof event.preventDefault === "function") event.preventDefault();
      }
    } catch (_) {}
  };
  const onRejection = function (event: any): void {
    try {
      const reason = event ? event.reason : null;
      if (isBenignRejection(reason)) {
        if (typeof event.preventDefault === "function") event.preventDefault();
      }
    } catch (_) {}
  };

  try {
    win.addEventListener("error", onError);
  } catch (_) {}
  try {
    win.addEventListener("unhandledrejection", onRejection);
  } catch (_) {}

  return function cleanup(): void {
    try {
      win!.removeEventListener("error", onError);
    } catch (_) {}
    try {
      win!.removeEventListener("unhandledrejection", onRejection);
    } catch (_) {}
  };
}
