# Changelog

All notable changes to OpenCalc for Android are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Planned - see [ROADMAP.md](ROADMAP.md)

- **v1.8.0** — Distribution & update polish (Fastlane/Obtainium metadata, SHA-256 verified updates, update badge, auto-check option)

> Localization / haptic pattern presets were intentionally left out of this cycle.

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
