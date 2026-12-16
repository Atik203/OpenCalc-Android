# Roadmap — OpenCalc for Android

OpenCalc ships through GitHub Releases and the in-app updater (no Play Store). The first roadmap
cycle (v1.2.0 → v1.8.0) is complete; 1.9.0 restructures the website and 2.0.0 restructures the app
shell without changing behavior. Full per-release details live in [CHANGELOG.md](CHANGELOG.md).

## Shipped

| Release | versionCode | Delivered |
| --- | --- | --- |
| **v1.2.0** | 3 | History Browser — search, replay, delete, Ans insert, scoped IME |
| **v1.3.0** | 4 | Share / copy result — native share sheet + long-press LCD action bar |
| **v1.4.0** | 5 | Themes (Midnight, OLED Black, Light) + Keep screen awake |
| **v1.5.0** | 6 | Long-press CASI⚙ quick model switcher |
| **v1.6.0** | 7 | JSON backup / restore + per-model memory |
| **v1.7.0** | 8 | Themed monochrome icon + home-screen calculator widget |
| **v1.8.0** | 9 | Distribution & update polish — Fastlane/Obtainium metadata, SHA-256 verified updates, update dot, auto-check, What's new, skip/remind |
| **v1.9.0** | — | Website rebuilt on Next.js + TypeScript + Tailwind; hosted `/web/index.html` preserved (no app version bump) |
| **v2.0.0** | 10 | App shell modularized: TypeScript modules + esbuild + split CSS + Vitest; behavior-preserving |

## Current cycle

- **1.9.0 — website:** self-contained Next.js static export under `site/`, typed content/components,
  same design and copy, Vercel Root Directory `site`.
- **2.0.0 — app shell:** `mobile/src/` TypeScript modules and `mobile/styles/` CSS parts bundled into
  the same `native.js` / `native.css`; `OpenCalc 991-EX.html` stays untouched.
- Design and plans: `docs/superpowers/specs/2026-12-16-v1.9.0-site-nextjs-v2.0.0-app-modules-design.md`.

## Release rules

1. Bump `package.json`, `android/app/build.gradle` (`versionName`, `versionCode + 1`), update
   `CHANGELOG.md`, tag `vX.Y.Z`, and attach signed release + debug APKs to the GitHub Release.
   `scripts/bump-version.mjs <x.y.z>` does the version fields and prints the checklist.
2. Android CI and site CI must be green on `main` before tagging.
3. 11-model test gate (see [CONTRIBUTING.md](CONTRIBUTING.md)) plus the web-mode / native-mock
   Playwright regression for shell or site changes.
4. Keep the updater contract: assets named `OpenCalc-<version>-release.apk` / `-debug.apk` under
   `releases/download/vX.Y.Z/`; the landing page and web edition read the latest release at runtime.
5. **Release notes:** Download table, What's new, SHA-256 and Verified. Do **not** add separate
   Roadmap or Credits sections to the release notes — attribution stays in README / NOTICE.

## Backlog

- Localization (Bengali first) + haptic pattern presets
- iOS port (needs macOS + Xcode; Capacitor layer is portable)
- Cloud sync / accounts (conflicts with offline-by-design goal)
- Landscape-specific extra scientific pad

## Engineering notes

- **Settings:** add new keys in `normalizeSettings()` with safe defaults; keep `opencalc-native-v1`
  forward/backward compatible and the backup format pinned as `opencalc-backup-v1`.
- **Native bridge:** raw Capacitor through `callNative` / `nativeCall`; native methods resolve JSON
  objects and never throw into the UI; register new plugins in `MainActivity.onCreate` and keep
  ProGuard rules (`-keep class app.opencalc.calculator.**`).
- **IME rule:** system keyboard stays hidden everywhere except the dedicated history search field.
- **Signing:** release keystore and certificate fingerprint stay unchanged (see [SECURITY.md](SECURITY.md)).
- **Testing:** Playwright 11-model collision/layout audit, shell unit tests (`npm run test:shell`),
  site typecheck/lint/build, and an on-device smoke test before tagging.
