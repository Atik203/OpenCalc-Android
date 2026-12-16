import { expect, type Locator, type Page } from "@playwright/test";

export const SETTINGS_KEY = "opencalc-native-v1";
export const SHELL_URL = "/web/index.html";
export const NATIVE_URL = "/www/index.html";
export const RELEASE_API_GLOB = "https://api.github.com/**";

export interface ReleasePayload {
  tag_name?: string;
  assets?: Array<{ name?: string; size?: number; browser_download_url?: string; digest?: string }>;
  body?: string;
  html_url?: string;
}

/** Mock the GitHub latest-release API used by both the shell updates check and the site. */
export async function mockReleaseApi(
  page: Page,
  payload: ReleasePayload = { tag_name: "v2.0.0", assets: [] }
): Promise<void> {
  await page.route(RELEASE_API_GLOB, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(payload),
    })
  );
}

export async function failReleaseApi(page: Page, status = 503): Promise<void> {
  await page.route(RELEASE_API_GLOB, (route) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({ message: "Service Unavailable" }),
    })
  );
}

/**
 * Seed shell settings once (first load only) so reloads exercise real persistence
 * instead of overwriting localStorage with the seed on every navigation.
 */
export async function seedSettings(page: Page, seed: Record<string, unknown>): Promise<void> {
  await page.addInitScript(
    ({ key, data }) => {
      try {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
      } catch (_) {}
    },
    { key: SETTINGS_KEY, data: seed }
  );
}

export async function readStoredSettings(page: Page): Promise<Record<string, any>> {
  return page.evaluate((key) => {
    try {
      return JSON.parse(localStorage.getItem(key) || "{}");
    } catch (_) {
      return {};
    }
  }, SETTINGS_KEY);
}

export interface PageErrorTracker {
  errors: string[];
}

/** Collect uncaught page errors and console errors for "no errors" assertions. */
export function trackPageErrors(page: Page): PageErrorTracker {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push("pageerror: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push("console.error: " + msg.text());
  });
  return { errors };
}

export async function openSettings(page: Page): Promise<void> {
  const sheet = page.locator("#oc-sheet");
  if (await sheet.isVisible()) return;
  await page.locator("#oc-settings-btn").click();
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveClass(/oc-show/);
}

export async function closeSettings(page: Page): Promise<void> {
  const sheet = page.locator("#oc-sheet");
  if (!(await sheet.isVisible())) return;
  await page.locator("#oc-sheet-close").click();
  await expect(sheet).toBeHidden();
}

export async function pressKey(page: Page, key: string): Promise<void> {
  await page.locator(`#keypad button[data-key="${key}"]`).click();
}

export async function computeOneThird(page: Page): Promise<void> {
  await pressKey(page, "1");
  await pressKey(page, "div");
  await pressKey(page, "3");
  await pressKey(page, "equals");
  await expect(page.locator("#answer")).toHaveAttribute("aria-label", "1/3");
}

/** Press and hold a pointer on the centre of a locator for `ms`, then release. */
export async function longPress(page: Page, target: Locator, ms: number): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error("longPress: target has no bounding box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

export async function longPressGear(page: Page): Promise<void> {
  await longPress(page, page.locator("#oc-settings-btn"), 650);
}

export async function longPressLcd(page: Page): Promise<void> {
  await longPress(page, page.locator(".screen-bezel"), 570);
}

export async function scrollIntoView(locator: Locator): Promise<void> {
  await locator.scrollIntoViewIfNeeded();
}

export async function expectNoPageOverflow(page: Page): Promise<void> {
  const dims = await page.evaluate(() => ({
    docScroll: document.documentElement.scrollWidth,
    docClient: document.documentElement.clientWidth,
    bodyScroll: document.body.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(dims.docScroll, "document scrollWidth").toBeLessThanOrEqual(dims.innerWidth + 1);
  expect(dims.bodyScroll, "body scrollWidth").toBeLessThanOrEqual(dims.innerWidth + 1);
}

export interface ContainedReport {
  withinViewport: boolean;
  scrollOverflow: boolean;
  overflowers: string[];
}

/** Assert a shell surface fits inside the viewport and its controls stay inside its box. */
export async function expectSurfaceContained(page: Page, selector: string): Promise<void> {
  const report: ContainedReport = await page.locator(selector).evaluate((root) => {
    const rr = root.getBoundingClientRect();
    const overflowers: string[] = [];
    root.querySelectorAll("button, input, .oc-row, .oc-hist-row, .oc-restore-card, .oc-update-card, .oc-tips-item, .oc-quick-model, .oc-quick-edition, .oc-result-action").forEach((node) => {
      const r = node.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.left < rr.left - 1.5 || r.right > rr.right + 1.5) {
        overflowers.push(
          node.tagName +
            "." +
            String((node as HTMLElement).className || "").slice(0, 40) +
            " " +
            String((node as HTMLElement).textContent || "").trim().slice(0, 24)
        );
      }
    });
    return {
      withinViewport:
        rr.left >= -1 &&
        rr.top >= -1 &&
        rr.right <= window.innerWidth + 1 &&
        rr.bottom <= window.innerHeight + 1,
      scrollOverflow: root.scrollWidth > root.clientWidth + 1,
      overflowers,
    };
  });
  expect(report.withinViewport, `${selector} stays inside the viewport`).toBe(true);
  expect(report.scrollOverflow, `${selector} has no horizontal scroll`).toBe(false);
  expect(report.overflowers, `${selector} controls stay inside the surface`).toEqual([]);
}
