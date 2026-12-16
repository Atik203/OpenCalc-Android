// Shared Capacitor native bridge mock for the /www/ shell specs.
// Injected with page.addInitScript(nativeMockInit) before the shell bundle loads.
export function nativeMockInit(): void {
  const w = window as any;
  w.__nativeCalls = [];
  w.__nativeListeners = [];
  w.__nativeResponses = {
    "AppUpdater.getAppVersion": { versionName: "2.0.0", versionCode: 10 },
    "AppUpdater.canInstall": { allowed: true },
    "Backup.exportJson": { ok: true, uri: "content://downloads/opencalc-backup.json" },
    "Share.shareText": { ok: true },
    "Share.copyText": { ok: true },
    "HapticEngine.play": { ok: true },
  };
  w.Capacitor = {
    isNativePlatform: () => true,
    nativePromise: (plugin: string, method: string, options?: Record<string, unknown>) => {
      const key = plugin + "." + method;
      w.__nativeCalls.push({ plugin, method, options: options || {} });
      const response = w.__nativeResponses[key];
      return Promise.resolve(response === undefined ? { ok: true } : response);
    },
    addListener: (plugin: string, event: string, callback: (data?: unknown) => void) => {
      w.__nativeListeners.push(plugin + "." + event);
      if (plugin === "App" && event === "backButton") w.__emitBack = () => callback();
      return { remove() {} };
    },
  };
}

export interface NativeCall {
  plugin: string;
  method: string;
  options: Record<string, any>;
}
