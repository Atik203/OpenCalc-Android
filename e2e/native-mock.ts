// Shared Capacitor native bridge mock for the /www/ shell specs.
// Injected with page.addInitScript(nativeMockInit) before the shell bundle loads.
export function nativeMockInit(): void {
  const w = window as any;
  w.__nativeCalls = [];
  w.__nativeListeners = [];
  w.__nativeEvents = {};
  w.__nativeResponses = {
    "AppUpdater.getAppVersion": {
      versionName: "2.0.0",
      versionCode: 10,
      debuggable: false,
      signerSha256: "3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a",
    },
    "AppUpdater.canInstall": { allowed: true },
    "AppUpdater.downloadAndInstall": { ok: true, verified: true, bytes: 2100000 },
    "AppUpdater.saveApkToDownloads": {
      ok: true,
      displayName: "OpenCalc-9.9.9-release.apk",
      location: "Downloads",
    },
    "Backup.exportJson": { ok: true, uri: "content://downloads/opencalc-backup.json" },
    "Share.shareText": { ok: true },
    "Share.copyText": { ok: true },
    "HapticEngine.play": { ok: true, path: "view" },
    "HapticEngine.getCapabilities": {
      hasVibrator: true,
      hasAmplitudeControl: true,
      supportsClickPrimitive: false,
      supportsTickPrimitive: false,
      sdkInt: 34,
      recommendedPath: "view",
    },
    "Chrome.getDeviceProfile": {
      performanceTier: "standard",
      lite: false,
      lowRam: false,
      totalMemMb: 8192,
      memoryClassMb: 512,
      cores: 8,
      sdkInt: 34,
      mediaPerformanceClass: 34,
      socModel: "SM8650",
      socManufacturer: "Qualcomm",
      hardware: "qcom",
      webViewMajor: 130,
      touchFeedbackEnabled: true,
    },
    "Chrome.openSoundSettings": { ok: true },
    "Shortcuts.getPendingAction": { action: null },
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
      w.__nativeEvents[plugin + "." + event] = callback;
      if (plugin === "App" && event === "backButton") w.__emitBack = () => callback();
      return { remove() {} };
    },
  };
  w.__emitNative = (plugin: string, event: string, data?: unknown) => {
    const callback = w.__nativeEvents[plugin + "." + event];
    if (typeof callback === "function") callback(data);
  };
}

export interface NativeCall {
  plugin: string;
  method: string;
  options: Record<string, any>;
}
