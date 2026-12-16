// Pure helpers for launcher shortcut action mapping and de-duplication (v2.2.0).

export type ShortcutAction = "history" | "quick_switch" | "check_updates";

export const SHORTCUT_ACTION_IDS: ShortcutAction[] = [
  "history",
  "quick_switch",
  "check_updates",
];

const ACTION_MAP: Record<string, ShortcutAction> = {
  history: "history",
  quick_switch: "quick_switch",
  check_updates: "check_updates",
  // Raw Android intent actions from res/xml/shortcuts.xml (also accepted in case
  // a future shell receives the raw action string).
  "app.opencalc.calculator.action.SHORTCUT_HISTORY": "history",
  "app.opencalc.calculator.action.SHORTCUT_QUICK_SWITCH": "quick_switch",
  "app.opencalc.calculator.action.SHORTCUT_CHECK_UPDATES": "check_updates",
};

// Accepts the normalized ids and raw action strings; anything else is null.
export function normalizeShortcutAction(value: unknown): ShortcutAction | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  const direct = ACTION_MAP[raw];
  if (direct) return direct;
  const lower = raw.toLowerCase();
  if (lower === "history" || lower === "quick_switch" || lower === "check_updates") {
    return lower as ShortcutAction;
  }
  return null;
}

export function extractShortcutAction(payload: unknown): ShortcutAction | null {
  if (typeof payload === "string") return normalizeShortcutAction(payload);
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  return (
    normalizeShortcutAction(obj.action) ||
    normalizeShortcutAction(obj.shortcut) ||
    normalizeShortcutAction(obj.id)
  );
}

// Drops duplicate deliveries of the same action that arrive back-to-back
// (for example a listener event racing with getPendingAction). Different
// actions always pass; the same action is accepted again after windowMs.
export function createShortcutDeduper(
  windowMs: number = 200
): (action: ShortcutAction | null | undefined, now?: number) => boolean {
  const windowSize = typeof windowMs === "number" && windowMs > 0 ? windowMs : 0;
  let lastAction: ShortcutAction | null = null;
  let lastAt = 0;
  return function accept(action, now) {
    if (!action) return false;
    const t = typeof now === "number" ? now : Date.now();
    const elapsed = t - lastAt;
    if (action === lastAction && elapsed >= 0 && elapsed < windowSize) return false;
    lastAction = action;
    lastAt = t;
    return true;
  };
}
