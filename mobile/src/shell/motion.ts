// Bouncy press / spring release for calculator keys (v2.1.0).
// Delegates pointer + keyboard events on #keypad button[data-key], toggling
// transform-only animation classes (see 13-motion.css). Never prevents the
// calculator's own click/key handling, never changes layout, and honours
// prefers-reduced-motion at event time.

const PRESS_CLASS = "oc-key-press";
const RELEASE_CLASS = "oc-key-release";
const RELEASE_MS = 240;
const KEY_SELECTOR = "#keypad button[data-key]";

let installed = false;
const activePointers = new Map<number, HTMLElement>();
const releaseTimers = new WeakMap<HTMLElement, number>();
let keyboardPressed: HTMLElement | null = null;

export function prefersReducedMotion(): boolean {
  try {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (_) {
    return false;
  }
}

function keyFromEvent(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest(KEY_SELECTOR) as HTMLElement | null;
}

function clearReleaseTimer(key: HTMLElement): void {
  const timer = releaseTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    releaseTimers.delete(key);
  }
}

function pressKey(key: HTMLElement): void {
  if (prefersReducedMotion()) return;
  clearReleaseTimer(key);
  key.classList.remove(RELEASE_CLASS);
  key.classList.remove(PRESS_CLASS);
  // Restart the CSS animation reliably on rapid repeated presses.
  void key.offsetWidth;
  key.classList.add(PRESS_CLASS);
}

function releaseKey(key: HTMLElement): void {
  clearReleaseTimer(key);
  const wasPressed = key.classList.contains(PRESS_CLASS);
  key.classList.remove(PRESS_CLASS);
  if (!wasPressed || prefersReducedMotion()) {
    key.classList.remove(RELEASE_CLASS);
    return;
  }
  key.classList.remove(RELEASE_CLASS);
  void key.offsetWidth;
  key.classList.add(RELEASE_CLASS);
  const timer = window.setTimeout(function () {
    releaseTimers.delete(key);
    key.classList.remove(RELEASE_CLASS);
  }, RELEASE_MS);
  releaseTimers.set(key, timer);
}

function clearKeyNow(key: HTMLElement): void {
  clearReleaseTimer(key);
  key.classList.remove(PRESS_CLASS);
  key.classList.remove(RELEASE_CLASS);
}

function resetAll(): void {
  activePointers.forEach(function (key) {
    clearKeyNow(key);
  });
  activePointers.clear();
  if (keyboardPressed) {
    clearKeyNow(keyboardPressed);
    keyboardPressed = null;
  }
}

export function installMotion(): void {
  if (installed) return;
  installed = true;

  document.addEventListener(
    "pointerdown",
    function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.isPrimary === false) return;
      const key = keyFromEvent(event.target);
      if (!key || (key as HTMLButtonElement).disabled) return;
      const previous = activePointers.get(event.pointerId);
      if (previous && previous !== key) releaseKey(previous);
      activePointers.set(event.pointerId, key);
      pressKey(key);
    },
    true
  );

  const finishPointer = function (event: PointerEvent): void {
    const key = activePointers.get(event.pointerId);
    if (!key) return;
    activePointers.delete(event.pointerId);
    releaseKey(key);
  };
  window.addEventListener("pointerup", finishPointer, true);
  window.addEventListener("pointercancel", finishPointer, true);

  // Keyboard activation (Space / Enter on a focused key button).
  document.addEventListener(
    "keydown",
    function (event) {
      if (event.key !== " " && event.key !== "Enter" && event.key !== "Spacebar") return;
      if (event.repeat) return;
      const key = keyFromEvent(event.target);
      if (!key) return;
      if (keyboardPressed && keyboardPressed !== key) releaseKey(keyboardPressed);
      keyboardPressed = key;
      pressKey(key);
    },
    true
  );

  document.addEventListener(
    "keyup",
    function (event) {
      if (event.key !== " " && event.key !== "Enter" && event.key !== "Spacebar") return;
      const key = keyFromEvent(event.target);
      if (!keyboardPressed) return;
      if (!key || key === keyboardPressed) {
        const pressed = keyboardPressed;
        keyboardPressed = null;
        releaseKey(pressed);
      }
    },
    true
  );

  document.addEventListener(
    "focusout",
    function (event) {
      const key = keyFromEvent(event.target);
      if (key && keyboardPressed === key) {
        keyboardPressed = null;
        releaseKey(key);
      }
    },
    true
  );

  document.addEventListener("animationend", function (event) {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target || !target.matches(KEY_SELECTOR)) return;
    if (event.animationName === "oc-key-bounce-release") {
      clearReleaseTimer(target);
      target.classList.remove(RELEASE_CLASS);
    }
  });

  window.addEventListener("blur", resetAll);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) resetAll();
  });
}
