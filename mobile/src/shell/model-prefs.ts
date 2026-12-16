import {
  MODEL_PREF_DEFAULTS,
  PER_MODEL_FIELDS,
  PER_MODEL_VALIDATORS,
} from "../lib/constants";
import { isPlainObject } from "../lib/settings";
import { getState, performModelSelection, saveAppState } from "./calculator";
import { saveSettings, settings } from "./store";

export const perModelRuntime = {
  busy: false,
  switchModelWrapping: 0,
};

export function rememberCurrentCalculator(): void {
  const st = getState();
  if (!st) return;
  settings.model = st.model;
  settings.themes[st.model] = st.theme;
  if (settings.rememberModelPrefs) captureActiveModelPrefs();
  saveSettings();
}

function getBaseModelDefaults(): Record<string, any> {
  const defaults = Object.assign({}, MODEL_PREF_DEFAULTS);
  try {
    if (typeof baseSettings !== "undefined" && isPlainObject(baseSettings)) {
      PER_MODEL_FIELDS.forEach(function (field) {
        if (PER_MODEL_VALIDATORS[field](baseSettings[field])) defaults[field] = baseSettings[field];
      });
    }
  } catch (_) {}
  return defaults;
}

function defaultModelPrefsPatch(): Record<string, any> {
  const defaults = getBaseModelDefaults();
  const patch: Record<string, any> = {};
  PER_MODEL_FIELDS.forEach(function (field) {
    if (PER_MODEL_VALIDATORS[field](defaults[field])) patch[field] = defaults[field];
  });
  return patch;
}

function storedModelPrefsPatch(modelId: string | null | undefined): Record<string, any> | null {
  if (!modelId || !isPlainObject(settings.modelPrefs)) return null;
  const entry = settings.modelPrefs[modelId];
  if (!isPlainObject(entry)) return null;
  const patch: Record<string, any> = {};
  PER_MODEL_FIELDS.forEach(function (field) {
    if (
      Object.prototype.hasOwnProperty.call(entry, field) &&
      PER_MODEL_VALIDATORS[field](entry[field])
    ) {
      patch[field] = entry[field];
    }
  });
  return Object.keys(patch).length ? patch : null;
}

function hasStoredModelPrefs(modelId: string): boolean {
  return !!storedModelPrefsPatch(modelId);
}

function currentModelPrefSnapshot(): Record<string, any> | null {
  const st = getState();
  if (!st || !isPlainObject(st.settings)) return null;
  const snap: Record<string, any> = {};
  PER_MODEL_FIELDS.forEach(function (field) {
    if (
      Object.prototype.hasOwnProperty.call(st.settings, field) &&
      PER_MODEL_VALIDATORS[field](st.settings![field])
    ) {
      snap[field] = st.settings![field];
    }
  });
  return snap;
}

function captureModelPrefsFor(modelId: string | null | undefined, force?: boolean): void {
  if (!modelId || typeof modelId !== "string") return;
  const snap = currentModelPrefSnapshot();
  if (!snap) return;
  if (!isPlainObject(settings.modelPrefs)) settings.modelPrefs = {};
  const existing = isPlainObject(settings.modelPrefs[modelId]) ? settings.modelPrefs[modelId] : {};
  const merged = Object.assign({}, existing);
  PER_MODEL_FIELDS.forEach(function (field) {
    if (Object.prototype.hasOwnProperty.call(snap, field)) merged[field] = snap[field];
  });
  if (!force && JSON.stringify(existing) === JSON.stringify(merged)) return;
  settings.modelPrefs[modelId] = merged;
  saveSettings();
}

export function captureActiveModelPrefs(): void {
  const st = getState();
  if (!st || !st.model) return;
  captureModelPrefsFor(st.model, true);
}

function applyModelPrefsPatch(patch: Record<string, any>): boolean {
  if (!isPlainObject(patch) || !Object.keys(patch).length) return false;
  const st = getState();
  if (!st || !isPlainObject(st.settings)) return false;
  let applied = false;
  try {
    if (typeof window.applySetting === "function") {
      window.applySetting(patch);
      applied = true;
    }
  } catch (_) {
    applied = false;
  }
  if (!applied) {
    try {
      Object.assign(st.settings as Record<string, any>, patch);
      if (typeof indicators === "function") indicators();
      if (typeof done !== "undefined" && done && typeof showValue === "function") {
        showValue(lastValue);
      } else if (typeof renderNotation === "function") {
        renderNotation();
      }
      saveAppState();
    } catch (_) {}
  }
  return applied;
}

