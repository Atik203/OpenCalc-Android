// Generates static chassis bitmaps (v2.5.0; shared by Lite + Balanced in v2.6.0).
//
// In Balanced and Lite modes the calculator hardware (case, key faces, legends,
// brand and solar panel) is painted as ONE pre-rendered WebP texture on
// .device::before, while only the live LCD and transparent hit buttons stay in
// the DOM. This removes hundreds of DOM paint operations/layers from weak
// WebView GPUs.
//
// Requires `npm run build:web` first (loads www/index.html in Full mode).
// Output: site/public/web/lite/<model>-<theme>.webp (build-web copies these
// into www/lite for the Android bundle).
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wwwDir = resolve(root, "www");
const outDir = resolve(root, "site", "public", "web", "lite");
if (!existsSync(resolve(wwwDir, "index.html"))) {
  console.error("Missing www/index.html - run `npm run build:web` first.");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const MODELS = [
  { id: "fx-991ex", themes: ["black-white", "blue", "pink"] },
  { id: "fx-991cw", themes: ["black-white", "pink"] },
  { id: "fx-991es-plus", themes: ["black-white", "blue", "pink", "classic"] },
  { id: "fx-100ms", themes: ["black-white", "classic"] },
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
    const filePath = resolve(wwwDir, "." + (pathname === "/" ? "/index.html" : pathname));
    if (!filePath.startsWith(wwwDir + sep) || !existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream" });
    createReadStream(filePath).pipe(res);
  } catch (_) {
    res.writeHead(500);
    res.end("error");
  }
});

await new Promise((resolveReady) => server.listen(0, "127.0.0.1", resolveReady));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/index.html`;

const browser = await chromium.launch();
try {
  for (const model of MODELS) {
    for (const theme of model.themes) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
      });
      const page = await context.newPage();
      await page.addInitScript(
        ({ m, t }) => {
          try {
            const settings = {
              tipsSeen: true,
              autoUpdateCheck: false,
              rememberCalc: true,
              performanceMode: "high",
              chromeTheme: "midnight",
              model: m,
              themes: { [m]: t },
            };
            localStorage.setItem("opencalc-native-v1", JSON.stringify(settings));
          } catch (_) {}
        },
        { m: model.id, t: theme }
      );
      await page.goto(baseUrl, { waitUntil: "load" });
      await page.waitForTimeout(350);
      await page.evaluate(async () => {
        try {
          if (document.fonts && document.fonts.ready) await document.fonts.ready;
        } catch (_) {}
        // Hide live LCD contents (baked LCD is covered by the live LCD at runtime),
        // transparent page backdrop so rounded device corners keep alpha.
        const style = document.createElement("style");
        style.textContent = `
          html, body { background: transparent !important; }
          .studio-bg, .studio-orbs, .studio-vignette, .studio-blueprint { display: none !important; }
          .device-wrap { filter: none !important; }
          .lcd > * { visibility: hidden !important; }
          .device, .device * { animation: none !important; transition: none !important; }
        `;
        document.head.appendChild(style);
        // Windows/Linux headless font fallback lacks the U+FE3D/FE3E presentation
        // glyphs used by the fx-991CW pager; bake crisp double-chevron SVGs into
        // the screenshot instead so the static bitmap matches Android.
        document.querySelectorAll(".cw-pager button").forEach((btn) => {
          const key = btn.getAttribute("data-key") || "";
          const isDown = /down/i.test(key);
          btn.innerHTML = isDown
            ? '<svg viewBox="0 0 24 24" style="width:68%;height:42%;display:block" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8l7 6 7-6"/><path d="M5 15l7 6 7-6"/></svg>'
            : '<svg viewBox="0 0 24 24" style="width:68%;height:42%;display:block" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10l7-6 7 6"/><path d="M5 17l7-6 7 6"/></svg>';
          btn.style.display = "flex";
          btn.style.alignItems = "center";
          btn.style.justifyContent = "center";
        });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const device = page.locator(".device").first();
      const pngPath = resolve(outDir, `.tmp-${model.id}-${theme}.png`);
      await device.screenshot({ path: pngPath, omitBackground: true });
      const webpPath = resolve(outDir, `${model.id}-${theme}.webp`);
      await sharp(pngPath)
        .resize({ width: 900 })
        .webp({ quality: 82, alphaQuality: 90, effort: 6 })
        .toFile(webpPath);
      const { size } = statSync(webpPath);
      console.log(`${model.id}-${theme}.webp ${(size / 1024).toFixed(1)} KB`);
      unlinkSync(pngPath);
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
