import type { CompareRow } from "./types";

export const improvedSection = {
  title: "What the native app adds over the original web calculator",
  lead: "The browser version by Azizul Haque Nafis already works beautifully — this Android build keeps its math engine and authentic rendering, and wraps it in a real app experience.",
  tableLabel: "Comparison of the original web app and this native Android app",
  headers: {
    area: "Area",
    web: "Original web app",
    native: "OpenCalc for Android",
  },
} as const;

export const compareRows: CompareRow[] = [
  {
    label: "Feedback",
    web: "Visual press only",
    app: "Custom native haptic engine with 5 strength levels, result confirm / reject, keyboard haptics",
  },
  {
    label: "Chrome",
    web: "Top dropdown toolbar for model, colour & help",
    app: "Clean full-screen calculator with the gear hidden in the CASI⚙ wordmark",
  },
  {
    label: "Layout",
    web: "Fits inside browser UI & address bar",
    app: "True full-screen safe-area fit + immersive status-bar toggle, landscape & tablet scaling",
  },
  {
    label: "Typography",
    web: "Desktop-tuned sizes; WebView clamps small text",
    app: "8 px clamp removed natively, larger SHIFT/ALPHA legends, per-model key & LCD sizing, CW labels on-key",
  },
  {
    label: "Model & history persistence",
    web: "Starts on fx-991EX each visit",
    app: "Remembers chosen model and last edition per model, history policy, in-app data reset",
  },
  {
    label: "Updates",
    web: "Reload the page / revisit the site",
    app: "In-app GitHub release check, APK download and system installer — independent of any app store",
  },
  {
    label: "Keyboard",
    web: "Browser may show soft keyboard on focus",
    app: "System keyboard blocked; hardware / Bluetooth keyboards still supported with haptics",
  },
];
