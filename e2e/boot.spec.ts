import { expect, test } from "@playwright/test";
import { boot, collectErrors, overflow, startGame, state } from "./helpers";

const BRAND = "香港大牌檔・鑊氣神廚 3D";

test.describe("boot, brand and chrome", () => {
  test("boots to the title screen with the Chinese brand top-left, 4 modes and no overflow", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    const vp = page.viewportSize()!;

    await expect(page.getByTestId("brand-cn")).toHaveText(BRAND);
    await expect(page).toHaveTitle(/香港大牌檔・鑊氣神廚 3D/);
    const brandBox = await page.getByTestId("brand-cn").boundingBox();
    expect(brandBox).not.toBeNull();
    expect(brandBox!.x).toBeLessThan(vp.width * 0.35);
    expect(brandBox!.y).toBeLessThan(vp.height * 0.09);
    expect(brandBox!.x + brandBox!.width).toBeLessThan(vp.width);

    await expect(page.getByTestId("title-overlay")).toBeVisible();
    await expect(page.getByTestId("mode-rice")).toBeVisible();
    await expect(page.getByTestId("mode-hofun")).toBeVisible();
    await expect(page.getByTestId("mode-crab")).toBeVisible();
    await expect(page.getByTestId("mode-rush")).toBeVisible();
    await expect(page.getByTestId("mode-rice")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("start-button")).toContainText("揚州炒飯");

    const ov = await overflow(page);
    expect(ov.scrollWidth).toBeLessThanOrEqual(ov.clientWidth);
    expect(ov.scrollHeight).toBeLessThanOrEqual(ov.clientHeight + 1);

    // the canvas draws at the full CSS size (not a stretched low-res buffer)
    const canvasDims = await page.evaluate(() => {
      const c = document.querySelector("canvas") as HTMLCanvasElement;
      return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight };
    });
    expect(canvasDims.w).toBe(canvasDims.cw);
    expect(canvasDims.h).toBe(canvasDims.ch);
    expect(canvasDims.cw).toBe(vp.width);
    expect(canvasDims.ch).toBe(vp.height);

    const s = await state(page);
    expect(s.phase).toBe("title");
    expect(s.diagnostics.contextLost).toBe(false);
    expect(s.diagnostics.calls).toBeGreaterThan(20);
    expect(s.pools.wokVisible).toBe(true);
    expect(s.pools.visibleIngredientMeshes).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("mode cards select a mode and the start button launches it", async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    const click = async (id: string) => (mobile ? page.getByTestId(id).tap() : page.getByTestId(id).click());

    await click("mode-rush");
    await expect(page.getByTestId("mode-rush")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("mode-rice")).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("start-button")).toContainText("夜市 Rush");

    await click("mode-hofun");
    await expect(page.getByTestId("start-button")).toContainText("乾炒牛河");

    await click("start-button");
    await expect.poll(async () => (await state(page)).phase, { timeout: 20_000 }).toBe("playing");
    await expect(page.getByTestId("title-overlay")).toHaveCount(0);

    const s = await state(page);
    expect(s.mode).toBe("hofun");
    expect(s.dish).toBe("hofun");
    expect(s.pieces.total).toBe(10);

    await expect(page.getByTestId("score-value")).toHaveText("0");
    await expect(page.getByTestId("heat-bar")).toBeVisible();
    await expect(page.getByTestId("heat-marker")).toBeVisible();
    await expect(page.getByTestId("heat-state")).toBeVisible();
    await expect(page.getByTestId("combo-mult")).toHaveText("×1");
    await expect(page.getByTestId("dish-name")).toHaveText("乾炒牛河");
    await expect(page.getByTestId("plate-progress")).toContainText("0 / 22");
    await expect(page.getByTestId("toss-button")).toBeVisible();
    await expect(page.getByTestId("pause-button")).toBeVisible();
    await expect(page.getByTestId("mute-button")).toBeVisible();
    await expect(page.getByTestId("brand-cn")).toHaveText(BRAND);

    // brand still top-left while playing
    const vp = page.viewportSize()!;
    const brandBox = await page.getByTestId("brand-cn").boundingBox();
    expect(brandBox!.x).toBeLessThan(vp.width * 0.35);
    expect(brandBox!.y).toBeLessThan(vp.height * 0.09);

    const ov = await overflow(page);
    expect(ov.scrollWidth).toBeLessThanOrEqual(ov.clientWidth);

    // pause → pause modal → resume
    await click("pause-button");
    await expect.poll(async () => (await state(page)).phase).toBe("paused");
    await expect(page.getByTestId("pause-overlay")).toBeVisible();
    const tPaused = (await state(page)).time;
    await page.waitForTimeout(400);
    expect((await state(page)).time).toBe(tPaused);
    await click("resume-modal-button");
    await expect.poll(async () => (await state(page)).phase).toBe("playing");
    await expect(page.getByTestId("pause-overlay")).toHaveCount(0);

    // pause → restart keeps the same mode
    await click("pause-button");
    await click("restart-button");
    await expect.poll(async () => (await state(page)).phase).toBe("playing");
    const restarted = await state(page);
    expect(restarted.mode).toBe("hofun");
    expect(restarted.score).toBe(0);

    // pause → home returns to the title
    await click("pause-button");
    await click("pause-home-button");
    await expect.poll(async () => (await state(page)).phase).toBe("title");
    await expect(page.getByTestId("title-overlay")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("mute button toggles sound state and persists", async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    const click = async (id: string) => (mobile ? page.getByTestId(id).tap() : page.getByTestId(id).click());
    await expect(page.getByTestId("mute-button")).toHaveAttribute("aria-label", "靜音");
    await click("mute-button");
    expect((await state(page)).muted).toBe(true);
    await expect(page.getByTestId("mute-button")).toHaveAttribute("aria-label", "開聲");
    const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem("wok-master-hk-3d:v1") ?? "{}"));
    expect(stored.muted).toBe(true);
    await click("mute-button");
    expect((await state(page)).muted).toBe(false);
    expect(errors).toEqual([]);
  });

  test("keyboard drives the game (start, move, toss, pause, mute)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "keyboard shortcuts are for desktop / tablet");
    const errors = collectErrors(page);
    await boot(page);

    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).phase).toBe("playing");
    const started = await state(page);
    expect(started.mode).toBe("rice");

    await page.keyboard.press("KeyD");
    await expect.poll(async () => (await state(page)).wok.targetX).toBeGreaterThan(0.2);
    await page.keyboard.press("KeyA");
    await page.keyboard.press("KeyA");
    await expect.poll(async () => (await state(page)).wok.targetX).toBeLessThan(-0.05);

    await page.keyboard.press("Space");
    const tossed = await state(page);
    expect(tossed.tosses).toBe(1);
    expect(tossed.pieces.flying + tossed.pieces.bouncing).toBeGreaterThan(20);

    await page.keyboard.press("Escape");
    await expect.poll(async () => (await state(page)).phase).toBe("paused");
    await expect(page.getByTestId("pause-overlay")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await state(page)).phase).toBe("playing");

    await page.keyboard.press("KeyM");
    expect((await state(page)).muted).toBe(true);
    await page.keyboard.press("KeyM");
    expect((await state(page)).muted).toBe(false);
    expect(errors).toEqual([]);
  });

  test("SSR HTML is deterministic (no random or locale values in the first paint)", async ({ request }) => {
    const a = await request.get("/?quality=low");
    expect(a.status()).toBe(200);
    const htmlA = await a.text();
    const b = await request.get("/?quality=low");
    const htmlB = await b.text();
    expect(htmlA).toBe(htmlB);
    expect(htmlA).toContain("香港大牌檔・鑊氣神廚 3D");
    expect(htmlA).toContain("開爐中");
    expect(htmlA).toContain('lang="zh-Hant-HK"');
  });
});

test.describe("title → playing via debug API (smoke)", () => {
  test("start() puts the dish in the wok and the HUD shows the live heat bar", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    const s = await startGame(page, "crab", 404);
    expect(s.phase).toBe("playing");
    expect(s.pieces.total).toBe(8);
    await expect(page.getByTestId("dish-name")).toHaveText("避風塘炒蟹");
    await expect(page.getByTestId("heat-bar")).toHaveAttribute("data-zone", "early");
    expect(errors).toEqual([]);
  });
});
