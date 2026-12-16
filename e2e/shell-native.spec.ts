import { expect, test, type Page } from "@playwright/test";
import { nativeMockInit, type NativeCall } from "./native-mock";
import {
  NATIVE_URL,
  closeSettings,
  computeOneThird,
  longPressLcd,
  mockReleaseApi,
  openSettings,
  readStoredSettings,
  scrollIntoView,
  seedSettings,
  trackPageErrors,
} from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

async function nativeCalls(page: Page): Promise<NativeCall[]> {
  return page.evaluate(() => (window as any).__nativeCalls as NativeCall[]);
}

async function callsFor(page: Page, plugin: string, method: string): Promise<NativeCall[]> {
  return (await nativeCalls(page)).filter((c) => c.plugin === plugin && c.method === method);
}

test.describe("native shell with Capacitor mock (/www/index.html)", () => {
  test("boot calls widget/system bars/keep-awake, registers listeners and handles Tips with Android back", async ({
    page,
  }) => {
    await mockReleaseApi(page);
    await page.addInitScript(nativeMockInit);
    const tracker = trackPageErrors(page);
    await page.goto(NATIVE_URL);
    await expect(page.locator("#oc-settings-btn")).toBeVisible();

    // Boot-time native calls.
    await expect
      .poll(async () => (await nativeCalls(page)).map((c) => `${c.plugin}.${c.method}`))
      .toEqual(
        expect.arrayContaining([
          "AppUpdater.getAppVersion",
          "OpenCalcWidget.setTheme",
          "SystemBars.setStyle",
          "SystemBars.show",
          "Chrome.setKeepAwake",
        ])
      );
    expect(await callsFor(page, "OpenCalcWidget", "setTheme")).toContainEqual(
      expect.objectContaining({ options: { theme: "midnight" } })
    );
    expect(await callsFor(page, "SystemBars", "setStyle")).toContainEqual(
      expect.objectContaining({ options: { style: "DARK" } })
    );
    expect(await callsFor(page, "SystemBars", "show")).toContainEqual(
      expect.objectContaining({ options: { bar: "StatusBar" } })
    );
    expect(await callsFor(page, "Chrome", "setKeepAwake")).toContainEqual(
      expect.objectContaining({ options: { enabled: false } })
    );
    const listeners = await page.evaluate(() => (window as any).__nativeListeners as string[]);
    expect(listeners).toEqual(expect.arrayContaining(["App.backButton", "AppUpdater.downloadProgress"]));

    // Fresh storage: Tips appear once after boot; Android back closes them first.
    const tips = page.locator("#oc-tips");
    await expect(tips).toBeVisible({ timeout: 5000 });
    await expect(tips).toHaveAttribute("role", "dialog");
    await expect(tips).toHaveAttribute("aria-modal", "true");
    await page.evaluate(() => (window as any).__emitBack());
    await expect(tips).toBeHidden();
    expect((await readStoredSettings(page)).tipsSeen).toBe(true);
    // Back consumed by Tips: no minimize call yet, focus restored to gear.
    expect(await callsFor(page, "App", "minimizeApp")).toHaveLength(0);
    await expect(page.locator("#oc-settings-btn")).toBeFocused();

    // With no overlay open, back minimizes the app.
    await page.evaluate(() => (window as any).__emitBack());
    await expect.poll(async () => (await callsFor(page, "App", "minimizeApp")).length).toBe(1);

    // Native installed version is read from AppUpdater.getAppVersion.
    await openSettings(page);
    await expect(page.locator("#oc-sheet")).toContainText("v2.0.0 (build 10)");
    await expect(page.locator("#oc-sheet")).toContainText("OpenCalc 991-EX · v2.0.0");
    await expect(page.locator("#oc-sheet")).toContainText("You're up to date");

    // Closing Settings keeps the back button listener quiet, then minimizes.
    await closeSettings(page);
    await page.evaluate(() => (window as any).__emitBack());
    await expect.poll(async () => (await callsFor(page, "App", "minimizeApp")).length).toBe(2);

    expect(tracker.errors).toEqual([]);
  });

  test("theme + keep-awake native calls, Backup.exportJson and Share.shareText", async ({ page }) => {
    await mockReleaseApi(page);
    await page.addInitScript(nativeMockInit);
    await seedSettings(page, { tipsSeen: true });
    const tracker = trackPageErrors(page);
    await page.goto(NATIVE_URL);
    await expect(page.locator("#oc-settings-btn")).toBeVisible();
    await openSettings(page);

    // Theme switch updates SystemBars style + widget theme.
    await page.locator('.oc-theme-opt[data-id="light"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-oc-theme", "light");
    await expect
      .poll(async () => (await callsFor(page, "OpenCalcWidget", "setTheme")).map((c) => c.options.theme))
      .toContain("light");
    await expect
      .poll(async () => (await callsFor(page, "SystemBars", "setStyle")).map((c) => c.options.style))
      .toContain("LIGHT");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#eef1f7");

    // Keep screen awake toggles Chrome.setKeepAwake.
    const keepAwake = page.locator('.oc-switch[data-key="keepAwake"]');
    await scrollIntoView(keepAwake);
    await keepAwake.click();
    await expect(page.locator('.oc-switch[data-key="keepAwake"]')).toHaveAttribute("aria-checked", "true");
    await expect
      .poll(async () => (await callsFor(page, "Chrome", "setKeepAwake")).map((c) => c.options.enabled))
      .toContain(true);
    expect((await readStoredSettings(page)).keepAwake).toBe(true);

    await page.locator('.oc-switch[data-key="keepAwake"]').click();
    await expect(page.locator('.oc-switch[data-key="keepAwake"]')).toHaveAttribute("aria-checked", "false");
    const keepCalls = await callsFor(page, "Chrome", "setKeepAwake");
    expect(keepCalls[keepCalls.length - 1].options.enabled).toBe(false);

    // Backup export goes through native Backup.exportJson with a validated payload.
    await page.locator('[data-oc-action="backup-export"]').scrollIntoViewIfNeeded();
    await page.locator('[data-oc-action="backup-export"]').click();
    await expect.poll(async () => (await callsFor(page, "Backup", "exportJson")).length).toBe(1);
    const exportCall = (await callsFor(page, "Backup", "exportJson"))[0];
    expect(exportCall.options.filename).toMatch(/^opencalc-backup-\d{8}\.json$/);
    const payload = JSON.parse(exportCall.options.content);
    expect(payload.format).toBe("opencalc-backup-v1");
    expect(payload.settings.tipsSeen).toBe(true);
    expect(payload.settings.uiTextSize).toBe("normal");
    await expect(page.locator("#oc-toast")).toHaveText("Backup saved");

    // Share result goes through native Share.shareText with the exact result.
    await closeSettings(page);
    await computeOneThird(page);
    await longPressLcd(page);
    await expect(page.locator("#oc-result-bar")).toBeVisible();
    await page.locator("#oc-result-share").click();
    await expect.poll(async () => (await callsFor(page, "Share", "shareText")).length).toBe(1);
    const shareCall = (await callsFor(page, "Share", "shareText"))[0];
    expect(shareCall.options).toEqual({ text: "1/3", title: "OpenCalc result" });
    await expect(page.locator("#oc-result-bar")).toBeHidden();

    expect(tracker.errors).toEqual([]);
  });
});
