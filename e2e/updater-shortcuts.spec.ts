import { expect, test, type Page } from "@playwright/test";
import { nativeMockInit, type NativeCall } from "./native-mock";
import {
  NATIVE_URL,
  closeSettings,
  mockReleaseApi,
  openSettings,
  readStoredSettings,
  seedSettings,
  trackPageErrors,
} from "./helpers";

const RELEASE_CERT = "3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a";
const DEBUG_CERT = "ab".repeat(32);
const NEW_DIGEST = "cd".repeat(32);

const NEW_RELEASE = {
  tag_name: "v9.9.9",
  html_url: "https://github.com/Atik203/OpenCalc-Android/releases/tag/v9.9.9",
  body: "# OpenCalc 9.9.9\n\n- Test release notes",
  assets: [
    {
      name: "OpenCalc-9.9.9-release.apk",
      size: 2130000,
      browser_download_url:
        "https://github.com/Atik203/OpenCalc-Android/releases/download/v9.9.9/OpenCalc-9.9.9-release.apk",
      digest: "sha256:" + NEW_DIGEST,
    },
  ],
};

test.use({ viewport: { width: 390, height: 844 } });

async function nativeCalls(page: Page): Promise<NativeCall[]> {
  return page.evaluate(() => (window as any).__nativeCalls as NativeCall[]);
}

async function callsFor(page: Page, plugin: string, method: string): Promise<NativeCall[]> {
  return (await nativeCalls(page)).filter((c) => c.plugin === plugin && c.method === method);
}

async function setNativeResponse(page: Page, key: string, value: unknown): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      (window as any).__nativeResponses[key] = value;
    },
    { key, value }
  );
}

