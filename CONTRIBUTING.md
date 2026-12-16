# Contributing to OpenCalc for Android

Thanks for wanting to help! This is a personal, non-commercial project — issues, bug reports and
focused pull requests are welcome.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security issues,
follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Project layout

| Path | What it is |
| --- | --- |
| `OpenCalc 991-EX.html` | Original single-file web app by Azizul Haque Nafis (source of truth, kept unmodified) |
| `mobile/src/` | Shared shell TypeScript source: `lib/` (pure settings/updater/backup/format logic), `shell/` (bridge, store, theme, haptics, updates, backup I/O, model prefs, navigation), `ui/` (DOM, gear/chrome, settings sheet, history, result bar, What's new, quick sheet), `index.ts` boot |
| `mobile/styles/` | Split shell stylesheets (`01-base.css` … `09-updates.css`), concatenated in order to `native.css` (layout, CASI⚙ wordmark gear, typography & per-model sizing, themes, sheet chrome) |
| `mobile/tests/` | Vitest unit tests for settings sanitization, updater helpers, backup validation/merge and formatting |
| `scripts/build-shell.mjs` | esbuild bundles `mobile/src/index.ts` → `mobile/dist/native.js` (classic IIFE) and concatenates `mobile/styles/` → `mobile/dist/native.css` |
| `scripts/build-web.mjs` | Builds `www/` (hashed `native.css` / `native.js` hooks) and the standalone hosted `site/public/web/index.html` with inline shell assets + PWA hooks (manifest/SW only in the web edition) |
| `scripts/site-assets.mjs` | Generates optimized website screenshots/icons (`site/public/assets`), PWA icons (`site/public/web/icons`) and Fastlane phone screenshots (`sharp`); does not overwrite the web edition |
| `e2e/` | Playwright specs: web shell, native-mock shell, 11-model layout matrix, launcher shortcuts + signing-mismatch updater, PWA offline, site smoke; `playwright.config.ts` + dependency-free static server |
| `android/` | Native Android project (Gradle 9.8.2, AGP 9.4.1, SDK 37 / Android 17) |
| `android/app/src/main/java/app/opencalc/calculator/` | `MainActivity`, `HapticEnginePlugin`, `AppUpdaterPlugin`, `SharePlugin`, `ChromePlugin`, `BackupPlugin`, `OpenCalcWidget*` / `Widget*`, `ShortcutsPlugin` + `ShortcutAction`, `UpdateSecurity`; `res/xml/shortcuts.xml` static launcher shortcuts |
| `site/` | Next.js 16 + TypeScript + Tailwind CSS static-export landing page (`src/app`, `src/components`, `src/content`, `src/lib`, `public/assets/feature-*.webp`) and the hosted web calculator PWA (`public/web/index.html`, `manifest.webmanifest`, `sw.js`, `icons/`, root `web-entry-sw.js`); `vercel.json` rewrites `/web/index.html` and sets SW/manifest headers |
| `fastlane/` | Fastlane metadata tree (title, descriptions, changelogs for versionCodes 3–13, 1080 px phone screenshots) |
| `scripts/bump-version.mjs` | Updates version fields consistently (incl. `mobile/src/shell/updates.ts` fallback), adds the next Fastlane changelog stub and prints the release checklist |
| `assets/logo.svg` | App icon / splash source for `@capacitor/assets` |

## Development setup

Requirements: Node.js 24+, JDK 21, Android SDK with `platforms/android-37.0` and
`build-tools/37.0.0` (set `ANDROID_HOME` or `android/local.properties`).

```powershell
npm install
npm run typecheck:shell  # TypeScript check of mobile/src
npm run test:shell       # Vitest unit tests
npm run build:web        # build:shell + OpenCalc 991-EX.html -> www/ and site/public/web/index.html
npx cap sync android
cd android
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
.\gradlew.bat assembleDebug
```

Website only: `cd site && npm install && npm run dev` (or `npm run build` for the static export in
`site/out/`). Run the root `npm run build:web` after shell changes to refresh and commit
`site/public/web/index.html`.

Install on a connected device with `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

> Do not commit `android/keystore.properties`, `*.jks`, `android/local.properties`, `www/`, `dist/`,
> `mobile/dist/`, `site/out/`, `site/.next/` or `node_modules/` — they are git-ignored.

## Where should my change go?

- **Calculator behaviour, math engine, UI look of the web app** → belongs upstream in
  [azizulhaquenafis's OpenCalc](https://github.com/azizulhaquenafis); this repo keeps
  `OpenCalc 991-EX.html` unmodified so upstream fixes can be pulled in. Open an issue here anyway
  and we can discuss how to carry the patch.
- **Native Android features, haptics, settings, updater, layout/typography tuning, website** → this
  repository, in `mobile/`, `android/app/src/main/java/app/opencalc/calculator/`, `scripts/` or `site/`.

## Coding guidelines

- Keep the web app untouched; put overrides in `mobile/src/` (TypeScript modules) and
  `mobile/styles/` (split CSS). **Never edit `OpenCalc 991-EX.html`.**
- The calculator scales every element in container-query units (`cqw`). Add sizes in `cqw`, never
  fixed `px`, so phones, tablets and landscape stay proportional.
- Never hard-code credentials, signing material or private URLs.
- Native JS calls go through `callNative` / `nativeCall` (raw Capacitor bridge). esbuild only
  bundles `mobile/src/` at build time into a classic IIFE — no runtime framework or bundler in the
  WebView. Guard everything so the page stays a no-op in a normal browser, and keep the guarded
  calculator-global access (`typeof state !== "undefined"`, etc.) intact.
- Minimum touch target: ~40 dp. Haptic feedback should stay on `pointerdown`.
- Updater URLs must stay restricted to `https://github.com/Atik203/OpenCalc-Android/releases/download/`.
  Never bypass the SHA-256 digest check or the signing-certificate preflight; debug/differently
  signed builds must use the package-conflict migration flow (`saveApkToDownloads`), never the
  in-place installer path.
- Press animations are transform-only and must respect `prefers-reduced-motion`; shell text scaling
  (`html[data-oc-text="large"]`) must never touch calculator key faces or legends.
- Match the existing formatting: 2-space indent, double quotes in JS, 4-space indent in Java.

## Test checklist for UI / model changes

Before opening a PR that touches `mobile/src/` or `mobile/styles/`, please run
`npm run typecheck:shell && npm run test:shell && npm run test:e2e` and verify
**all 11 model × edition combinations** (fx-991EX Black/Blue/Pink, fx-991CW Black/Pink, fx-991ES PLUS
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
- PRs must pass the Android CI workflow (shell typecheck/tests + debug build + R8 release build), the
  Playwright E2E workflow when `mobile/`, `site/`, `scripts/`, `e2e/` or test config changes, and the
  Site CI workflow when `site/` changes (typecheck, lint, static export + asset checks).

## Release notes (maintainers)

GitHub Release notes contain: a Download table (release + debug APK, size), What's new, Under the
hood (optional), SHA-256 hashes and Verified. Keep them focused — do **not** add Roadmap or Credits
sections; attribution lives in README / NOTICE. See [ROADMAP.md](ROADMAP.md) for release rules.

## Attribution

Contributors are credited through the git history. The original web app design is
by [Azizul Haque Nafis](https://github.com/azizulhaquenafis); product design reference is CASIO's
official calculators and ClassWiz Emulator (see [NOTICE.md](NOTICE.md)).
