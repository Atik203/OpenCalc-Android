# Roadmap — OpenCalc for Android

This roadmap tracks the next **7 feature releases**, one feature per minor version, from **v1.2.0**
through **v1.8.0**. Each release is delivered through the in-app GitHub updater (introduced in
v1.1.0) and the landing page, with no Play Store involved.

> **Scope decision (from the earlier 8 suggestions):** suggestion #7 (*Localization — Bengali first —
> and haptic pattern presets*) is intentionally **not** part of this roadmap. Everything else is
> scheduled below. Localization / haptic presets remain in the backlog for a later cycle.

| Release | versionCode | Feature | Area | Est. effort |
| --- | --- | --- | --- | --- |
| **v1.2.0** ✅ | 3 | History Browser - search, tap to reuse, delete entries | Native JS + sheet UI | M |
| **v1.3.0** ✅ | 4 | Share / copy result — native share sheet + long-press LCD | Native plugin + JS | S |
| **v1.4.0** ✅ | 5 | App themes (OLED Black, Light) + Keep screen awake | CSS tokens + native flag | M |
| **v1.5.0** ✅ | 6 | Long-press CASI⚙ quick model switcher | Native JS + mini sheet | S |
| **v1.6.0** ✅ | 7 | Settings backup / restore + per-model memory | Native plugin + JS | M–L |
| **v1.7.0** ✅ | 8 | Monochrome themed icon + home-screen calculator widget | Android resources + Java | L |
| **v1.8.0** ✅ | 9 | Distribution & update polish (Fastlane/Obtainium metadata, SHA-256 verified updates, update badge, auto-check option) | Metadata + scripts + native | M |

**Release rules (every version):**

1. Bump `package.json` version, `android/app/build.gradle` `versionName` + `versionCode`, update
   `CHANGELOG.md`, tag `vX.Y.Z`, publish signed release + debug APKs on GitHub Releases.
2. Green **Android CI** workflow on `main` before tagging.
3. **11-model test gate** (CONTRIBUTING.md checklist): fx-991EX Black/Blue/Pink, fx-991CW
   Black/Pink, fx-991ES PLUS Black/Blue/Pink/Classic, fx-100MS Black/Classic — zero collisions,
   CASI⚙ present, settings/updater working, no overflow at 360×800, 320×568, 844×390, 768×1024.
4. The landing page needs no edit: it reads the latest GitHub release at runtime.
5. Never break the existing updater contract: asset names must stay `OpenCalc-<version>-release.apk`
   / `-debug.apk` under `releases/download/vX.Y.Z/`.

---

## v1.2.0 - History Browser — ✅ Shipped (versionCode 3)

> **Delivered:** history view inside the settings sheet (header back button), live search with
> scoped IME, angle/base chips, replay via the app's own ▲ path, Ans insert, copy + toast, per-row
> delete, two-tap clear all, empty/no-match states. Verified in Playwright and on-device (vivo X300
> Pro / OriginOS 7) including keyboard show/hide behaviour.

**Goal:** make the calculator's 100-entry history usable instead of only replayable with ▲/▼.

**Scope**
- New full-height mode inside the settings sheet (or a dedicated sheet opened from
  **Settings → Storage → Browse history**) listing `state.history` newest first.
- Each row: expression (`label` / `replay`), formatted result (`text`), small chips for angle
  (`DEG`/`RAD`/`GRA`) / base (`10`, `16`, …) when relevant.
