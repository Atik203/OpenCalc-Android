import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SHELL_URL, failReleaseApi, seedSettings, trackPageErrors } from "./helpers";

const APP_VERSION = (
  JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as { version: string }
).version;

test.describe("hosted web edition PWA (/web/)", () => {
  test("manifest, icons and service worker files are served; Android bundle stays PWA-free", async ({
    request,
  }) => {
    const manifestResponse = await request.get("/web/manifest.webmanifest");
    expect(manifestResponse.status()).toBe(200);
    expect(manifestResponse.headers()["content-type"]).toContain("application/manifest+json");
    const manifest = await manifestResponse.json();
    expect(manifest.short_name).toBe("OpenCalc");
    expect(manifest.start_url).toBe("/web/index.html");
    expect(manifest.scope).toBe("/web/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color).toBe("#05070c");
    expect(manifest.theme_color).toBe("#05070c");
    const icons: Array<{ src: string; sizes: string; purpose?: string }> = manifest.icons;
    expect(icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: "/web/icons/icon-192.png", sizes: "192x192" }),
        expect.objectContaining({ src: "/web/icons/icon-512.png", sizes: "512x512" }),
        expect.objectContaining({
          src: "/web/icons/icon-maskable-512.png",
          sizes: "512x512",
          purpose: "maskable",
        }),
      ])
    );
    for (const icon of icons) {
      const res = await request.get(icon.src);
      expect(res.status(), icon.src).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
    expect((await request.get("/web/sw.js")).status()).toBe(200);
    expect((await request.get("/web-entry-sw.js")).status()).toBe(200);
    expect((await request.get("/web/icons/apple-touch-icon.png")).status()).toBe(200);

    const webHtml = await (await request.get(SHELL_URL)).text();
    expect(webHtml).toContain('<link rel="manifest" href="/web/manifest.webmanifest"');
    expect(webHtml).toContain("navigator.serviceWorker.register");

    const androidHtml = await (await request.get("/www/index.html")).text();
    expect(androidHtml).not.toContain('rel="manifest"');
    expect(androidHtml).not.toContain("serviceWorker");
    expect(androidHtml).not.toContain("apple-touch-icon");
  });

  test("service worker activates and the web calculator works offline", async ({ context, page }) => {
    await failReleaseApi(page);
    await seedSettings(page, { tipsSeen: true, autoUpdateCheck: false });
    const tracker = trackPageErrors(page);

    await page.goto(SHELL_URL);
    await expect(page.locator("#oc-settings-btn")).toBeVisible();

    // Wait until the service worker is active and controlling this page.
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            if (!("serviceWorker" in navigator)) return { active: false, controller: false };
            const reg = await navigator.serviceWorker.ready;
            return { active: !!reg.active, controller: !!navigator.serviceWorker.controller };
          }),
        { timeout: 10_000 }
      )
      .toEqual({ active: true, controller: true });

    const cacheKeys = await page.evaluate(async () => {
      const keys = await caches.keys();
      const cache = await caches.open(keys.find((k) => k.startsWith("opencalc-web-")) || "missing");
      return (await cache.keys()).map((req) => new URL(req.url).pathname).sort();
    });
    expect(cacheKeys).toEqual(
      expect.arrayContaining([
        "/web/index.html",
        "/web/manifest.webmanifest",
        "/web/icons/icon-192.png",
        "/web/icons/icon-512.png",
        "/web/lite/fx-991cw-black-white.webp",
      ])
    );

    // Go offline and reload: the calculator, settings and math must still work.
    await context.setOffline(true);
    await page.reload({ waitUntil: "load" });
    await expect
      .poll(() => page.evaluate(() => (window as any).__OC_APP_VERSION__))
      .toBe(APP_VERSION);
    const gear = page.locator("#oc-settings-btn");
    await expect(gear).toBeVisible();
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    // Offline navigation to the bare /web scope (companion worker) also loads the calculator.
    const offlinePage = await context.newPage();
    await offlinePage.goto("/web", { waitUntil: "load" });
    await expect(offlinePage.locator("#oc-settings-btn")).toBeVisible();
    await offlinePage.close();

    await gear.click();
    await expect(page.locator("#oc-sheet")).toBeVisible();
    await expect(page.locator("#oc-sheet")).toContainText(`v${APP_VERSION}`);
    await page.locator("#oc-sheet-close").click();
    await expect(page.locator("#oc-sheet")).toBeHidden();

    for (const key of ["1", "div", "3", "equals"]) {
      await page.locator(`#keypad button[data-key="${key}"]`).click();
    }
    await expect(page.locator("#answer")).toHaveAttribute("aria-label", "1/3");
    expect(tracker.errors).toEqual([]);
    await context.setOffline(false);
  });
});
