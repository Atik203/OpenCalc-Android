// Builds the OpenCalc app shell from its TypeScript + split CSS sources:
//   mobile/src/index.ts  ->  mobile/dist/native.js  (classic IIFE bundle via esbuild)
//   mobile/styles/*.css  ->  mobile/dist/native.css (byte-identical ordered concatenation)
// The bundle is consumed by scripts/build-web.mjs and ships to www/ / Capacitor.
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mobileDir = resolve(root, "mobile");
const distDir = resolve(mobileDir, "dist");
const entryPoint = resolve(mobileDir, "src", "index.ts");
const outJs = resolve(distDir, "native.js");
const outCss = resolve(distDir, "native.css");

// Ordered stylesheet sections (concatenated verbatim; order is the cascade).
const CSS_PARTS = [
  "01-base.css",
  "02-settings-sheet.css",
  "03-per-model-keys.css",
  "04-history.css",
  "05-share-result.css",
  "06-themes.css",
  "07-quick-switch.css",
  "08-backup-model-prefs.css",
  "09-updates.css",
  "10-tips.css",
  "11-a11y.css",
  "12-text-size.css",
  "13-motion.css",
  "14-performance.css",
  "15-haptics.css",
];

// Header preserved from the original hand-written shell entry.
const BANNER = `/*!
 * OpenCalc native shell (Capacitor Android)
 *
 *  - Native haptics via bundled \`HapticEngine\` plugin (system-tuned pulses scaled by
 *    the user's strength setting 1-5, semantic CONFIRM/REJECT on results).
 *  - Keyboard haptics (physical / Bluetooth keyboards), toggles for haptics & sound.
 *  - In-app Settings sheet (gear button): calculator model + edition, haptics on/off,
 *    haptic strength, keyboard haptics, sound effects, immersive full screen,
 *    remember calculator, history policy, clear history, storage usage, reset data.
 *  - Android back gesture/button: closes sheet/overlays/menus/dialogs, then minimizes.
 *  - Touch polish (long-press menu suppressed on controls).
 *
 * The same shell also powers the hosted web edition (site/public/web/index.html).
 * When window.Capacitor is absent it runs in web mode: settings, themes,
 * history browser, quick switcher, per-model memory, share/copy and
 * backup/restore work with browser APIs (navigator.share / clipboard /
 * Blob download / file input / Wake Lock); native-only plugins (haptics
 * engine, system bars, widget, APK installer) degrade gracefully.
 */`;

mkdirSync(distDir, { recursive: true });

await build({
  entryPoints: [entryPoint],
  outfile: outJs,
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  // v2.4.0: minify the shell bundle (boot parse cost on low-end WebViews).
  minify: true,
  charset: "utf8",
  legalComments: "inline",
  banner: { js: BANNER },
  logLevel: "warning",
});

const css = Buffer.concat(
  CSS_PARTS.map(function (name) {
    return readFileSync(resolve(mobileDir, "styles", name));
  })
);
writeFileSync(outCss, css);

console.log(
  `Built mobile/dist/native.js (${readFileSync(outJs).length} bytes) and mobile/dist/native.css (${css.length} bytes)`
);
