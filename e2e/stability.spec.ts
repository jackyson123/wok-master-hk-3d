import { expect, test } from "@playwright/test";
import { advance, boot, collectErrors, forceHeat, startGame, state, stepFrames } from "./helpers";

test.describe("stability, pooling and WebGL resilience", () => {
  test("120 s of simulated play across every mode keeps geometries, textures and scene objects flat", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page, "low");

    // warm up every mode so all materials / textures are uploaded once
    for (const mode of ["rice", "hofun", "crab", "rush"]) {
      await startGame(page, mode, 9001);
      await forceHeat(page, 0.7);
      await page.evaluate(() => window.__wok!.toss());
      await stepFrames(page, 120);
      await advance(page, 1);
    }
    await page.evaluate(() => window.__wok!.home());
    const base = await state(page);
    const baseline = {
      geometries: base.diagnostics.geometries,
      textures: base.diagnostics.textures,
      sceneChildren: base.pools.sceneChildren,
      ingredientMeshes: base.pools.ingredientMeshes,
    };
    expect(baseline.ingredientMeshes).toBe(10);

    // 120+ seconds of simulated play, cycling through every mode; each run is played with
    // real tosses until it clears (classic) or the clock runs out (rush), then restarted.
    const modes = ["rice", "hofun", "crab", "rush"] as const;
    let simulated = 0;
    let maxCalls = 0;
    let maxParticles = 0;
    let maxSmoke = 0;
    let runs = 0;
    let i = 0;
    while (simulated < 122 && i < 60) {
      const mode = modes[i % modes.length];
      await startGame(page, mode, 3000 + i * 17);
      await forceHeat(page, 0.7);
      for (let chunk = 0; chunk < 80 && simulated < 122; chunk += 1) {
        const s = await state(page);
        if (s.phase !== "playing") break;
        await page.evaluate(() => {
          const api = window.__wok!;
          const cur = api.getState();
          if (cur.pieces.ready >= cur.pieces.total * 0.8) {
            api.forceHeat(0.7);
            api.toss();
          }
          api.advance(1);
        });
        simulated += 1;
        const after = await state(page);
        maxCalls = Math.max(maxCalls, after.diagnostics.calls);
        maxParticles = Math.max(maxParticles, after.pools.activeParticles);
        maxSmoke = Math.max(maxSmoke, after.pools.activeSmoke);
        expect(after.diagnostics.contextLost).toBe(false);
        expect(after.pools.activeParticles).toBeLessThanOrEqual(320);
        expect(after.pools.activeSmoke).toBeLessThanOrEqual(96);
      }
      runs += 1;
      // starting another run must not accumulate anything
      await page.evaluate(() => window.__wok!.home());
      const now = await state(page);
      expect(now.diagnostics.geometries, `geometries after run ${i}`).toBe(baseline.geometries);
      expect(now.diagnostics.textures, `textures after run ${i}`).toBe(baseline.textures);
      expect(now.pools.sceneChildren, `scene children after run ${i}`).toBe(baseline.sceneChildren);
      expect(now.pools.ingredientMeshes).toBe(baseline.ingredientMeshes);
      i += 1;
    }
    expect(runs).toBeGreaterThanOrEqual(4);
    expect(simulated).toBeGreaterThanOrEqual(120);
    expect(maxCalls).toBeLessThan(800);
    expect(maxParticles).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test("real-time rAF soak: 120 seconds of live rendering keeps drawing without a blank canvas", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "wall-clock soak runs on desktop only");
    test.setTimeout(320_000);
    const errors = collectErrors(page);
    await boot(page, "low");
    await startGame(page, "rice", 4242);

    const samples: { t: number; calls: number; particles: number; smoke: number; contextLost: boolean; phase: string }[] = [];
    let maxTime = 0;
    let maxTosses = 0;
    let maxScore = 0;
    const phasesSeen = new Set<string>();
    const started = Date.now();
    for (let i = 0; i < 12; i += 1) {
      await page.waitForTimeout(10_000);
      await page.evaluate((tick) => {
        const api = window.__wok!;
        const s = api.getState();
        if (s.phase === "clear" || s.phase === "gameover") {
          // keep the night market running: move on to the next dish / mode
          const next = s.phase === "gameover" ? "rice" : s.dish === "rice" ? "hofun" : s.dish === "hofun" ? "crab" : "rice";
          api.start(next, 4300 + tick);
        } else if (s.phase === "playing" && s.pieces.ready >= s.pieces.total * 0.8) {
          api.forceHeat(0.7);
          api.toss();
        }
      }, i);
      const s = await state(page);
      phasesSeen.add(s.phase);
      maxTime = Math.max(maxTime, s.time);
      maxTosses = Math.max(maxTosses, s.tosses);
      maxScore = Math.max(maxScore, s.score);
      samples.push({
        t: Math.round((Date.now() - started) / 1000),
        calls: s.diagnostics.calls,
        particles: s.pools.activeParticles,
        smoke: s.pools.activeSmoke,
        contextLost: s.diagnostics.contextLost,
        phase: s.phase,
      });
    }
    const elapsed = (Date.now() - started) / 1000;
    expect(elapsed).toBeGreaterThanOrEqual(119);
    for (const s of samples) {
      expect(s.contextLost, `context lost at ${s.t}s`).toBe(false);
      expect(s.calls, `no draw calls at ${s.t}s`).toBeGreaterThan(20);
      expect(s.particles).toBeLessThanOrEqual(320);
      expect(s.smoke).toBeLessThanOrEqual(96);
    }
    // the simulation and gameplay really ran during the soak (rAF loop + game logic alive)
    expect(phasesSeen.has("playing")).toBe(true);
    expect(maxTime).toBeGreaterThan(8);
    expect(maxTosses).toBeGreaterThanOrEqual(4);
    expect(maxScore).toBeGreaterThan(0);
    // the canvas still draws a rich animated scene after 2 minutes (not a blank / white frame)
    const shotA = await page.screenshot({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    const shotB = await page.screenshot({ timeout: 60_000 });
    expect(shotA.length).toBeGreaterThan(60_000);
    expect(shotB.length).toBeGreaterThan(60_000);
    expect(Buffer.compare(shotA, shotB)).not.toBe(0);
    expect(errors).toEqual([]);
  });

  test("survives a WebGL context loss and restore", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page, "low");
    await startGame(page, "rice", 5151);
    await advance(page, 0.3);

    const lost = await page.evaluate(() => window.__wok!.loseContext());
    test.skip(!lost, "WEBGL_lose_context extension not available in this browser");
    await expect.poll(async () => (await state(page)).diagnostics.contextLost, { timeout: 10_000 }).toBe(true);

    const restored = await page.evaluate(() => window.__wok!.restoreContext());
    expect(restored).toBe(true);
    await expect
      .poll(
        async () => {
          const s = await state(page);
          return { lost: s.diagnostics.contextLost, restores: s.diagnostics.restores };
        },
        { timeout: 15_000 },
      )
      .toEqual({ lost: false, restores: 1 });

    // the game keeps running and rendering after the context comes back
    await forceHeat(page, 0.7);
    await page.evaluate(() => window.__wok!.toss());
    const s = await stepFrames(page, 120);
    expect(s.diagnostics.calls).toBeGreaterThan(20);
    expect(s.catches).toBeGreaterThanOrEqual(15);
    expect(s.pieces.flying).toBe(0);
    expect(errors.filter((e) => !/CONTEXT_LOST_WEBGL|context lost/i.test(e))).toEqual([]);
  });

  test("restarting runs repeatedly does not leak scene objects", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page, "low");
    await startGame(page, "rice", 6161);
    await advance(page, 0.3);
    const base = await state(page);
    const baseline = { geometries: base.diagnostics.geometries, textures: base.diagnostics.textures, children: base.pools.sceneChildren };
    for (let i = 0; i < 12; i += 1) {
      await page.evaluate((seed) => window.__wok!.retry(seed), 7000 + i);
      await forceHeat(page, 0.7);
      await page.evaluate(() => window.__wok!.toss());
      await stepFrames(page, 90);
      const s = await state(page);
      expect(s.diagnostics.geometries).toBe(baseline.geometries);
      expect(s.diagnostics.textures).toBe(baseline.textures);
      expect(s.pools.sceneChildren).toBe(baseline.children);
      expect(s.pools.visibleIngredientMeshes).toBeLessThanOrEqual(4);
    }
    expect(errors).toEqual([]);
  });
});
