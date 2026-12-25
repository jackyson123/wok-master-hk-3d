import { expect, test } from "@playwright/test";
import {
  advance,
  autoplay,
  boot,
  collectErrors,
  forceHeat,
  startGame,
  state,
  stepFrames,
} from "./helpers";

test.describe("wok gameplay", () => {
  test("golden-zone toss via the 拋鑊 button scores, toasts and the centred wok catches most ingredients", async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    await startGame(page, "rice", 202);
    await page.evaluate(() => window.__wok!.setWok(0));
    await forceHeat(page, 0.7);

    // the live heat bar reads golden before the toss
    await expect(page.getByTestId("heat-bar")).toHaveAttribute("data-zone", "golden");
    await expect(page.getByTestId("heat-state")).toContainText("黃金區間");

    // real UI button
    if (mobile) await page.getByTestId("toss-button").tap();
    else await page.getByTestId("toss-button").click();

    await expect.poll(async () => (await state(page)).tosses, { timeout: 15_000 }).toBe(1);
    const tossed = await state(page);
    expect(tossed.goldenTosses).toBe(1);
    expect(tossed.score).toBe(60);
    // 0.7 − 0.34 = 0.36 right after the toss; live rAF frames may tick heat up a hair
    expect(tossed.heat).toBeGreaterThan(0.33);
    expect(tossed.heat).toBeLessThan(0.5);
    expect(tossed.pieces.flying).toBe(26);
    await expect(page.getByTestId("score-value")).toHaveText("60");
    await expect(page.getByTestId("toast-layer")).toContainText("黃金拋鑊");
    await expect(page.getByTestId("wok-hei-bar")).toHaveAttribute("data-value", /0\.18/);

    // let the ingredients fly, land, bounce and settle in the centred wok
    const after = await stepFrames(page, 150);
    expect(after.catches).toBeGreaterThanOrEqual(18);
    expect(after.misses).toBeLessThanOrEqual(10);
    expect(after.score).toBeGreaterThan(60);
    expect(after.pieces.ready).toBeGreaterThanOrEqual(18);
    expect(after.plateProgress).toBeGreaterThan(0);
    await expect(page.getByTestId("plate-progress")).toContainText(`${after.plateProgress} / 30`);
    expect(errors).toEqual([]);
  });

  test("missing the wok: toasts 跌咗出鑊, counts misses and resets the combo", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "rice", 303);
    // collect a little combo first with a centred catch
    await page.evaluate(() => window.__wok!.setWok(0));
    await forceHeat(page, 0.7);
    await page.evaluate(() => window.__wok!.toss());
    await stepFrames(page, 150);
    const mid = await state(page);
    expect(mid.catches).toBeGreaterThan(15);

    // toss from the centre, then dodge the wok to the far left before the pieces come down:
    // most of them land where the wok used to be and miss
    await page.evaluate(() => {
      window.__wok!.setWok(0);
      window.__wok!.forceHeat(0.7);
    });
    await page.evaluate(() => {
      const api = window.__wok!;
      api.toss();
      api.setWok(-1.95);
    });
    const after = await stepFrames(page, 170);
    expect(after.misses).toBeGreaterThan(mid.misses + 5);
    expect(after.misses).toBeGreaterThanOrEqual(6);
    await expect(page.getByTestId("toast-layer")).toContainText("跌咗出鑊");
    expect(after.combo).toBeLessThan(8);
    expect(errors).toEqual([]);
  });

  test("burning at full heat deducts points and 拋鑊 clears it", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "hofun", 404);
    await page.evaluate(() => window.__wok!.setWok(0));
    // build a score with one real toss + catch cycle
    await forceHeat(page, 0.7);
    await page.evaluate(() => window.__wok!.toss());
    const before = await stepFrames(page, 140);
    expect(before.catches).toBeGreaterThan(5);
    expect(before.score).toBeGreaterThan(60);

    // leave the wok at full heat
    await forceHeat(page, 1);
    const burning = await advance(page, 1.15);
    expect(burning.burnTicks).toBe(1);
    expect(burning.score).toBe(Math.max(0, before.score - 80));
    expect(burning.combo).toBe(0);
    await expect(page.getByTestId("heat-bar")).toHaveAttribute("data-zone", "burning");
    await expect(page.getByTestId("heat-state")).toContainText("燶底");
    await expect(page.getByTestId("toast-layer")).toContainText("燶底");

    // a toss lifts the wok off the fire before the next burn tick
    await page.evaluate(() => window.__wok!.toss());
    const cooled = await state(page);
    expect(cooled.burnTimer).toBe(0);
    expect(cooled.heat).toBeLessThan(0.7);
    const afterCool = await advance(page, 0.8);
    expect(afterCool.burnTicks).toBe(1);
    expect(afterCool.heatZone).not.toBe("burning");
    expect(errors).toEqual([]);
  });

  test("Wok Hei Fever: golden tosses fill the meter → 🔥 鑊氣爆發 banner ×2 → ends after 8 s", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "rice", 505);
    await page.evaluate(() => window.__wok!.setWok(0));
    // golden toss → meter jumps by 0.18
    await forceHeat(page, 0.7);
    await page.evaluate(() => window.__wok!.toss());
    const afterGolden = await state(page);
    expect(afterGolden.feverMeter).toBeGreaterThanOrEqual(0.18);
    expect(afterGolden.fever).toBe(false);

    // keep scooping catches to grow the meter
    await stepFrames(page, 150);
    const afterCatch = await state(page);
    expect(afterCatch.feverMeter).toBeGreaterThan(afterGolden.feverMeter);

    // trigger Fever through the real golden-toss loop
    const fever = await page.evaluate(() => {
      const api = window.__wok!;
      let t = 0;
      while (!api.getState().fever && t < 30) {
        const s = api.getState();
        if (s.phase !== "playing") break;
        if (s.pieces.ready === s.pieces.total && s.heat >= 0.62 && s.heat < 0.85) {
          api.toss();
        }
        api.stepFrames(4, 1 / 60);
        t += 4 / 60;
      }
      return api.getState();
    });
    expect(fever.fever).toBe(true);
    expect(fever.feverMult).toBeGreaterThanOrEqual(2);
    expect(fever.mult).toBe(fever.feverMult);
    await expect(page.getByTestId("fever-banner")).toBeVisible();
    await expect(page.getByTestId("fever-banner")).toContainText("鑊氣爆發");
    await expect(page.getByTestId("wok-hei-bar")).toHaveClass(/on/);

    // 8 seconds later the fever is over
    const ended = await advance(page, 8.4);
    expect(ended.fever).toBe(false);
    expect(ended.feverTime).toBe(0);
    await expect(page.getByTestId("fever-banner")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("forceFever gives ×2 / ×3 / ×5 multiplier as the combo grows", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "rice", 606);
    await page.evaluate(() => window.__wok!.setWok(0));
    await page.evaluate(() => window.__wok!.forceFever());
    const s0 = await state(page);
    expect(s0.fever).toBe(true);
    expect(s0.mult).toBe(2);
    await expect(page.getByTestId("fever-banner")).toContainText("×2");

    // golden tosses + catches inside fever: combo 8 → ×3, combo 20 → ×5
    const played = await page.evaluate(() => {
      const api = window.__wok!;
      let sawX3 = false;
      let sawX5 = false;
      let guard = 0;
      while (!(sawX3 && sawX5) && guard < 1200) {
        const s = api.getState();
        if (s.phase !== "playing") break;
        if (s.pieces.ready === s.pieces.total) {
          api.forceHeat(0.7);
          api.toss();
        }
        api.stepFrames(4, 1 / 60);
        const n = api.getState();
        if (n.fever && n.mult === 3) sawX3 = true;
        if (n.fever && n.mult === 5) sawX5 = true;
        guard += 1;
      }
      return { sawX3, sawX5, state: api.getState() };
    });
    expect(played.sawX3).toBe(true);
    expect(played.sawX5).toBe(true);
    expect(played.state.combo).toBeGreaterThanOrEqual(20);
    expect(errors).toEqual([]);
  });

  test("pad buttons hold-move the wok and the keyboard/pointer path agree", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "rice", 707);
    await advance(page, 0.2);
    const before = await state(page);
    expect(before.wok.targetX).toBeCloseTo(0, 3);

    // hold the ◀ pad button with a real pointer press for ~0.7 s (hover waits for layout to settle)
    await page.getByTestId("left-button").hover();
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).wok.targetX, { timeout: 10_000 }).toBeLessThan(-0.05);
    // holding ▶ (the same path the right button uses) brings the wok back to the right
    const left = await state(page);
    expect(left.wok.targetX).toBeLessThan(-0.05);
    await page.evaluate(() => window.__wok!.holdDir(1));
    await expect.poll(async () => (await state(page)).wok.targetX, { timeout: 10_000 }).toBeGreaterThan(left.wok.targetX + 0.4);
    await page.evaluate(() => window.__wok!.holdDir(0));
    const moved = await advance(page, 0.8);
    expect(moved.wok.x).toBeGreaterThan(left.wok.x + 0.3);
    expect(await page.evaluate(() => document.querySelector('[data-testid="right-button"]')!.className)).not.toContain("held");
    expect(errors).toEqual([]);
  });
});

