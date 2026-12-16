// Assembles the app's web layer in ./www without touching the original web app.
//   OpenCalc 991-EX.html  +  mobile/dist/native.css  +  mobile/dist/native.js  ->  www/
// (the shell bundle in mobile/dist is built by scripts/build-shell.mjs)
// It also builds the standalone hosted web edition at site/public/web/index.html
// (same sources, CSS + JS inlined) so the website demo runs our updated shell.
// The original single-file web app stays fully self-contained and unchanged.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = resolve(root, "OpenCalc 991-EX.html");
const mobileDir = resolve(root, "mobile");
const outDir = resolve(root, "www");
const siteWebDir = resolve(root, "site", "public", "web");

mkdirSync(outDir, { recursive: true });
mkdirSync(siteWebDir, { recursive: true });

const css = readFileSync(resolve(mobileDir, "dist", "native.css"));
const js = readFileSync(resolve(mobileDir, "dist", "native.js"));
const shortHash = (buf) => createHash("sha1").update(buf).digest("hex").slice(0, 8);
const cssVersion = shortHash(css);
const jsVersion = shortHash(js);

const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const GLOBALS_INJECT =
  `<script>window.__OC_APP_VERSION__=${JSON.stringify(pkg.version)};window.__OC_UPDATE_REPO__="Atik203/OpenCalc-Android";</script>`;

const sourceHtml = readFileSync(sourceFile, "utf8");

// Versioned URLs bust the WebView's cache when the app updates its native layer.
const HEAD_INJECT = `<link rel="stylesheet" href="native.css?v=${cssVersion}" />`;
const BODY_INJECT = `<script src="native.js?v=${jsVersion}"></script>`;

if (!sourceHtml.includes("</head>") || !sourceHtml.includes("</body>")) {
  throw new Error("Unexpected source HTML: </head> or </body> not found.");
}
if (sourceHtml.includes("native.css") || sourceHtml.includes("native.js")) {
  throw new Error("Source HTML already contains native hooks; aborting to avoid double injection.");
}

// 1) Android Capacitor bundle (external, cache-busted assets).
let html = sourceHtml;
html = html.replace("</head>", `    ${HEAD_INJECT}\n  </head>`);
html = html.replace("</body>", `    ${GLOBALS_INJECT}\n    ${BODY_INJECT}\n  </body>`);
writeFileSync(resolve(outDir, "index.html"), html);
writeFileSync(resolve(outDir, "native.css"), css);
writeFileSync(resolve(outDir, "native.js"), js);

// 2) Hosted web edition: one self-contained HTML file with the same shell.
//    native.js detects the missing Capacitor bridge and runs in web mode.
//    PWA hooks (manifest, icons, service worker) are injected here only; the
//    Android/`www/` bundle above must stay free of web-host assumptions.
const PWA_HEAD_TAGS = [
  {
    present: /<link\b[^>]*\brel=["']manifest["']/i,
    tag: '<link rel="manifest" href="/web/manifest.webmanifest" />',
  },
  {
    present: /<meta\b[^>]*\bname=["']theme-color["']/i,
    tag: '<meta name="theme-color" content="#05070c" />',
  },
  {
    present: /<link\b[^>]*\brel=["']apple-touch-icon["']/i,
    tag: '<link rel="apple-touch-icon" href="/web/icons/apple-touch-icon.png" />',
  },
];
const SW_REGISTER_SNIPPET =
  '<script>if ("serviceWorker" in navigator) { window.addEventListener("load", function () { navigator.serviceWorker.register("/web/sw.js", { scope: "/web/" }).catch(function () {}); navigator.serviceWorker.register("/web-entry-sw.js", { scope: "/web" }).catch(function () {}); }); }</script>';

const inlineCss = css.toString("utf8").replace(/<\/style/gi, "<\\/style");
const inlineJs = js.toString("utf8").replace(/<\/script/gi, "<\\/script");
let webHtml = sourceHtml;
const pwaHead = PWA_HEAD_TAGS.filter(({ present }) => !present.test(webHtml))
  .map(({ tag }) => `    ${tag}\n`)
  .join("");
const swRegister = /\bnavigator\.serviceWorker\b/.test(sourceHtml)
  ? ""
  : `    ${SW_REGISTER_SNIPPET}\n`;
webHtml = webHtml.replace(
  "</head>",
  `${pwaHead}    <style>\n${inlineCss}\n    </style>\n  </head>`
);
webHtml = webHtml.replace(
  "</body>",
  `    ${GLOBALS_INJECT}\n    <script>\n${inlineJs}\n    </script>\n${swRegister}  </body>`
);
webHtml = webHtml.replace(
  '<link rel="canonical" href="https://opencalc-eta.vercel.app/" />',
  '<link rel="canonical" href="https://opencalc-android.vercel.app/web/index.html" />'
);
writeFileSync(resolve(siteWebDir, "index.html"), webHtml);

console.log(
  `Built www/index.html and site/public/web/index.html from OpenCalc 991-EX.html (native.css v${cssVersion}, native.js v${jsVersion})`
);
