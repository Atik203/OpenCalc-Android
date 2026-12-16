// Bouncy press / spring release for calculator keys (v2.1.0; v2.4.0 WAAPI).
// Delegates pointer + keyboard events on #keypad button[data-key] and plays
// transform-only Web Animations API animations. WAAPI avoids the forced
// synchronous layout (offsetWidth) the old CSS-class restart needed, and is
// skipped entirely in Balanced/Lite static-chassis modes (the key faces are
// part of the baked bitmap) and for prefers-reduced-motion.

import { isStaticChassis } from "./performance";

const PRESS_MS = 85;
const RELEASE_MS = 210;
const KEY_SELECTOR = "#keypad button[data-key]";

let installed = false;
const activePointers = new Map<number, HTMLElement>();
const activeAnimations = new WeakMap<HTMLElement, Animation>();
let keyboardPressed: HTMLElement | null = null;

export function prefersReducedMotion(): boolean {
  try {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (_) {
    return false;
  }
}

function animationsDisabled(): boolean {
  return isStaticChassis() || prefersReducedMotion();
}

function keyFromEvent(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest(KEY_SELECTOR) as HTMLElement | null;
}

function cancelAnimation(key: HTMLElement): boolean {
  const animation = activeAnimations.get(key);
  if (!animation) return false;
  activeAnimations.delete(key);
  try {
    animation.cancel();
  } catch (_) {}
  return true;
}

function canAnimate(key: HTMLElement): boolean {
  return typeof (key as any).animate === "function";
}

function pressKey(key: HTMLElement): void {
  // Cancel any running release animation so rapid presses restart cleanly.
  cancelAnimation(key);
  if (animationsDisabled() || !canAnimate(key)) return;
  try {
    const animation = key.animate(
      [{ transform: "scale(1)" }, { transform: "scale(0.93)" }],
      {
        duration: PRESS_MS,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        fill: "forwards",
      }
    );
    activeAnimations.set(key, animation);
  } catch (_) {}
}

function releaseKey(key: HTMLElement): void {
  const wasPressed = cancelAnimation(key);
  if (!wasPressed || animationsDisabled() || !canAnimate(key)) return;
  try {
    const animation = key.animate(
      [
        { transform: "scale(0.93)", offset: 0 },
        { transform: "scale(1.045)", offset: 0.55 },
        { transform: "scale(0.985)", offset: 0.78 },
        { transform: "scale(1)", offset: 1 },
      ],
      {
        duration: RELEASE_MS,
        easing: "cubic-bezier(0.3, 0.7, 0.4, 1)",
        fill: "both",
      }
    );
    activeAnimations.set(key, animation);
    animation.addEventListener("finish", function () {
      if (activeAnimations.get(key) !== animation) return;
      activeAnimations.delete(key);
      try {
        animation.cancel();
      } catch (_) {}
    });
  } catch (_) {}
}

function clearKeyNow(key: HTMLElement): void {
  cancelAnimation(key);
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

  window.addEventListener("blur", resetAll);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) resetAll();
  });
}
