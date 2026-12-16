import type { HeroChip, Stat } from "./types";
import { githubRepoUrl, obtainiumUrl } from "./nav";

export const hero = {
  eyebrowPrefix: "Native Android app · ",
  titleLead: "Your Casio scientific calculator, rebuilt as a ",
  titleGradient: "modern Android app.",
  leadBefore:
    "OpenCalc 991-EX brings four Casio models and eleven colour editions to your phone as a real, offline native app — with a custom haptic engine, settings tucked inside the ",
  leadStrong: "CASI⚙",
  leadAfter:
    " wordmark, a searchable history browser, share & copy, OLED and Light themes, a home-screen calculator widget, JSON backup/restore and SHA-256 verified in-app updates.",
  downloadLabel: "Download APK",
  webAppLabel: "Open web app",
  webAppHref: "web/index.html",
  sourceLabel: "Source on GitHub",
  sourceHref: githubRepoUrl,
  obtainiumLabel: "Obtainium",
  obtainiumHref: obtainiumUrl,
  notes: [
    "Android 8+ · Android 17 ready",
    "No ads, accounts or trackers",
    "100% offline · no Google services",
    "Feature releases v1.2 → v2.3 · installable offline web app",
  ],
  stats: [
    { value: "4", label: "Casio models" },
    { value: "11", label: "Colour editions" },
    { value: "≈2 MB", label: "Release APK" },
    { value: "0", label: "Network calls to calculate" },
  ] satisfies Stat[],
  phoneImage: "/assets/shot-ex.webp",
  phoneAlt: "",
  chips: [
    {
      icon: "haptic",
      title: "Native haptic engine",
      detail: "5 strength levels · CONFIRM / REJECT",
    },
    {
      icon: "gear",
      title: "Settings in CASI⚙",
      detail: "matches every model & colour",
    },
    {
      icon: "update",
      title: "Built-in GitHub updates",
      detail: "new release? install inside the app",
    },
  ] satisfies HeroChip[],
} as const;