- **Tap a row** → puts the entry back into the calculator exactly like the built-in ▲ history
  recall (use the app's own replay path so fractions/complex/stat entries behave identically),
  closes the sheet, haptic `click`. Long-press / trailing icon → actions: *Insert result (`Ans`) /
  Copy / Share*.
- **Search box** filtering by expression or result text (case-insensitive). The app blocks the
  system IME globally, so the search field needs a scoped IME bridge: a `showSoftKeyboard()` /
  `hideSoftKeyboard()` pair exposed from `MainActivity`/plugin that is only enabled while the
  history search input is focused (`inputmode="search"`, `adjustNothing` keeps the sheet from
  resizing; the sheet body scrolls above the IME). Closing the sheet or clearing focus hides the IME
  again and restores the no-keyboard guarantee.
- **Per-row delete** (swipe-left or trash button) and **Clear all** (existing two-tap confirm),
  both writing through `state.history` + `save()`.
- Empty state ("No calculations yet — results you calculate will appear here").
- Honors **Remember history** toggle: when off, history is still usable in-session but cleared on
  background/launch as today; the browser shows a note.

**Implementation notes**
- Files: `mobile/native.js` (history screen rendering/actions, IME bridge calls),
  `mobile/native.css` (list, search field, row chips, swipe/delete affordance),
  `android/.../MainActivity.java` + small method on an existing plugin for IME show/hide.
- Read `state.history` from the app globals; no changes to `OpenCalc 991-EX.html`.
- Entry points: Storage section button **Browse history (N)**; keep *Clear history* too.

**Acceptance checklist**
- 100 mixed entries (exact fractions, π decimals, complex, base-N) render and replay identically to
  ▲ on every model; search narrows instantly; deleting one entry and clearing all persist across
  restarts; keyboard opens only for search and is always gone after closing the sheet.

---

## v1.3.0 — Share / Copy Result — ✅ Shipped (versionCode 4)

> **Delivered:** `SharePlugin` (plain-text `shareText` + `ClipboardManager.copyText`), long-press
> LCD action bar (Copy result / Copy expression / Share result) with exact on-screen result
> extraction for fractions, complex, roots, scientific and base-N answers, history-row Share button
> and shared copy feedback, native clipboard fallback chain, modal Esc/back handling.

**Goal:** get a result out of the calculator quickly.

**Scope**
- New native `SharePlugin` (Java, registered in `MainActivity`): `shareText({ text, title })` using
  `Intent.ACTION_SEND` + `Intent.createChooser`; returns via `call.resolve()`; restricted to plain
  text. Clipboard uses `navigator.clipboard.writeText` on `https://localhost` with a native
  `ClipboardManager` fallback method in the same plugin.
- **Long-press (≈450 ms) on the LCD** (`.lcd`, excluding the dialog and the solar key):
  - haptic `heavy` open; a compact action bar slides above the bottom of the LCD/actions sheet:
    **Copy result**, **Copy expression**, **Share result** (uses `#answer` text, falling back to the
    expression if no result yet). Dismiss by tapping elsewhere / back / Esc.
  - disable text selection, callout and the browser context menu on the LCD while still allowing
    the existing dialogs to work.
- **Toast confirmation** (small in-app pill, `role="status"`) — "Copied “3.141592654”" with
  `confirm` haptic; native Toast is not needed.
- History Browser rows (v1.2.0) reuse the same Copy/Share actions.
- Also a small share affordance in Settings → About? Not required.

**Acceptance checklist**
- Copy & Share produce exactly the on-screen result/expression for normal, fraction, complex and
  base-N results; long-press does not fire during normal taps or while a dialog is open; Android
  back closes the action bar first; nothing changes on the 11-model matrix.

---

## v1.4.0 — App Themes (OLED Black, Light) + Keep Screen Awake — ✅ Shipped (versionCode 5)

> **Delivered:** `chromeTheme` (Midnight / OLED Black / Light) with preview swatches in
> Settings → Display → Appearance, `--oc-*` semantic tokens + OLED/light overrides, `SystemBars`
> style sync with Immersive, `ChromePlugin.setKeepAwake` (`FLAG_KEEP_SCREEN_ON`), theme-aware
> v1.3 result bar, verified 11/11 hardware colour invariance and contrast ≥ 4.5:1.

**Goal:** let the app chrome match preference and save AMOLED battery, without touching the
authentic calculator hardware colours.

**Scope**
- New setting `chromeTheme: "midnight" | "oled" | "light"` (default `midnight`, the current look)
  under **Settings → Display → Appearance** with three preview swatches.
- Implementation via CSS custom properties on `html[data-oc-theme]` in `mobile/native.css`:
  - `midnight` — current palette (#05070c background, blue orbs, dark glass sheet).
  - `oled` — page background pure `#000000`, orbs/blueprint hidden, settings sheet/backdrop pure
    black with neutral hairlines, splash/status-bar background `#000` (calculator body unchanged).
  - `light` — soft neutral daylight background (#eef1f7 gradient, light blueprint), light settings
    sheet with dark text & adjusted switch/slider colours; **SystemBars** style switched to `LIGHT`
    (dark icons) when the status bar is visible, and back to `DARK` in dark themes.
- Native pieces: `SystemBars.setStyle({ style: "LIGHT" | "DARK" })` on theme change/boot (and
  respecting the `oc-immersive` hidden status bar). `SplashScreen` background stays dark; only the
  running app changes. Web `theme-color` meta can be updated too (cosmetic in WebView).
- **Keep screen on** toggle (`keepAwake: boolean`, default `false`) in Settings → Display: native
  `FLAG_KEEP_SCREEN_ON` on the window (`addFlags`/`clearFlags`), applied at boot and on toggle,
  persisted in `opencalc-native-v1`.
- Theme applied at boot before first paint (set `html[data-oc-theme]` early in `native.js`) and
  persisted with the rest of settings.

**Acceptance checklist**
- All three themes: settings sheet, search fields, update card, history rows, toasts and gear have
  ≥ 4.5:1 contrast; light theme flips status-bar icon colour; OLED mode removes all decorative
  gradients; keep-awake verified with `adb shell dumpsys window` / screen timeout; calculator
  models & CASI⚙ colours unaffected across all 11 combinations; theme survives restart & backup.

---

## v1.5.0 — Long-press CASI⚙ Quick Model Switcher — ✅ Shipped (versionCode 6)

> **Delivered:** long-press CASI⚙ opens the theme-aware 2×2 model-chip + edition-swatch mini-sheet
> (Done/backdrop/Esc/back dismissal, focus + Tab trap, heavy/confirm haptics, click suppression),
> `quickSwitch` toggle in Feedback, persisted model/edition updates, verified alongside v1.3
> result bar and v1.4 themes.

**Goal:** switch calculator model/edition without opening the full Settings sheet.

**Scope**
- Long-press (≈500 ms) on the CASI⚙ gear button: haptic `heavy`, opens a compact **Quick switch**
  mini-sheet from the bottom (dismiss on outside tap / back / Esc):
  - 4 model chips (2 × 2) with the current one highlighted;
  - a compact row of edition swatches for the active model (colour dots with `aria-label`s);
  - tap model → `switchModel(id)` + restore that model's remembered edition (existing
    `themes[id]` map) and refresh the edition row in place; tap edition → `setTheme(id)`;
  - stays open until dismissed or **Done**; every change persists and updates the main screen
    instantly behind the translucent backdrop;
  - footer hint: "Tap ⚙ for all settings".
- Normal tap on CASI⚙ still opens full Settings. Long-press must not also fire click; cancel on
  pointercancel/leave/scroll; disable native context menu/loupe on the gear.
- Setting `quickSwitch: boolean` (default `true`) in Feedback or Calculator section
  ("Long-press gear for quick model switcher").
- Optional: while the mini-sheet is open, tapping a model also triggers the existing
  `switchModel` semantics (history resets, confirms via `confirm` haptic).

**Acceptance checklist**
- Works on every model/edition and with mouse/touch/keyboard (Enter/Space still opens Settings);
  no accidental triggers on normal tap or when the settings sheet is already open; back closes the
  mini-sheet first; state persists after kill/restart.

---

## v1.6.0 — Settings Backup / Restore + Per-model Memory — ✅ Shipped (versionCode 7)

> **Delivered:** `BackupPlugin` (SAF export/import, 2 MB cap, `@ActivityCallback`), `opencalc-backup-v1`
> export/copy/validate/confirm card with Replace & Merge + reload, per-model `modelPrefs` snapshot/apply
> via wrapped `save()`/`switchModel()` (Settings, quick switcher, boot), two-tap reset, unknown-key
> preservation, verified round-trip restore/merge and cross-reload persistence.

**Goal:** never lose a setup, and let each calculator remember its own scientific preferences.

**Scope**

### Backup & restore
- Backup format `opencalc-backup-v1` (JSON):
  ```json
  {
    "format": "opencalc-backup-v1",
    "exportedAt": "2026-12-16T00:00:00.000Z",
    "appVersion": "1.6.0",
    "settings": { /* opencalc-native-v1 incl. chromeTheme, keepAwake, modelPrefs, ... */ },
    "workbench": { /* opencalc-workbench-v1 (vars, userFuncs, history, settings) */ }
  }
  ```
- New native `BackupPlugin` (Java): `exportJson({ filename, content })` opens Android's
  `ACTION_CREATE_DOCUMENT` (SAF, MIME `application/json`, suggested name
  `opencalc-backup-YYYYMMDD.json`) and writes the content the user picked; `importJson()` opens
  `ACTION_OPEN_DOCUMENT` and returns the file text (size cap ~2 MB) — both using
  `startActivityForResult` + `@ActivityCallback`/manual `onActivityResult` wiring in the plugin.
  Includes a clipboard fallback ("Copy backup as text") so backups work even if SAF is unavailable.
- **Settings → Storage**: *Back up settings* (share/save), *Restore from file* → validation +
  confirmation card (shows exportedAt/version/model), choose **Replace** or **Merge**. Invalid /
  wrong-format files are rejected with a clear message and no changes. After restore: hide keyboard,
  close sheet, reload the page (`location.reload()`) so all state re-initialises cleanly.

### Per-model memory
- New `modelPrefs: { [modelId]: { angle, contrast, smallFont, format, digits, output, ... } }` in
  settings (toggle **Remember settings per calculator**, default on).
- Capture via wrapping the app's global `save()` (same technique as `syncHardwareChrome`) and on
  model switch: snapshot `state.settings.angle`, `contrast`, `smallFont`, `format`, `digits`,
  `norm`, `output`, `polar`, `engineering`, `groupDigits`, `decimalComma` for the active model.
- When switching model (Settings, quick switcher, or boot restore) re-apply the stored subset with
  validation; first run of a model stores its defaults. Angle unit is the priority — e.g. fx-991CW
  stays in RAD for calculus while fx-991EX stays DEG for class.
- Reset paths: existing *Reset app data* clears everything; add "Reset per-model preferences".

**Acceptance checklist**
- Round-trip backup → wipe app data → restore reproduces model, edition, theme, haptics,
  history, variables, user functions and per-model settings; large/malformed files rejected safely;
  changing angle/contrast on one model doesn't leak to another; restore survives restart; model
  matrix stays collision-free.

---

## v1.7.0 — Themed Monochrome Icon + Home-screen Calculator Widget — ✅ Shipped (versionCode 8)

> **Delivered:** monochrome adaptive-icon layer (both launcher XMLs), `OpenCalcWidgetProvider` 4×2
> widget (resizable to 3×2) with 5×4 keypad, per-widget persisted state, pure-Java `WidgetCalc`
> engine (43 passing JUnit tests), theme palettes synced through `OpenCalcWidgetPlugin` / `setTheme`,
> JS `syncWidgetTheme` + `oc-theme-changed` hook, verified manifest/provider info with aapt2.

**Goal:** look native on Android 13+ themed home screens and be useful without opening the app.

**Scope**

### Monochrome icon
- Add `res/drawable/ic_launcher_monochrome.xml` (vector: calculator body + LCD + key dots derived
  from `assets/logo.svg`) and reference it with `<monochrome android:drawable="@drawable/ic_launcher_monochrome" />`
  in both `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml` so Material You themed
  icons tint it automatically. Validate with `aapt2 dump resources` and a launcher that supports
  themed icons (Pixel/OriginOS).

### Home-screen widget (`OpenCalcWidgetProvider`)
- 4×2 widget (resizable down to 3×2) with an app-styled dark surface:
  - display line (right-aligned, shows expression + result, `RemoteViews.setTextViewText`);
  - 5×4 keys: `AC ⌫ % ÷`, `7 8 9 ×`, `4 5 6 −`, `1 2 3 +`, `± 0 . =`;
  - tapping the display opens `MainActivity`.
- Native calculation engine in Java (`WidgetCalc` helper, `BigDecimal` + rational/decimal precision
  12 digits): chained + − × ÷, percent, sign, decimal, backspace, clear, divide-by-zero → "Error".
  State persisted in `SharedPreferences("opencalc_widget")`.
- `appwidget-provider` XML (`res/xml/opencalc_widget_info.xml`): min 250×110 dp, `updatePeriodMillis=0`,
  preview layout + description; manifest receiver `android.appwidget.action.APPWIDGET_UPDATE`,
  `android:exported="false"`? (must be `true`/receiver exported for launcher updates per docs —
  follow Android appwidget requirements), widget label string.
- Long-press on `=` does nothing; buttons use `PendingIntent.getBroadcast` with explicit
  component + unique request codes (immutable flags).
- Widget follows the chosen app chrome theme at a basic level (dark / OLED black / light) using
  `RemoteViews` layouts/setInt colour filters; refreshed on theme change via `AppWidgetManager`
  broadcast from the app when settings change.

**Acceptance checklist**
- Themed icon renders in Settings → Wallpaper & style on supported launchers; widget on
  OriginOS/Pixel launcher handles 20+ chained operations, divide by zero, rotation, app restart,
  process death (state from SharedPreferences), and does not open the app except via the display.
  CI R8 release build keeps the receiver & provider classes.

---

## v1.8.0 — Distribution & Update Polish — ✅ Shipped (versionCode 9)

> **Delivered:** SHA-256 verified downloads in `AppUpdaterPlugin` + JS digest gating and Verified
> download badge, auto-check toggle with 24 h cache, Last checked / channel info, gold update dot on
> the gear and Updates heading, safe markdown What's new view, Skip/Unskip + Remind me later,
> Fastlane metadata tree (title/short/full descriptions, changelogs 3–9, 1080 px screenshots),
> `scripts/bump-version.mjs` (used to ship this release), Obtainium docs + site pill. **All 7 roadmap
> releases v1.2.0–v1.8.0 are now shipped.**

**Goal:** make installation and future updates effortless across GitHub, Obtainium and F-Droid-style
catalogs.

**Scope**
- **Fastlane metadata** (`fastlane/metadata/android/en-US/`): `title.txt`, `short_description.txt`,
  `full_description.txt`, `changelogs/<versionCode>.txt`, `images/phoneScreenshots/01..04.png`
  (generated from `site/assets/shot-*.webp` via `scripts/site-assets.mjs`), plus a
  `scripts/bump-version.mjs <x.y.z>` helper that updates `package.json`, `build.gradle`
  `versionName`/`versionCode`, adds a changelog stub and prints the next release checklist.
- **Obtainium / F-Droid-friendly docs**: README + site section "Install with Obtainium" (add
  `https://github.com/Atik203/OpenCalc-Android`), stable APK asset naming, optional
  `Fastlane`-compatible changelog per versionCode; document F-Droid metadata completeness without
  claiming inclusion.
- **Verified updates**: `AppUpdaterPlugin` checks the release asset's `digest`
  (`sha256:…` from the GitHub API) against the downloaded file before launching the installer and
  rejects mismatches; show a small "Verified download" state. Never allows non-HTTPS/non-GitHub URLs
  (already enforced).
- **Update experience**:
  - optional **Check for updates automatically** toggle (default **on**, once per 24 h, cached
    `lastUpdateCheck` in settings, offline-safe silent error);
  - subtle **update dot** on the CASI⚙ wordmark (a tiny gold dot in the corner of the gear only when
    a newer version was detected; never changes the letterform or brand colour; hidden in
    screenshots? no) + badge in Settings section title;
  - **What's new** view (full release notes rendered from markdown-ish text) and **Skip this
    version** ("ignore version X") stored in settings; **Remind me later** clears the dot until next
    launch;
  - in Settings → Updates show last checked time + current channel (GitHub latest).
- **Site**: add an "Obtainium" pill/link and update screenshots/changelog automatically via the
  existing API-driven version label.

**Acceptance checklist**
- `bump-version.mjs` updates all version fields consistently; fastlane tree passes
  `fastlane supply`/F-Droid metadata conventions; updater rejects a tampered digest in mock tests
  and still installs a valid one; update dot appears only when `latest > current`, skip hides it
  for that version, auto-check respects the toggle and 24 h cache; all 11-model checks still pass.

---

## Post-roadmap polish — Website tour & updated web edition (shipped 2026-12-16)

- **Landing page feature tour**: eight real-screenshot cards (`site/assets/feature-*.webp`) for
  v1.2.0–v1.8.0 features, refreshed hero/feature grid/meta, updated "web app" copy. Widget card uses
  an illustrative home-screen mock built from the real widget palette and monochrome icon vector.
- **Hosted web calculator now uses our updated shell**: `site/web/index.html` is built by
  `npm run build:web` from the unmodified source plus `mobile/native.css` + `mobile/native.js`
  (inlined). Web-mode fallbacks cover share/clipboard, Blob download + file input restore, Screen
  Wake Lock, Vibration API and GitHub release links; native-only plugins degrade gracefully. The
  Android build path is unchanged.
- Docs refreshed: README, CONTRIBUTING, SECURITY, NOTICE, CHANGELOG, Fastlane descriptions.

---

## Backlog (explicitly not in 1.2.0 – 1.8.0)

- **#7 Localization (Bengali first) + haptic pattern presets** — deferred; revisit after v1.8.0.
- iOS port (requires macOS + Xcode; Capacitor web layer is portable).
- Cloud sync / account features (conflicts with the offline-by-design goal).
- Landscape-specific extra scientific pad.

## Engineering notes that apply to every release

- **Settings schema**: add new keys to `normalizeSettings()` with safe defaults and keep
  `opencalc-native-v1` forward/backward compatible (unknown keys preserved where practical);
  backup format pinned as `opencalc-backup-v1`.
- **Native bridge**: JS calls raw Capacitor via `callNative` / `nativeCall`; every native method
  resolves a JSON object and never throws into the UI; new plugins are registered in
  `MainActivity.onCreate` and covered by `proguard-rules.pro` (`-keep class app.opencalc.calculator.**`).
- **IME rule**: the system keyboard stays hidden everywhere except the dedicated history search
  field (v1.2.0), which explicitly shows/hides it via the native bridge.
- **Versioning**: `versionCode` increments by 1 per release (v1.8.0 → 9); release notes include
  SHA-256 hashes; security.md signing fingerprint stays unchanged.
- **Testing**: Playwright layout/collision audit for the 11 model × edition matrix plus the
  on-device smoke test (vivo X300 Pro / OriginOS 7) before tagging.