test.describe("classic dish clear, ranks and records", () => {
  test("autopilot clears 揚州炒飯 through real tosses → rank, clear modal, record, next dish", async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    await startGame(page, "rice", 808);
    await forceHeat(page, 0.7);
    const res = await autoplay(page, 90);
    expect(res.done).toBe(true);
    expect(res.phase).toBe("clear");
    expect(res.catches).toBeGreaterThanOrEqual(90);
    expect(res.score).toBeGreaterThan(1500);
    expect(res.rank).toMatch(/^[SAB]$/);

    await expect(page.getByTestId("clear-overlay")).toBeVisible();
    await expect(page.getByTestId("rank-badge")).toHaveAttribute("data-rank", res.rank!);
    await expect(page.getByTestId("final-score")).not.toHaveText("");
    await expect(page.getByTestId("next-dish-button")).toContainText("乾炒牛河");

    // record persisted
    const rec = await page.evaluate(() => JSON.parse(window.localStorage.getItem("wok-master-hk-3d:v1") ?? "{}"));
    expect(rec.bestByDish?.rice).toBe(res.score);

    // next dish via real UI
    if (mobile) await page.getByTestId("next-dish-button").tap();
    else await page.getByTestId("next-dish-button").click();
    await expect.poll(async () => (await state(page)).dish).toBe("hofun");
    const next = await state(page);
    expect(next.phase).toBe("playing");
    expect(next.mode).toBe("hofun");
    expect(next.score).toBe(0);
    expect(next.pieces.total).toBe(10);
    await expect(page.getByTestId("dish-name")).toHaveText("乾炒牛河");
    expect(errors).toEqual([]);
  });

  test("desktop: clears all three dishes in order and the last clear ends with 再炒一次", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "full three-dish run is exercised on desktop only");
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "rice", 909);

    const first = await (async () => {
      await forceHeat(page, 0.7);
      return autoplay(page, 90);
    })();
    expect(first.phase).toBe("clear");
    await page.getByTestId("next-dish-button").click();
    await expect.poll(async () => (await state(page)).dish).toBe("hofun");
    await forceHeat(page, 0.7);
    const second = await autoplay(page, 90);
    expect(second.phase).toBe("clear");
    expect(second.rank).toMatch(/^[SAB]$/);
    await page.getByTestId("next-dish-button").click();
    await expect.poll(async () => (await state(page)).dish).toBe("crab");
    await forceHeat(page, 0.7);
    const third = await autoplay(page, 90);
    expect(third.phase).toBe("clear");
    expect(third.catches).toBeGreaterThanOrEqual(48);

    await expect(page.getByTestId("clear-overlay")).toContainText("三味小炒全部出齊");
    await expect(page.getByTestId("next-dish-button")).toHaveCount(0);
    await expect(page.getByTestId("retry-button")).toBeVisible();
    const rec = await page.evaluate(() => JSON.parse(window.localStorage.getItem("wok-master-hk-3d:v1") ?? "{}"));
    expect(rec.bestByDish.rice).toBeGreaterThan(0);
    expect(rec.bestByDish.hofun).toBeGreaterThan(0);
    expect(rec.bestByDish.crab).toBeGreaterThan(0);

    // home shows the saved best on each mode card
    await page.getByTestId("home-button").click();
    await expect.poll(async () => (await state(page)).phase).toBe("title");
    await expect(page.getByTestId("mode-rice")).toContainText("最佳");
    await expect(page.getByTestId("mode-crab")).toContainText("最佳");
    expect(errors).toEqual([]);
  });
});

