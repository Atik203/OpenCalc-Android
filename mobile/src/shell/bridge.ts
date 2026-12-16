export const Cap = window.Capacitor || null;
export const NATIVE = !!(
  Cap &&
  typeof Cap.isNativePlatform === "function" &&
  Cap.isNativePlatform() &&
  typeof Cap.nativePromise === "function"
);

export function callNative(plugin: string, method: string, options?: any): any {
  if (!NATIVE) return null;
  try {
    const result = Cap.nativePromise(plugin, method, options || {});
    if (result && typeof result.catch === "function") result.catch(function () {});
    return result;
  } catch (_) {
    return null;
  }
}

// Promise-returning wrapper for calls whose result we need in JS.
export function nativeCall<T = any>(plugin: string, method: string, options?: any): Promise<T> {
  return new Promise(function (resolve, reject) {
    if (!NATIVE) {
      reject(new Error("Native bridge unavailable on the web"));
      return;
    }
    try {
      const result = Cap.nativePromise(plugin, method, options || {});
      if (result && typeof result.then === "function") result.then(resolve, reject);
      else resolve(result);
    } catch (err) {
      reject(err);
    }
  });
}
