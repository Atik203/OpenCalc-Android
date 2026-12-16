# NOTICE & Attribution

OpenCalc for Android is an unofficial, non-commercial personal project. It stands on the work of
others — full credit and thanks to everyone below.

## Original web app

**OpenCalc web design & single-file calculator implementation — Azizul Haque Nafis**

- Project page: <https://nafis.is-a.dev/projects/opencalc/>
- GitHub: <https://github.com/azizulhaquenafis>
- Source file: `OpenCalc 991-EX.html` (included unmodified)

All credit for the web calculator design, Casio-style rendering, math engine integration and web UI
concept belongs to him. The MIT license in this repository covers the native Android additions and
the shared shell (`mobile/src/`, `mobile/styles/`, bundled into `native.css` / `native.js`) made on
top of that file - and used by the hosted web edition - not the original web app itself.
`OpenCalc 991-EX.html` itself is kept unmodified.

## Product design & reference

The official [CASIO ClassWiz Emulator (ClassPad.net)](https://edu.casio.com/intl/software/emulators/classwiz-cpnet/)
and the CASIO fx-991EX, fx-991CW, fx-991ES PLUS and fx-100MS calculators were used as the visual and
behavioural reference for the calculator models.

**CASIO**, **ClassWiz**, **Natural-V.P.A.M.**, **S-V.P.A.M.** and the calculator model names are
trademarks or registered trademarks of CASIO Computer Co., Ltd. This project is **not affiliated with,
sponsored, endorsed by or licensed by CASIO**. Product names, key layouts, trade dress and UI designs
remain the property of their respective owners and are used here only for study, interoperability and
personal offline use.

## Bundled third-party libraries (inside the web app)

See the `#third-party-notices` block in `OpenCalc 991-EX.html` for full license texts.

| Component | License |
| --- | --- |
| Math.js | Apache-2.0 |
| fraction.js | MIT |
| complex.js | MIT |
| decimal.js | MIT |
| QR Code generator (qrcode-generator) | MIT |
| CasioClassWiz-style pixel font (embedded in the web app) | see source file |

## Native shell

| Component | License |
| --- | --- |
| Capacitor (core / CLI / Android / App / Splash Screen) | MIT |
| AndroidX (AppCompat, Core, Core-Splashscreen, FileProvider) | Apache-2.0 |
| Java / OpenJDK (build toolchain) | GPLv2 with Classpath Exception |
| esbuild, TypeScript, Vitest (build/test tooling, dev-only) | MIT / Apache-2.0 / MIT |

## Website

| Component | License |
| --- | --- |
| Next.js (static export) | MIT |
| React / React DOM | MIT |
| Tailwind CSS | MIT |
