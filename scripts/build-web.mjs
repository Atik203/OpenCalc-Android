// Assembles the app's web layer in ./www without touching the original web app.
//   OpenCalc 991-EX.html  +  mobile/dist/native.css  +  mobile/dist/native.js  ->  www/
// (the shell bundle in mobile/dist is built by scripts/build-shell.mjs)
// It also builds the standalone hosted web edition at site/public/web/index.html
// (same sources, CSS + JS inlined) so the website demo runs our updated shell.
// The original single-file web app stays fully self-contained and unchanged.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = resolve(root, "OpenCalc 991-EX.html");
const mobileDir = resolve(root, "mobile");
const outDir = resolve(root, "www");
const siteWebDir = resolve(root, "site", "public", "web");

mkdirSync(outDir, { recursive: true });
mkdirSync(siteWebDir, { recursive: true });

const cssSourceRaw = readFileSync(resolve(mobileDir, "dist", "native.css"), "utf8");
// v2.6.0: minify the shell stylesheet for both Android (external native.css)
// and the hosted PWA (inlined) to cut parse/transfer cost on low-end WebViews.
const cssMin = await transform(cssSourceRaw, {
  loader: "css",
  minify: true,
  legalComments: "none",
  charset: "utf8",
});
const cssSource = cssMin.code.trim();
const js = readFileSync(resolve(mobileDir, "dist", "native.js"));
const shortHash = (buf) => createHash("sha1").update(buf).digest("hex").slice(0, 8);
if (!cssSource.includes("__OC_LITE_BASE__")) {
  throw new Error("native.css is missing the __OC_LITE_BASE__ placeholder for Lite chassis assets.");
}
// Android external CSS resolves "lite/..." relative to native.css; the hosted
// web edition inlines CSS and uses absolute "/web/lite/...".
const cssAndroid = cssSource.replace(/__OC_LITE_BASE__/g, "lite");
const cssVersion = shortHash(Buffer.from(cssAndroid));
const jsVersion = shortHash(js);

// Ultra-Lite static chassis bitmaps (generated into site/public/web/lite by
// `npm run lite:assets`, committed with the repo).
const liteSourceDir = resolve(siteWebDir, "lite");
if (!existsSync(liteSourceDir)) {
  throw new Error("Missing site/public/web/lite assets - run `npm run lite:assets` after build:web.");
}
const liteAssetNames = readdirSync(liteSourceDir).filter((name) => name.endsWith(".webp"));
if (liteAssetNames.length < 11) {
  throw new Error("Expected 11 Ultra-Lite chassis bitmaps in site/public/web/lite (run npm run lite:assets).");
}
const liteOutDir = resolve(outDir, "lite");
mkdirSync(liteOutDir, { recursive: true });
for (const name of liteAssetNames) {
  copyFileSync(resolve(liteSourceDir, name), resolve(liteOutDir, name));
}

const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const GLOBALS_INJECT =
  `<script>window.__OC_APP_VERSION__=${JSON.stringify(pkg.version)};window.__OC_UPDATE_REPO__="Atik203/OpenCalc-Android";</script>`;

const sourceHtmlRaw = readFileSync(sourceFile, "utf8");

// v2.5.0: minify the generated copy of the original inline CSS/JS without
// touching `OpenCalc 991-EX.html`. Only whitespace/syntax minification is used
// for scripts (no identifier renaming) so cross-script globals stay identical.
async function replaceAsync(input, regex, replacer) {
  const matches = [...input.matchAll(regex)];
  if (!matches.length) return input;
  let out = "";
  let last = 0;
  for (const match of matches) {
    out += input.slice(last, match.index);
    out += await replacer(match);
    last = match.index + match[0].length;
  }
  return out + input.slice(last);
}

async function minifyGeneratedHtml(source) {
  let out = await replaceAsync(source, /<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi, async (match) => {
    const attrs = match[1] || "";
    const css = match[2];
    if (!css.trim()) return match[0];
    try {
      const res = await transform(css, {
        loader: "css",
        minify: true,
        legalComments: "none",
        charset: "utf8",
      });
      return `<style${attrs}>${res.code.trim()}</style>`;
    } catch (err) {
      console.warn("Inline CSS minify skipped:", err && err.message ? err.message : err);
      return match[0];
    }
  });
  out = await replaceAsync(out, /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi, async (match) => {
    const attrs = match[1] || "";
    const code = match[2];
    if (!code.trim()) return match[0];
    // Keep non-JS script blocks (text/plain notices, JSON, templates) untouched.
    const typeMatch = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
    if (typeMatch && !/^(text\/javascript|application\/javascript|module)$/i.test(typeMatch[1])) {
      return match[0];
    }
    try {
      const res = await transform(code, {
        loader: "js",
        minifyWhitespace: true,
        minifySyntax: true,
        minifyIdentifiers: false,
        legalComments: "none",
        target: "es2020",
        charset: "utf8",
      });
      return `<script${attrs}>${res.code.trim()}</script>`;
    } catch (err) {
      console.warn("Inline JS minify skipped:", err && err.message ? err.message : err);
      return match[0];
    }
  });
  return out;
}

const sourceHtml = await minifyGeneratedHtml(sourceHtmlRaw);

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
writeFileSync(resolve(outDir, "native.css"), cssAndroid);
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

const inlineCss = cssSource.replace(/__OC_LITE_BASE__/g, "/web/lite").replace(/<\/style/gi, "<\\/style");
const inlineJs = js.toString("utf8").replace(/<\/script/gi, "<\\/script");
let webHtml = sourceHtml;
const pwaHead = PWA_HEAD_TAGS.filter(({ present }) => !present.test(webHtml))
  .map(({ tag }) => `    ${tag}\n`)
  .join("");
const swRegister = /\bnavigator\.serviceWorker\b/.test(sourceHtmlRaw)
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
