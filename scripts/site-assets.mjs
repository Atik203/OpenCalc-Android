// Generates optimized website assets (screenshots, icons), PWA icons for the
// hosted web calculator and Fastlane phone screenshots. The hosted web edition
// (site/public/web/index.html) is built from the updated app shell by
// scripts/build-web.mjs (`npm run build:web`).
import sharp from "sharp";
import { mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const siteAssets = resolve(root, "site", "public", "assets");
mkdirSync(siteAssets, { recursive: true });

const tmp = process.env.OC_SHOTS_DIR || "C:/Users/atiku/AppData/Local/Temp/opencode";
const jobs = [
  ["site-ex.png", "shot-ex.webp"],
  ["site-cw.png", "shot-cw.webp"],
  ["site-es.png", "shot-es.webp"],
  ["site-ms.png", "shot-ms.webp"],
];
for (const [src, out] of jobs) {
  const input = resolve(tmp, src);
  if (!existsSync(input)) {
    console.warn("Missing screenshot, skipping:", input);
    continue;
  }
  await sharp(input).resize({ width: 520 }).webp({ quality: 86 }).toFile(resolve(siteAssets, out));
}
await sharp(resolve(root, "assets/logo.svg")).resize(512, 512).png().toFile(resolve(siteAssets, "icon.png"));
await sharp(resolve(root, "assets/logo.svg")).resize(180, 180).png().toFile(resolve(siteAssets, "icon-180.png"));
await sharp(resolve(root, "assets/logo.svg")).resize(64, 64).png().toFile(resolve(siteAssets, "favicon.png"));

// Feature tour screenshots (v1.2 - v1.8): optional subject captures placed in
// OC_SHOTS_DIR (same temp folder as above) and optimised to 520x1156 WebP.
const featureJobs = [
  ["feat-history.png", "feature-history.webp"],
  ["feat-share.png", "feature-share.webp"],
  ["feat-themes.png", "feature-themes.webp"],
  ["feat-quick.png", "feature-quick.webp"],
  ["feat-backup.png", "feature-backup.webp"],
  ["feat-widget.png", "feature-widget.webp"],
  ["feat-updates.png", "feature-updates.webp"],
  ["feat-whatsnew.png", "feature-whatsnew.webp"],
  ["feat-tips-2.1.png", "feature-tips.webp"],
  ["feat-shortcuts-2.2.png", "feature-shortcuts.webp"],
  ["feat-pwa-2.3.png", "feature-pwa.webp"],
];
for (const [src, out] of featureJobs) {
  const input = resolve(tmp, src);
  if (!existsSync(input)) {
    console.warn("Missing feature screenshot, skipping:", input);
    continue;
  }
  await sharp(input).resize({ width: 520 }).webp({ quality: 86 }).toFile(resolve(siteAssets, out));
}

// Fastlane phone screenshots (1080 px wide PNG) generated from the committed
// website screenshots, so the metadata tree does not depend on OC_SHOTS_DIR.
const fastlaneShots = resolve(root, "fastlane", "metadata", "android", "en-US", "images", "phoneScreenshots");
mkdirSync(fastlaneShots, { recursive: true });
const fastlaneJobs = [
  ["shot-ex.webp", "01.png"],
  ["shot-cw.webp", "02.png"],
  ["shot-es.webp", "03.png"],
  ["shot-ms.webp", "04.png"],
];
for (const [src, out] of fastlaneJobs) {
  const input = resolve(siteAssets, src);
  if (!existsSync(input)) {
    console.warn("Missing website screenshot, skipping:", input);
    continue;
  }
  await sharp(input).resize({ width: 1080 }).png({ compressionLevel: 9 }).toFile(resolve(fastlaneShots, out));
}
// PWA icons for the hosted web calculator (served under /web/icons/).
const webIcons = resolve(root, "site", "public", "web", "icons");
mkdirSync(webIcons, { recursive: true });
const logoSvg = resolve(root, "assets", "logo.svg");
await sharp(logoSvg).resize(192, 192).png().toFile(resolve(webIcons, "icon-192.png"));
await sharp(logoSvg).resize(512, 512).png().toFile(resolve(webIcons, "icon-512.png"));
// Apple touch icons are opaque: centre the logo on the app's dark background.
await sharp(logoSvg)
  .resize(180, 180)
  .flatten({ background: "#0c1018" })
  .png()
  .toFile(resolve(webIcons, "apple-touch-icon.png"));
// Maskable icon: keep the calculator inside the 80% safe zone on the app background.
const maskableLogo = await sharp(logoSvg).resize(410, 410).png().toBuffer();
await sharp({
  create: { width: 512, height: 512, channels: 3, background: "#0c1018" },
})
  .composite([{ input: maskableLogo, gravity: "center" }])
  .flatten({ background: "#0c1018" })
  .removeAlpha()
  .png()
  .toFile(resolve(webIcons, "icon-maskable-512.png"));
console.log("site assets generated");
