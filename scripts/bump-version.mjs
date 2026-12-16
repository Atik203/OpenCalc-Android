#!/usr/bin/env node
// Bumps OpenCalc's version consistently across release metadata and prints the
// next-release checklist.
//
// Usage:
//   node scripts/bump-version.mjs <x.y.z> [--dry-run] [--root <dir>]
//
// Files updated (existing formatting and CRLF/LF line endings are preserved):
//   package.json                    version
//   package-lock.json               root version + packages[""].version
//   android/app/build.gradle        versionCode (+1) and versionName
//   mobile/src/shell/updates.ts     appInfo fallback version string
//   fastlane/metadata/android/en-US/changelogs/<newVersionCode>.txt
//                                   (one-line stub, created only if absent)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error("bump-version: " + message);
  process.exit(1);
}

function usage() {
  console.log("Usage: node scripts/bump-version.mjs <x.y.z> [--dry-run] [--root <dir>]");
}

let bumpVersion = "";
let dryRun = false;
let root = scriptRoot;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--dry-run") {
    dryRun = true;
    continue;
  }
  if (arg === "--root") {
    const value = argv[++i];
    if (!value) fail("--root needs a directory");
    root = resolve(value);
    continue;
  }
  if (arg.startsWith("--root=")) {
    root = resolve(arg.slice("--root=".length));
    continue;
  }
  if (arg === "-h" || arg === "--help") {
    usage();
    process.exit(0);
  }
  if (arg.startsWith("-")) fail("Unknown option: " + arg);
  if (bumpVersion) fail("Unexpected extra argument: " + arg);
  bumpVersion = arg;
}

if (!bumpVersion) {
  usage();
  fail("Missing version");
}
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(bumpVersion)) {
  fail('Invalid version "' + bumpVersion + '" — expected x.y.z (for example 1.8.0)');
}

function readText(filePath, label) {
  if (!existsSync(filePath)) fail("Missing " + label + ": " + filePath);
  return readFileSync(filePath, "utf8");
}

function replaceOnce(src, re, replacer, label) {
  let count = 0;
  const out = src.replace(re, function () {
    count++;
    return replacer.apply(null, arguments);
  });
  if (count !== 1) fail("Expected exactly one match for " + label + " (found " + count + ")");
  return out;
}

const pkgPath = resolve(root, "package.json");
const lockPath = resolve(root, "package-lock.json");
const gradlePath = resolve(root, "android", "app", "build.gradle");
const fallbackPath = resolve(root, "mobile", "src", "shell", "updates.ts");
const changelogDir = resolve(root, "fastlane", "metadata", "android", "en-US", "changelogs");

/* ---- package.json ---- */
const pkgSrc = readText(pkgPath, "package.json");
let oldPkg;
try {
  oldPkg = JSON.parse(pkgSrc);
} catch (err) {
  fail("package.json is not valid JSON: " + err.message);
}
const currentVersion = typeof oldPkg.version === "string" ? oldPkg.version : "";
const pkgNext = replaceOnce(
  pkgSrc,
  /^([ \t]*"version"[ \t]*:[ \t]*")([^"]+)(")/m,
  function (_m, a, _old, c) {
    return a + bumpVersion + c;
  },
  "package.json version"
);
try {
  if (JSON.parse(pkgNext).version !== bumpVersion) fail("package.json version check failed");
} catch (err) {
  fail("package.json would become invalid JSON: " + err.message);
}

/* ---- package-lock.json ---- */
const lockSrc = readText(lockPath, "package-lock.json");
let oldLock;
try {
  oldLock = JSON.parse(lockSrc);
} catch (err) {
  fail("package-lock.json is not valid JSON: " + err.message);
}
let lockNext = replaceOnce(
  lockSrc,
  /^([ \t]*"version"[ \t]*:[ \t]*")([^"]+)(")/m,
  function (_m, a, _old, c) {
    return a + bumpVersion + c;
  },
  "package-lock.json top-level version"
);
lockNext = replaceOnce(
  lockNext,
  /("packages"[ \t]*:[ \t]*\{[ \t]*\r?\n[ \t]*""[ \t]*:[ \t]*\{[\s\S]{0,400}?"version"[ \t]*:[ \t]*")([^"]+)(")/,
  function (_m, a, _old, c) {
    return a + bumpVersion + c;
  },
  'package-lock.json packages[""].version'
);
try {
  const parsedLock = JSON.parse(lockNext);
  if (
    parsedLock.version !== bumpVersion ||
    !parsedLock.packages ||
    !parsedLock.packages[""] ||
    parsedLock.packages[""].version !== bumpVersion
  ) {
    fail("package-lock.json version check failed");
  }
} catch (err) {
  fail("package-lock.json would become invalid JSON: " + err.message);
}

/* ---- android/app/build.gradle ---- */
const gradleSrc = readText(gradlePath, "android/app/build.gradle");
const codeMatch = /\bversionCode[ \t]+(\d+)\b/.exec(gradleSrc);
if (!codeMatch) fail("Could not find versionCode in android/app/build.gradle");
const currentCode = parseInt(codeMatch[1], 10);
const nextCode = currentCode + 1;
const nameMatch = /\bversionName[ \t]+"([^"]+)"/.exec(gradleSrc);
if (!nameMatch) fail("Could not find versionName in android/app/build.gradle");
const currentName = nameMatch[1];
let gradleNext = replaceOnce(
  gradleSrc,
  /(\bversionCode[ \t]+)(\d+)(\b)/,
  function (_m, a, _old, c) {
    return a + String(nextCode) + c;
  },
  "android/app/build.gradle versionCode"
);
gradleNext = replaceOnce(
  gradleNext,
  /(\bversionName[ \t]+")([^"]+)(")/,
  function (_m, a, _old, c) {
    return a + bumpVersion + c;
  },
  "android/app/build.gradle versionName"
);

