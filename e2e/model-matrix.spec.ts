import { expect, test } from "@playwright/test";
import { SHELL_URL, mockReleaseApi, seedSettings, trackPageErrors } from "./helpers";

interface ModelGroup {
  id: string;
  name: string;
  editions: Array<{ id: string; name: string }>;
}

// All 11 model x edition combinations (ids match CALCULATOR_MODELS).
const MODELS: ModelGroup[] = [
  {
    id: "fx-991ex",
    name: "fx-991EX",
    editions: [
      { id: "black-white", name: "Black" },
      { id: "blue", name: "Blue" },
      { id: "pink", name: "Pink" },
    ],
  },
  {
    id: "fx-991cw",
    name: "fx-991CW",
    editions: [
      { id: "black-white", name: "Black" },
      { id: "pink", name: "Pink" },
    ],
  },
  {
    id: "fx-991es-plus",
    name: "fx-991ES PLUS",
    editions: [
      { id: "black-white", name: "Black" },
      { id: "blue", name: "Blue" },
      { id: "pink", name: "Pink" },
      { id: "classic", name: "Classic" },
    ],
  },
  {
    id: "fx-100ms",
    name: "fx-100MS",
    editions: [
      { id: "black-white", name: "Black" },
      { id: "classic", name: "Classic" },
    ],
  },
];

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 320, height: 568 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`model matrix at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("all 11 model x edition combos fit without overflow or key collisions", async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await mockReleaseApi(page);
      // Force High so the live-DOM key bounce assertions are deterministic on
      // any CI runner (Auto can legitimately resolve Balanced on 4-core hosts).
      await seedSettings(page, {
        tipsSeen: true,
        model: "fx-991ex",
        chromeTheme: "midnight",
        performanceMode: "high",
      });
      const tracker = trackPageErrors(page);
      await page.goto(SHELL_URL);
      await expect(page.locator("#oc-settings-btn")).toBeVisible();
      await expect(page.locator("body")).toHaveAttribute("data-model", "fx-991ex");

      const sheet = page.locator("#oc-sheet");

      for (const model of MODELS) {
        for (const edition of model.editions) {
          const combo = `${model.name} ${edition.name} (${model.id}/${edition.id})`;

          if (!(await sheet.isVisible())) {
            await page.locator("#oc-settings-btn").click();
            await expect(sheet).toBeVisible();
          }

          // Switch via Settings (real UI controls), verifying aria-pressed sync.
          const modelBtn = page.locator(`.oc-model[data-id="${model.id}"]`);
          if ((await modelBtn.getAttribute("aria-pressed")) !== "true") {
            await modelBtn.click();
          }
          await expect(page.locator("body"), `${combo} model`).toHaveAttribute("data-model", model.id);
          await expect(page.locator(`.oc-model[data-id="${model.id}"]`)).toHaveAttribute(
            "aria-pressed",
            "true"
          );

          const editionBtn = page.locator(`.oc-edition[data-id="${edition.id}"]`);
          if ((await editionBtn.getAttribute("aria-pressed")) !== "true") {
            await editionBtn.click();
          }
          await expect(page.locator("body"), `${combo} edition`).toHaveAttribute(
            "data-theme",
            edition.id
          );
          await expect(page.locator(`.oc-edition[data-id="${edition.id}"]`)).toHaveAttribute(
            "aria-pressed",
            "true"
          );

          await page.locator("#oc-sheet-close").click();
          await expect(sheet).toBeHidden();

          const report = await page.evaluate(() => {
            const doc = document.documentElement;
            const device = document.querySelector(".device") as HTMLElement;
            const dr = device.getBoundingClientRect();
            const gear = document.getElementById("oc-settings-btn") as HTMLElement;
            const gr = gear.getBoundingClientRect();
            const brand = document.getElementById("brand-text") as HTMLElement;
            const keys = Array.from(
              document.querySelectorAll("#keypad button[data-key]")
            ) as HTMLElement[];
            const keyProblems: string[] = [];
            for (const k of keys) {
              const r = k.getBoundingClientRect();
              const id = k.dataset.key || "?";
              if (!(r.width > 0 && r.height > 0)) keyProblems.push(id + ":empty");
              if (
                r.left < dr.left - 1 ||
                r.right > dr.right + 1 ||
                r.top < dr.top - 1 ||
                r.bottom > dr.bottom + 1
              ) {
                keyProblems.push(id + ":outside-device");
              }
              // Key-face content must fit inside its own button (no clipped/overflowing glyphs).
              if (k.scrollWidth > k.clientWidth + 1 || k.scrollHeight > k.clientHeight + 1) {
                keyProblems.push(id + ":face-overflow");
              }
            }
            const labelProblems: string[] = [];
            document.querySelectorAll("#keypad .legend, #keypad .sub-legend").forEach((el) => {
              const r = el.getBoundingClientRect();
              if (r.width === 0 && r.height === 0) return;
              if (
                r.left < dr.left - 2 ||
                r.right > dr.right + 2 ||
                r.top < dr.top - 2 ||
                r.bottom > dr.bottom + 2
              ) {
                labelProblems.push(
                  (el.textContent || "").trim().slice(0, 18) || String(el.className).slice(0, 18)
                );
              }
            });
            return {
              innerWidth: window.innerWidth,
              innerHeight: window.innerHeight,
              docScrollWidth: doc.scrollWidth,
              docClientWidth: doc.clientWidth,
              bodyScrollWidth: document.body.scrollWidth,
              device: {
                left: dr.left,
                top: dr.top,
                right: dr.right,
                bottom: dr.bottom,
                width: dr.width,
                height: dr.height,
              },
              gear: { width: gr.width, height: gr.height, left: gr.left, top: gr.top, right: gr.right, bottom: gr.bottom },
              gearInBrand: brand.contains(gear),
              brandText: (brand.textContent || "").trim(),
              keyCount: keys.length,
              keyProblems,
              labelProblems,
            };
          });

          // No horizontal page overflow.
          expect(report.docScrollWidth, `${combo}: document scrollWidth`).toBeLessThanOrEqual(
            report.innerWidth + 1
          );
          expect(report.bodyScrollWidth, `${combo}: body scrollWidth`).toBeLessThanOrEqual(
            report.innerWidth + 1
          );
          expect(report.docScrollWidth, `${combo}: doc scrollWidth vs client`).toBeLessThanOrEqual(
            report.docClientWidth + 1
          );

          // Calculator stays inside the viewport.
          expect(report.device.left, `${combo}: device left`).toBeGreaterThanOrEqual(-1);
          expect(report.device.top, `${combo}: device top`).toBeGreaterThanOrEqual(-1);
          expect(report.device.right, `${combo}: device right`).toBeLessThanOrEqual(
            report.innerWidth + 1
          );
          expect(report.device.bottom, `${combo}: device bottom`).toBeLessThanOrEqual(
            report.innerHeight + 1
          );
          expect(report.device.width, `${combo}: device width`).toBeGreaterThan(100);
          expect(report.device.height, `${combo}: device height`).toBeGreaterThan(200);

          // CASI⚙ gear remains present inside the brand wordmark and visible inside the device.
          expect(report.gearInBrand, `${combo}: gear inside #brand-text`).toBe(true);
          expect(report.brandText, `${combo}: CASI wordmark`).toContain("CASI");
          expect(report.gear.width, `${combo}: gear width`).toBeGreaterThan(0);
          expect(report.gear.height, `${combo}: gear height`).toBeGreaterThan(0);
          expect(report.gear.left, `${combo}: gear left`).toBeGreaterThanOrEqual(report.device.left - 1);
          expect(report.gear.right, `${combo}: gear right`).toBeLessThanOrEqual(report.device.right + 1);
          expect(report.gear.top, `${combo}: gear top`).toBeGreaterThanOrEqual(report.device.top - 1);
          expect(report.gear.bottom, `${combo}: gear bottom`).toBeLessThanOrEqual(
            report.device.bottom + 1
          );

          // Every keypad button has a real box inside the device and no face text overflow.
          expect(report.keyCount, `${combo}: key count`).toBeGreaterThanOrEqual(45);
          expect(report.keyProblems, `${combo}: keypad button boxes`).toEqual([]);
          expect(report.labelProblems, `${combo}: legend bounds`).toEqual([]);

          // Pressing a key animates via transform only: layout boxes and device/keypad rects stay put.
          // "ac" exists (same data-key) on every model, including fx-991CW/fx-100MS.
          const key = page.locator('#keypad button[data-key="ac"]');
          const keyBox = (await key.boundingBox())!;
          const keyLayout = () =>
            key.evaluate((el) => ({
              offsetWidth: (el as HTMLElement).offsetWidth,
              offsetHeight: (el as HTMLElement).offsetHeight,
              offsetLeft: (el as HTMLElement).offsetLeft,
              offsetTop: (el as HTMLElement).offsetTop,
            }));
          const layoutBefore = await keyLayout();
          const deviceBefore = await page.locator(".device").boundingBox();
          const keypadBefore = await page.locator("#keypad").boundingBox();

          await page.mouse.move(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height / 2);
          await page.mouse.down();
          await expect
            .poll(() => key.evaluate((el) => el.getAnimations().length > 0))
            .toBe(true);
          await expect
            .poll(() =>
              key.evaluate((el) => {
                const t = getComputedStyle(el).transform;
                const m = /matrix\(([^,]+)/.exec(t);
                return m ? Number(m[1]) : 1;
              })
            )
            .toBeLessThan(0.99);
          expect(await keyLayout(), `${combo}: layout box while pressed`).toEqual(layoutBefore);
          expect(await page.locator(".device").boundingBox(), `${combo}: device while pressed`).toEqual(
            deviceBefore
          );
          expect(await page.locator("#keypad").boundingBox(), `${combo}: keypad while pressed`).toEqual(
            keypadBefore
          );
          await page.mouse.up();
          await expect
            .poll(() => key.evaluate((el) => el.getAnimations().length), { timeout: 3000 })
            .toBe(0);
          expect(await keyLayout(), `${combo}: layout box after release`).toEqual(layoutBefore);
          expect(await page.locator(".device").boundingBox(), `${combo}: device after release`).toEqual(
            deviceBefore
          );
          const settledBox = (await key.boundingBox())!;
          expect(settledBox.x, `${combo}: key x settles`).toBeCloseTo(keyBox.x, 1);
          expect(settledBox.y, `${combo}: key y settles`).toBeCloseTo(keyBox.y, 1);
          expect(settledBox.width, `${combo}: key width settles`).toBeCloseTo(keyBox.width, 1);
          expect(settledBox.height, `${combo}: key height settles`).toBeCloseTo(keyBox.height, 1);
        }
      }

      expect(tracker.errors).toEqual([]);
    });
  });
}
