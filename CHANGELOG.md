# Changelog

All notable changes to OpenCalc for Android are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.6.0] - 2026-12-17

### Added / Changed

- **Auto resolves to Lite / Balanced / High (new Balanced tier):** Performance mode in Settings →
  Display is now a four-option selector — **Auto · Lite · Balanced · High** (stored values
  `auto`/`lite`/`balanced`/`high`; legacy `full` migrates to `high`, `mid` migrates to `balanced`).
  - **Lite:** absolute optimization — static chassis texture, flat shell, zero animations/transitions,
    no blur/shadows/gradients; for 4 GB / old / budget devices.
  - **Balanced:** the same static pre-rendered chassis texture + isolated live LCD (fast GPU path),
    with normal shell transitions/springs restored and heavy full-screen backdrop blurs removed;
    key-face bounce stays off (baked into the texture). For midrange and older flagship phones.
  - **High:** original glossy live-DOM calculator with full effects and WAAPI keycap bounce.
- **Smarter capability-based Auto classification (`DeviceTier.java` + `GpuProbe.java`):**
  `Chrome.getDeviceProfile` now also probes the GPU renderer/vendor with a safe cached offscreen
  EGL/GLES call. Auto returns Lite for hard low-end signals (low-RAM, ≤4 GB RAM, ≤4 cores, API ≤30,
  old WebView/memory class, weak/old GPU families, budget SoC families up to 8 GB); High for
  modern flagship-class devices (≥8 GB usable RAM, 8 cores, Android 13+, WebView 110+, recent GPU,
  flagship SoC family or Android 14+ performance class); Balanced for everything else. Still no
  brand or region allowlists — global and Chinese ROMs with the same specs classify identically.
- **Rendering layer isolation (Balanced + Lite):** the static chassis texture now lives on
  `.device::before` as its own composited layer behind interactive content, and the live LCD gets
  `contain: layout paint style` + its own layer so key taps repaint only the small LCD cell instead
  of invalidating the full calculator texture.
- **Faster first frame on low-end devices:** the last Auto tier resolved on the device is cached in
  localStorage, so a cold start paints the correct static-chassis tier immediately instead of
  painting the live DOM and switching once the native profile resolves.
- **Smaller shell stylesheet:** `build-web.mjs` now minifies the generated shell CSS with esbuild for
  both the Android `native.css` (108.6 KB → 76.3 KB) and the inlined hosted PWA. PWA service worker
  cache bumped to `opencalc-web-v5`.
- **Motion:** WAAPI key bounce is skipped in both Balanced and Lite (baked key faces) and still
  honors `prefers-reduced-motion`; High keeps the full bounce.
- Docs/version: release notes/changelog/ROADMAP/Fastlane `17.txt`, version bump **2.6.0**
  (versionCode 17). Tests: 69 Vitest, 79 JUnit (`DeviceTierTest` expanded for Lite/Balanced/High,
  GPU signals and legacy migration), 34 Playwright E2E (Lite/Balanced/High rendering + motion).

## [2.5.0] - 2026-12-17

### Changed

- **Ultra-Lite static chassis bitmap (Lite mode):** the calculator hardware (case, face, bezel, brand,
  solar panel, key faces and legends) is now painted as **one pre-rendered WebP background texture**
  per model/theme instead of live DOM gradients/shadows/text. Only the live LCD, transparent hit
  buttons and invisible settings gear stay paintable; legends/buttons remain in the DOM with
  `opacity: 0`/`color: transparent` so hit areas, `aria-label`/`title` and accessibility names are
  preserved. New `scripts/lite-assets.mjs` generates the 11 `site/public/web/lite/*.webp` textures
  from Full mode (build-web copies them into `www/lite` and resolves the CSS URL base for Android
  vs `/web/lite/` for the hosted PWA). Lite also gets flat sheets, global no-animation/no-transition,
  no key `:active` transforms, visible focus/latched outlines and a neutral press tint.
- **Smaller generated startup payload:** `build-web.mjs` now minifies the generated copy of the
  inline CSS/JS (esbuild CSS minify; JS `minifyWhitespace` + `minifySyntax` only, no identifier
  renaming) before injecting the shell. `OpenCalc 991-EX.html` remains untouched; generated
  `www/index.html` dropped to ~1.04 MB and the hosted web edition to ~1.26 MB (~20–25% smaller).
- PWA service worker cache bumped to `opencalc-web-v4` and precaches all 11 Ultra-Lite chassis
  textures so Lite model/theme switching works offline. E2E checks Lite bitmap loading and PWA
  cache contents.
- Docs/version: release notes/changelog/ROADMAP/Fastlane `16.txt`, version bump **2.5.0**
  (versionCode 16). Tests: 69 Vitest, 75 JUnit, 34 Playwright E2E.

## [2.4.1] - 2026-12-16

### Fixed / Changed

- **Lite Flat rendering (`14-performance.css`, v2.4.1):** Lite mode now replaces the calculator's
  GPU-heavy paint with flat solid fills — gradients/conic/radial backgrounds on the device frame,
  face, bezel, LCD, keys and shell sheets are disabled in Lite, along with key/device/solar box
  shadows and the decorative studio orbs/vignette. Target: eliminate the WebView Skia Vulkan
  first-frame GPU stalls measured on Redmi/Helio G99 (fresh-process `HardwareRenderer.nSyncAndDrawFrame`
  ~2.5 s, gfxinfo p95 ~2.6 s). Full mode keeps the glossy multi-layer hardware look.
- **DeviceTier auto-Lite threshold:** budget-SoC detection (Helio/MT67xx/MT683x, Unisoc, entry
  Snapdragon/Exynos) now covers phones with up to **8 GB** RAM (previously capped at 6 GB), so an
  8 GB Helio G99 / MT6789 device (Redmi Note 14 4G-class) automatically selects Auto → Lite.
  `DeviceTierTest` updated (8 GB Helio = Lite, 12 GB = Standard).
