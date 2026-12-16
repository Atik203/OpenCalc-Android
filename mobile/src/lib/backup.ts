import { BACKUP_FORMAT, MAX_BACKUP_BYTES, WORKBENCH_SETTING_VALIDATORS } from "./constants";
import { isPlainObject, isUnsafeKey } from "./guards";

export type BackupWorkbench = Record<string, any> | null;

export interface BackupData {
  format: string;
  exportedAt?: string;
  appVersion?: string;
  settings: Record<string, any>;
  workbench: BackupWorkbench;
  [key: string]: unknown;
}

export function utf8ByteLength(text: unknown): number {
  const value = String(text == null ? "" : text);
  try {
    if (typeof TextEncoder === "function") return new TextEncoder().encode(value).length;
  } catch (_) {}
  try {
    return new Blob([value]).size;
  } catch (_) {}
  return value.length * 3;
}

export function sanitizeWorkbenchSettings(raw: unknown): Record<string, any> {
  const out: Record<string, any> = {};
  if (!isPlainObject(raw)) return out;
  Object.keys(raw).forEach(function (key) {
    if (isUnsafeKey(key)) return;
    if (Object.prototype.hasOwnProperty.call(WORKBENCH_SETTING_VALIDATORS, key)) {
      if (WORKBENCH_SETTING_VALIDATORS[key](raw[key])) out[key] = raw[key];
    } else {
      out[key] = raw[key];
    }
  });
  return out;
}

export function sanitizeWorkbenchForStore(workbench: unknown): Record<string, any> | null {
  if (!isPlainObject(workbench)) return null;
  const out: Record<string, any> = {};
  Object.keys(workbench).forEach(function (key) {
    if (isUnsafeKey(key)) return;
    out[key] = workbench[key];
  });
  if (isPlainObject(out.settings)) out.settings = sanitizeWorkbenchSettings(out.settings);
  if (Array.isArray(out.history)) out.history = out.history.filter(isPlainObject).slice(0, 100);
  return out;
}

export function validateBackupShape(data: unknown): BackupData {
  if (!isPlainObject(data)) throw new Error("This isn't an OpenCalc backup file.");
  if (data.format !== BACKUP_FORMAT) {
    throw new Error("Unsupported backup format. Expected " + BACKUP_FORMAT + ".");
  }
  if (typeof data.exportedAt !== "undefined" && typeof data.exportedAt !== "string") {
    throw new Error("Backup has an invalid export date.");
  }
  if (typeof data.appVersion !== "undefined" && typeof data.appVersion !== "string") {
    throw new Error("Backup has an invalid app version.");
  }
  if (!isPlainObject(data.settings)) {
    throw new Error("Backup is missing a valid settings section.");
  }
  if (!Object.prototype.hasOwnProperty.call(data, "workbench")) {
    throw new Error("Backup is missing its workbench section.");
  }
  const wb = data.workbench;
  if (wb !== null) {
    if (!isPlainObject(wb)) throw new Error("Backup has an invalid workbench section.");
    if (Object.prototype.hasOwnProperty.call(wb, "history")) {
      if (!Array.isArray(wb.history)) throw new Error("Backup history is invalid.");
      for (let i = 0; i < wb.history.length; i++) {
        if (!isPlainObject(wb.history[i])) {
          throw new Error("Backup history contains an invalid entry.");
        }
      }
    }
    ["vars", "userFuncs", "settings", "books"].forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(wb, key) && !isPlainObject(wb[key])) {
        throw new Error("Backup " + key + " section is invalid.");
      }
    });
    if (Object.prototype.hasOwnProperty.call(wb, "model") && typeof wb.model !== "string") {
      throw new Error("Backup model is invalid.");
    }
    if (Object.prototype.hasOwnProperty.call(wb, "theme") && typeof wb.theme !== "string") {
      throw new Error("Backup theme is invalid.");
    }
  }
  return data as BackupData;
}

export function parseBackupText(text: unknown): BackupData {
  if (typeof text !== "string" || !text.trim()) throw new Error("The selected file is empty.");
  if (utf8ByteLength(text) > MAX_BACKUP_BYTES) throw new Error("Backup file is larger than 2 MB.");
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (_) {
    throw new Error("This file isn't valid JSON.");
  }
  return validateBackupShape(data);
}

export function backupFilename(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return "opencalc-backup-" + y + m + d + ".json";
}

export function formatBackupDate(value: unknown): string {
  if (!value) return "Unknown";
  const date = new Date(value as string | number);
  if (isNaN(date.getTime())) return String(value);
  try {
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_) {
    return date.toISOString();
  }
}

export interface BackupSummary {
  exportedAt: string;
  appVersion: string;
  model: string;
  historyCount: number;
  varCount: number;
  funcCount: number;
}

