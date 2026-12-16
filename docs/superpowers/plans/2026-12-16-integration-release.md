# Integration + Release Plan (Site 1.9.0 → App 2.0.0)

**Goal:** Merge both parallel branches without regressions, ship the 1.9.0 website, then release the 2.0.0 app with refreshed site/web edition and docs.

**Spec:** `docs/superpowers/specs/2026-12-16-v1.9.0-site-nextjs-v2.0.0-app-modules-design.md`

**Workstreams:** `docs/superpowers/plans/2026-12-16-v1.9.0-nextjs-site.md`, `docs/superpowers/plans/2026-12-16-v2.0.0-app-shell-modules.md`

## Global Constraints

- `OpenCalc 991-EX.html` untouched; app ID `app.opencalc.calculator`; signing key unchanged; Vercel Root Directory `site`; `/web/index.html` URL preserved.
- Docs/version/release changes happen only in this integration pass.
- No GitHub release/tag for 1.9.0 (site release only); v2.0.0 release carries both.

## Tasks

### Task 1: Merge site branch + ship 1.9.0 website

- [ ] Review `feat/v1.9.0-nextjs-site` diff against ownership rules; merge into `main` (`--no-ff`).
- [ ] Resolve `scripts/build-web.mjs` / `.gitignore` if needed; run `node scripts/build-web.mjs`; `cd site && npm ci && npm run typecheck && npm run lint && npm run build`.
- [ ] Playwright verification of `site/out` (desktop 1280×900, mobile 390×844): sections, nav links, mobile menu, 8 tour cards/images, 13 features, Obtainium pill, GitHub API success + fallback, `/web/index.html` shell, zero errors, no horizontal overflow; compare screenshots to pre-migration baseline.
- [ ] Commit merge + any fixes; push `main`; confirm Vercel production deployment live (landing v1.8.0 + `/web/index.html` updated shell) and site CI green.
- [ ] Update `CHANGELOG.md` with `[1.9.0]` website restructure entry (version stays 1.8.0); commit + push (ROADMAP already shortened on main — keep it brief, see release rules).

### Task 2: Merge app branch + integrate 2.0.0

- [ ] Review `feat/v2.0.0-app-shell-modules` diff; rebase on updated `main` if needed; merge (`--no-ff`).
- [ ] Resolve `scripts/build-web.mjs` (inputs `mobile/dist/*` + output `site/public/web/index.html`) and `.gitignore`.
- [ ] Run `npm ci`, `npm run typecheck:shell`, `npm run test:shell`, `npm run build:shell`, `npm run build:web`; verify CSS hash vs old `mobile/native.css`; regenerate `site/public/web/index.html`.
- [ ] Run full Playwright regression on `www/index.html` web mode + native-mock mode and on built site (landing + `/web/index.html`), covering features listed in spec.
- [ ] Update docs: `README.md` (project layout, build, shell sources, website Next.js stack), `CONTRIBUTING.md`, `NOTICE.md`, `SECURITY.md` if paths changed, `.github/pull_request_template.md`, `CHANGELOG.md` `[2.0.0]`; only touch `ROADMAP.md` rows (mark 1.9.0/2.0.0 shipped) and keep it short — do not expand it. Update site content if it hardcodes `v1.8.0` anywhere (static fallback copy/version labels stay API-driven).
- [ ] Run `node scripts/bump-version.mjs 2.0.0 10 --dry-run` then real bump; write `fastlane/metadata/android/en-US/changelogs/10.txt`; update Fastlane full description/README if needed.
- [ ] Commit docs/integration; push `main`; Android CI + Site CI green; Vercel live at 2.0.0 labels (API-driven latest release once published).

### Task 3: Release v2.0.0

- [ ] Build signed release + debug APKs locally with keystore env (`JAVA_HOME` JDK 21, `ANDROID_HOME`), compute SHA-256, record sizes; verify signature/cert unchanged.
- [ ] Update `CHANGELOG.md` release date; tag `v2.0.0` on final commit; push tag (CI workflow on tag? follow previous release flow: CI main green then tag).
- [ ] Create GitHub Release `v2.0.0` with notes (site Next.js 1.9.0 + modular TS shell 2.0.0, verified no behavior change, SHA-256 hashes) and attach both APKs. **Release notes must NOT include Roadmap or Credits sections** (user preference from 2026-12-16; Download table, What's new, Under the hood, SHA-256, Verified only). Verify `releases/latest` API returns v2.0.0.
- [ ] Post-release checks: live landing shows v2.0.0 + APK link/size; `/web/index.html` reports 2.0.0 and updated shell; working tree clean.
- [ ] Report results, file map, verification evidence, any caveats.