- **System Touch feedback guidance:** new `Chrome.getDeviceProfile.touchFeedbackEnabled` (reads
  `haptic_feedback_enabled` / `haptic_feedback_disable`) and `Chrome.openSoundSettings`. When the
  app's Haptic feedback toggle is on but Android Touch feedback / Vibrate on tap is off (measured on
  the Redmi: `VibrationSettings TOUCH=OFF`, requests logged `ignored_for_settings`), Settings →
  Feedback now shows a warning card with an **Open sound settings** button instead of silently
  appearing broken. State refreshes on foreground/Settings open.
- **Haptics main-thread offload:** direct `Vibrator`/`VibrationEffect` playback (the common key path)
  now runs on the plugin thread; only `View.performHapticFeedback` hops to the main thread.
- E2E: new native test for Touch-feedback-off guidance + sound-settings call; backup toast assertion
  reordered to avoid the 1.9 s toast timeout race. 34 Playwright tests total.
- Docs/version: version bump **2.4.1** (versionCode 15); `OpenCalc 991-EX.html` untouched.

## [2.4.0] - 2026-12-16

### Added

- **Universal Android haptics engine** (`HapticPolicy.java` + rewritten `HapticEnginePlugin.java`):
  capability-driven fallback chain that works across OEM skins and **global + Chinese ROMs** without
  brand or region checks:
  - API 30+ devices with supported primitives use `VibrationEffect.Composition`
    (`PRIMITIVE_CLICK` / `PRIMITIVE_TICK`) scaled by strength 1–5.
  - Amplitude-capable motors use scaled one-shot pulses; amplitude-less ERM/budget motors (Redmi/
    POCO/entry Samsung/OPPO/vivo/Tecno/Infinix/itel) get a full-strength, longer ERM-safe pulse
    (22–66 ms depending on cue/strength) instead of weak 8–27 ms waveforms.
  - `View.performHapticFeedback` semantic constants (`KEYBOARD_TAP`, `VIRTUAL_KEY`, `LONG_PRESS`,
    `CONFIRM`/`REJECT` on API 30+) and predefined effects (`EFFECT_TICK/CLICK/HEAVY_CLICK/
    DOUBLE_CLICK`) are ordered fallbacks; confirm/reject still lead with semantic feedback.
  - Direct vibrations pass `VibrationAttributes.USAGE_TOUCH` on API 33+ and sonification
    `AudioAttributes` on API 26–32; `performHapticFeedback` runs on the main thread with an attached
    visible view. No bypass of DND, silent/mute, battery saver or system touch-feedback settings;
    all paths catch failures and never block input. New `HapticEngine.getCapabilities()` diagnostic.
  - Pure-JVM `HapticPolicyTest` (10 tests) covers API 26/29/30+ levels and all capability branches.
- **Device-tier performance scaling**:
  - `Chrome.getDeviceProfile` reports low-RAM flag, total RAM, memory class, cores, API level,
    performance class, WebView major version and soft SoC-family hints.
  - Pure-Java `DeviceTier` classifier (8 JUnit tests) auto-selects Lite mode on budget/old phones;
    no brand allowlists and no region checks, so global and Chinese ROMs with identical hardware
    classify identically.
  - New Display → **Performance mode** setting: **Auto** (default) / **Lite** / **Full**, persisted
    through settings + backups (`performanceMode`); web edition uses browser heuristics fallback.
  - Lite mode (`mobile/styles/14-performance.css`) disables backdrop blurs, drop-shadow filters,
    LCD mesh overlay, extra key shadows, text shadows and shell/key animations; all devices keep
    full calculator functionality.
- **E2E coverage** (33 tests total): Lite/Full switching + persistence + disabled effects,
  native device-profile auto-Lite + haptics still firing in Lite mode.

### Changed

- **Motion rewrite (v2.4.0):** key press/release bounce now uses the Web Animations API
  (`transform`-only, compositor-friendly) instead of restarting CSS animations with a forced
  `void key.offsetWidth` synchronous layout on every press/release; skipped in Lite mode and
  `prefers-reduced-motion`. Benchmarked at 6× CPU throttle: simple key sync work ~41 ms → ~9–13 ms
  after warmup.
- **Shell boot polish:** esbuild minifies `native.js` (~108 KB vs ~196 KB), splash delay reduced
  (120 ms show / 100 ms fade), Capacitor logging set to `none`.
- **In-app About text:** removed the web-design credit line from the Android app only (credit stays
  on the website, README/NOTICE and repository).
- Updated PWA service-worker cache name to `opencalc-web-v2` for the refreshed web edition shell.
- Docs refreshed (README feature list, ROADMAP, Fastlane changelog/full description), version bump
  **2.4.0** (versionCode 14). `OpenCalc 991-EX.html` remains untouched.

## [2.3.0] - 2026-12-16

### Added

