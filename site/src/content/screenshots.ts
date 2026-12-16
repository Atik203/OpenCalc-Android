import type { Screenshot } from "./types";

export const screensSection = {
  title: "Four calculators. Eleven finishes. One app.",
  lead: "Every model is drawn in container-query units and tuned individually — keys, LCD glass, SHIFT / ALPHA labels and the CASI⚙ wordmark all scale and match the chosen finish.",
} as const;

export const screenshots: Screenshot[] = [
  {
    src: "/assets/shot-ex.webp",
    alt: "CASIO fx-991EX Black & White in OpenCalc for Android",
    model: "CASIO fx-991EX",
    finish: "Classic Black & White · ClassWiz",
  },
  {
    src: "/assets/shot-cw.webp",
    alt: "CASIO fx-991CW Pastel Sakura Pink in OpenCalc for Android",
    model: "CASIO fx-991CW",
    finish: "Pink · Obsidian & Gold keys",
  },
  {
    src: "/assets/shot-es.webp",
    alt: "CASIO fx-991ES PLUS 1st edition Classic Silver in OpenCalc for Android",
    model: "CASIO fx-991ES PLUS",
    finish: "1st Ed · Classic Silver · Natural-V.P.A.M.",
  },
  {
    src: "/assets/shot-ms.webp",
    alt: "CASIO fx-100MS 2nd edition in OpenCalc for Android",
    model: "CASIO fx-100MS",
    finish: "2nd Ed · S-V.P.A.M.",
  },
];