export function backupSummary(backup: Record<string, any>): BackupSummary {
  const wb = isPlainObject(backup.workbench) ? backup.workbench : null;
  const settingsObj = isPlainObject(backup.settings) ? backup.settings : {};
  const history = wb && Array.isArray(wb.history) ? wb.history : [];
  const vars = wb && isPlainObject(wb.vars) ? wb.vars : {};
  const funcs = wb && isPlainObject(wb.userFuncs) ? wb.userFuncs : {};
  let funcCount = 0;
  Object.keys(funcs).forEach(function (key) {
    const value = funcs[key];
    if (typeof value === "string" ? value.trim() !== "" : value !== null && value !== undefined && value !== "") {
      funcCount++;
    }
  });
  let model = "";
  if (typeof settingsObj.model === "string" && settingsObj.model) model = settingsObj.model;
  else if (wb && typeof wb.model === "string") model = wb.model;
  return {
    exportedAt: typeof backup.exportedAt === "string" ? backup.exportedAt : "",
    appVersion: typeof backup.appVersion === "string" ? backup.appVersion : "",
    model: model,
    historyCount: history.length,
    varCount: Object.keys(vars).length,
    funcCount: funcCount,
  };
}

export function safeShallowMerge(base: unknown, extra: unknown): Record<string, any> {
  const out: Record<string, any> = {};
  if (isPlainObject(base)) {
    Object.keys(base).forEach(function (key) {
      if (!isUnsafeKey(key)) out[key] = base[key];
    });
  }
  if (isPlainObject(extra)) {
    Object.keys(extra).forEach(function (key) {
      if (!isUnsafeKey(key)) out[key] = extra[key];
    });
  }
  return out;
}

export function mergeKeyList(a: unknown, b: unknown): string[] {
  const seen: Record<string, boolean> = Object.create(null);
  const keys: string[] = [];
  [a, b].forEach(function (obj) {
    if (!isPlainObject(obj)) return;
    Object.keys(obj).forEach(function (key) {
      if (isUnsafeKey(key) || seen[key]) return;
      seen[key] = true;
      keys.push(key);
    });
  });
  return keys;
}

export function mergeBackupSettings(
  current: Record<string, any>,
  incoming: Record<string, any>
): Record<string, any> {
  const out = safeShallowMerge(current, incoming);
  // Nested maps merge per key with the backup winning on conflicts.
  if (isPlainObject(incoming.themes) && isPlainObject(current.themes)) {
    out.themes = safeShallowMerge(current.themes, incoming.themes);
  }
  if (isPlainObject(incoming.modelPrefs) && isPlainObject(current.modelPrefs)) {
    const merged: Record<string, any> = {};
    mergeKeyList(current.modelPrefs, incoming.modelPrefs).forEach(function (id) {
      const cur = current.modelPrefs[id];
      const inc = incoming.modelPrefs[id];
      if (isPlainObject(inc)) merged[id] = safeShallowMerge(isPlainObject(cur) ? cur : null, inc);
      else if (isPlainObject(cur)) merged[id] = safeShallowMerge(cur, null);
    });
    out.modelPrefs = merged;
  }
  return out;
}

export function stableStringify(value: any): string {
  if (value === null || typeof value !== "object") {
    const encoded = JSON.stringify(value);
    return encoded === undefined ? "null" : encoded;
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return (
    "{" +
    keys
      .map(function (key) {
        return JSON.stringify(key) + ":" + stableStringify(value[key]);
      })
      .join(",") +
    "}"
  );
}

export function mergeHistoryLists(currentList: unknown, backupList: unknown): Record<string, any>[] {
  const out: Record<string, any>[] = [];
  const seen = new Set<string>();
  const combined: unknown[] = [];
  if (Array.isArray(currentList)) combined.push.apply(combined, currentList);
  if (Array.isArray(backupList)) combined.push.apply(combined, backupList);
  for (let i = 0; i < combined.length && out.length < 100; i++) {
    const entry = combined[i];
    if (!isPlainObject(entry)) continue;
    let key: string;
    try {
      key = stableStringify(entry);
    } catch (_) {
      key = JSON.stringify(entry);
    }
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out;
}

export function mergeBackupWorkbench(
  current: unknown,
  incoming: unknown
): Record<string, any> | null {
  if (!isPlainObject(incoming)) {
    return current === null ? null : sanitizeWorkbenchForStore(current);
  }
  const incomingClean = sanitizeWorkbenchForStore(incoming) as Record<string, any>;
  if (!isPlainObject(current)) return incomingClean;
  const out = sanitizeWorkbenchForStore(current) || {};
  Object.keys(incomingClean).forEach(function (key) {
    if (isUnsafeKey(key)) return;
    if (key === "history" && Array.isArray(incomingClean.history)) {
      out.history = mergeHistoryLists(out.history, incomingClean.history);
    } else if (isPlainObject(incomingClean[key]) && isPlainObject(out[key])) {
      out[key] = safeShallowMerge(out[key], incomingClean[key]);
    } else {
      out[key] = incomingClean[key];
    }
  });
  if (Array.isArray(out.history)) out.history = out.history.slice(0, 100);
  return out;
}