- **Installable offline web edition (PWA)** for the hosted web calculator at `/web/index.html`:
  - `site/public/web/manifest.webmanifest`: name, short name "OpenCalc", `id`/`start_url`
    `/web/index.html`, `scope` `/web/`, `display: "standalone"`, theme/background `#05070c`,
    192/512 + maskable 512 + apple-touch icons, categories utilities/education.
  - `site/public/web/sw.js`: versioned cache (`opencalc-web-v1`) precaching the web edition,
    manifest and icons; `skipWaiting`/`clients.claim`; navigation requests network-first with cached
    `/web/index.html` fallback (works offline with query strings); `/web/` assets cache-first;
    cross-origin/GitHub API requests skipped. Companion `site/public/web-entry-sw.js` covers the bare
    `/web` scope offline.
  - Icons generated from `assets/logo.svg` (`icon-192.png`, `icon-512.png`,
    `icon-maskable-512.png`, `apple-touch-icon.png`) via `scripts/site-assets.mjs`.
  - `scripts/build-web.mjs` injects manifest/apple-touch links and a guarded service-worker
    registration snippet into the hosted web edition only — the Android `www/` bundle stays free of
    PWA tags.
  - `site/vercel.json` keeps the `/web/index.html` rewrite and adds no-cache + `Service-Worker-Allowed:
    /web/` headers for `/web/sw.js`, no-cache for `/web-entry-sw.js`, and manifest content-type/cache
    headers.
  - Web section on the landing page gained an "Installable · works offline" badge and offline note.
- **Website feature tour extended to v2.3:** 3 new screenshot cards (v2.1 Tips & gestures real
  screenshot, v2.2 launcher shortcuts illustration, v2.3 installable web app illustration;
  `site/public/assets/feature-{tips,shortcuts,pwa}.webp`) and 3 new feature cards (16 total);
  hero note and tour heading updated; `scripts/site-assets.mjs` regenerates the new WebPs;
  Site CI checks all 15 feature/screenshot assets.
- **Playwright PWA specs:** manifest/icons/headers files served, web edition tags present and
  Android bundle PWA-free, service worker activates/caches, offline reload + offline settings/math
  work, offline bare `/web` navigation via companion worker. **31 E2E tests total.**

### Changed

- Docs refreshed for 2.1–2.3 (README feature list, build/E2E steps, website/PWA section, CONTRIBUTING
  layout & release notes, SECURITY signing-mismatch/updater notes, ROADMAP shipped rows, Fastlane
  changelogs 11–13 and full description). `OpenCalc 991-EX.html` remains untouched.
- Version bump **2.3.0** (versionCode 13). Android app behavior is unchanged from 2.2.0.

## [2.2.0] - 2026-12-16

### Added

- **Launcher app shortcuts:** long-press the OpenCalc icon for **History** (opens Settings → History
  browser), **Quick switch** (opens the quick model/edition mini-sheet) and **Check for updates**
  (opens Settings → Updates and runs a manual check). Static shortcuts XML + vector icons + string
  resources; `MainActivity` captures cold-start intents only when `savedInstanceState == null` and
  warm starts via `onNewIntent`; new `ShortcutsPlugin` (`getPendingAction` + `shortcut` listener
  event) and JS `mobile/src/shell/shortcuts.ts` route validated actions to the existing flows.
  `ShortcutAction.java` parses mapping (unit-tested); web mode is a safe no-op.
- **Package-conflict / signing-mismatch updater flow** (fixes debug build → release APK installs
  failing with “package conflict”):
  - `AppUpdater.getAppVersion` now returns `debuggable` and `signerSha256` (installed package signer,
    API 28+ `GET_SIGNING_CERTIFICATES`, API 26–27 `GET_SIGNATURES`). JS compares against the official
    release certificate constant and shows an installed-build label (`Debug build` /
    `Different signing key`).
  - Before installing, the native plugin compares the downloaded APK's signing certificate with the
    installed app. A mismatch returns structured `{ ok:false, code:"SIGNATURE_MISMATCH", ... }` and
    never launches the installer; the verified cached APK is kept.
  - Settings → Updates renders a theme-aware **Package conflict — different signing key** migration
    card with five guided steps: back up settings → **Save APK to Downloads** → uninstall OpenCalc →
    install the saved APK from Files/Downloads → restore the backup. **Save APK to Downloads**
    downloads/verifies with `install:false` then copies the cached APK via MediaStore Downloads
    (API 29+) or SAF (`ACTION_CREATE_DOCUMENT`, API 26–28) so it survives uninstall; failure codes
    and package-conflict installer errors map to the same guidance. Normal release-signed builds
    keep the existing one-tap Install update flow.
  - New pure helpers `mobile/src/lib/signing.ts`, Java `UpdateSecurity.java` + JUnit tests.
- **Playwright coverage for shortcuts + updater:** pending/warm shortcut events (History, Quick
  switch, Check for updates), debug-build migration card + Save APK native calls, and normal
  release update flow; 29 E2E tests total.

### Changed

- **Launch & memory optimization:** non-critical boot work (per-model seeding, widget theme sync and
  settings observer) deferred with `requestIdleCallback`/`setTimeout`; each init/boot stage isolated
  with `safeRun`; `pagehide`/visibility cleanup cancels transient timers and releases the web wake
  lock; update progress listener guarded against duplicate registration; MainActivity sets the
  WebView background before paint (no white flash) and wraps WebView/window setup defensively.
- **Error handling & device robustness:** guarded localStorage reads/writes/removes and JSON parses
  (`QuotaExceededError`/`SecurityError`/corruption); safe backup apply with rollback; global
  conservative `error`/`unhandledrejection` guards; every native plugin method
  (`AppUpdater`, `HapticEngine`, `Chrome`, `Share`, `OpenCalcWidget`, `Shortcuts`) resolves a JSON
  object and never throws into JS; missing vibrator/context handled; update worker streams/connections
  closed; SAF/MediaStore state cleaned on destroy.
- Release build enables `shrinkResources true` (shortcuts, widget and provider resources verified
  kept) — release APK ~1.94 MB vs 2.03 MB in 2.0.0.
- New Vitest tests for shortcut mapping, error guards and signing helpers; **68 Vitest tests** and
  **57 JUnit tests** (7 `ShortcutActionTest`, 6 `UpdateSecurityTest`, 43 `WidgetCalcTest`,
  1 `ExampleUnitTest`). Version bump **2.2.0** (versionCode 12). Android CI ignores e2e-only changes.
  `OpenCalc 991-EX.html` untouched.

