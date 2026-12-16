# Contributing to OpenCalc for Android

Thanks for wanting to help! This is a personal, non-commercial project — issues, bug reports and
focused pull requests are welcome.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security issues,
follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Project layout

| Path | What it is |
| --- | --- |
| `OpenCalc 991-EX.html` | Original single-file web app by Azizul Haque Nafis (source of truth, kept unmodified) |
| `mobile/native.css` | Shared shell styles: layout, CASI⚙ wordmark gear, typography & per-model sizing, themes, settings/history/quick-sheet/result-bar chrome |
| `mobile/native.js` | Shared shell: raw Capacitor bridge + web-mode fallbacks (settings, history, share/copy, themes, quick switch, per-model memory, backup/restore, updater UI, back handling) |
| `scripts/build-web.mjs` | Builds `www/` (hashed `native.css` / `native.js` hooks) and the standalone hosted `site/web/index.html` with inline shell assets |
| `scripts/site-assets.mjs` | Generates optimized website screenshots/icons and Fastlane phone screenshots (`sharp`); does not overwrite `site/web` |
| `android/` | Native Android project (Gradle 9.8.2, AGP 9.4.1, SDK 37 / Android 17) |
| `android/app/src/main/java/app/opencalc/calculator/` | `MainActivity`, `HapticEnginePlugin`, `AppUpdaterPlugin`, `SharePlugin`, `ChromePlugin`, `BackupPlugin`, `OpenCalcWidget*` / `Widget*` |
| `site/` | Vercel landing page + feature tour (`site/index.html`, `site/assets/feature-*.webp`) and the updated hosted web calculator (`site/web/index.html`) |
| `fastlane/` | Fastlane metadata tree (title, descriptions, changelogs for versionCodes 3–9, 1080 px phone screenshots) |
| `scripts/bump-version.mjs` | Updates version fields consistently, adds the next Fastlane changelog stub and prints the release checklist |
| `assets/logo.svg` | App icon / splash source for `@capacitor/assets` |

## Development setup

Requirements: Node.js 24+, JDK 21, Android SDK with `platforms/android-37.0` and
`build-tools/37.0.0` (set `ANDROID_HOME` or `android/local.properties`).

```powershell
npm install
npm run build:web        # OpenCalc 991-EX.html + mobile/* -> www/ and standalone site/web/index.html
npx cap sync android
cd android
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
.\gradlew.bat assembleDebug
```

Install on a connected device with `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

> Do not commit `android/keystore.properties`, `*.jks`, `android/local.properties`, `www/`, `dist/`
> or `node_modules/` — they are git-ignored.

## Where should my change go?

- **Calculator behaviour, math engine, UI look of the web app** → belongs upstream in
  [azizulhaquenafis's OpenCalc](https://github.com/azizulhaquenafis); this repo keeps
  `OpenCalc 991-EX.html` unmodified so upstream fixes can be pulled in. Open an issue here anyway
  and we can discuss how to carry the patch.
- **Native Android features, haptics, settings, updater, layout/typography tuning, website** → this
  repository, in `mobile/`, `android/app/src/main/java/app/opencalc/calculator/`, `scripts/` or `site/`.

## Coding guidelines

- Keep the web app untouched; put overrides in `mobile/native.css` / `mobile/native.js`.
- The calculator scales every element in container-query units (`cqw`). Add sizes in `cqw`, never
  fixed `px`, so phones, tablets and landscape stay proportional.
- Never hard-code credentials, signing material or private URLs.
- Native JS calls go through `callNative` / `nativeCall` (raw Capacitor bridge) — there is no
  bundler. Guard everything so the page stays a no-op in a normal browser.
- Minimum touch target: ~40 dp. Haptic feedback should stay on `pointerdown`.
- Updater URLs must stay restricted to `https://github.com/Atik203/OpenCalc-Android/releases/download/`.
- Match the existing formatting: 2-space indent, double quotes in JS, 4-space indent in Java.

## Test checklist for UI / model changes

Before opening a PR that touches `mobile/native.css` or `native.js`, please verify **all 11 model ×
edition combinations** (fx-991EX Black/Blue/Pink, fx-991CW Black/Pink, fx-991ES PLUS
Black/Blue/Pink/Classic, fx-100MS Black/Classic):

1. No text-on-text or text-on-key collisions; legends centred on keys (CW labels aligned to the
   round-key left edge with their L-hook).
2. `CASI⚙` present in the brand wordmark with the correct colour/size.
3. Settings sheet opens from the gear, back closes it, and each toggle works.
4. Haptics fire on keys, `=` success/error and keyboard presses; strength slider previews.
5. Update check shows the installed version and reports "up to date" or a newer release.
6. No horizontal/vertical overflow at 360×800, 320×568, 844×390 (landscape) and 768×1024.

Screenshots or a short screen recording in the PR are very helpful.

## Commits & pull requests

- Use clear [Conventional Commit](https://www.conventionalcommits.org/) style subjects, e.g.
  `fix(ui): align fx-991CW legends with round keys` or `feat(updater): add in-app release installer`.
- One logical change per PR; describe what you tested and on which device/emulator.
- Update `CHANGELOG.md` under `Unreleased` for user-facing changes.
- Link the related issue (`Fixes #123`).
- PRs must pass the Android CI workflow (debug build + R8 release build).

## Release notes (maintainers)

GitHub Release notes contain: a Download table (release + debug APK, size), What's new, Under the
hood (optional), SHA-256 hashes and Verified. Keep them focused — do **not** add Roadmap or Credits
sections; attribution lives in README / NOTICE. See [ROADMAP.md](ROADMAP.md) for release rules.

## Attribution

Contributors are credited through the git history. The original web app design is
by [Azizul Haque Nafis](https://github.com/azizulhaquenafis); product design reference is CASIO's
official calculators and ClassWiz Emulator (see [NOTICE.md](NOTICE.md)).
