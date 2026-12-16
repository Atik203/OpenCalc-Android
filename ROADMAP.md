# Roadmap — OpenCalc for Android

OpenCalc ships through GitHub Releases and the in-app updater (no Play Store). Releases v1.2.0 →
v2.6.0 are delivered: the original roadmap cycle, the Next.js website rebuild (1.9.0), the modular
TypeScript app shell (2.0.0), polish/motion + Playwright E2E (2.1.0), launcher shortcuts +
optimization + signing-mismatch migration (2.2.0), the installable offline web app (2.3.0),
universal cross-OEM/CN-ROM haptics + device-tier performance scaling (2.4.0), Lite Flat
GPU-flattened rendering + system Touch-feedback guidance (2.4.1), Ultra-Lite static chassis
bitmap + minified generated startup payload (2.5.0), and Lite/Balanced/High Auto tiers with
GPU-aware classification + composited chassis/LCD layers (2.6.0).
Full per-release details live in [CHANGELOG.md](CHANGELOG.md).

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
| **v2.1.0** | 11 | Tips & gestures, accessibility + live regions, Larger settings text, bouncy press motion, Playwright E2E + CI |
| **v2.2.0** | 12 | Launcher shortcuts, launch/memory/error-handling hardening, R8 resource shrinking, package-conflict / signing-mismatch migration flow |
| **v2.3.0** | 13 | Installable offline web edition (PWA manifest + service worker + icons), feature tour to v2.3 |
| **v2.4.0** | 14 | Universal capability-based haptics across OEM + Chinese ROMs (primitives / scaled one-shot / full-strength ERM pulse / semantic fallback), Auto/Lite/Full device-tier performance mode, WAAPI key bounce without forced layout, minified shell, shorter splash; in-app credit removed |
| **v2.4.1** | 15 | Lite Flat GPU-flattened rendering (solid colors, no gradient/shadow layers), 8 GB budget-SoC auto-Lite threshold, system Touch-feedback-off guidance + Open sound settings, direct haptics off UI thread |
| **v2.5.0** | 16 | Ultra-Lite static chassis bitmap (one WebP texture replaces hundreds of DOM paint ops), global Lite motion trim, build-time minified generated HTML, offline-cached Lite assets |
| **v2.6.0** | 17 | Auto resolves to Lite/Balanced/High (new Balanced tier), GPU-aware capability classifier (EGL renderer/vendor probe), composited `.device::before` chassis + isolated LCD layers, cached Auto tier for first frame, minified shell CSS |

## Release rules

1. Bump `package.json`, `android/app/build.gradle` (`versionName`, `versionCode + 1`), update
   `CHANGELOG.md`, tag `vX.Y.Z`, and attach signed release + debug APKs to the GitHub Release.
   `scripts/bump-version.mjs <x.y.z>` does the version fields and prints the checklist.
2. Android CI, Site CI and E2E CI must be green on `main` before tagging.
3. 11-model test gate (see [CONTRIBUTING.md](CONTRIBUTING.md)) plus the automated Playwright suite
   (`npm run test:e2e`: web mode, native mock, model matrix, shortcuts/updater, PWA offline, site)
   and JUnit tests (`gradlew testDebugUnitTest`) for app changes.
4. Keep the updater contract: assets named `OpenCalc-<version>-release.apk` / `-debug.apk` under
   `releases/download/vX.Y.Z/`; the landing page and web edition read the latest release at runtime.
   Release keystore/cert stays unchanged (`3076a4b7…94e8a`); debug→release updates go through the
   signing-mismatch migration card.
5. **Release notes:** Download table, What's new, Under the hood, SHA-256 and Verified. Do **not**
   add separate Roadmap or Credits sections to the release notes — attribution stays in README / NOTICE.

## Backlog

- Localization (Bengali first) + haptic pattern presets — deferred
- iOS port (needs macOS + Xcode; Capacitor layer is portable)
- Cloud sync / accounts (conflicts with offline-by-design goal)
- Landscape-specific extra scientific pad
- On-device verification checklist (launcher shortcuts, MediaStore/SAF saves, real update journey,
  rotation/split-screen) whenever a device is connected

## Engineering notes

- **Settings:** add new keys in `normalizeSettings()` with safe defaults; keep `opencalc-native-v1`
  forward/backward compatible and the backup format pinned as `opencalc-backup-v1`.
- **Native bridge:** raw Capacitor through `callNative` / `nativeCall`; native methods resolve JSON
  objects and never throw into the UI; register new plugins in `MainActivity.onCreate` and keep
  ProGuard rules (`-keep class app.opencalc.calculator.**`).
- **IME rule:** system keyboard stays hidden everywhere except the dedicated history search field.
- **Shell sources:** edit `mobile/src/**` (TypeScript modules) + `mobile/styles/**`; `npm run
  build:shell` bundles `mobile/dist/native.{js,css}` (never edit `OpenCalc 991-EX.html`).
- **Website:** Next.js app under `site/`; run root `npm run build:web` after shell changes to refresh
  `site/public/web/index.html`, then `cd site && npm run build`. Bump `CACHE_NAME` in
  `site/public/web/sw.js` when changing precached PWA files.
- **Motion:** press animations use Web Animations API transform-only keyframes; they must honor
  `prefers-reduced-motion` and be skipped in balanced/lite static-chassis modes (High keeps bounce).
- **Haptics:** all paths go through `HapticPolicy` (capability-driven, no brand/region hacks) and
  resolve JSON objects with `USAGE_TOUCH`/sonification attributes; never bypass system policy.
- **Performance mode:** keep `performanceMode` normalized (`auto`/`lite`/`balanced`/`high`, legacy
  `full` → `high`, `mid` → `balanced`) in settings and backups; mode CSS lives in
  `14-performance.css` (`data-oc-perf` = tier, `data-oc-static` = true for Balanced/Lite); native
  profile comes from `Chrome.getDeviceProfile` / `DeviceTier` + `GpuProbe`.
