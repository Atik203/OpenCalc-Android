// Assembles the native app's web bundle in ./www without touching the original web app.
//   OpenCalc 991-EX.html  +  mobile/native.css  +  mobile/native.js  ->  www/
// The original single-file web app stays fully self-contained and unchanged.
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = resolve(root, "OpenCalc 991-EX.html");
const mobileDir = resolve(root, "mobile");
const outDir = resolve(root, "www");

mkdirSync(outDir, { recursive: true });

const css = readFileSync(resolve(mobileDir, "native.css"));
const js = readFileSync(resolve(mobileDir, "native.js"));
const shortHash = (buf) => createHash("sha1").update(buf).digest("hex").slice(0, 8);
const cssVersion = shortHash(css);
const jsVersion = shortHash(js);

const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const GLOBALS_INJECT =
  `<script>window.__OC_APP_VERSION__=${JSON.stringify(pkg.version)};window.__OC_UPDATE_REPO__="Atik203/OpenCalc-Android";</script>`;

let html = readFileSync(sourceFile, "utf8");

// Versioned URLs bust the WebView's cache when the app updates its native layer.
const HEAD_INJECT = `<link rel="stylesheet" href="native.css?v=${cssVersion}" />`;
const BODY_INJECT = `<script src="native.js?v=${jsVersion}"></script>`;

if (!html.includes("</head>") || !html.includes("</body>")) {
  throw new Error("Unexpected source HTML: </head> or </body> not found.");
}
if (html.includes("native.css") || html.includes("native.js")) {
  throw new Error("Source HTML already contains native hooks; aborting to avoid double injection.");
}

html = html.replace("</head>", `    ${HEAD_INJECT}\n  </head>`);
html = html.replace("</body>", `    ${GLOBALS_INJECT}\n    ${BODY_INJECT}\n  </body>`);

writeFileSync(resolve(outDir, "index.html"), html);
writeFileSync(resolve(outDir, "native.css"), css);
writeFileSync(resolve(outDir, "native.js"), js);

console.log(`Built www/index.html from OpenCalc 991-EX.html (native.css v${cssVersion}, native.js v${jsVersion})`);