test.describe("night market Rush mode", () => {
  test("desktop: 60 s rush plays out, ranks, saves the best and replays", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "60-second rush is exercised on desktop only");
    test.setTimeout(400_000);
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "rush", 1111);
    await expect(page.getByTestId("rush-clock")).toBeVisible();
    await forceHeat(page, 0.7);
    const res = await autoplay(page, 80);
    expect(res.done).toBe(true);
    expect(res.phase).toBe("gameover");
    expect(res.score).toBeGreaterThan(2200);
    expect(res.rank).toMatch(/^[SAB]$/);

    await expect(page.getByTestId("gameover-overlay")).toBeVisible();
    await expect(page.getByTestId("rank-badge")).toHaveAttribute("data-rank", res.rank!);
    await expect(page.getByTestId("final-score")).not.toHaveText("0");
    const rec = await page.evaluate(() => JSON.parse(window.localStorage.getItem("wok-master-hk-3d:v1") ?? "{}"));
    expect(rec.bestRush).toBe(res.score);
    expect(rec.bestRank).toBe(res.rank);

    // replay restarts a full 60-second rush
    await page.getByTestId("replay-button").click();
    await expect.poll(async () => (await state(page)).phase).toBe("playing");
    const replay = await state(page);
    expect(replay.rush).toBe(true);
    expect(replay.rushLeft).toBeGreaterThan(58);
    expect(replay.score).toBe(0);

    // reload → title shows the saved rush best
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean(window.__wok?.ready), null, { timeout: 120_000 });
    await expect(page.getByTestId("mode-rush")).toContainText("最高");
    expect(errors).toEqual([]);
  });
});
