import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  SHELL_URL,
  closeSettings,
  computeOneThird,
  expectNoPageOverflow,
  expectSurfaceContained,
  longPressGear,
  longPressLcd,
  mockReleaseApi,
  openSettings,
  pressKey,
  readStoredSettings,
  scrollIntoView,
  seedSettings,
  trackPageErrors,
} from "./helpers";

const APP_VERSION = (
  JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as { version: string }
).version;

test.use({ viewport: { width: 390, height: 844 } });

test.describe("web shell (/web/index.html)", () => {
  test("boots cleanly with CASI gear, version label and accessible settings controls", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    const tracker = trackPageErrors(page);
    await page.goto(SHELL_URL);

    const gear = page.locator("#oc-settings-btn");
    await expect(gear).toBeVisible();
    await expect(gear).toHaveAttribute("aria-label", "Open settings");
    await expect(gear).toHaveAttribute("aria-haspopup", "dialog");
    await expect(gear).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#brand-text")).toContainText("CASI");
    expect(
      await page.locator("#brand-text").evaluate((brand) => brand.contains(document.getElementById("oc-settings-btn")))
    ).toBe(true);
    await expect(page.locator("#oc-sheet")).toBeHidden();

    await openSettings(page);
    await expect(gear).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await expect(page.locator("#oc-sheet-title")).toHaveText("Settings");
    await expect(page.locator("#oc-sheet-close")).toHaveAttribute("aria-label", "Close settings");
    await expect(page.locator("#oc-history-back")).toBeHidden();

    // Version labels (web mode falls back to __OC_APP_VERSION__ from package.json).
    await expect(page.locator("#oc-sheet")).toContainText(`v${APP_VERSION} · Channel: GitHub latest`);
    await expect(page.locator("#oc-sheet")).toContainText(`OpenCalc 991-EX · v${APP_VERSION}`);
    await expect(page.locator("#oc-sheet")).toContainText("You're up to date");

    // Section headings and row coverage (20 original rows + new Display/About rows).
    for (const title of ["Calculator", "Feedback", "Storage", "Display", "Updates", "About"]) {
      await expect(page.locator("#oc-sheet .oc-sec-title", { hasText: title }).first()).toBeAttached();
    }
    const rowCount = await page.locator("#oc-sheet .oc-row").count();
    expect(rowCount).toBeGreaterThanOrEqual(22);
    for (const label of [
      "Larger settings text",
      "Tips & gestures",
      "Haptic strength",
      "Appearance",
      "Installed version",
      "Back up settings",
    ]) {
      await expect(page.locator("#oc-sheet .oc-row-label", { hasText: label }).first()).toBeAttached();
    }

    // Switches: role=switch, aria-checked synced and labelled.
    const switches = page.locator("#oc-sheet .oc-switch");
    await expect(switches).toHaveCount(11);
    const switchInfo = await switches.evaluateAll((nodes) =>
      nodes.map((node) => ({
        role: node.getAttribute("role"),
        checked: node.getAttribute("aria-checked"),
        label: node.getAttribute("aria-label"),
        key: (node as HTMLElement).dataset.key,
        onClass: node.classList.contains("oc-on"),
      }))
    );
    for (const sw of switchInfo) {
      expect(sw.role).toBe("switch");
      expect(sw.checked === "true" || sw.checked === "false").toBe(true);
      expect(sw.label && sw.label.length > 0).toBe(true);
      expect(sw.onClass).toBe(sw.checked === "true");
    }
    await expect(page.locator('.oc-switch[data-key="uiTextSize"]')).toHaveAttribute("aria-checked", "false");
    await expect(page.locator('.oc-switch[data-key="uiTextSize"]')).toHaveAttribute(
      "aria-label",
      "Larger settings text"
    );
    await expect(page.locator('.oc-switch[data-key="haptics"]')).toHaveAttribute("aria-checked", "true");

    // Strength slider value attributes.
    const slider = page.locator(".oc-slider");
    await expect(slider).toHaveAttribute("aria-label", "Haptic strength");
    await expect(slider).toHaveAttribute("aria-valuemin", "1");
    await expect(slider).toHaveAttribute("aria-valuemax", "5");
    await expect(slider).toHaveAttribute("aria-valuenow", "3");
    await expect(slider).toHaveAttribute("aria-valuetext", "Standard");

    // Theme group + swatches (aria-pressed).
    await expect(page.locator(".oc-theme-grid")).toHaveAttribute("role", "group");
    await expect(page.locator(".oc-theme-grid")).toHaveAttribute("aria-label", "Appearance");
    const themeOpts = page.locator(".oc-theme-opt");
    await expect(themeOpts).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const opt = themeOpts.nth(i);
      expect(await opt.getAttribute("aria-pressed")).toMatch(/^(true|false)$/);
      expect(await opt.getAttribute("aria-label")).toMatch(/appearance$/);
    }
    await expect(page.locator('.oc-theme-opt[data-id="midnight"]')).toHaveAttribute("aria-pressed", "true");

    // Model + edition selectors keep pressed semantics.
    const models = page.locator(".oc-model");
    await expect(models).toHaveCount(4);
    await expect(page.locator(".oc-model.oc-selected")).toHaveCount(1);
    await expect(page.locator('.oc-model[data-id="fx-991ex"]')).toHaveAttribute("aria-pressed", "true");
    const editions = page.locator(".oc-edition");
    await expect(editions).toHaveCount(3);
    await expect(page.locator(".oc-edition.oc-selected")).toHaveCount(1);
    for (let i = 0; i < 3; i++) {
      expect(await editions.nth(i).getAttribute("aria-pressed")).toMatch(/^(true|false)$/);
    }

    // About -> Tips & gestures entry exists alongside the existing About row.
    await expect(page.locator('[data-oc-action="tips-open"]')).toBeAttached();
    await expect(page.locator('[data-oc-action="tips-open"]')).toHaveAttribute("aria-label", "Show tips & gestures");

    expect(tracker.errors).toEqual([]);
  });

  test("switches themes live and persists Light across reload", async ({ page }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.goto(SHELL_URL);
    await openSettings(page);

    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-oc-theme", "midnight");

    await page.locator('.oc-theme-opt[data-id="light"]').click();
    await expect(html).toHaveAttribute("data-oc-theme", "light");
    await expect(page.locator('.oc-theme-opt[data-id="light"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('.oc-theme-opt[data-id="midnight"]')).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#eef1f7");
    await expect(page.locator("#oc-sheet")).toHaveCSS("color", "rgb(30, 41, 59)");
    expect((await readStoredSettings(page)).chromeTheme).toBe("light");

    await page.locator('.oc-theme-opt[data-id="oled"]').click();
    await expect(html).toHaveAttribute("data-oc-theme", "oled");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#000000");

    await page.locator('.oc-theme-opt[data-id="light"]').click();
    await expect(html).toHaveAttribute("data-oc-theme", "light");

    // Reload: init script does not overwrite saved settings, so Light must persist.
    await page.reload();
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await expect(html).toHaveAttribute("data-oc-theme", "light");
    expect((await readStoredSettings(page)).chromeTheme).toBe("light");
    await openSettings(page);
    await expect(page.locator('.oc-theme-opt[data-id="light"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("Keep screen awake uses the web Wake Lock request/release", async ({ page }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.addInitScript(() => {
      const state = { requests: [] as string[], releases: 0 };
      (window as any).__wake = state;
      Object.defineProperty(navigator, "wakeLock", {
        configurable: true,
        value: {
          request(type: string) {
            state.requests.push(type);
            const sentinel = {
              released: false,
              addEventListener() {},
              release() {
                if (!sentinel.released) {
                  sentinel.released = true;
                  state.releases++;
                }
                return Promise.resolve();
              },
            };
            return Promise.resolve(sentinel);
          },
        },
      });
    });
    await page.goto(SHELL_URL);
    await openSettings(page);

    const toggle = page.locator('.oc-switch[data-key="keepAwake"]');
    await scrollIntoView(toggle);
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(page.locator('.oc-switch[data-key="keepAwake"]')).toHaveAttribute("aria-checked", "true");
    await expect
      .poll(() => page.evaluate(() => (window as any).__wake.requests))
      .toEqual(["screen"]);
    expect(await page.evaluate(() => (window as any).__wake.releases)).toBe(0);
    expect((await readStoredSettings(page)).keepAwake).toBe(true);

    await page.locator('.oc-switch[data-key="keepAwake"]').click();
    await expect(page.locator('.oc-switch[data-key="keepAwake"]')).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => page.evaluate(() => (window as any).__wake.releases)).toBe(1);
    expect((await readStoredSettings(page)).keepAwake).toBe(false);
  });

  test("exports a dated opencalc-backup JSON download including new settings", async ({ page }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.goto(SHELL_URL);
    await openSettings(page);

    const downloadPromise = page.waitForEvent("download");
    await page.locator('[data-oc-action="backup-export"]').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^opencalc-backup-\d{8}\.json$/);

    // Toast is transient (1.9 s); assert it before slower file parsing/reads.
    const toast = page.locator("#oc-toast");
    await expect(toast).toHaveText("Backup saved");
    await expect(toast).toHaveClass(/oc-show/);
    await expect(toast).toHaveAttribute("role", "status");
    await expect(toast).toHaveAttribute("aria-live", "polite");
    await expect(toast).toHaveAttribute("aria-atomic", "true");

    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const backup = JSON.parse(await readFile(filePath as string, "utf8"));
    expect(backup.format).toBe("opencalc-backup-v1");
    expect(backup.appVersion).toBe(APP_VERSION);
    expect(typeof backup.exportedAt).toBe("string");
    expect(backup.settings.tipsSeen).toBe(true);
    expect(backup.settings.uiTextSize).toBe("normal");
    expect(backup.settings.model).toBe("fx-991ex");
    expect(backup).toHaveProperty("workbench");
  });

  test("imports a backup fixture and shows the restore confirmation card", async ({ page }, testInfo) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    const fixture = {
      format: "opencalc-backup-v1",
      exportedAt: "2026-12-16T09:00:00.000Z",
      appVersion: "2.0.0",
      settings: {
        haptics: true,
        hapticStrength: 4,
        chromeTheme: "oled",
        model: "fx-991ex",
        autoUpdateCheck: false,
        tipsSeen: true,
        uiTextSize: "large",
      },
      workbench: {
        model: "fx-991ex",
        theme: "black-white",
        history: [{ label: "2+2", replay: "2+2", text: "4", mode: 0, value: 4 }],
        vars: { A: 1 },
        userFuncs: {},
        settings: { angle: "DEG" },
      },
    };
    const fixturePath = testInfo.outputPath("backup-sample.json");
    await writeFile(fixturePath, JSON.stringify(fixture, null, 2), "utf8");

    await page.goto(SHELL_URL);
    await openSettings(page);

    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.locator('[data-oc-action="backup-import"]').click(),
    ]);
    await chooser.setFiles(fixturePath);

    const card = page.locator(".oc-restore-card");
    await expect(card).toBeVisible();
    await expect(card).toContainText("Restore this backup?");
    await expect(card).toContainText("backup-sample.json");
    await expect(card).toContainText("App version");
    await expect(card).toContainText("v2.0.0");
    await expect(card).toContainText("CASIO fx-991EX (fx-991ex)");
    await expect(card).toContainText("1 entry");
    await expect(card).toContainText("1 variable · 0 functions");
    await expect(page.locator('[data-oc-action="backup-restore-cancel"]')).toBeVisible();
    await expect(page.locator('[data-oc-action="backup-restore-replace"]')).toBeVisible();
    await expect(page.locator('[data-oc-action="backup-restore-merge"]')).toBeVisible();

    // Cancel returns to the normal backup / restore rows without changing settings.
    await page.locator('[data-oc-action="backup-restore-cancel"]').click();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-oc-action="backup-import"]')).toBeVisible();
    expect((await readStoredSettings(page)).chromeTheme).toBe("midnight");
  });

  test("1÷3 result bar, share fallback clipboard/toast and SR-only result/error announcer", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.addInitScript(() => {
      const copied: string[] = [];
      (window as any).__copied = copied;
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText(text: string) {
            copied.push(text);
            return Promise.resolve();
          },
        },
      });
    });
    await page.goto(SHELL_URL);

    const live = page.locator("#oc-sr-live");
    await expect(live).toHaveAttribute("aria-live", "polite");
    await expect(live).toHaveAttribute("aria-atomic", "true");
    await expect(live).toHaveClass(/oc-sr-only/);
    await expect(live).toHaveText("");

    // Typing keys must not announce; only pressing "=" does.
    await pressKey(page, "1");
    await pressKey(page, "div");
    await pressKey(page, "3");
    await expect(page.locator("#expression")).toHaveValue("1÷3");
    await expect(live).toHaveText("");
    await pressKey(page, "equals");
    await expect(page.locator("#answer")).toHaveAttribute("aria-label", "1/3");
    await expect(live).toHaveText("Result: 1/3");

    // Long-press LCD opens the result bar for the exact result.
    await longPressLcd(page);
    const resultBar = page.locator("#oc-result-bar");
    await expect(resultBar).toBeVisible();
    await expect(resultBar).toHaveClass(/oc-show/);
    await expect(resultBar).toHaveAttribute("role", "dialog");
    await expect(resultBar).toHaveAttribute("aria-modal", "true");
    await expect(page.locator("#oc-result-preview")).toHaveText("1÷3 = 1/3");
    await expect(page.locator("#oc-result-copy")).toHaveText("Copy result");
    await expect(page.locator("#oc-result-copy-expr")).toHaveText("Copy expression");
    await expect(page.locator("#oc-result-share")).toHaveText("Share result");
    await expect(page.locator('[data-result-action="close"]')).toHaveAttribute(
      "aria-label",
      "Close result actions"
    );

    // Share falls back to clipboard when navigator.share is unavailable.
    await page.locator("#oc-result-share").click();
    await expect.poll(() => page.evaluate(() => (window as any).__copied)).toEqual(["1/3"]);
    const toast = page.locator("#oc-toast");
    await expect(toast).toHaveText("Copied “1/3”");
    await expect(toast).toHaveClass(/oc-show/);
    await expect(resultBar).toBeHidden();

    // Error result also announces once (1 ÷ 0 =).
    await pressKey(page, "ac");
    await pressKey(page, "1");
    await pressKey(page, "div");
    await pressKey(page, "0");
    await pressKey(page, "equals");
    await expect(page.locator("#dialog")).toHaveAttribute("data-panel", "error");
    await expect(page.locator("#dialog-title")).toHaveText("Math ERROR");
    await expect(live).toHaveText("Error: Math ERROR");
  });

  test("history view lists calculations, filters with search and exposes labelled actions", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.goto(SHELL_URL);
    await computeOneThird(page);
    await openSettings(page);

    await page.locator('[data-oc-action="browse-history"]').click();
    await expect(page.locator("#oc-sheet-title")).toHaveText("History");
    await expect(page.locator("#oc-sheet-sub")).toHaveText("1 saved calculation");
    const search = page.locator("#oc-history-search");
    await expect(search).toHaveAttribute("aria-label", "Search history");
    await expect(page.locator("#oc-history-meta")).toHaveAttribute("aria-live", "polite");
    await expect(page.locator("#oc-history-meta")).toHaveText("1 calculation · newest first");

    const row = page.locator(".oc-hist-row");
    await expect(row).toHaveCount(1);
    const main = page.locator(".oc-hist-main");
    await expect(main).toHaveAttribute("aria-label", /Replay 1÷3, result 1\/3/);
    await expect(main).toContainText("1÷3");
    await expect(main).toContainText("1/3");
    await expect(page.locator('[data-oc-action="history-ans"]')).toHaveAttribute("aria-label", "Insert result as Ans");
    await expect(page.locator('[data-oc-action="history-copy"]')).toHaveAttribute("aria-label", "Copy result");
    await expect(page.locator('[data-oc-action="history-share"]')).toHaveAttribute("aria-label", "Share result");
    await expect(page.locator('[data-oc-action="history-delete"]')).toHaveAttribute("aria-label", "Delete entry");
    await expect(page.locator("#oc-history-clear-all")).toHaveText("Clear all");

    await search.fill("1÷3");
    await expect(row).toHaveCount(1);
    await expect(page.locator("#oc-history-meta")).toHaveText("1 of 1 match");
    await expect(page.locator("#oc-history-search-clear")).toBeVisible();

    await search.fill("1/3");
    await expect(row).toHaveCount(1);

    await search.fill("no-such-entry");
    await expect(row).toHaveCount(0);
    await expect(page.locator("#oc-history-meta")).toHaveText("0 of 1 matches");
    await expect(page.locator(".oc-hist-empty")).toContainText("No matches");

    await page.locator("#oc-history-search-clear").click();
    await expect(search).toHaveValue("");
    await expect(row).toHaveCount(1);
    await expect(page.locator("#oc-history-meta")).toHaveText("1 calculation · newest first");

    const back = page.locator("#oc-history-back");
    await expect(back).toBeVisible();
    await expect(back).toHaveAttribute("aria-label", "Back to settings");
    await back.click();
    await expect(page.locator("#oc-sheet-title")).toHaveText("Settings");
  });

  test("long-press gear opens Quick switch and changes model + edition", async ({ page }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.goto(SHELL_URL);

    await longPressGear(page);
    const quick = page.locator("#oc-quick-sheet");
    await expect(quick).toBeVisible();
    await expect(quick).toHaveClass(/oc-show/);
    await expect(page.locator("#oc-sheet")).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Quick switch" })).toBeVisible();

    const models = page.locator(".oc-quick-model");
    await expect(models).toHaveCount(4);
    await expect(page.locator('#oc-quick-models')).toHaveAttribute("role", "group");
    await expect(page.locator('.oc-quick-model[data-id="fx-991ex"]')).toHaveAttribute("aria-pressed", "true");
    for (let i = 0; i < 4; i++) {
      await expect(models.nth(i)).toHaveAttribute("aria-pressed", /^(true|false)$/);
    }
    await expect(page.locator(".oc-quick-edition")).toHaveCount(3);
    await expect(page.locator('.oc-quick-edition[data-id="black-white"]')).toHaveAttribute("aria-label", "Black");
    await expect(page.locator('.oc-quick-edition[data-id="blue"]')).toHaveAttribute("aria-label", "Blue");

    await page.locator('.oc-quick-model[data-id="fx-100ms"]').click();
    await expect(page.locator("body")).toHaveAttribute("data-model", "fx-100ms");
    await expect(page.locator('.oc-quick-model[data-id="fx-100ms"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".oc-quick-edition")).toHaveCount(2);
    await page.locator('.oc-quick-edition[data-id="classic"]').click();
    await expect(page.locator("body")).toHaveAttribute("data-theme", "classic");
    await expect(page.locator('.oc-quick-edition[data-id="classic"]')).toHaveAttribute("aria-pressed", "true");

    // Short tap on Done closes and persists the selection.
    await page.locator("#oc-quick-done").click();
    await expect(quick).toBeHidden();
    const stored = await readStoredSettings(page);
    expect(stored.model).toBe("fx-100ms");
    expect(stored.themes["fx-100ms"]).toBe("classic");

    await openSettings(page);
    await expect(page.locator('.oc-model[data-id="fx-100ms"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('.oc-edition[data-id="classic"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("Tips auto-show once after boot, dismissal persists, and reopen works from Settings", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await page.goto(SHELL_URL);

    const tips = page.locator("#oc-tips");
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    // Not shown immediately; appears after the ~1.3 s boot delay.
    await expect(tips).toBeHidden();
    await expect(tips).toBeVisible({ timeout: 5000 });
    await expect(tips).toHaveClass(/oc-show/);
    await expect(tips).toHaveAttribute("role", "dialog");
    await expect(tips).toHaveAttribute("aria-modal", "true");
    await expect(tips).toHaveAttribute("aria-labelledby", "oc-tips-title");
    await expect(page.locator("#oc-tips-title")).toHaveText("Tips & gestures");
    const text = await tips.innerText();
    expect(text).toContain("Tap CASI⚙");
    expect(text).toContain("Long-press CASI⚙");
    expect(text).toContain("Long-press LCD");
    expect(text).not.toMatch(/swipe/i);
    await expect(tips.locator(".oc-tips-item")).toHaveCount(3);
    // Focus moves into the dialog and the Tab trap keeps it there.
    await expect(page.locator("#oc-tips-got-it")).toBeFocused();
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => {
        const active = document.activeElement;
        const dialog = document.getElementById("oc-tips");
        return !!(active && dialog && dialog.contains(active));
      })
    ).toBe(true);

    await page.locator("#oc-tips-got-it").click();
    await expect(tips).toBeHidden();
    expect((await readStoredSettings(page)).tipsSeen).toBe(true);
    await expect(page.locator("#oc-settings-btn")).toBeFocused();

    // Reload: seen flag prevents the auto-show.
    await page.reload();
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await page.waitForTimeout(1900);
    await expect(page.locator("#oc-tips")).toBeHidden();

    // Reopen from Settings -> About, verify Light theme tokens, dismiss via backdrop.
    await openSettings(page);
    await page.locator('.oc-theme-opt[data-id="light"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-oc-theme", "light");
    const tipsBtn = page.locator('[data-oc-action="tips-open"]');
    await scrollIntoView(tipsBtn);
    await tipsBtn.click();
    await expect(page.locator("#oc-tips")).toBeVisible();
    await expect(page.locator("#oc-tips")).toHaveClass(/oc-show/);
    await expect(page.locator("#oc-tips")).toHaveCSS("color", "rgb(30, 41, 59)");
    await expect(page.locator("#oc-sheet")).toBeHidden();
    await page.mouse.click(4, 4); // backdrop, outside the dialog card
    await expect(page.locator("#oc-tips")).toBeHidden();
    expect((await readStoredSettings(page)).tipsSeen).toBe(true);

    // Reopen again and close with Escape.
    await openSettings(page);
    await page.locator('[data-oc-action="tips-open"]').scrollIntoViewIfNeeded();
    await page.locator('[data-oc-action="tips-open"]').click();
    await expect(page.locator("#oc-tips")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#oc-tips")).toBeHidden();
    await expect(page.locator("#oc-settings-btn")).toBeFocused();
  });

  test("Tips are skipped for the session when another modal is open at the delay, then show next launch", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await page.goto(SHELL_URL);
    await page.locator("#oc-settings-btn").click();
    await expect(page.locator("#oc-sheet")).toBeVisible();

    await page.waitForTimeout(1900);
    await expect(page.locator("#oc-tips")).toBeHidden();
    expect((await readStoredSettings(page)).tipsSeen).toBe(false);

    // Next launch (fresh page load) with no modal: tips can show.
    await page.reload();
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await expect(page.locator("#oc-tips")).toBeVisible({ timeout: 5000 });
    expect((await readStoredSettings(page)).tipsSeen).toBe(false);
  });

  test("Larger settings text scales shell UI, persists and leaves calculator typography untouched", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.goto(SHELL_URL);
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-oc-text", "normal");

    const metrics = () =>
      page.evaluate(() => {
        const fs = (sel: string) => parseFloat(getComputedStyle(document.querySelector(sel) as Element).fontSize);
        const device = document.querySelector(".device") as HTMLElement;
        const dr = device.getBoundingClientRect();
        return {
          rowLabel: fs("#oc-sheet .oc-row-label"),
          rowDesc: fs("#oc-sheet .oc-row-desc"),
          btn: fs("#oc-sheet .oc-btn"),
          key: fs('#keypad button[data-key="1"]'),
          keyLegend: fs("#keypad .legend"),
          answer: fs("#answer"),
          expression: fs("#expression"),
          deviceWidth: dr.width,
          deviceHeight: dr.height,
        };
      });

    await openSettings(page);
    const before = await metrics();

    const toggle = page.locator('.oc-switch[data-key="uiTextSize"]');
    await scrollIntoView(toggle);
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(page.locator('.oc-switch[data-key="uiTextSize"]')).toHaveAttribute("aria-checked", "true");
    await expect(html).toHaveAttribute("data-oc-text", "large");
    expect((await readStoredSettings(page)).uiTextSize).toBe("large");

    const after = await metrics();
    expect(after.rowLabel).toBeGreaterThan(before.rowLabel * 1.1);
    expect(after.rowDesc).toBeGreaterThan(before.rowDesc * 1.1);
    expect(after.btn).toBeGreaterThan(before.btn * 1.1);
    // Calculator hardware/LCD typography is unchanged.
    expect(after.key).toBe(before.key);
    expect(after.keyLegend).toBe(before.keyLegend);
    expect(after.answer).toBe(before.answer);
    expect(after.expression).toBe(before.expression);
    expect(after.deviceWidth).toBeCloseTo(before.deviceWidth, 1);
    expect(after.deviceHeight).toBeCloseTo(before.deviceHeight, 1);

    // Persists across reload.
    await page.reload();
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-oc-text", "large");
    await openSettings(page);
    await expect(page.locator('.oc-switch[data-key="uiTextSize"]')).toHaveAttribute("aria-checked", "true");

    // Turning it back off restores normal scaling.
    await scrollIntoView(page.locator('.oc-switch[data-key="uiTextSize"]'));
    await page.locator('.oc-switch[data-key="uiTextSize"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-oc-text", "normal");
    expect((await readStoredSettings(page)).uiTextSize).toBe("normal");
  });

  test("Larger text keeps all shell surfaces fitting in 320x568 and 360x800 across Midnight, OLED and Light", async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000);
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true, uiTextSize: "large" });

    const expectedTipsColor: Record<string, string> = {
      midnight: "rgb(238, 242, 248)",
      oled: "rgb(238, 242, 248)",
      light: "rgb(30, 41, 59)",
    };
    const fontPx = (selector: string) =>
      page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

    for (const viewport of [
      { width: 320, height: 568 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(SHELL_URL);
      if (viewport.width !== 320) {
        // Start the second viewport from fresh seeded settings / history.
        await page.evaluate(() => localStorage.clear());
        await page.reload();
      }
      await expect(page.locator("html")).toHaveAttribute("data-oc-text", "large");
      await expect(page.locator("html")).toHaveAttribute("data-oc-theme", "midnight");
      await computeOneThird(page);
      await expectNoPageOverflow(page);

      for (const theme of ["midnight", "oled", "light"]) {
        await openSettings(page);
        await page.locator(`.oc-theme-opt[data-id="${theme}"]`).click();
        await expect(page.locator("html")).toHaveAttribute("data-oc-theme", theme);
        await expectSurfaceContained(page, "#oc-sheet");
        expect(await fontPx("#oc-sheet-title"), "settings title scaled").toBeGreaterThan(19);

        // History view with the saved 1÷3 entry.
        await page.locator('[data-oc-action="browse-history"]').scrollIntoViewIfNeeded();
        await page.locator('[data-oc-action="browse-history"]').click();
        await expect(page.locator(".oc-hist-row")).toHaveCount(1);
        expect(await fontPx(".oc-hist-result"), "history result scaled").toBeGreaterThan(17);
        await expectSurfaceContained(page, "#oc-sheet");
        if (theme === "light") {
          // Clearing history (two-tap) raises a toast; verify it scales and fits.
          const clearAll = page.locator("#oc-history-clear-all");
          await clearAll.click();
          await expect(clearAll).toHaveText("Tap again to clear all");
          await clearAll.click();
          const toast = page.locator("#oc-toast");
          await expect(toast).toHaveText("History cleared");
          expect(await fontPx("#oc-toast"), "toast text scaled").toBeGreaterThan(12.5);
          await expectSurfaceContained(page, "#oc-toast");
        }
        await page.locator("#oc-history-back").click();
        await page.waitForTimeout(100);

        if (theme === "midnight") {
          // Restore confirmation / backup card with large text.
          const fixture = {
            format: "opencalc-backup-v1",
            exportedAt: "2026-12-16T09:00:00.000Z",
            appVersion: "2.0.0",
            settings: { model: "fx-991ex", chromeTheme: "midnight" },
            workbench: { history: [{ label: "1+1", text: "2" }], vars: {}, userFuncs: {} },
          };
          const fixturePath = testInfo.outputPath(`backup-large-${viewport.width}.json`);
          await writeFile(fixturePath, JSON.stringify(fixture), "utf8");
          const importBtn = page.locator('[data-oc-action="backup-import"]');
          await importBtn.scrollIntoViewIfNeeded();
          const [chooser] = await Promise.all([page.waitForEvent("filechooser"), importBtn.click()]);
          await chooser.setFiles(fixturePath);
          await expect(page.locator(".oc-restore-card")).toBeVisible();
          await expectSurfaceContained(page, "#oc-sheet");
          await page.locator('[data-oc-action="backup-restore-cancel"]').click();
          await page.waitForTimeout(100);
        }

        await closeSettings(page);

        // Quick switch mini-sheet.
        await longPressGear(page);
        await expect(page.locator("#oc-quick-sheet")).toBeVisible();
        await expectSurfaceContained(page, "#oc-quick-sheet");
        expect(await fontPx(".oc-quick-head h2"), "quick sheet title scaled").toBeGreaterThan(17);
        await page.locator("#oc-quick-done").click();
        await expect(page.locator("#oc-quick-sheet")).toBeHidden();

        // Result bar via long-press LCD.
        await longPressLcd(page);
        await expect(page.locator("#oc-result-bar")).toBeVisible();
        await expectSurfaceContained(page, "#oc-result-bar");
        expect(await fontPx(".oc-result-action"), "result action text scaled").toBeGreaterThan(11.5);
        await page.locator('[data-result-action="close"]').click();
        await expect(page.locator("#oc-result-bar")).toBeHidden();

        // Tips card (reopened from Settings -> About).
        await openSettings(page);
        const tipsBtn = page.locator('[data-oc-action="tips-open"]');
        await scrollIntoView(tipsBtn);
        await tipsBtn.click();
        const tips = page.locator("#oc-tips");
        await expect(tips).toBeVisible();
        await expect(tips).toHaveClass(/oc-show/);
        await expectSurfaceContained(page, "#oc-tips");
        await expect(tips).toHaveCSS("color", expectedTipsColor[theme]);
        expect(await fontPx("#oc-tips-title"), "tips title scaled").toBeGreaterThan(19);
        expect(await fontPx("#oc-tips-got-it"), "tips button scaled").toBeGreaterThan(13.5);
        await page.locator("#oc-tips-got-it").click();
        await expect(tips).toBeHidden();
        await expectNoPageOverflow(page);
      }
    }
  });

  test("prefers-reduced-motion disables key bounce and shell transitions", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockReleaseApi(page);
    await seedSettings(page, { tipsSeen: true });
    await page.goto(SHELL_URL);
    expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);

    const key = page.locator('#keypad button[data-key="7"]');
    const box = (await key.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(40);
    expect(await key.getAttribute("class")).not.toMatch(/oc-key-press|oc-key-release/);
    expect(await key.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await key.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    await page.mouse.up();
    await page.waitForTimeout(40);
    expect(await key.getAttribute("class")).not.toMatch(/oc-key-press|oc-key-release/);
    expect(await page.locator("#expression").inputValue()).toContain("7");

    const durations = (selector: string) =>
      page.locator(selector).first().evaluate((el) => {
        const cs = getComputedStyle(el);
        return { transition: cs.transitionDuration, animation: cs.animationName };
      });
    const gear = await durations("#oc-settings-btn");
    expect(gear.transition.split(",").every((v) => v.trim() === "0s")).toBe(true);
    await openSettings(page);
    const sheet = await durations("#oc-sheet");
    expect(sheet.transition.split(",").every((v) => v.trim() === "0s")).toBe(true);
    const btn = await durations("#oc-sheet .oc-btn");
    expect(btn.transition.split(",").every((v) => v.trim() === "0s")).toBe(true);
    expect(await page.locator("html").evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).not.toBe("smooth");
  });

  test("calculator keys bounce on press/release using transform only with no layout shift", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    // High keeps WAAPI key bounce; Auto may resolve Balanced on low-core CI hosts.
    await seedSettings(page, { tipsSeen: true, performanceMode: "high" });
    await page.goto(SHELL_URL);

    const key7 = page.locator('#keypad button[data-key="7"]');
    const key8 = page.locator('#keypad button[data-key="8"]');
    const layout = (locator: typeof key7) =>
      locator.evaluate((el) => ({
        offsetWidth: (el as HTMLElement).offsetWidth,
        offsetHeight: (el as HTMLElement).offsetHeight,
        offsetLeft: (el as HTMLElement).offsetLeft,
        offsetTop: (el as HTMLElement).offsetTop,
      }));

    const beforeLayout7 = await layout(key7);
    const beforeLayout8 = await layout(key8);
    const beforeBox7 = (await key7.boundingBox())!;
    const beforeBox8 = (await key8.boundingBox())!;
    const beforeKeypad = (await page.locator("#keypad").boundingBox())!;
    const beforeDevice = (await page.locator(".device").boundingBox())!;

    await page.mouse.move(beforeBox7.x + beforeBox7.width / 2, beforeBox7.y + beforeBox7.height / 2);
    await page.mouse.down();
    await expect
      .poll(() => key7.evaluate((el) => el.getAnimations().length > 0))
      .toBe(true);
    await expect
      .poll(async () => {
        const t = await key7.evaluate((el) => getComputedStyle(el).transform);
        const m = /matrix\(([^,]+)/.exec(t);
        return m ? Number(m[1]) : 1;
      })
      .toBeLessThan(0.99);
    const pressedTransform = await key7.evaluate((el) => getComputedStyle(el).transform);
    expect(pressedTransform).not.toBe("none");
    const pressedScale = Number(/matrix\(([^,]+)/.exec(pressedTransform)?.[1] || "1");
    expect(pressedScale).toBeLessThan(1);
    expect(await layout(key7)).toEqual(beforeLayout7);
    expect(await layout(key8)).toEqual(beforeLayout8);
    const duringKeypad = (await page.locator("#keypad").boundingBox())!;
    const duringDevice = (await page.locator(".device").boundingBox())!;
    expect(duringKeypad).toEqual(beforeKeypad);
    expect(duringDevice).toEqual(beforeDevice);
    expect(await key8.boundingBox()).toEqual(beforeBox8);
    await expect
      .poll(async () => (await key7.boundingBox())!.width)
      .toBeLessThan(beforeBox7.width * 0.99);
    const duringBox7 = (await key7.boundingBox())!;
    expect(duringBox7.width).toBeLessThan(beforeBox7.width * 0.99);

    // Spy on the key's WAAPI calls so the short release animation cannot be
    // missed under CI load between two round-trips.
    await key7.evaluate((el) => {
      (window as any).__ocAnim = [];
      const target = el as HTMLElement & { animate: typeof el.animate };
      const original = target.animate.bind(target);
      target.animate = function (keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
        const frames = Array.isArray(keyframes) ? keyframes.length : 0;
        const duration =
          typeof options === "number" ? options : typeof options?.duration === "number" ? options.duration : 0;
        (window as any).__ocAnim.push({ frames, duration });
        return original(keyframes as any, options as any);
      };
    });
    await page.mouse.up();
    await expect
      .poll(() => page.evaluate(() => ((window as any).__ocAnim as any[]).slice()))
      .toContainEqual({ frames: 4, duration: 210 });
    expect(await layout(key7)).toEqual(beforeLayout7);
    // Normal click still reached the calculator.
    await expect(page.locator("#expression")).toHaveValue("7");

    await expect.poll(() => key7.evaluate((el) => el.getAnimations().length), { timeout: 3000 }).toBe(0);
    expect(await key7.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    expect(await layout(key7)).toEqual(beforeLayout7);
    const afterBox7 = (await key7.boundingBox())!;
    expect(afterBox7.x).toBeCloseTo(beforeBox7.x, 1);
    expect(afterBox7.y).toBeCloseTo(beforeBox7.y, 1);
    expect(afterBox7.width).toBeCloseTo(beforeBox7.width, 1);
    expect(afterBox7.height).toBeCloseTo(beforeBox7.height, 1);

    // Keyboard activation (Space on a focused key) uses the same WAAPI bounce.
    await key8.evaluate((el) => (el as HTMLElement).focus());
    await page.keyboard.down(" ");
    await expect
      .poll(() => key8.evaluate((el) => el.getAnimations().length > 0))
      .toBe(true);
    expect(await layout(key8)).toEqual(beforeLayout8);
    await page.keyboard.up(" ");
    await expect.poll(() => key8.evaluate((el) => el.getAnimations().length), { timeout: 3000 }).toBe(0);
    expect(await layout(key8)).toEqual(beforeLayout8);
  });

  test("Performance modes Lite / Balanced / High switch rendering, motion and persist", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await seedSettings(page, {
      tipsSeen: true,
      performanceMode: "high",
      autoUpdateCheck: false,
    });
    const tracker = trackPageErrors(page);
    await page.goto(SHELL_URL);
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-oc-perf", "high");
    await expect(page.locator("html")).toHaveAttribute("data-oc-static", "false");

    // Switch to Lite from Settings -> Display -> Performance mode.
    await openSettings(page);
    const perfGrid = page.locator(".oc-perf-grid");
    await scrollIntoView(perfGrid);
    const perfRow = perfGrid.locator("xpath=..");
    await expect(perfRow.locator(".oc-value")).toHaveText("High");
    await expect(perfGrid.locator('.oc-perf-opt[data-id="high"]')).toHaveAttribute("aria-pressed", "true");
    await expect(perfGrid.locator(".oc-perf-opt")).toHaveCount(4);
    await perfGrid.locator('.oc-perf-opt[data-id="lite"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-oc-perf", "lite");
    await expect(page.locator("html")).toHaveAttribute("data-oc-static", "true");
    await expect(perfGrid.locator('.oc-perf-opt[data-id="lite"]')).toHaveAttribute("aria-pressed", "true");
    await expect(perfRow.locator(".oc-value")).toHaveText("Lite");
    expect((await readStoredSettings(page)).performanceMode).toBe("lite");

    // Expensive visuals are off while Lite is active.
    const liteStyles = await page.evaluate(() => {
      const backdrop = document.querySelector(".oc-sheet-backdrop") as HTMLElement;
      const deviceWrap = document.querySelector(".device-wrap") as HTMLElement;
      const sheet = document.querySelector("#oc-sheet") as HTMLElement;
      const lcd = document.querySelector(".lcd") as HTMLElement;
      const key = document.querySelector('#keypad button[data-key="7"]') as HTMLElement;
      return {
        backdropFilter: getComputedStyle(backdrop).backdropFilter,
        deviceFilter: getComputedStyle(deviceWrap).filter,
        sheetTransition: getComputedStyle(sheet).transitionDuration,
        lcdMesh: getComputedStyle(lcd, "::before").display,
        keyTransition: getComputedStyle(key).transitionDuration,
      };
    });
    expect(liteStyles.backdropFilter).toBe("none");
    expect(liteStyles.deviceFilter).toBe("none");
    expect(liteStyles.lcdMesh).toBe("none");
    expect(liteStyles.sheetTransition.split(",").every((v) => v.trim() === "0s")).toBe(true);
    expect(liteStyles.keyTransition.split(",").every((v) => v.trim() === "0s")).toBe(true);

    // v2.5.0/v2.6.0: static pre-rendered chassis bitmap loads on .device::before
    // for the current model/theme instead of painting gradients/shadows in DOM.
    const readChassis = async () =>
      page.locator(".device").evaluate(async (el) => {
        const raw = getComputedStyle(el, "::before").backgroundImage;
        const url = /url\("([^"]+)"\)/.exec(raw)?.[1] || "";
        if (!url) return { url, width: 0, content: getComputedStyle(el, "::before").content };
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => {});
        return { url, width: img.naturalWidth, content: getComputedStyle(el, "::before").content };
      });
    const liteChassis = await readChassis();
    expect(liteChassis.url).toContain("/web/lite/");
    expect(liteChassis.width).toBe(900);

    // Keys still work with no WAAPI bounce in Lite mode.
    await closeSettings(page);
    const key7 = page.locator('#keypad button[data-key="7"]');
    const box = (await key7.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    expect(await key7.evaluate((el) => el.getAnimations().length)).toBe(0);
    await page.mouse.up();
    await expect(page.locator("#expression")).toHaveValue("7");

    // Lite persists across reload.
    await page.reload();
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-oc-perf", "lite");
    await expect(page.locator("html")).toHaveAttribute("data-oc-static", "true");

    // Balanced: static chassis bitmap + no full-screen blur, but shell motion
    // stays enabled; key-face bounce stays off (baked into the bitmap).
    await openSettings(page);
    const perfGridBalanced = page.locator(".oc-perf-grid");
    await scrollIntoView(perfGridBalanced);
    await perfGridBalanced.locator('.oc-perf-opt[data-id="balanced"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-oc-perf", "balanced");
    await expect(page.locator("html")).toHaveAttribute("data-oc-static", "true");
    await expect(perfGridBalanced.locator("xpath=..").locator(".oc-value")).toHaveText("Balanced");
    expect((await readStoredSettings(page)).performanceMode).toBe("balanced");
    const balancedChassis = await readChassis();
    expect(balancedChassis.url).toContain("/web/lite/");
    expect(balancedChassis.width).toBe(900);
    const balancedStyles = await page.evaluate(() => {
      const backdrop = document.querySelector(".oc-sheet-backdrop") as HTMLElement;
      const sheet = document.querySelector("#oc-sheet") as HTMLElement;
      return {
        backdropFilter: getComputedStyle(backdrop).backdropFilter,
        sheetTransition: getComputedStyle(sheet).transitionDuration,
      };
    });
    expect(balancedStyles.backdropFilter).toBe("none");
    expect(
      balancedStyles.sheetTransition.split(",").some((v) => parseFloat(v) > 0)
    ).toBe(true);
    await closeSettings(page);
    // Clear the expression restored from the previous reload before pressing 7.
    await page.locator('#keypad button[data-key="ac"]').click();
    await expect(page.locator("#expression")).toHaveValue("");
    const key7Balanced = page.locator('#keypad button[data-key="7"]');
    const boxBalanced = (await key7Balanced.boundingBox())!;
    await page.mouse.move(boxBalanced.x + boxBalanced.width / 2, boxBalanced.y + boxBalanced.height / 2);
    await page.mouse.down();
    expect(await key7Balanced.evaluate((el) => el.getAnimations().length)).toBe(0);
    await page.mouse.up();
    await expect(page.locator("#expression")).toHaveValue("7");

    // Switching back to High restores live-DOM effects and WAAPI bounce.
    await openSettings(page);
    const perfGrid2 = page.locator(".oc-perf-grid");
    await scrollIntoView(perfGrid2);
    await perfGrid2.locator('.oc-perf-opt[data-id="high"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-oc-perf", "high");
    await expect(page.locator("html")).toHaveAttribute("data-oc-static", "false");
    const fullBackdrop = await page.locator(".oc-sheet-backdrop").evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(fullBackdrop).toContain("blur");
    const highChassis = await readChassis();
    expect(highChassis.url).toBe("");
    await closeSettings(page);
    const key7Again = page.locator('#keypad button[data-key="7"]');
    const box2 = (await key7Again.boundingBox())!;
    await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
    await page.mouse.down();
    await expect.poll(() => key7Again.evaluate((el) => el.getAnimations().length > 0)).toBe(true);
    await page.mouse.up();
    await expect.poll(() => key7Again.evaluate((el) => el.getAnimations().length), { timeout: 3000 }).toBe(0);

    expect(tracker.errors).toEqual([]);
  });
});
