export function isPlainObject(value: unknown): value is Record<string, any> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function isUnsafeKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

export function isBool(value: unknown): value is boolean {
  return typeof value === "boolean";
}

export function isIntInRange(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    isFinite(value) &&
    Math.floor(value) === value &&
    value >= min &&
    value <= max
  );
}