## [2.1.0] - 2026-12-16

### Added

- **Tips & gestures:** one-time, theme-aware dialog after launch explaining tap CASI⚙ = Settings,
  long-press CASI⚙ = Quick model switch and long-press LCD = Copy/Share result. "Got it", Esc,
  Android back and backdrop dismiss it; reopening is available from Settings → About → Tips &
  gestures; dismissal persists (`tipsSeen`).
- **Accessibility:** labels/roles/states on shell-injected controls (gear `aria-label`,
  `aria-expanded`/`aria-controls`, switches as `role="switch"` with `aria-checked`, strength slider
  value attributes, theme group, icon buttons); hidden polite live region announces results and
  errors (e.g. "Result: 1/3", "Error: Math ERROR") only when a calculation is evaluated, and the
  toast is an atomic `role="status"` live region. Tips dialog traps/restores focus.
- **Larger settings text:** Display → "Larger settings text" (`uiTextSize: "normal" | "large"`,
  default normal) sets `html[data-oc-text="large"]` and scales shell UI text (settings, history,
  quick switcher, result bar, update card, backup card, tips, toasts) only — calculator key faces
  and legends are untouched; persists and is included in backups.
- **Bouncy press animations:** calculator keys get a transform-only spring press/release bounce
  (pointer + keyboard Space/Enter, no layout shift, no key-face change); shell controls (CASI⚙ gear,
  sheet buttons/switches/swatches, quick sheet, result bar, history, tips) get a subtle spring
  press. `prefers-reduced-motion: reduce` disables/shortens all of it (CSS + `matchMedia`).
- **Playwright E2E suite in CI** (`.github/workflows/e2e.yml`): 26 tests covering web-mode shell
  (settings, themes, Wake Lock, backup export/import, share fallback, history, quick sheet, tips,
  larger text, reduced motion, bounce), native-mocked shell, the full 11 model × edition layout
  matrix at 320×568, 360×800, 844×390 and 768×1024, and landing-page smoke checks (API success/503
  fallback, mobile menu, 8-card tour, 13 feature cards, `/web/index.html`).

### Changed

- Settings schema adds `tipsSeen` and `uiTextSize` with safe normalization and backup merge/replace
  handling for older backups; existing storage keys and `opencalc-backup-v1` stay compatible.
- New ordered stylesheet sections `10-tips.css`, `11-a11y.css`, `12-text-size.css`,
  `13-motion.css`; `scripts/build-shell.mjs` concatenates them after `09-updates.css`.
- New root devDependency `@playwright/test`; scripts `test:e2e` / `test:e2e:ui`; generated
  `test-results/`, `playwright-report/`, `blob-report/` ignored.
- New Vitest cases for settings normalization/backup merge; 42 tests total. Version bump **2.1.0**
  (versionCode 11). `OpenCalc 991-EX.html` untouched.

## [2.0.0] - 2026-12-16

### Changed

