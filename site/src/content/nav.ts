import type { NavLink } from "./types";

export const brand = {
  name: "OpenCalc",
  tag: "for Android",
  homeHref: "#top",
  homeLabel: "OpenCalc for Android home",
  icon: "/assets/icon.png",
} as const;

export const githubRepoUrl = "https://github.com/Atik203/OpenCalc-Android";
export const githubReleasesUrl = "https://github.com/Atik203/OpenCalc-Android/releases/latest";
export const obtainiumUrl = "https://obtainium.imranr.dev/";

export const navLinks: NavLink[] = [
  { href: "#screens", label: "Screenshots" },
  { href: "#tour", label: "What's new" },
  { href: "#features", label: "Features" },
  { href: "#improved", label: "Why native" },
  { href: "#web", label: "Web app" },
  { href: "#install", label: "Install" },
  { href: "#credits", label: "Credits" },
];

export const headerCta = {
  label: "Download",
  labelAccent: "APK",
  githubLabel: "GitHub repository",
} as const;
