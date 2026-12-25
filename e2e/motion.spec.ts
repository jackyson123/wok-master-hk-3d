import { expect, test } from "@playwright/test";
import {
  advance,
  boot,
  collectErrors,
  forceHeat,
  mouseDrag,
  playfieldPoint,
  startGame,
  state,
  stepFrames,
  touchDrag,
} from "./helpers";

test.describe("visible per-frame ingredient motion (real input → rendered meshes)", () => {
  test("a real swipe up tosses; the rendered ingredient meshes rise, fall and stay frame-locked to physics", async ({ page, context }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    await startGame(page, "rice", 1212);
    await page.evaluate(() => window.__wok!.setWok(0));
    await forceHeat(page, 0.7);
    await advance(page, 0.1);

    const pt = await playfieldPoint(page);
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await touchDrag(cdp, pt, { x: pt.x, y: pt.y - 90 }, 6);
    } else {
      await mouseDrag(page, pt, { x: pt.x, y: pt.y - 90 }, 6);
    }

    await expect.poll(async () => (await state(page)).tosses, { timeout: 15_000 }).toBe(1);
    const tossed = await state(page);
    expect(tossed.goldenTosses).toBe(1);
    expect(tossed.pieces.flying).toBe(26);
    expect(tossed.pieces.ready).toBe(0);

    // frame-by-frame: read the actual instanced-mesh matrices via ingredientAudit()
    const frames = await page.evaluate(() => window.__wok!.sampleFlight(110, 1 / 60));
    const airborne = frames.filter((f) => f.airborne > 0);
    expect(airborne.length).toBeGreaterThanOrEqual(45);
    const peakIdx = frames.reduce((bi, f, i) => (f.maxRenderY > frames[bi].maxRenderY ? i : bi), 0);
    const peak = frames[peakIdx];
    expect(peak.maxRenderY).toBeGreaterThan(2.0);
    expect(peak.maxRenderY).toBeLessThan(4.5);
    // it rises first…
    expect(frames[2].maxRenderY).toBeGreaterThan(1.1);
    expect(peak.maxRenderY).toBeGreaterThan(frames[2].maxRenderY + 0.6);
    // …then falls back down toward the rim
    const later = frames[Math.min(frames.length - 1, peakIdx + 22)];
    expect(later.maxRenderY).toBeLessThan(peak.maxRenderY - 0.4);
    expect(frames[frames.length - 1].airborne).toBe(0);

    // many distinct rendered heights across consecutive frames (no frozen mesh)
    const heights = new Set(frames.slice(1, 30).map((f) => f.maxRenderY.toFixed(2)));
    expect(heights.size).toBeGreaterThanOrEqual(10);

    // the rendered matrices never lag the physics (max lag in metres)
    for (const f of airborne) {
      expect(f.maxLag).toBeLessThan(0.002);
      expect(Math.abs(f.maxRenderY - f.maxSimY)).toBeLessThan(0.01);
    }

    // every piece ended up caught (bounced + settled) or missed & respawned — nothing stuck in the air
    const after = await state(page);
    expect(after.pieces.flying).toBe(0);
    expect(after.pieces.bouncing).toBe(0);
    expect(after.catches).toBeGreaterThanOrEqual(18);
    expect(after.pieces.ready + after.pieces.missed).toBe(26);
    expect(after.pieces.ready).toBeGreaterThanOrEqual(18);
    expect(errors).toEqual([]);
  });

  test("airborne pieces spin every frame and the rendered rotation matches the physics rotation", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "rotation sampling is identical across viewports; run once on desktop + tablet");
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page, "crab", 1313);
    await page.evaluate(() => window.__wok!.setWok(0));
    await forceHeat(page, 0.7);
    await advance(page, 0.1);
    await page.evaluate(() => window.__wok!.toss());
    await stepFrames(page, 12);

    const rot = await page.evaluate(() => {
      const api = window.__wok!;
      const a1 = api.ingredientAudit().filter((a) => a.state === "flying");
      api.stepFrames(12, 1 / 60);
      const a2 = api.ingredientAudit();
      const byId = new Map(a2.map((a) => [a.id, a]));
      let moved = 0;
      let rotated = 0;
      let synced = 0;
      let total = 0;
      for (const x of a1) {
        const y = byId.get(x.id);
        if (!y || y.state === "ready") continue;
        total += 1;
        if (Math.hypot(y.render.x - x.render.x, y.render.y - x.render.y, y.render.z - x.render.z) > 0.05) moved += 1;
        const dr =
          Math.abs(y.render.rx - x.render.rx) + Math.abs(y.render.ry - x.render.ry) + Math.abs(y.render.rz - x.render.rz);
        if (dr > 0.05) rotated += 1;
        if (y.rotDot > 0.9999) synced += 1;
      }
      return { total, moved, rotated, synced };
    });
    expect(rot.total).toBeGreaterThanOrEqual(6);
    expect(rot.moved).toBe(rot.total);
    expect(rot.rotated).toBeGreaterThanOrEqual(Math.ceil(rot.total * 0.8));
    expect(rot.synced).toBe(rot.total);
    expect(errors).toEqual([]);
  });

  test("real drag / touch-drag moves the wok, and the rendered wok screen position follows", async ({ page, context }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    await startGame(page, "rice", 1414);
    await advance(page, 0.2);
    const before = await state(page);
    expect(before.wok.screen.visible).toBe(true);

    const pt = await playfieldPoint(page);
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await touchDrag(cdp, pt, { x: pt.x - 130, y: pt.y }, 8);
    } else {
      await mouseDrag(page, pt, { x: pt.x - 230, y: pt.y }, 8);
    }
    await expect.poll(async () => (await state(page)).wok.targetX, { timeout: 10_000 }).toBeLessThan(-0.4);
    expect((await state(page)).tosses).toBe(0); // a horizontal drag must not count as a toss
    const moved = await advance(page, 0.6);
    expect(moved.wok.x).toBeLessThan(-0.35);
    expect(moved.wok.screen.x).toBeLessThan(before.wok.screen.x - 18);

    // drag back to the right
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await touchDrag(cdp, { x: pt.x - 130, y: pt.y }, { x: pt.x + 130, y: pt.y }, 8);
    } else {
      await mouseDrag(page, { x: pt.x - 230, y: pt.y }, { x: pt.x + 230, y: pt.y }, 8);
    }
    await expect.poll(async () => (await state(page)).wok.targetX, { timeout: 10_000 }).toBeGreaterThan(0.4);
    const back = await advance(page, 0.8);
    expect(back.wok.x).toBeGreaterThan(0.3);
    expect(back.wok.screen.x).toBeGreaterThan(before.wok.screen.x + 15);
    expect(errors).toEqual([]);
  });

  test("second toss re-launches the settled ingredients; a tap on the playfield also tosses", async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    const mobile = testInfo.project.name === "mobile";
    await boot(page);
    await startGame(page, "hofun", 1515);
    await page.evaluate(() => window.__wok!.setWok(0));

    // tap = toss on both desktop (click) and mobile (tap)
    const pt = await playfieldPoint(page);
    if (mobile) await page.touchscreen.tap(pt.x, pt.y);
    else await page.mouse.click(pt.x, pt.y);
    await expect.poll(async () => (await state(page)).tosses, { timeout: 15_000 }).toBe(1);
    await stepFrames(page, 150);
    const settled = await state(page);
    expect(settled.pieces.ready).toBeGreaterThanOrEqual(8);

    await forceHeat(page, 0.7);
    await page.evaluate(() => window.__wok!.toss());
    const second = await state(page);
    expect(second.tosses).toBe(2);
    expect(second.goldenTosses).toBeGreaterThanOrEqual(1);
    expect(second.pieces.flying).toBeGreaterThanOrEqual(8);
    const frames = await page.evaluate(() => window.__wok!.sampleFlight(40, 1 / 60));
    expect(Math.max(...frames.map((f) => f.maxRenderY))).toBeGreaterThan(1.6);
    expect(frames.filter((f) => f.airborne > 0).length).toBeGreaterThanOrEqual(30);
    expect(errors).toEqual([]);
  });
});