export function installPerModelHooks(): void {
  // Snapshot the active model's preferences after every app save().
  try {
    if (typeof window.save === "function" && !window.save.__ocWrapped) {
      const originalSave = window.save;
      const wrappedSave: any = function (this: any) {
        const result = originalSave.apply(this, arguments);
        try {
          if (!perModelRuntime.busy && settings.rememberModelPrefs) captureActiveModelPrefs();
        } catch (_) {}
        return result;
      };
      wrappedSave.__ocWrapped = true;
      window.save = wrappedSave;
    }
  } catch (_) {}

  // Wrap the app's global switchModel so every model switch (Settings sheet, quick
  // switcher or direct app call) captures the outgoing model and applies the
  // incoming model's stored preferences.
  try {
    if (typeof window.switchModel === "function" && !window.switchModel.__ocWrapped) {
      const originalSwitch = window.switchModel;
      const wrappedSwitch: any = function (this: any) {
        if (perModelRuntime.switchModelWrapping > 0) return originalSwitch.apply(this, arguments);
        const before = getState();
        const outgoing = before ? before.model : null;
        if (settings.rememberModelPrefs && outgoing) {
          try {
            captureModelPrefsFor(outgoing);
          } catch (_) {}
        }
        perModelRuntime.busy = true;
        try {
          perModelRuntime.switchModelWrapping++;
          let result;
          try {
            result = originalSwitch.apply(this, arguments);
          } finally {
            perModelRuntime.switchModelWrapping--;
          }
          const after = getState();
          if (after && after.model && after.model !== outgoing) {
            try {
              if (settings.rememberModelPrefs) {
                const stored = storedModelPrefsPatch(after.model);
                const patch = Object.assign({}, defaultModelPrefsPatch(), stored || {});
                applyModelPrefsPatch(patch);
              }
            } catch (_) {}
            if (settings.rememberModelPrefs) {
              try {
                captureModelPrefsFor(after.model, true);
              } catch (_) {}
            }
          }
          return result;
        } finally {
          perModelRuntime.busy = false;
        }
      };
      wrappedSwitch.__ocWrapped = true;
      window.switchModel = wrappedSwitch;
    }
  } catch (_) {}
}

export function initPerModelMemoryAtBoot(): void {
  if (!settings.rememberModelPrefs) return;
  const st = getState();
  if (!st || !st.model) return;
  const stored = storedModelPrefsPatch(st.model);
  perModelRuntime.busy = true;
  try {
    if (stored) {
      applyModelPrefsPatch(Object.assign({}, defaultModelPrefsPatch(), stored));
    }
    // No stored entry yet (first run, or upgrade from an older app): keep the
    // current calculator settings loaded from the workbench and seed them as this
    // model's preferences below. Switching to a never-used model later starts it
    // from the app's defaults so one model's preferences never leak to another.
  } finally {
    perModelRuntime.busy = false;
  }
  captureModelPrefsFor(st.model, true);
}

export function installPerModelApi(): void {
  // Shared hooks for other shell features (e.g. the v1.5 quick model switcher).
  window.OpenCalcPerModel = {
    fields: PER_MODEL_FIELDS.slice(),
    capture: function () {
      captureActiveModelPrefs();
    },
    captureFor: function (modelId?: string) {
      const st = getState();
      captureModelPrefsFor(modelId || (st && st.model), true);
    },
    apply: function (modelId?: string) {
      const st = getState();
      const id = modelId || (st && st.model);
      if (!id) return false;
      const stored = storedModelPrefsPatch(id);
      return applyModelPrefsPatch(Object.assign({}, defaultModelPrefsPatch(), stored || {}));
    },
    hasPrefs: hasStoredModelPrefs,
    switchModel: function (id: string) {
      return performModelSelection(id);
    },
  };
}