/* ---- mobile/src/shell/updates.ts fallback version ---- */
const fallbackSrc = readText(fallbackPath, "mobile/src/shell/updates.ts");
const fallbackRe = /(versionName:[ \t]*[^\n]*?\|\|[ \t]*")([^"]+)(")/;
const fallbackMatch = fallbackRe.exec(fallbackSrc);
if (!fallbackMatch) fail("Could not find the appInfo versionName fallback in mobile/src/shell/updates.ts");
const fallbackNext = replaceOnce(
  fallbackSrc,
  fallbackRe,
  function (_m, a, _old, c) {
    return a + bumpVersion + c;
  },
  "mobile/src/shell/updates.ts fallback version"
);

/* ---- Fastlane changelog stub ---- */
const changelogPath = resolve(changelogDir, nextCode + ".txt");
const changelogExists = existsSync(changelogPath);
const changelogStub =
  "OpenCalc " + bumpVersion + " release notes - replace this placeholder line before tagging.\n";

const rel = function (filePath) {
  const relative = filePath.startsWith(root) ? filePath.slice(root.length) : filePath;
  return relative.replace(/^[\\/]+/, "").replace(/\\/g, "/");
};

console.log(
  (dryRun ? "Dry run — planned version bump: " : "Bumping version: ") +
    (currentVersion || "?") +
    " -> " +
    bumpVersion +
    " (versionCode " +
    currentCode +
    " -> " +
    nextCode +
    ")"
);
console.log("  " + rel(pkgPath) + ": version " + currentVersion + " -> " + bumpVersion);
console.log("  " + rel(lockPath) + ": version + packages[\"\"].version -> " + bumpVersion);
console.log(
  "  " +
    rel(gradlePath) +
    ": versionCode " +
    currentCode +
    " -> " +
    nextCode +
    ", versionName " +
    currentName +
    " -> " +
    bumpVersion
);
console.log("  " + rel(fallbackPath) + ": fallback version " + fallbackMatch[2] + " -> " + bumpVersion);
console.log(
  "  " +
    rel(changelogPath) +
    ": " +
    (changelogExists ? "already exists (left unchanged)" : dryRun ? "would create stub" : "created stub")
);

if (!dryRun) {
  writeFileSync(pkgPath, pkgNext, "utf8");
  writeFileSync(lockPath, lockNext, "utf8");
  writeFileSync(gradlePath, gradleNext, "utf8");
  writeFileSync(fallbackPath, fallbackNext, "utf8");
  if (!changelogExists) {
    mkdirSync(changelogDir, { recursive: true });
    writeFileSync(changelogPath, changelogStub, "utf8");
  }
}

console.log("");
console.log("Next-release checklist for v" + bumpVersion + ":");
console.log("  [ ] npm run build:web");
console.log("  [ ] npx cap sync android");
console.log("  [ ] cd android && .\\gradlew.bat assembleDebug assembleRelease --console=plain");
console.log(
  "  [ ] Copy dist/OpenCalc-" +
    bumpVersion +
    "-release.apk (from app/build/outputs/apk/release/app-release.apk) and"
);
console.log(
  "      dist/OpenCalc-" + bumpVersion + "-debug.apk (from app/build/outputs/apk/debug/app-debug.apk)"
);
console.log("  [ ] Compute SHA-256 hashes for both APKs (Get-FileHash -Algorithm SHA256 / sha256sum)");
console.log(
  "  [ ] Write fastlane/metadata/android/en-US/changelogs/" + nextCode + ".txt (versionCode " + nextCode + ")"
);
console.log("  [ ] Wait for Android CI build to be green on GitHub");
console.log('  [ ] git add -A && git commit -m "release: v' + bumpVersion + '"');
console.log("  [ ] git tag v" + bumpVersion + " && git push origin main --tags");
console.log(
  "  [ ] gh release create v" +
    bumpVersion +
    " dist/OpenCalc-" +
    bumpVersion +
    "-release.apk dist/OpenCalc-" +
    bumpVersion +
    "-debug.apk --title \"v" +
    bumpVersion +
    "\" --notes-file CHANGELOG.md"
);
console.log("  [ ] Close the v" + bumpVersion + " milestone / tracking issue");
console.log("  [ ] Verify the website version label, download link and Obtainium update");
if (dryRun) console.log("\nDry run — no files were written.");
