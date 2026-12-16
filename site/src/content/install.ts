import type { InstallStep } from "./types";
import { githubReleasesUrl, obtainiumUrl } from "./nav";

export const installSection = {
  title: "Install in under a minute — no app store involved.",
  lead: "OpenCalc is distributed straight from GitHub Releases as a signed APK. Everything works offline after install.",
} as const;

export const installSteps: InstallStep[] = [
  {
    number: 1,
    title: "Download the APK",
    body: "Tap **Download APK** on this page to get the latest signed release ({{apkSize}}) directly from the [GitHub release](https://github.com/Atik203/OpenCalc-Android/releases/latest).",
  },
  {
    number: 2,
    title: "Allow install from this source",
    body: "Open the file and allow **Install unknown apps** for your browser or file manager. On OriginOS: `Settings → Security & privacy → Install unknown apps`. If a security scan appears, continue anyway.",
  },
  {
    number: 3,
    title: "Install, open & personalise",
    body: "Tap the **CASI⚙** wordmark to pick a calculator, colour edition, haptic strength, sound and full-screen mode. Future versions arrive via **Settings → Updates** (SHA-256 verified) or Obtainium.",
  },
];

export const installNote = {
  title: "Prefer automatic updates? Use Obtainium.",
  body: "Add `https://github.com/Atik203/OpenCalc-Android` to Obtainium — it tracks GitHub Releases and picks the stable `OpenCalc-<version>-release.apk` asset for you.",
  linkLabel: "Obtainium",
  linkHref: obtainiumUrl,
} as const;

export const installFineprint =
  "Requires Android 8.0 or newer (built for Android 17 / SDK 37, tested on a vivo X300 Pro running OriginOS 7). No Google Play Services required. Release and debug builds use different signing keys, so switching between them requires uninstalling the other build first.";

export { githubReleasesUrl };
