// Dependency-free static server used by the Playwright E2E suite.
//
// Routes:
//   /                -> site/out/            (Next.js static export landing page)
//   /web/*           -> site/out/web/*       (hosted web calculator, file served directly)
//   /www/*           -> ./www/               (Capacitor-style shell with relative native.js/css)
//   anything else    -> site/out/*           (Next static assets: /_next/*, /assets/*, ...)
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const siteOut = resolve(root, "site", "out");
const wwwDir = resolve(root, "www");
const host = process.env.E2E_HOST || "127.0.0.1";
const port = Number(process.env.E2E_PORT || 4173);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
  ".apk": "application/vnd.android.package-archive",
  ".wasm": "application/wasm",
};

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({ "Content-Type": "text/plain; charset=utf-8" }, headers));
  res.end(body);
}

function resolveTarget(pathname) {
  let rel = pathname;
  let base = siteOut;
  if (pathname === "/web" || pathname.startsWith("/web/")) {
    base = siteOut;
    rel = pathname;
  } else if (pathname === "/www" || pathname.startsWith("/www/")) {
    base = wwwDir;
    rel = pathname.slice("/www".length) || "/";
  }
  const filePath = resolve(base, "." + rel);
  const basePrefix = base.endsWith(sep) ? base : base + sep;
  if (filePath !== base && !filePath.startsWith(basePrefix)) return null;
  return { base, filePath };
}

const server = createServer(function (req, res) {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      send(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
      return;
    }
    const url = new URL(req.url || "/", "http://127.0.0.1");
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch (_) {
      send(res, 400, "Bad Request");
      return;
    }
    if (pathname.includes("\0")) {
      send(res, 400, "Bad Request");
      return;
    }
    const target = resolveTarget(pathname);
    if (!target) {
      send(res, 403, "Forbidden");
      return;
    }
    let filePath = target.filePath;
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = resolve(filePath, "index.html");
    }
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      send(res, 404, "Not found: " + pathname);
      return;
    }
    const stat = statSync(filePath);
    const type = MIME[extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": stat.size,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(filePath).pipe(res);
  } catch (err) {
    send(res, 500, "Server error: " + (err && err.message ? err.message : String(err)));
  }
});

server.listen(port, host, function () {
  console.log(`E2E static server listening on http://${host}:${port}`);
});

server.on("error", function (err) {
  console.error("E2E static server error:", err && err.message ? err.message : err);
  process.exitCode = 1;
});
