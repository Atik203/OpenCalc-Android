import { expect, test, type Page } from "@playwright/test";
import { SHELL_URL, mockReleaseApi, trackPageErrors } from "./helpers";

const RELEASE_API = "https://api.github.com/repos/Atik203/OpenCalc-Android/releases/latest";
const FALLBACK_APK = "https://github.com/Atik203/OpenCalc-Android/releases/latest";
const ASSET_URL =
  "https://github.com/Atik203/OpenCalc-Android/releases/download/v2.0.0/OpenCalc-v2.0.0-release.apk";

const RELEASE_SUCCESS = {
  tag_name: "v2.0.0",
  html_url: "https://github.com/Atik203/OpenCalc-Android/releases/tag/v2.0.0",
  body: "OpenCalc 2.0.0",
  assets: [
    {
      name: "OpenCalc-v2.0.0-release.apk",
      size: 2128609,
      browser_download_url: ASSET_URL,
    },
  ],
};

test.use({ viewport: { width: 390, height: 844 } });

test.describe("landing page and hosted web calculator", () => {
  test("renders release v2.0.0, APK href and size from mocked GitHub API", async ({ page }) => {
    await page.route("https://api.github.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(RELEASE_SUCCESS),
      })
    );
    const tracker = trackPageErrors(page);
    await page.goto("/");

    await expect(page.locator("[data-latest-version]")).toHaveText("v2.0.0");
    // Wait until the release fetch resolved and updated every download link.
    await expect(page.locator("[data-download-apk]").first()).toHaveAttribute("href", ASSET_URL);
    const links = page.locator("[data-download-apk]");
    const linkCount = await links.count();
    expect(linkCount).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < linkCount; i++) {
      await expect(links.nth(i)).toHaveAttribute("href", ASSET_URL);
    }
    await expect(page.locator("[data-apk-size]").first()).toHaveText("· 2.03 MB");
    await expect(page.locator("h1")).toContainText("Casio scientific calculator");
    expect(tracker.errors).toEqual([]);
  });

  test("falls back to GitHub releases/latest when the release API returns 503", async ({ page }) => {
    let apiHit = false;
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    await page.route("https://api.github.com/**", (route) => {
      apiHit = true;
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "Service Unavailable" }),
      });
    });
    await page.goto("/");
    await expect.poll(() => apiHit).toBe(true);
    await page.waitForTimeout(200);

    await expect(page.locator("[data-latest-version]")).toHaveText("v2.0.0");
    const links = page.locator("[data-download-apk]");
    const count = await links.count();
    expect(count).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < count; i++) {
      await expect(links.nth(i)).toHaveAttribute("href", FALLBACK_APK);
    }
    await expect(page.locator("[data-apk-size]").first()).toHaveText("· 1.97 MB");
    expect(pageErrors).toEqual([]);
  });

  test("mobile menu toggles visibility and aria-expanded", async ({ page }) => {
    await mockReleaseApi(page, RELEASE_SUCCESS);
    await page.goto("/");
    const menuBtn = page.locator("#menu-btn");
    const nav = page.locator("#nav-links");
    await expect(menuBtn).toBeVisible();
    await expect(menuBtn).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();

    await menuBtn.click();
    await expect(menuBtn).toHaveAttribute("aria-expanded", "true");
    await expect(nav).toBeVisible();
    expect(await nav.locator("a").count()).toBeGreaterThan(0);

    await menuBtn.click();
    await expect(menuBtn).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();

    // Choosing a nav link closes the mobile menu too.
    await menuBtn.click();
    await expect(nav).toBeVisible();
    const featuresLink = nav.locator('a[href="#features"]');
    await expect(featuresLink).toBeVisible();
    await featuresLink.click();
    await expect(menuBtn).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();
  });

  test("feature tour has 11 cards with loaded images in a scrollable rail and 16 feature cards", async ({
    page,
  }) => {
    await mockReleaseApi(page, RELEASE_SUCCESS);
    const tracker = trackPageErrors(page);
    await page.goto("/");

    await page.locator("#features").scrollIntoViewIfNeeded();
    await expect(page.locator("#features article")).toHaveCount(16);

    const tour = page.locator("#tour");
    await tour.scrollIntoViewIfNeeded();
    const cards = tour.locator('[role="listitem"]');
    await expect(cards).toHaveCount(11);
    const images = tour.locator("img");
    await expect(images).toHaveCount(11);

    const rails = await tour.locator(".tour-rail").evaluate((rail) => ({
      overflow: rail.scrollWidth > rail.clientWidth,
      tabIndex: rail.getAttribute("tabindex"),
    }));
    expect(rails.overflow).toBe(true);
    expect(rails.tabIndex).toBe("0");

    // Scroll the horizontal rail with the mouse wheel / scrollLeft.
    const rail = tour.locator(".tour-rail");
    await rail.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

    // Every lazy image loads once its card is brought into view.
    for (let i = 0; i < 11; i++) {
      const img = images.nth(i);
      expect(await img.getAttribute("src")).toMatch(/^\/assets\/feature-[\w-]+\.webp$/);
      await cards.nth(i).scrollIntoViewIfNeeded();
      await expect
        .poll(
          () =>
            img.evaluate((el) => {
              const image = el as HTMLImageElement;
              return image.complete && image.naturalWidth > 0;
            }),
          { timeout: 10_000 }
        )
        .toBe(true);
      expect(await img.getAttribute("alt")).toBeTruthy();
    }
    expect(tracker.errors).toEqual([]);
  });

  test("no horizontal overflow on mobile viewports", async ({ page }) => {
    await mockReleaseApi(page, RELEASE_SUCCESS);
    await page.goto("/");
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(150);
      const dims = await page.evaluate(() => ({
        docScroll: document.documentElement.scrollWidth,
        bodyScroll: document.body.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(dims.docScroll, `document overflow at ${size.width}px`).toBeLessThanOrEqual(
        dims.innerWidth + 1
      );
      expect(dims.bodyScroll, `body overflow at ${size.width}px`).toBeLessThanOrEqual(
        dims.innerWidth + 1
      );
    }
  });

  test("/web/index.html loads the updated shell with CASI gear and no page errors", async ({
    page,
  }) => {
    await mockReleaseApi(page, RELEASE_SUCCESS);
    const tracker = trackPageErrors(page);
    await page.goto(SHELL_URL);

    const gear = page.locator("#oc-settings-btn");
    await expect(gear).toBeVisible();
    await expect(gear.locator("svg")).toHaveCount(1);
    await expect(gear).toHaveAttribute("aria-label", "Open settings");
    await expect(page.locator("#brand-text")).toContainText("CASI");
    await expect(page.locator("#oc-sr-live")).toHaveAttribute("aria-live", "polite");
    await expect(page.locator("#oc-tips")).toBeAttached();

    // Open/close settings to prove the injected shell is live.
    await gear.click();
    await expect(page.locator("#oc-sheet")).toBeVisible();
    await expect(page.locator("#oc-sheet .oc-row-label", { hasText: "Larger settings text" })).toBeAttached();
    expect(tracker.errors).toEqual([]);
  });
});
