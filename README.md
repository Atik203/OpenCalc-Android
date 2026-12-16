# OpenCalc — native Android app

The **OpenCalc 991-EX** scientific calculator packaged as a true offline Android app with
[Capacitor 9](https://capacitorjs.com), plus a shell layer that makes it feel like a modern
system app. The original single-file web app (`OpenCalc 991-EX.html`) is left untouched — original
web design by [Azizul Haque Nafis](https://github.com/azizulhaquenafis) (see
[Credits](#credits--attribution)). The same shell also powers the hosted web edition at
<https://opencalc-android.vercel.app/web/index.html> (built into a standalone HTML file with
web-mode fallbacks for sharing, clipboard, backup files and Keep awake).

> **Website & downloads:** <https://opencalc-android.vercel.app> · **Latest APK:**
> [GitHub Releases](https://github.com/Atik203/OpenCalc-Android/releases/latest) ·
> **Changelog:** [CHANGELOG.md](CHANGELOG.md) · **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md) ·
> **Security:** [SECURITY.md](SECURITY.md) · **License:** [MIT](LICENSE) (see [NOTICE.md](NOTICE.md))

## Native feel

- **Settings inside the wordmark** — the final “O” of **CASIO** is a solid cog (**CASI⚙**). It
  inherits the brand colour, size and shadow of every model and colour edition (black/white,
  pastel blue/pink, silver classic, gold-accent CW, 100MS…), so it looks like part of the
  hardware, never draws attention, and never sits under a notch. Tapping it opens the settings
  sheet (Android back closes the sheet).
- **Native system haptics (v2.4.0 universal engine)** — the bundled `HapticEngine` plugin
  (`HapticEnginePlugin.java` + pure-Java `HapticPolicy.java`) picks an Android core haptic path from
  runtime capabilities instead of brand checks, so global and Chinese ROMs behave the same:
  - rich linear-motor devices with API 30+ primitives use `VibrationEffect.Composition` scaled by
    the strength setting (1–5); amplitude-capable motors use scaled one-shots; budget ERM motors get
    a full-strength longer one-shot pulse; `View.performHapticFeedback` semantic constants
    (`VIRTUAL_KEY`, `KEYBOARD_TAP`, `LONG_PRESS`, `CONFIRM`, `REJECT`) and predefined effects remain
    ordered fallbacks. Direct vibrations pass `USAGE_TOUCH` (API 33+) or sonification
    `AudioAttributes` (API 26–32), respecting system touch-feedback / DND / battery-saver policy.
  - regular keys → `click`, `ON`/`AC` → `heavy`, `SHIFT`/`ALPHA`/arrows/`MENU`/`OPTN` → `tick`
  - `=` success → `confirm`, error screens → `reject`
  - fires on finger-down (`pointerdown`), like a physical key
  - **keyboard haptics**: physical / Bluetooth keyboard presses also buzz (toggle in settings)
- **Settings sheet** (in-app, follows the dark UI):
  - **Calculator** — all four models (CASIO fx-991EX, fx-991CW, fx-991ES PLUS, fx-100MS) with every
    colour / edition of the selected model; the gear re-mounts synchronously and recolours itself.
  - **Feedback** — Haptic feedback on/off, Haptic strength (Light → Gentle → Standard → Strong →
    Max, with live preview while dragging), Keyboard haptics on/off, Sound effects on/off (mutes the
    error beep, also wrapped at the JS level), and **Quick model switch** (long-press CASI⚙).
  - **Quick switch (v1.5.0)** — long-press the CASI⚙ gear for a compact mini-sheet with 2×2 model
    chips and edition colour swatches; switches model/edition instantly and stays open until Done,
    backdrop tap, Esc or back. Normal tap still opens full Settings.
  - **Storage** — Remember calculator & edition (persisted across launches, including the edition
    last used per model), Remember history, Browse/Clear history, **Back up settings** (Save file
    via Android's document picker or Copy as text), **Restore settings** from file with strict
    validation and Replace / Merge confirmation, **Per-model preferences** with two-tap Reset,
    app-data size and two-tap Reset.
  - **Per-model memory (v1.6.0)** — **Remember settings per calculator** (default on): each model
    keeps its own angle, contrast, small font, format/digits, output, polar/engineering/group digits
    and decimal comma preferences, restored on model switch (Settings, quick switcher or boot).
  - **Display** - **Appearance** (Midnight, OLED Black, Light live preview swatches; only app
    chrome changes, calculator hardware colours stay authentic), **Performance mode (v2.4.0)**
    (Auto / Lite / Full: auto detects low-RAM, low-core, old-API/WebView or budget-SoC devices from
    capability signals and strips heavy blurs, shadows, LCD mesh and bounce animations on slower
    phones), Immersive full screen (hides the
    status bar; calculator fills the safe area without letting the notification/cutout zone cover
    it) and **Keep screen awake** (`FLAG_KEEP_SCREEN_ON` via `ChromePlugin`). System bar icon style
    follows the theme (`SystemBars` LIGHT/DARK).
  - **About**.
- **In-app GitHub updater** — Settings → **Updates** shows the installed version & build (read natively from PackageManager) and checks the latest [GitHub Release](https://github.com/Atik203/OpenCalc-Android/releases) when Settings opens (or on tapping *Check*; offline-safe). If a newer signed release exists it shows the release notes + size and an **Install update** button: the AppUpdater plugin downloads the APK over HTTPS (only URLs under https://github.com/Atik203/OpenCalc-Android/releases/download/, redirects restricted to GitHub hosts) with live progress, then opens Android's package installer via the app's FileProvider (with an *Install unknown apps* hint if the permission is missing). No Play Store needed.\n- **Verified updates & distribution polish (v1.8.0)** — the updater now verifies the GitHub Release
  asset's SHA-256 `digest` natively while downloading and only opens Android's installer after a
  match (missing digests block installs; the card shows a *Verified download* badge). Settings →
  Updates adds an automatic daily check toggle (24 h cache, offline-safe), *Last checked* time,
  *Channel: GitHub latest*, a gold update dot on the CASI⚙ gear and Updates heading, a safe
  markdown **What's new** view, **Skip this version / Unskip**, and **Remind me later**. Fastlane
  metadata (title, descriptions, changelogs, 1080 px screenshots) and `scripts/bump-version.mjs` are
  included; README and the website document **Obtainium**.
- **Package-conflict guidance (v2.2.0)** — the updater reads the installed build's `debuggable` flag
  and signing-certificate SHA-256 and compares the downloaded APK's signer before launching the
  installer. If the installed build is signed with a different key (e.g. a debug build vs the release
  APK), Android cannot update it in place; instead of a cryptic “package conflict” failure the
  Updates card explains the mismatch and guides you through: back up settings → **Save APK to
  Downloads** (downloads/verifies the release APK without installing and copies it via MediaStore or
  the document picker so it survives uninstall) → uninstall OpenCalc → install the saved APK from
  Files/Downloads → restore the backup. Release-signed builds keep the normal one-tap update.
- **Launcher app shortcuts (v2.2.0)** — long-press the OpenCalc launcher icon for **History**,
  **Quick switch** and **Check for updates**. Cold and warm starts are routed through
  `ShortcutsPlugin` to the same History view, quick switcher and manual update check.
- **App optimization (v2.2.0)** - deferred non-critical boot work, guarded storage/JSON access,
  isolated boot stages, timer/listener cleanup on pause/exit, defensive native plugins that never
  throw into JS, and R8 resource shrinking (~1.94 MB release APK).
- **Device-tier performance & motion optimization (v2.4.0)** - `Chrome.getDeviceProfile` reports
  low-RAM flag, memory, cores, API level, WebView version and soft SoC hints to the JS shell (no
  brand/region checks; global and Chinese ROMs with the same hardware classify identically).
  Auto selects Lite mode on budget/old phones, with manual Auto/Lite/Full override in Display.
  v2.4.1 **Lite Flat** replaces gradients, conic/radial backgrounds, multi-layer shadows and
  decorative orbs with solid flat fills across the calculator, keys, LCD and shell sheets, and
  raises the budget-SoC Auto threshold to 8 GB (Helio G99 / MT6789-class phones auto-select Lite).
  Lite also removes backdrop blurs, drop-shadow filters, LCD mesh overlay, extra key shadows and
  animations; all devices use Web Animations API key bounce (no forced `offsetWidth` reflow), a
  minified shell bundle (~108 KB vs 196 KB) and a shorter splash delay. Measured at 6x CPU throttle:
  simple key sync work dropped from ~41 ms to ~9–13 ms after warmup.
  If Android's system Touch feedback / Vibrate on tap is off (`haptic_feedback_enabled=0`), the
  framework discards USAGE_TOUCH haptics as `ignored_for_settings`; Settings → Feedback then shows
  a warning card with **Open sound settings** instead of silently appearing broken.
- **Ultra-Lite static chassis bitmap (v2.5.0)** — for Balanced/Lite modes the calculator hardware (case,
  key faces, legends, brand and solar panel) is painted as **one pre-rendered WebP texture** per
  model/theme (`site/public/web/lite/*.webp`, generated by `npm run lite:assets`), leaving only the
  live LCD, transparent hit buttons and invisible gear in the DOM. Legends/buttons remain in the DOM
  at `opacity: 0`/`color: transparent` so clicks, focus/latched outlines, `aria-label`/`title` and
  accessibility are preserved. Lite also disables all remaining animations/transitions and minifies
  the generated startup CSS/JS (~20–25% smaller HTML) without touching `OpenCalc 991-EX.html`; the
  PWA precaches all 11 chassis textures (`opencalc-web-v5`).
- **Lite / Balanced / High Auto tiers (v2.6.0)** — Settings → Display offers **Auto · Lite ·
  Balanced · High**. Auto uses RAM, cores, API level, WebView version, a safe cached EGL/GLES GPU
  renderer/vendor probe and soft SoC hints (no brand/region allowlists) to pick Lite on 4 GB / budget
  / old devices, High on modern flagship-class phones, and Balanced for midrange/older flagships.
  Balanced and Lite both render the hardware as a static chassis bitmap on its own composited
  `.device::before` layer while the live LCD is isolated in a separate layer; Balanced keeps normal
  shell transitions/springs with heavy backdrop blurs removed, Lite is fully flat with zero motion,
  and High keeps the glossy live DOM plus WAAPI keycap bounce. The last Auto tier is cached for an
  immediate correct first frame cold start, shell CSS is minified (~30% smaller), and legacy
  `full`/`mid` settings migrate automatically to `high`/`balanced`.
- **In-app attribution:** the About text lists the app features and credits are kept on the
  website, README/NOTICE and repository; the app UI no longer displays the web-design credit line.
- **History Browser (v1.2.0)** — **Settings → Storage → Browse** opens a searchable history screen:
  newest-first entries with expression, formatted result, angle/base chips; tap to replay exactly
  like the built-in ▲ recall, **Ans** to insert the result as current `Ans`, **Copy** (toast +
  confirm haptic), **Delete** per row, two-tap **Clear all**, empty & no-match states. Search shows
  the system keyboard only while its field is focused (overlays the sheet without resizing; hidden
  again on back/close).
- **Share / Copy Result (v1.3.0)** — long-press the LCD (~450 ms) for a compact action bar with
  **Copy result**, **Copy expression** and **Share result**. Copies/shares the exact on-screen LCD
  value (fractions, complex numbers, roots, scientific notation, base-N) with readable plain-text
  expressions; Share result falls back to the current expression before `=`. Native `SharePlugin`
  opens Android's share sheet (plain text only) and provides a `ClipboardManager` fallback after
  `navigator.clipboard` / `execCommand`. Copy shows a toast pill + confirm haptic; history rows now
  include a **Share** button and reuse the same Copy/Share actions. Dismiss by tapping outside,
  Esc or Android back (calculator shortcuts are blocked while the bar is open).
- **Home-screen widget & themed icon (v1.7.0)** — 4×2 resizable calculator widget (down to
  3×2) with expression/result display and a 20-key keypad (`AC ⌫ % ÷`, digits, operators, `± . =`);
  chained arithmetic, percent, sign, repeated equals, divide-by-zero recovery; state persists per
  widget across rotation/restart/process death; tap the display to open OpenCalc. The widget follows
  the Midnight / OLED Black / Light chrome theme. Android 13+ themed (monochrome) launcher icon is
  supported.
- **Hardware / gesture back** — closes the settings sheet, shortcuts popup, reference card,
  dropdowns and LCD dialogs first; on the home screen it minimizes the app (`@capacitor/app`).
- **Full-screen safe-area layout** — toolbar removed; the calculator occupies the whole safe area
  at its 188:398 hardware aspect ratio (≈352×746 CSS px on a 1260×2800 vivo X300 Pro in immersive
  mode), respecting status-bar / camera-cutout / gesture-bar insets on every device and in
  landscape (side layout, calculator uses the full height).
- **Typography / “DPI” clarity**
  - WebView renders at the phone's native density (DPR 3.5 on the X300 Pro, 1260×2800 px).
  - `mobile/styles/` raises the small legends, SHIFT/ALPHA labels, sub-legends and
    superscripts (~20–27 %) in container-query units (`cqw`), so every key label stays
    proportional and crisp on phones, tablets and landscape.
  - `MainActivity` lowers WebView's hidden 8 px minimum font size (`setMinimumFontSize(1)`,
    `setMinimumLogicalFontSize(1)`, `setTextZoom(100)`), so small text is never clamped or
    overlapping on compact windows; audited for zero text collisions on all 11 model × edition
    combinations.
- **Per-model hardware sizing** — each calculator was tuned individually in `cqw`:
  - **fx-991CW** (smallest keys in the web app): round keys 9.1 → 9.85 cqw, utility keys
    9.8 → 10.4 cqw, number keys 10.7 → 11.1 cqw, bigger D-pad; key-face fonts stay at the
    authentic size while the SHIFT/ALPHA legends are enlarged;
    its left-aligned legends and L-hooks are shifted onto the left edge of the round keys
    instead of the grid column (so they no longer look left-shifted).
  - **fx-991EX / fx-991ES PLUS**: science keys 6.75 → 7.05 cqw tall, number keys 9.55 → 9.95 cqw
    tall, larger round utility keys (key-face type unchanged; legends enlarged).
  - **fx-100MS (both editions)**: science keys 6.1 → 6.78 cqw, number keys 9.25 → 9.95 cqw,
    larger classic nav pills.
  - **LCD glass** widened/enlarged on every model (e.g. fx-100MS ~ +9 % height) and LCD type
    raised ~4 % (`#expression` 6.05 cqw, `#answer` 6.1 cqw), filling the small gaps at the top
    and bottom of the chassis.
- **No system keyboard (except history search)** — every calculator key is on-screen. The activity
  uses `windowSoftInputMode="stateAlwaysHidden|adjustNothing"` and hides the IME on start/resume/
  focus, so the keyboard never pops up or resizes the layout on the calculator. The only exception is
  the dedicated History search field (`#oc-history-search`), where the IME may appear as an overlay
  while focused and is hidden again on blur/back/close.
- **App icon & splash** — generated from `assets/logo.svg` for all densities (light/dark splash,
  Android 12+ system splash, adaptive icon).
- **100 % offline, no Google services** — works on China ROMs (OriginOS, HyperOS, ColorOS…) with no
  Play Services.
- **Modular shell (v2.0.0)** — `mobile/src/` is split into typed modules (pure logic in `lib/`,
  bridge/store/theme/updater/backup in `shell/`, sheets and overlays in `ui/`) and `mobile/styles/`
  into ordered CSS sections. esbuild bundles them into the same classic `native.js` IIFE and
  byte-identical `native.css`; behavior and UI are unchanged. `npm run test:shell` runs 69 Vitest
  tests, and Android CI typechecks/tests the shell before building APKs.

> Only Android is set up. iOS sideloading needs a Mac + Xcode and a free Apple ID re-signs every
> 7 days, so it was left out per project scope. The web layer and JS bridge are portable — add
> `@capacitor/ios` + `npx cap add ios` on a Mac if you ever want it.

## Project layout

```
OpenCalc 991-EX.html        original single-file web app (untouched source of truth)
mobile/src/                 shared shell TypeScript source (lib/, shell/, ui/ modules + tests/)
mobile/styles/              split shell stylesheets (01-base.css ... 13-motion.css, concatenated in order)
mobile/dist/                generated native.js (esbuild IIFE) + native.css (git-ignored)
mobile/tests/               Vitest unit tests for settings, updater, backup, formatting, shortcuts, error guards & signing
e2e/                        Playwright E2E specs (web shell, native mock, 11-model matrix, launcher shortcuts/updater, PWA, site) + static server
scripts/build-shell.mjs     bundles mobile/src -> mobile/dist/native.js & concatenates mobile/styles -> native.css
scripts/build-web.mjs       builds www/ (hashed assets) and standalone site/public/web/index.html from mobile/dist
scripts/site-assets.mjs     generates website screenshots/icons (site/public/assets), feature WebPs & Fastlane phone screenshots (sharp)
scripts/bump-version.mjs    updates package/gradle/fallback versions, adds next Fastlane changelog stub, prints checklist
assets/logo.svg             app icon + splash source
capacitor.config.json       Capacitor config (app id, SystemBars, SplashScreen)
android/                    native Android project (Gradle 9.8.2, AGP 9.4.1, SDK 37 / Android 17)
  app/src/main/java/app/opencalc/calculator/
    MainActivity.java       WebView font-size / IME / edge-to-edge setup + plugin registration
    HapticEnginePlugin.java native haptic engine (strength-scaled waveforms + CONFIRM/REJECT)
    AppUpdaterPlugin.java   verified in-app updater (SHA-256 digest check + installer)
    SharePlugin.java        share sheet / clipboard fallback (v1.3)
    ChromePlugin.java       keep screen awake + chrome helpers (v1.4)
    BackupPlugin.java       SAF JSON backup / restore (v1.6)
    OpenCalcWidget*.java    home-screen widget provider/plugin/engine/theme (v1.7)
    ShortcutsPlugin.java    launcher shortcut bridge + ShortcutAction parsing (v2.2)
    UpdateSecurity.java     signing-certificate comparison + update helper logic (v2.2)
  app/src/main/res/xml/shortcuts.xml  static launcher shortcuts: History, Quick switch, Check for updates (v2.2)
site/                       Next.js 16 + TypeScript + Tailwind CSS static-export landing page (src/app, src/components, src/content, src/lib)
  public/assets/            screenshots, 11-card feature tour WebPs, icons (generated by scripts/site-assets.mjs)
  public/web/index.html     generated hosted web calculator (inlined shell + PWA hooks, built by scripts/build-web.mjs)
  public/web/{manifest.webmanifest,sw.js,icons/}  installable offline web edition PWA (v2.3)
  public/web-entry-sw.js    companion service worker covering the bare /web scope (v2.3)
  vercel.json               /web/index.html rewrite to the exported web edition + service-worker/manifest headers
fastlane/                   Fastlane metadata tree (title, descriptions, changelogs 3-13, 1080 px screenshots)
www/                        generated web bundle for the app (git-ignored)
dist/                       ready-to-install APKs (git-ignored; attach to GitHub Releases)
```

The original web app file stays unmodified and self-contained. `npm run build:shell` bundles the
TypeScript shell into `mobile/dist/`; `npm run build:web` then writes the Capacitor bundle to `www/`
and the inlined, standalone updated web edition to `site/public/web/index.html`.

## Requirements

- Node.js 24+
- JDK 21 (`JAVA_HOME` must point to it when building)
- Android SDK with `platforms/android-37.0`, `build-tools/37.0.0`, `platform-tools`
  (Android Studio or command-line tools); set `ANDROID_HOME` or create `android/local.properties`
  with `sdk.dir=...`

## Build

```powershell
npm install
npm run typecheck:shell  # TypeScript check of mobile/src
npm run test:shell       # Vitest unit tests (settings, updater, backup, formatting, shortcuts, signing)
npx playwright install chromium
npm run test:e2e         # builds web + site, runs Playwright specs (web, native mock, 11-model matrix, site)
npm run build:web        # build:shell + OpenCalc 991-EX.html -> www/ and site/public/web/index.html
npx cap sync android     # copies www/ and plugins into the Android project

# debug APK (no signing setup needed)
cd android
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
.\gradlew.bat assembleDebug
# -> android/app/build/outputs/apk/debug/app-debug.apk

# signed release APK (uses android/keystore.properties, see below)
.\gradlew.bat assembleRelease
# -> android/app/build/outputs/apk/release/app-release.apk
```

Or `npm run apk:debug` / `npm run apk:release` from the project root. Ready builds are copied to
`dist/` (`OpenCalc-<version>-debug.apk`, `OpenCalc-<version>-release.apk`) and attached to the
matching GitHub Release.

### Release signing

`android/keystore.properties` (git-ignored) is read automatically by `android/app/build.gradle`:

```properties
storeFile=opencalc-release.jks
storePassword=…
keyAlias=opencalc
keyPassword=…
```

The matching `android/opencalc-release.jks` is also git-ignored — **keep a backup**. Updates must be
signed with the same key to install over an older build. If the file is absent, `assembleRelease`
still produces an unsigned APK; debug builds work without any keystore.

Working on the app shell: edit `mobile/src/**` (TypeScript modules) or `mobile/styles/**` (split
CSS in cascade order), then run `npm run sync` before building — it rebuilds `mobile/dist/` via
esbuild and bundles the web layer. `OpenCalc 991-EX.html` itself is never edited.

Website development: `cd site && npm install && npm run dev` (Next.js on port 3000); `npm run build`
in `site/` runs `next build` and exports to `site/out/`. The web edition `site/public/web/index.html`
is refreshed by the root `npm run build:web` (which runs `build:shell` first) and committed, so the
site build needs only the `site/` package — no Android tooling or root dependencies.

## Install on a phone (no Play Store)

1. Download/copy `OpenCalc-<version>-release.apk` to the phone (GitHub Releases asset, USB, etc.).
2. Open it in the file manager and allow **Install unknown apps** for that app when prompted
   (OriginOS: *Settings → Security & privacy → Install unknown apps*).
3. If OriginOS shows a security scan prompt, choose to install anyway — the app runs fully offline
   and has no Google dependencies.

Because release and debug builds use different signing keys, switching between them requires
uninstalling the previous build first (this clears the saved settings). OpenCalc 2.2.0+ detects this
in Settings → Updates and shows the guided **Package conflict** migration flow (back up settings,
save the verified APK to Downloads, uninstall, install the saved APK, restore the backup).

### Install with Obtainium

[Obtainium](https://obtainium.imranr.dev/) ([ImranR98/Obtainium](https://github.com/ImranR98/Obtainium))
installs and updates apps directly from GitHub Releases. To add OpenCalc, install Obtainium, tap
**Add App**, and paste the repository URL <https://github.com/Atik203/OpenCalc-Android>. Obtainium
tracks the latest release and picks the stable asset `OpenCalc-<version>-release.apk` (debug builds
are named `OpenCalc-<version>-debug.apk` and are ignored).

APK updates from the in-app updater are verified against the SHA-256 `digest` published by the
GitHub Releases API before Android's installer opens; a download whose checksum does not match is
rejected and deleted, and releases without a valid digest are never installed.

### Release metadata for catalogues

Release directories include Fastlane-compatible metadata under
`fastlane/metadata/android/en-US/` — `title.txt`, `short_description.txt`, `full_description.txt`,
per-`versionCode` notes in `changelogs/` and four 1080 px phone screenshots (`01.png`–`04.png`) —
so the project is ready for F-Droid-style catalogues. This is metadata completeness only and does
not claim F-Droid inclusion. `npm run site:assets` regenerates the Fastlane phone screenshots from
`site/public/assets/shot-*.webp`, and `node scripts/bump-version.mjs <x.y.z>` updates all version
fields consistently (including the fallback version in `mobile/src/shell/updates.ts`), adds the next
Fastlane changelog stub and prints the release checklist (`--dry-run` previews the changes without
writing).

## Tuning haptics

- Which key triggers which haptic: `TICK_KEYS`, `HEAVY_KEYS` and the `haptic("…")` calls in
  `mobile/src/shell/haptics.ts`; the user-facing strength slider is `Haptic strength` in the settings sheet.
- What each kind does on the phone: the capability-driven fallback chain in
  `HapticPolicy.java` executed by `HapticEnginePlugin.java` (JUnit-tested across API levels and
  amplitude/no-amplitude devices). `HapticEngine.getCapabilities()` reports the selected path, and
  tests use the strength slider's live preview to verify vibration on physical phones.


## Website

The public download page lives in `site/` and is deployed on Vercel: **https://opencalc-android.vercel.app**

- **Stack (v1.9.0):** self-contained Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 app under
  `site/`, statically exported with `output: "export"` to `site/out/`. Vercel keeps Root Directory
  `site` (Framework Preset **Next.js**). Site CI runs typecheck, lint, static export and asset checks.
- **Components & content:** sections live in `site/src/components/` (`Header`, `Hero`, `Screens`,
  `FeatureTour`, `Features`, `Improved`, `WebApp`, `Install`, `Credits`, `Footer`, `ReleaseLinks`),
  copy and lists are typed data in `site/src/content/`, release fetching/APK selection is in
  `site/src/lib/github.ts`, and icons/screenshots live in `site/public/assets/`.
- **Page content:** hero, 4-model screenshot gallery, **feature tour covering every release from
  v1.2 through v2.3** (11 cards / `feature-*.webp`: History, Share, Themes, Quick switch, Backup,
  Widget, Verified updates, What's new, Tips & motion, Launcher shortcuts, Installable web app),
  16 feature cards, web-vs-native comparison, install steps (including Obtainium), credits and
  CASIO disclaimer. Install metadata (`sitemap.xml`, `robots.txt`) is generated by Next metadata
  routes.
- Download buttons and the version label call the GitHub Releases API at runtime and always point to
  the newest `*-release.apk` (falling back to `/releases/latest`); the static initial markup is
  rendered by React and hydrated by `ReleaseProvider`.
- `site/public/web/index.html` is the **updated OpenCalc shell** (same CSS/JS as the app, inlined by
  `npm run build:web`): full-screen layout, CASI⚙ settings, history browser, share/copy,
  Midnight/OLED/Light themes, quick switch, per-model memory and JSON backup/restore work in the
  browser; web-mode fallbacks cover `navigator.share`/clipboard, Blob download + file input upload and
  Screen Wake Lock, while native-only features degrade gracefully. `site/vercel.json` rewrites
  `/web/index.html` to the exported `/web` page so the canonical URL keeps working on Vercel.
- **Installable offline web app (v2.3.0):** `site/public/web/manifest.webmanifest` + `sw.js` +
  generated 192/512/maskable/apple-touch icons make `/web/index.html` installable as a standalone
  window. The service worker precaches the web edition/manifest/icons, serves navigations
  network-first with a cached offline fallback, and a companion `site/public/web-entry-sw.js` handles
  offline navigation to bare `/web`. PWA hooks are injected by `build-web.mjs` into the hosted web
  edition only — the Android `www/` bundle has no manifest/service-worker tags. Vercel headers set
  `Service-Worker-Allowed: /web/` and no-cache for `sw.js`.
- Regenerate optimized screenshots/icons and Fastlane phone screenshots with `npm run site:assets`
  (source device screenshots are placed in `OC_SHOTS_DIR` or the default temp folder; `sharp` is a
  dev dependency). It writes to `site/public/assets/` and never overwrites the web edition.
- Redeploy: push to `main` (Vercel Git integration, Root Directory `site`, Framework Preset Next.js)
  or run `cd site && vercel deploy --prod --yes --scope atikurrahaman0304gmailcoms-projects`.
- Feature tour screenshots are generated at 360×800 @2x from the real app UI (Playwright) and resized
  to 520×1156 WebP; `feature-widget.webp`, `feature-shortcuts.webp` and `feature-pwa.webp` are
  illustrative mocks built from the app's real palette/icons (widget home screen, launcher shortcut
  menu, install prompt); `feature-tips.webp` is a real Tips & gestures capture.

## Repository docs

- [ROADMAP.md](ROADMAP.md) — shipped releases v1.2.0 → v2.3.0, release rules and backlog
- [CHANGELOG.md](CHANGELOG.md) — release history
- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, guidelines and the 11-model test checklist
- [SECURITY.md](SECURITY.md) — security model, updater hardening, how to verify a release APK
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Contributor Covenant 2.1
- [NOTICE.md](NOTICE.md) — attribution & third-party licenses
- [LICENSE](LICENSE) — MIT (native shell, plugins, scripts, website, docs)
## Credits & attribution

- **Original OpenCalc web design & single-file calculator implementation:**
  [Azizul Haque Nafis](https://github.com/azizulhaquenafis) — the `OpenCalc 991-EX.html` web app
  was taken from his work. All credit for the web calculator design, Casio-style rendering, math
  engine integration and UI concept belongs to him. This repository adds the native Android shell
  (Capacitor project, haptic engine, settings, native typography/layout tuning, build & release
  tooling) on top of it.
- **CASIO — product design & official emulator reference:**
  The [CASIO ClassWiz Emulator (ClassPad.net)](https://edu.casio.com/intl/software/emulators/classwiz-cpnet/)
  and the official CASIO fx-991EX / fx-991CW / fx-991ES PLUS / fx-100MS calculators were used as
  the visual and behavioural reference for this app. **CASIO**, **ClassWiz**, **Natural-V.P.A.M.**,
  **S-V.P.A.M.** and the calculator model names shown in the UI are trademarks or registered
  trademarks of CASIO Computer Co., Ltd. This is an unofficial, non-commercial personal project —
  **not affiliated with, sponsored, endorsed by or licensed by CASIO**. All product names, key
  layouts, trade dress and UI designs remain the property of their respective owners and appear here
  only for study, interoperability and personal offline use. If you are a rights holder and want
  something changed or removed, please open an issue.
- **Bundled third‑party libraries inside the web app** (see `#third-party-notices` in
  `OpenCalc 991-EX.html`): Math.js (Apache‑2.0), fraction.js (MIT), complex.js (MIT), decimal.js
  (MIT), QR Code generator (MIT) and the embedded CasioClassWiz-style pixel font.
- Android native shell: [Capacitor](https://capacitorjs.com) (MIT), AndroidX, Material-free
  AppCompat themes.
