// Generates optimized website assets (screenshots, icons) and copies the
// original single-file web calculator for the "use in browser" section.
import sharp from "sharp";
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const siteAssets = resolve(root, "site", "assets");
mkdirSync(siteAssets, { recursive: true });
mkdirSync(resolve(root, "site", "web"), { recursive: true });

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
copyFileSync(resolve(root, "OpenCalc 991-EX.html"), resolve(root, "site/web/index.html"));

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
console.log("site assets generated");
