import type { Feature } from "./types";

export const featuresSection = {
  title: "Built to feel like a real system app — not a web page in a box.",
  lead: "The full math engine still runs 100 % offline on the original single-file calculator. Everything around it is native Android polish.",
} as const;

export const features: Feature[] = [
  {
    icon: "haptic",
    title: "Native haptic engine",
    body: "Custom Android plugin with amplitude-scaled waveform pulses. Keys use click / heavy / tick, = confirms, errors reject. Strength slider 1–5, full off switch and keyboard haptics for physical keyboards.",
  },
  {
    icon: "gear",
    title: "Settings inside CASI⚙",
    body: "The final “O” of CASIO is the settings gear. It inherits each model’s brand colour, size and shadow, sits exactly on the wordmark baseline and opens the full settings sheet with one tap.",
    gold: true,
  },
  {
    icon: "fullscreen",
    title: "Full-screen & edge-to-edge",
    body: "No web toolbar. The calculator fills the safe area (≈352×746 CSS px on a 6.78″ 1260×2800 display), respects punch-hole and gesture insets so notifications never cover it, and switches to a side layout in landscape and scales up on tablets.",
  },
  {
    icon: "bars",
    title: "Typed tuned for every model",
    body: "WebView’s hidden 8 px font clamp is removed natively. SHIFT / ALPHA legends are enlarged ~20–27 % while key-face type stays authentic; 991CW keys, labels and L-hooks are repositioned and the LCD glass & digits enlarged on all four models. Zero label collisions across all 11 combinations.",
  },
  {
    icon: "download",
    title: "Verified GitHub updater",
    body: "Settings → Updates checks once a day automatically (or manually), shows a gold dot on the gear when a newer build exists, a readable What’s new view, Skip this version and Remind me later. Downloads are SHA-256 verified against the GitHub release digest before Android’s installer opens. No Play Store needed.",
  },
  {
    icon: "keyboard",
    title: "No system keyboard (except history search)",
    body: "Every calculator key is on-screen. The soft keyboard stays blocked on launch, tap or resume; it appears only while the history search field is focused and overlays the sheet without resizing the calculator.",
  },
  {
    icon: "history",
    title: "History browser & share",
    body: "Settings → Storage → Browse opens a searchable history newest first: tap to replay, insert as Ans, copy, share or delete entries. Long-press the LCD for Copy result, Copy expression and Share result — exact on-screen fractions, complex numbers, roots and base-N values.",
  },
  {
    icon: "sun",
    title: "Themes & keep awake",
    body: "Midnight, pure-black **OLED Black** and daylight **Light** chrome themes with live preview swatches — calculator hardware colours stay authentic across all 11 models/editions. System bar icons follow the theme; Keep screen awake stops the display from timing out mid-calculation.",
    gold: true,
  },
  {
    icon: "grid",
    title: "Quick switch & per-model memory",
    body: "Long-press the CASI⚙ gear for a compact quick switcher with 2×2 model chips and edition swatches. Each calculator remembers its own angle unit, contrast, font, format/digits and output preferences — so fx-991CW can stay in RAD while fx-991EX stays in DEG.",
  },
  {
    icon: "export",
    title: "Backup & restore",
    body: "Save or copy a complete `opencalc-backup-v1` JSON backup — settings, history, variables and user functions — through Android’s document picker. Restore from file with strict validation and a confirmation card offering Replace or Merge.",
  },
  {
    icon: "widget",
    title: "Home-screen widget & themed icon",
    body: "A resizable 4×2 calculator widget (down to 3×2) with expression/result display and a full keypad for chained arithmetic, percent and sign — state survives restarts and the widget follows Midnight, OLED Black and Light. Android 13+ themed (monochrome) launcher icons supported.",
    gold: true,
  },
  {
    icon: "shield",
    title: "100 % offline. Zero Google.",
    body: "The calculator, fonts, math engine and QR support are bundled in a single local bundle. No accounts, no ads, no analytics, no Play Services — works on China ROMs such as OriginOS, HyperOS and ColorOS.",
  },
  {
    icon: "back",
    title: "Modern Android details",
    body: "Back gesture closes Settings, pop-ups and LCD dialogs step by step then minimizes the app. Adaptive + monochrome themed icon, dark splash screen, immersive mode, keep-screen-awake, local persistence for model, edition, per-model preferences and history - plus a two-tap data reset.",
  },
  {
    icon: "haptic",
    title: "Tips, accessibility & bouncy motion",
    body: "One-time Tips & gestures card (reopen from About), TalkBack labels and live-region result announcements, a Larger settings text option that scales the shell only, and springy press animations for keys and controls that respect Reduce motion. Calculator key faces stay authentic.",
  },
  {
    icon: "download",
    title: "Launcher shortcuts & safe updates",
    body: "Long-press the OpenCalc icon for History, Quick switch and Check for updates. The updater checks the downloaded APK's signer before installing: a debug or differently signed build gets a clear Package conflict card that walks through backup, saving the verified APK to Downloads, uninstall, reinstall and restore. Release builds keep one-tap updates.",
    gold: true,
  },
  {
    icon: "shield",
    title: "Installable offline web calculator",
    body: "The hosted web edition at /web/index.html ships a web app manifest, icons and a service worker. Install it as a standalone window from a supported browser and keep using the calculator, history, themes and backup with no connection after the first load.",
  },
];