- **App shell modularized (behavior-preserving, no user-facing changes):**
  - `mobile/native.js` split into typed TypeScript modules under `mobile/src/`: `lib/` (constants,
    guards, settings sanitization, updater helpers, backup validation/merge, formatting), `shell/`
    (Capacitor bridge, settings store, theme/system bars/wake lock, calculator access, haptics,
    updater flow, backup I/O, per-model memory, navigation), `ui/` (DOM/toast/copy, brand gear/chrome,
    settings sheet, history, result bar, What's new, quick sheet) and `index.ts` boot wiring.
  - `mobile/native.css` split into ordered section files under `mobile/styles/` (`01-base.css` …
    `09-updates.css`) concatenated in the original cascade order.
  - `scripts/build-shell.mjs` bundles `mobile/src/index.ts` with esbuild into the same classic IIFE
    `mobile/dist/native.js` and emits a byte-identical `mobile/dist/native.css`; `npm run build:web`
    runs the shell build first, then assembles `www/` and `site/public/web/index.html`.
  - `scripts/bump-version.mjs` now updates the `appInfo` version fallback in
    `mobile/src/shell/updates.ts`.
  - Added 39 Vitest unit tests (`mobile/tests/`, `npm run test:shell`) and `npm run typecheck:shell`;
    Android CI runs both before building APKs.
  - Parity verified: identical DOM/state snapshots for settings, history, result bar and quick
    sheet, identical native-plugin call sequence in mocked Capacitor mode, all original string
    literals retained, zero page errors in web-mode + native-mock Playwright regressions.
- **Website rebuilt on Next.js 16 + TypeScript + Tailwind CSS 4 (1.9.0):**
  - `site/index.html` replaced by a self-contained Next.js App Router app (`site/src/app`,
    `site/src/components`, typed `site/src/content`, `site/src/lib/github.ts`) statically exported to
    `site/out/` (`output: "export"`), visually identical to the previous page (zero significant
    pixel differences at desktop and mobile).
  - Metadata API (title, description, Open Graph, icons, theme color), `sitemap.xml`, `robots.txt`.
  - Assets moved to `site/public/assets/`; hosted web calculator generated at
    `site/public/web/index.html`; `site/vercel.json` rewrites `/web/index.html` to the exported
    `/web` page. Vercel keeps Root Directory `site` with Framework Preset **Next.js**.
  - New Site CI workflow `.github/workflows/site-ci.yml` (typecheck, lint, static export + asset
    checks).
- **Hosted web edition runs the updated shell** at `/web/index.html`: compiled by
  `npm run build:web` from `OpenCalc 991-EX.html` + shell into one standalone HTML file, so the
  hosted page has CASI⚙ settings, history browser, share/copy, Midnight/OLED/Light themes, quick
  switch, per-model memory and JSON backup/restore. Web-mode fallbacks cover `navigator.share` →
  clipboard, Blob download + file-input restore, Screen Wake Lock, `navigator.vibrate` and GitHub
  release links; native-only plugins degrade gracefully.
- Docs refreshed (README, CONTRIBUTING, SECURITY, NOTICE, ROADMAP, PR template); ROADMAP shortened
  and updated with the 2.1–2.3 plan. `OpenCalc 991-EX.html` remains untouched.
- Version bump: **2.0.0** (versionCode 10). 1.9.0 was the website-only release (app stayed 1.8.0).

## [1.9.0] - 2026-12-16

### Added

- **Website feature tour with real screenshots** (`site/public/assets/feature-*.webp`): eight
  scroll-snap cards with real 520×1156 WebP screenshots covering v1.2–v1.8 — History Browser
  (v1.2), Share & Copy Result (v1.3), Midnight/OLED Black/Light themes + Keep awake (v1.4), Quick
  switch mini-sheet (v1.5), Backup/Restore + per-model storage (v1.6), home-screen widget + themed
  icon illustration (v1.7), SHA-256 verified updates and What's new/skip controls (v1.8).
- Refreshed hero copy/meta description, 13 feature cards, "What's new" nav link, Obtainium pill and
  updated web-app section on the landing page.
- **Updated hosted web calculator** at `site/public/web/index.html` (canonical URL
  `/web/index.html`): compiled by `npm run build:web` from `OpenCalc 991-EX.html` + the shared shell
  into one standalone HTML file.

### Changed

- `mobile/native.js` runs in **web mode** when the Capacitor bridge is absent (Android path
  unchanged): `navigator.share` with clipboard fallback, Blob download + file-input backup restore,
  Screen Wake Lock for Keep awake, `navigator.vibrate` best-effort haptics, GitHub release page
  link instead of the native installer, and no-op native-only plugins.
- `scripts/build-web.mjs` emits both `www/` and the inline `site/public/web/index.html`;
  `scripts/site-assets.mjs` writes assets to `site/public/assets/` and no longer overwrites the web
  edition; `sharp` is declared as a dev dependency.
- README, CONTRIBUTING, SECURITY, ROADMAP and NOTICE updated for v1.2–v1.8 features, verified
  updates, web-mode shell, feature screenshots and the updated hosted web edition.

Website-only release — the app version remained **1.8.0** (versionCode 9) until 2.0.0.

## [1.8.0] - 2026-12-16

### Added

- **SHA-256 verified in-app updates**:
  - JS reads the GitHub Release asset `digest` (`sha256:…`, normalized to lowercase hex) together with
    the stable `OpenCalc-<version>-release.apk` asset and passes the expected hash to
    `AppUpdaterPlugin.downloadAndInstall`.
  - Native download hashes the APK with `MessageDigest` while streaming, compares with
    `MessageDigest.isEqual`, deletes the temp file **and** any cached APK on mismatch, and rejects
    with a clear checksum error. Only a verified APK is renamed and handed to Android's installer
    (`{ ok: true, bytes, verified: true }`).
  - Releases without a valid digest are never downloaded/installed (button disabled + clear
    explanation). The update card shows a **Verified download** badge only after native verification
    succeeds.
- **Update experience**:
  - **Check for updates automatically** toggle (default on, once per 24 h, cached `lastUpdateCheck`
    persisted in settings; background failures are silent/offline-safe; manual **Check** ignores the
    cache and gives explicit feedback).
  - Settings → Updates now shows **Last checked** (relative/localized), **Channel: GitHub latest**,
    and the auto-check toggle.
  - Tiny gold **update dot** on the CASI⚙ gear (pure CSS `::after`, never changes the SVG, letterform
    or brand colour) and a matching dot in the Settings → Updates heading, shown only when
    `latest > current`, not skipped and not snoozed.
  - **What's new** in-sheet view renders full release notes through a DOM-only markdown-ish renderer
    (headings, bullet/numbered lists, fenced/inline code, bold/italic, blockquotes, rules, http/https
    links only; 20k char cap; raw HTML never injected) with back to Settings via button, Esc or
    Android back.
  - **Skip this version** persists `skippedVersion`; skipped versions are not offered and show a
    compact "vX.Y.Z skipped" row with **Unskip**. **Remind me later** clears the dot for the current
    session (`updateSnoozeVersion`, not persisted).
  - `normalizeSettings` preserves unknown/future keys and validates `autoUpdateCheck`,
    `lastUpdateCheck`, `skippedVersion`.
- **Distribution & metadata**:
  - Fastlane metadata tree `fastlane/metadata/android/en-US/`: `title.txt` (≤30 chars),
    `short_description.txt` (≤80), `full_description.txt` (≤4000, credits + CASIO disclaimer),
    changelogs for versionCodes 3–9 and four 1080 px phone screenshots (`images/phoneScreenshots/01..04.png`,
    generated from the site screenshots via `sharp` in `scripts/site-assets.mjs`).
  - `scripts/bump-version.mjs <x.y.z>` (`--dry-run`, `--root`) updates `package.json`,
    `package-lock.json`, `android/app/build.gradle` (`versionCode + 1`, `versionName`) and the
    `mobile/native.js` fallback version, adds the next Fastlane changelog stub and prints the release
    checklist. Also includes internal integration helpers for alternate project roots.
  - README **Install with Obtainium** and **Release metadata for catalogues** sections (no F-Droid
    inclusion claim) and a new **Obtainium** pill/note on the landing site pointing to
    `https://github.com/Atik203/OpenCalc-Android`.
- Update-related surfaces (verified badge, What's new markdown, footer) are theme-aware across
  Midnight, OLED Black and Light.

### Changed

- The in-app updater prefers the stable release asset name, blocks install when the digest is
  missing, shows "Update verification failed" on checksum errors and keeps the old release URL
  allowlist/redirect restrictions unchanged.
- Update card layout: full-width primary **Install update** button above wrapping **What's new**,
  **Remind me later** and **Skip this version** secondary buttons; `Settings → Updates` no longer
  uses the old 10-minute check throttle.
- **Roadmap cycle complete**: v1.2.0 → v1.8.0 all shipped (versionCodes 3 → 9).
- Version bumped to **1.8.0** (versionCode 9).

### Fixed

- Unverified or tampered APKs are never installed; checksum mismatch cleans up both the temporary
  download and any cached update APK.
- Background auto-checks no longer surface offline/network errors or toast spam; only manual checks
  report failures.
- Release notes cannot inject raw HTML or scripts (DOM-only markdown renderer, `javascript:` links
  rendered as plain text, only http/https links become anchors).

## [1.7.0] - 2026-12-16

### Added

- **Monochrome (Material You) launcher icon**: new `ic_launcher_monochrome.xml` vector (calculator
  body + LCD + key dots cut out, derived from the app logo) referenced from both adaptive-icon XMLs
  so Android 13+ themed home screens tint OpenCalc automatically.
- **Home-screen calculator widget** (`OpenCalcWidgetProvider`):
  - 4×2 widget (resizable down to 3×2, min 250×110 dp, target cell 4×2) with an app-styled surface,
    right-aligned expression + result display and a 5×4 keypad:
    `AC ⌫ % ÷`, `7 8 9 ×`, `4 5 6 −`, `1 2 3 +`, `± 0 . =`.
  - Tap the display to open OpenCalc; key taps send explicit immutable broadcast PendingIntents
    (unique request codes per widget/key) without opening the app.
  - Pure-Java `WidgetCalc` engine (BigDecimal, 12 significant digits): chained `+ − × ÷`,
    calculator percent (`200 + 10 %` → 220, standalone `50 %` → 0.5), `±`, decimal, backspace, AC,
    repeated `=`, 12-digit input cap, divide-by-zero → `Error` with clean recovery, trailing-zero
    stripping and `E±nn` formatting.
  - Per-widget state persisted in `SharedPreferences("opencalc_widget")` after every key — survives
    rotation, app restart and process death; removed on widget deletion.
  - Follows the app chrome theme (`midnight`, `oled`, `light`) through drawables and colors, synced
    from JS via the new native `OpenCalcWidget` plugin (`setTheme` / `getTheme`) on boot,
    `saveSettings()` changes, `oc-theme-changed` events and `window.syncWidgetTheme`.
  - `appwidget-provider` XML with preview layout, description, `updatePeriodMillis=0`, resize mode
    horizontal|vertical; receiver registered in the manifest (`exported="false"` per current Android
    widget docs — system widget updates and explicit in-app broadcasts still deliver).
- `WidgetCalcTest` unit tests (43 tests) covering chained arithmetic, percent, sign, decimal,
  backspace, AC, divide by zero, repeated equals, formatting and 20+ chained operations.
- New native **`OpenCalcWidgetPlugin`**, `WidgetTheme`, `OpenCalcWidgetProvider`, `WidgetCalc` and
  widget resources (layout, info XML, 18 theme drawables, colors, strings).

### Changed

- `normalizeSettings` keeps `chromeTheme` normalized (midnight default) alongside the shared
  settings keys and widget sync hook.
- Version bumped to 1.7.0 (versionCode 8).

## [1.6.0] - 2026-12-16

### Added

- **Settings backup & restore** (`opencalc-backup-v1` JSON) under **Settings → Storage**:
  - **Back up settings** — **Save file** through Android's Storage Access Framework (suggested name
    `opencalc-backup-YYYYMMDD.json`) or **Copy** the backup JSON as text (clipboard + toast).
  - Backup includes `format`, `exportedAt`, `appVersion`, all persisted `settings` (including
    unknown/future keys and per-model prefs) and `workbench` (history, variables, user functions,
    modes, settings).
  - **Restore settings** → **Restore from file** validates strictly (format, plain objects, inner
    types, 2 MB cap) before touching state; invalid/oversized/wrong-format files are rejected with a
    clear message and no changes.
  - Valid backups show a confirmation card with exported date, app version, model, history count
    and data counts, with **Cancel**, **Replace** and **Merge**:
    - **Replace** swaps in the backup's settings and workbench.
    - **Merge** keeps current data and adds the backup's: backup settings/variables/functions win
      conflicts, `themes`/`modelPrefs` merge per key, history is combined current-first then backup,
      deduplicated and capped at 100.
  - After restore the sheet closes and the page reloads so every state re-initialises cleanly.
  - New native **`BackupPlugin`** (Java, registered in `MainActivity`): SAF `ACTION_CREATE_DOCUMENT`
    / `ACTION_OPEN_DOCUMENT`, `@ActivityCallback` wiring, overlap/process-death safe, 2 MB read cap.
- **Per-model memory** (**Remember settings per calculator**, default on):
  - New `modelPrefs` map persists each calculator's `angle`, `contrast`, `smallFont`, `format`,
    `digits`, `norm`, `output`, `polar`, `engineering`, `groupDigits` and `decimalComma`, validated
    against the app's allowed values.
  - Snapshots on every app save and when switching models (Settings, quick switcher or boot);
    applies the incoming model's stored subset via the app's `applySetting()` so the LCD/indicators
    update immediately. First use of a model seeds its defaults so settings never leak between
    models.
  - **Per-model preferences** row in Storage with two-tap **Reset** ("Tap again to clear"); app-data
    reset clears it too.
  - Unknown/future settings keys are now preserved across normalization, save and backup round-trips;
    restoring the remembered calculator at launch keeps loaded history, mode, ans, variables and
    user functions.
  - `window.OpenCalcPerModel` helper exposed (`capture`, `captureFor`, `apply`, `hasPrefs`,
    `switchModel`).

### Changed

- Restore confirmation card is fully theme-aware (Midnight, OLED Black, Light tokens).
- Version bumped to 1.6.0 (versionCode 7).

## [1.5.0] - 2026-12-16

### Added

- **Quick model switcher** — long-press the CASI⚙ gear (~500 ms, `heavy` haptic) to open a compact
  **Quick switch** mini-sheet without opening full Settings:
  - 2×2 model chips (name + subtitle) with the active model highlighted and `aria-pressed`.
  - Edition colour-dot row for the active model with labels, selected ring and `aria-pressed`.
  - Tapping a model switches the calculator immediately (`switchModel`), restores that model's
    last-used edition when still valid, records the resulting edition, highlights the active chip,
    and plays `confirm` haptic. Tapping an edition applies it immediately (`setTheme`) and persists.
  - Stays open for rapid A/B switching until **Done**, backdrop tap, Android back or **Esc**;
    footer hint "Tap ⚙ for all settings".
  - Accessible dialog semantics, focus moves to the active chip and returns to the gear on close,
    Tab/Shift+Tab trapped inside the mini-sheet; calculator shortcuts and `?` popup are blocked
    while it is open.
  - Fully theme-aware (Midnight, OLED Black, Light) through the v1.4 `--oc-*` tokens.
- **Quick model switch** toggle in **Settings → Feedback** (`quickSwitch`, default on).

### Changed

- Normal tap (and keyboard Enter/Space) on the gear still opens full Settings; the long-press
  gesture cancels on movement > 10 px, pointer cancel/leave, scroll or blur, and never opens while
  Settings, the result action bar or a calculator dialog is open. The release click that follows a
  long-press is suppressed so it cannot open Settings or dismiss the mini-sheet via the backdrop.
- Version bumped to 1.5.0 (versionCode 6).

## [1.4.0] - 2026-12-16

### Added

- **App themes** under **Settings → Display → Appearance**: three live preview swatches —
  - **Midnight** (default, the existing look),
  - **OLED Black** (pure `#000000` page/sheet, decorative orbs/blueprint hidden, neutral hairlines,
    no decorative gradients),
  - **Light** (soft `#eef1f7` daylight background with light blueprint, light sheet with dark text
    and adjusted switches/sliders/inputs/buttons/cards/history rows/toasts; all text/control pairs
    ≥ 4.5:1 contrast).
  Theme is applied to `html[data-oc-theme]` before first paint, persisted in settings, updates
  `<meta name="theme-color">`, and only changes app chrome — calculator hardware colours stay
  untouched across all 11 model × edition combinations.
- **Keep screen awake** toggle in Settings → Display (`FLAG_KEEP_SCREEN_ON` via the new native
  `ChromePlugin.setKeepAwake`, registered in `MainActivity`; applied at boot, on toggle and after
  reset).
- New native **`ChromePlugin`** (Java): `setKeepAwake({ enabled })`, null-activity safe and always
  resolves a JSON object.

### Changed

- Status/navigation bar icon style follows the active theme through Capacitor's built-in
  `SystemBars.setStyle` (`LIGHT` for the light theme, `DARK` for Midnight/OLED) and stays in sync
  with **Immersive full screen** hide/show.
- Settings sheet, history browser, search fields, update card, switches, sliders, buttons, toasts
  and chrome backdrop now consume semantic `--oc-*` theme tokens (Midnight values mirror the
  previous palette).
- **v1.3.0 surfaces** (result action bar, preview, buttons, backdrop) are theme-aware and follow
  the selected palette.
- Version bumped to 1.4.0 (versionCode 5).

## [1.3.0] - 2026-12-16

### Added

- **Share / Copy Result**:
  - **Long-press the LCD** (~450 ms, cancels on movement, pointer cancel/leave or when a dialog /
    settings sheet is open, powered off or on the solar key) plays the `heavy` haptic and slides up
    a compact **Result actions** bar with the current value preview and three actions:
    **Copy result**, **Copy expression**, **Share result**.
  - Result text is read from the exact on-screen LCD value (`#answer` aria-label / title /
    textContent), so natural fractions (`1/3`), complex numbers (`2+3i`, `i`), π / root forms,
    scientific notation and base-N output copy and share exactly as displayed. Share falls back to
    the current expression when no result exists yet; after `=` the expression is recovered from
    the history entry that produced the result.
  - Expressions are converted from the app's internal entry notation into readable plain text
    (`sqrt⟪9⟫` → `sqrt(9)`, `⟪1⟫/⟪2⟫` → `1/2`).
  - **Copy** shows the toast pill ("Copied “…”") with `confirm` haptic and dismisses the bar;
    **Share result** opens Android's system share sheet with plain text only. Outside tap, close
    button, Esc and Android back dismiss the bar; calculator keys/shortcuts are blocked while it is
    open (Tab stays inside the bar).
  - New native **`SharePlugin`** (`shareText` via `Intent.ACTION_SEND` + chooser, plain text only;
    `copyText` via `ClipboardManager`). Clipboard chain: `navigator.clipboard.writeText` →
    `execCommand("copy")` fallback → native clipboard.
  - **History Browser rows** now include a **Share** button and reuse the shared Copy/Share actions
    (copy feedback now goes through the same helper); context menu / callout is suppressed on the
    LCD bezel while still allowing calculator dialogs to work.
- Version bumped to 1.3.0 (versionCode 4).

## [1.2.0] - 2026-12-16

### Added

- **History Browser** (Settings → Storage → **Browse**):
  - full-height history screen inside the settings sheet, newest first — expression, formatted
    result, angle (`DEG` / `RAD` / `GRA`) and non-decimal base chips, count meta line.
  - tap an entry to replay it on the calculator exactly like the built-in ▲ history recall; entries
    from another calculator mode are marked *Other mode* and cannot be replayed.
  - search box filters expressions and results live (case-insensitive) with match counter, clear
    button and no-match state. The Android system keyboard appears **only** while this search field
    is focused (overlays without resizing thanks to `adjustNothing`, hidden again on blur/back/close).
  - per-row actions: **Ans** (restores the entry's value as current `Ans` and inserts `Ans`),
    **Copy result** (clipboard + toast pill + confirm haptic), **Delete entry**.
  - two-tap **Clear all**, empty state, header back button; hardware/gesture back walks
    History → Settings → closed.
  - Storage row now shows **Browse** + **Clear** and stays in sync with deletions.
- Version bumped to 1.2.0 (versionCode 3).

## [1.1.0] — 2026-12-16

### Added

- **In-app GitHub updater** (`AppUpdater` native plugin + Settings → Updates):
  - shows the installed version and build number read from Android's `PackageManager`
  - checks the latest GitHub Release of `Atik203/OpenCalc-Android` (auto-check on opening Settings,
    plus manual **Check**, works offline-safe with a clear offline message)
  - when a newer signed release exists: release notes excerpt, APK size, **Install update** button
  - downloads the APK over HTTPS (restricted to the project's GitHub release URLs, redirects limited
    to GitHub hosts) with live progress, then opens Android's package installer through the app's
    `FileProvider`; guides the user to enable *Install unknown apps* when needed
  - `REQUEST_INSTALL_PACKAGES` permission added (user confirms every install in the system dialog)
- **Landing website** — <https://opencalc-android.vercel.app> (`site/`): download button wired to
  the latest GitHub release, screenshot gallery, feature list, web-vs-native comparison, install
  guide, credits & CASIO disclaimer, and the original web calculator hosted at `/web/`.
- **Open-source repository files**: MIT `LICENSE`, `NOTICE.md`, `CONTRIBUTING.md`, `SECURITY.md`,
  `CODE_OF_CONDUCT.md`, this `CHANGELOG.md`, GitHub issue/PR templates and Android CI workflow.
- `package.json` metadata (license, repository, homepage, bugs).

### Changed

- Key-face font sizes restored to the authentic web-app values; only the **SHIFT / ALPHA legends,
  sub-legends and superscripts** are enlarged (~20–27 %).
- Larger keys and LCD glass per model (fx-991CW round keys 9.85 cqw, utility 10.4 cqw, number
  11.1 cqw; fx-991EX/ES PLUS science keys 7.05 cqw and number keys 9.95 cqw tall; fx-100MS 6.78/9.95
  cqw) and ~4 % larger LCD type; the small top/bottom gaps inside the chassis are filled.
- CASI⚙ gear enlarged and nudged down for optical baseline alignment.
- Immersive mode now keeps the calculator below the camera-cutout/notification zone instead of
  drawing to `y = 0`; safe-area sizing tightened to 2 px margins.
- Version bumped to **1.1.0** (versionCode 2).

### Fixed

- **fx-991CW label placement**: left-aligned SHIFT/ALPHA legends and their L-hooks are shifted to
  the left edge of the round keys (they were aligned to the wider grid column and looked
  left-shifted after enlarging fonts).
- **Soft keyboard** no longer pops up on launch or resizes the calculator:
  `windowSoftInputMode="stateAlwaysHidden|adjustNothing"` + IME hidden on create/resume/focus.
- WebView's hidden 8 px minimum font size is disabled (`setMinimumFontSize(1)`,
  `setMinimumLogicalFontSize(1)`, `setTextZoom(100)`), preventing clamped/overlapping text.
- Credits: added CASIO ClassWiz Emulator & calculator designs acknowledgement with trademark and
  non-affiliation notice; original web design credit to Azizul Haque Nafis
  (<https://nafis.is-a.dev/projects/opencalc/>).

## [1.0.0] — 2026-12-16

### Added

- First native Android release of OpenCalc 991-EX using Capacitor 9 (Android SDK 37 / Android 17,
  minSdk 26, Gradle 9.8.2 + AGP 9.4.1 + JDK 21).
- Custom `HapticEngine` plugin: amplitude-scaled pulses for `tick` / `click` / `heavy` with
  strength 1–5, Android `CONFIRM` / `REJECT` semantic feedback, keyboard haptics, sound-effects
  toggle.
- **CASI⚙ settings**: the final “O” of the CASIO wordmark is a solid cog inheriting each model &
  edition brand colour/size/shadow; opens the settings sheet.
- Settings sheet: calculator model & edition picker (4 models, 11 editions), haptics on/off &
  strength slider, keyboard haptics, sound on/off, remember calculator/edition, remember history,
  clear history, storage usage, two-tap reset, immersive full screen toggle, About.
- Full-screen safe-area layout (toolbar removed), landscape side layout, tablet scaling.
- Per-model typography: enlarged SHIFT/ALPHA legends, sub-legends and superscripts; larger keys &
  LCD glass; WebView minimum-font-size override; zero-collision audit across all 11 model × edition
  combinations.
- Modern back navigation (settings → overlays → menus → LCD dialogs → minimize), long-press context
  menu suppression, adaptive icon and dark splash screens from `assets/logo.svg`.
- GitHub repository, MIT licensed native shell, attribution to Azizul Haque Nafis and CASIO, signed
  release APK + debug APK attached to the GitHub Release.