test.describe("launcher shortcuts and signing-mismatch updater (native mock)", () => {
  test("pending and warm shortcut events open History, Quick switch and manual update check", async ({
    page,
  }) => {
    await mockReleaseApi(page, NEW_RELEASE);
    await page.addInitScript(nativeMockInit);
    await setNativeResponse(page, "Shortcuts.getPendingAction", { action: "history" });
    await seedSettings(page, { tipsSeen: true, autoUpdateCheck: false });
    const tracker = trackPageErrors(page);
    await page.goto(NATIVE_URL);

    // Cold-start pending action opens Settings directly on the History view.
    await expect(page.locator("#oc-sheet")).toBeVisible();
    await expect(page.locator("#oc-history-back")).toBeVisible();
    expect(
      (await nativeCalls(page)).some((c) => c.plugin === "Shortcuts" && c.method === "getPendingAction")
    ).toBe(true);
    await closeSettings(page);

    // Warm shortcut event: Quick switch opens the mini-sheet (even from closed Settings).
    await page.evaluate(() => (window as any).__emitNative("Shortcuts", "shortcut", { action: "quick_switch" }));
    await expect(page.locator("#oc-quick-sheet")).toBeVisible();
    await expect(page.locator("#oc-quick-sheet")).toHaveClass(/oc-show/);
    await page.keyboard.press("Escape");
    await expect(page.locator("#oc-quick-sheet")).toBeHidden();

    // Warm shortcut event: Check for updates opens Settings → Updates and runs a manual check.
    await page.evaluate(() =>
      (window as any).__emitNative("Shortcuts", "shortcut", { action: "check_updates" })
    );
    await expect(page.locator("#oc-sheet")).toBeVisible();
    await expect(page.locator("#oc-toast")).toHaveText("Update available: v9.9.9", { timeout: 5000 });
    await expect(page.locator("#oc-sheet")).toContainText("v9.9.9");
    await expect(page.locator('[data-oc-action="install-update"]')).toBeVisible();
    expect((await readStoredSettings(page)).lastUpdateCheck).toBeGreaterThan(0);

    // Unknown actions are ignored without errors.
    await page.evaluate(() =>
      (window as any).__emitNative("Shortcuts", "shortcut", { action: "unknown_action" })
    );
    await page.waitForTimeout(150);
    expect(tracker.errors).toEqual([]);
  });

  test("debug build shows package-conflict migration card and saves the APK to Downloads", async ({
    page,
  }) => {
    await mockReleaseApi(page, NEW_RELEASE);
    await page.addInitScript(nativeMockInit);
    await setNativeResponse(page, "AppUpdater.getAppVersion", {
      versionName: "1.8.0",
      versionCode: 9,
      debuggable: true,
      signerSha256: DEBUG_CERT,
    });
    await setNativeResponse(page, "AppUpdater.saveApkToDownloads", {
      ok: true,
      displayName: "OpenCalc-9.9.9-release.apk",
      location: "Downloads",
    });
    await seedSettings(page, { tipsSeen: true, autoUpdateCheck: false });
    const tracker = trackPageErrors(page);
    await page.goto(NATIVE_URL);
    await openSettings(page);

    await expect(page.locator("#oc-sheet")).toContainText("Debug build");
    await page.locator('[data-oc-action="check-updates"]').click();

    const card = page.locator('.oc-migration-card[data-oc-migration="true"]');
    await expect(card).toBeVisible({ timeout: 5000 });
    await expect(card).toContainText("Package conflict — different signing key");
    await expect(card).toContainText("debug build");
    await expect(card.locator("[data-oc-migration-steps] li")).toHaveCount(5);
    await expect(page.locator('[data-oc-action="install-update"]')).toHaveCount(0);

    await card.locator('[data-oc-action="save-apk"]').click();
    await expect
      .poll(async () => (await callsFor(page, "AppUpdater", "downloadAndInstall")).length)
      .toBe(1);
    const downloadCall = (await callsFor(page, "AppUpdater", "downloadAndInstall"))[0];
    expect(downloadCall.options).toMatchObject({
      url: NEW_RELEASE.assets[0].browser_download_url,
      sha256: NEW_DIGEST,
      install: false,
    });

    await expect
      .poll(async () => (await callsFor(page, "AppUpdater", "saveApkToDownloads")).length)
      .toBe(1);
    const saveCall = (await callsFor(page, "AppUpdater", "saveApkToDownloads"))[0];
    expect(saveCall.options).toEqual({
      version: "9.9.9",
      filename: "OpenCalc-9.9.9-release.apk",
    });
    await expect(card.locator('[data-oc-saved="true"]')).toContainText("Saved OpenCalc-9.9.9-release.apk");
    await expect(page.locator("#oc-toast")).toContainText("Saved OpenCalc-9.9.9-release.apk");
    expect(tracker.errors).toEqual([]);
  });

  test("release build keeps the normal download-and-install update flow", async ({ page }) => {
    await mockReleaseApi(page, NEW_RELEASE);
    await page.addInitScript(nativeMockInit);
    await setNativeResponse(page, "AppUpdater.getAppVersion", {
      versionName: "2.0.0",
      versionCode: 10,
      debuggable: false,
      signerSha256: RELEASE_CERT,
    });
    await seedSettings(page, { tipsSeen: true, autoUpdateCheck: false });
    const tracker = trackPageErrors(page);
    await page.goto(NATIVE_URL);
    await openSettings(page);

    await expect(page.locator("#oc-sheet")).not.toContainText("Debug build");
    await page.locator('[data-oc-action="check-updates"]').click();
    const install = page.locator('[data-oc-action="install-update"]');
    await expect(install).toBeVisible({ timeout: 5000 });
    await expect(page.locator(".oc-migration-card")).toHaveCount(0);

    await install.click();
    await expect
      .poll(async () => (await callsFor(page, "AppUpdater", "downloadAndInstall")).length)
      .toBe(1);
    const call = (await callsFor(page, "AppUpdater", "downloadAndInstall"))[0];
    expect(call.options).toEqual({
      url: NEW_RELEASE.assets[0].browser_download_url,
      sha256: NEW_DIGEST,
    });
    await expect(page.locator("#oc-sheet")).toContainText(/Verified|Installer/i, { timeout: 5000 });
    expect(await callsFor(page, "AppUpdater", "saveApkToDownloads")).toHaveLength(0);
    expect(tracker.errors).toEqual([]);
  });
});
