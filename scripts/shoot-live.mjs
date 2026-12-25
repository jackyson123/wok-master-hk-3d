/**
 * Live verification + screenshots for https://wok-master-hk-3d.vercel.app
 *
 *   BASE=https://wok-master-hk-3d.vercel.app node scripts/shoot-live.mjs
 *   ONLY=desktop,tablet,mobile   pick viewports (default: all three)
 *   EXTRA=clear,rush             also capture the clear modal and the 60 s Rush result (desktop)
 *
 * For every viewport: HTTP 200, zero console/page errors, zero failed requests, zero
 * horizontal overflow, the Chinese brand top-left, canvas drawing buffer == viewport,
 * a REAL swipe/drag tosses + moves the wok, and the rendered ingredient meshes rise then fall
 * frame-locked to physics. Saves screenshots to /workspace/downloads.
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "https://wok-master-hk-3d.vercel.app";
const OUT = process.env.OUT ?? "/workspace/downloads";
mkdirSync(OUT, { recursive: true });

const ALL = [
  { name: "desktop", width: 1440, height: 900, mobile: false, shot: "wok-master-hk-3d-desktop.png" },
  { name: "tablet", width: 980, height: 1400, mobile: false, shot: "wok-master-hk-3d-tablet.png" },
  { name: "mobile", width: 390, height: 844, mobile: true, shot: "wok-master-hk-3d-mobile.png" },
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const TARGETS = ALL.filter((t) => !ONLY || ONLY.includes(t.name));
const EXTRA = new Set((process.env.EXTRA ?? "").split(",").filter(Boolean));
const AUDIO_ENV_NOISE = /AudioContext encountered an error from the audio device|WebAudio renderer|Failed to start the audio device/i;

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-lcd-text", "--disable-dev-shm-usage"],
});

async function shot(page, path, tries = 4) {
  for (let i = 0; i < tries; i += 1) {
    try {
      await page.screenshot({ path, timeout: 45_000, animations: "disabled" });
      return true;
    } catch (err) {
      console.log("retry screenshot", path, String(err).slice(0, 100));
      await page.waitForTimeout(600);
    }
  }
  console.log("FAILED screenshot", path);
  return false;
}

async function autopilot(page, maxSeconds = 90) {
  return page.evaluate((limit) => {
    const api = window.__wok;
    const dt = 1 / 60;
    const chunk = 4;
    let steps = 0;
    let t = 0;
    while (t < limit) {
      const s = api.getState();
      if (s.phase !== "playing") break;
      const audit = api.ingredientAudit();
      const xs = [];
      for (const a of audit) if ((a.state === "flying" || a.state === "bouncing") && a.sim.y < 2.6) xs.push(a.sim.x);
      if (!xs.length) for (const a of audit) if (a.state === "flying" || a.state === "bouncing") xs.push(a.sim.x);
      if (xs.length) {
        let bestX = xs[0];
        let bestC = -1;
        for (const a of xs) {
          let c = 0;
          for (const b of xs) if (Math.abs(a - b) <= 0.95) c += 1;
          if (c > bestC) {
            bestC = c;
            bestX = a;
          }
        }
        const target = Math.max(-1.95, Math.min(1.95, bestX));
        if (Math.abs(s.wok.targetX - target) > 0.03) api.moveWok(target - s.wok.targetX);
      }
      if (s.heat >= 0.62 && s.heat < 0.85 && s.pieces.ready === s.pieces.total) api.toss();
      else if (s.heat >= 0.92 && s.pieces.ready >= s.pieces.total * 0.7) api.toss();
      api.stepFrames(chunk, dt);
      steps += 1;
      t += chunk * dt;
    }
    const s = api.getState();
    return { phase: s.phase, score: s.score, rank: s.rank, catches: s.catches, misses: s.misses, plates: s.plateIndex, maxCombo: s.maxCombo, golden: s.goldenTosses, t: Number(t.toFixed(1)) };
  }, maxSeconds);
}

const report = [];

for (const t of TARGETS) {
  const context = await browser.newContext({
    viewport: { width: t.width, height: t.height },
    locale: "zh-HK",
    timezoneId: "Asia/Hong_Kong",
    deviceScaleFactor: 1,
    isMobile: t.mobile,
    hasTouch: t.mobile,
  });
  const page = await context.newPage();
  const problems = [];
  const badResponses = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !AUDIO_ENV_NOISE.test(m.text())) problems.push(`console: ${m.text()}`);
    if (m.type() === "warning" && /hydrat|did not match/i.test(m.text())) problems.push(`hydration: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${String(e)}`));
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ""}`));
  page.on("response", (r) => {
    if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`);
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });

  const started = Date.now();
  const res = await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForFunction(() => Boolean(window.__wok?.ready), null, { timeout: 120_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2400);

  const brandText = (await page.getByTestId("brand-cn").textContent())?.trim();
  const brandBox = await page.getByTestId("brand-cn").boundingBox();
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  const canvasDims = await page.evaluate(() => {
    const c = document.querySelector("canvas");
    return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight };
  });
  await shot(page, `${OUT}/${t.shot}`);

  // ---- start 揚州炒飯, golden toss with a REAL swipe (touch on mobile, mouse drag on desktop/tablet)
  await page.evaluate(() => window.__wok.start("rice", 777));
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__wok.setWok(0);
    window.__wok.forceHeat(0.7);
  });
  await page.waitForTimeout(200);
  await shot(page, `${OUT}/wok-master-hk-3d-${t.name}-play.png`);
  // the screenshot takes a moment while the burner keeps heating — put the heat back in the golden zone
  await page.evaluate(() => window.__wok.forceHeat(0.66));

  const pt = await page.evaluate(() => {
    const s = window.__wok.getState();
    return { x: Math.round(s.canvas.w * 0.5), y: Math.round(s.canvas.h * 0.62) };
  });
  if (t.mobile) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
    for (let i = 1; i <= 6; i += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: pt.x, y: pt.y - (90 * i) / 6, id: 1 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i += 1) {
      await page.mouse.move(pt.x, pt.y - (90 * i) / 6);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
  }
  await page.waitForTimeout(250);
  const afterSwipe = await page.evaluate(() => window.__wok.getState());
  const flight = await page.evaluate(() => window.__wok.sampleFlight(110, 1 / 60));
  const airborne = flight.filter((f) => f.airborne > 0);
  const peakIdx = flight.reduce((bi, f, i) => (f.maxRenderY > flight[bi].maxRenderY ? i : bi), 0);
  const peak = flight[peakIdx];
  const later = flight[Math.min(flight.length - 1, peakIdx + 22)];
  const maxLag = Math.max(0, ...airborne.map((f) => f.maxLag));
  const heights = new Set(flight.slice(1, 30).map((f) => f.maxRenderY.toFixed(2)));
  await page.evaluate(() => window.__wok.stepFrames(26, 1 / 60));
  await page.waitForTimeout(400);
  await shot(page, `${OUT}/wok-master-hk-3d-${t.name}-flight.png`);

  // ---- real drag moves the wok
  await page.evaluate(() => window.__wok.stepFrames(130, 1 / 60));
  const wokBefore = await page.evaluate(() => window.__wok.getState().wok);
  if (t.mobile) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
    for (let i = 1; i <= 8; i += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: pt.x - (120 * i) / 8, y: pt.y, id: 1 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i += 1) await page.mouse.move(pt.x - (220 * i) / 8, pt.y);
    await page.mouse.up();
  }
  await page.evaluate(() => window.__wok.stepFrames(30, 1 / 60));
  const wokAfter = await page.evaluate(() => window.__wok.getState().wok);

  // ---- fever screenshot (crab)
  await page.evaluate(() => window.__wok.start("crab", 888));
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__wok.forceFever();
    window.__wok.forceHeat(0.74);
    window.__wok.toss();
  });
  await page.evaluate(() => window.__wok.stepFrames(26, 1 / 60));
  await page.waitForTimeout(400);
  await shot(page, `${OUT}/wok-master-hk-3d-${t.name}-fever.png`);
  const feverState = await page.evaluate(() => window.__wok.getState());

  report.push({
    viewport: `${t.width}x${t.height}`,
    httpStatus: res?.status(),
    loadMs: Date.now() - started,
    brandText,
    brandTopLeft: brandBox ? brandBox.x < t.width * 0.35 && brandBox.y < t.height * 0.09 : false,
    overflow: overflow.sw - overflow.cw,
    canvasDims,
    swipe: {
      goldenZone: afterSwipe.goldenTosses,
      tosses: afterSwipe.tosses,
      flying: afterSwipe.pieces.flying,
      score: afterSwipe.score,
      airborneFrames: airborne.length,
      peakRenderY: peak?.maxRenderY,
      peakSimY: peak?.maxSimY,
      laterRenderY: later?.maxRenderY,
      distinctHeights: heights.size,
      maxMeshLag: maxLag,
    },
    wokDrag: { before: wokBefore.x, after: wokAfter.x, beforeScreen: wokBefore.screen.x, afterScreen: wokAfter.screen.x, movedTarget: wokAfter.targetX },
    fever: { fever: feverState.fever, mult: feverState.mult, banner: await page.getByTestId("fever-banner").count() },
    diagnostics: feverState.diagnostics,
    pools: feverState.pools,
    badResponses,
    problems,
  });

  // ---- optional: clear modal via autopilot (desktop) + Rush result (desktop)
  if (t.name === "desktop" && EXTRA.has("clear")) {
    await page.evaluate(() => window.__wok.start("rice", 777));
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__wok.setWok(0);
      window.__wok.forceHeat(0.66);
      window.__wok.toss();
    });
    const clear = await autopilot(page, 60);
    await page.waitForTimeout(400);
    const overlayVisible = await page.getByTestId("clear-overlay").isVisible();
    const rankAttr = await page.getByTestId("rank-badge").getAttribute("data-rank");
    await shot(page, `${OUT}/wok-master-hk-3d-desktop-clear.png`);
    report.push({ extra: "clear", clear, overlayVisible, rankAttr });
  }
  if (t.name === "desktop" && EXTRA.has("rush")) {
    await page.evaluate(() => window.__wok.start("rush", 1111));
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__wok.setWok(0);
      window.__wok.forceHeat(0.66);
    });
    const rush = await autopilot(page, 80);
    await page.waitForTimeout(400);
    const gameoverVisible = await page.getByTestId("gameover-overlay").isVisible();
    const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem("wok-master-hk-3d:v1") ?? "{}"));
    await shot(page, `${OUT}/wok-master-hk-3d-desktop-rush.png`);
    report.push({ extra: "rush", rush, gameoverVisible, stored });
  }

  await context.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 2));

const main = report.filter((r) => r.viewport);
const extras = report.filter((r) => r.extra);
const failed =
  main.some(
    (r) =>
      r.httpStatus !== 200 ||
      r.brandText !== "香港大牌檔・鑊氣神廚 3D" ||
      !r.brandTopLeft ||
      r.overflow > 0 ||
      r.problems.length > 0 ||
      r.badResponses.length > 0 ||
      r.canvasDims.w !== r.canvasDims.cw ||
      r.canvasDims.h !== r.canvasDims.ch ||
      r.swipe.goldenZone < 1 ||
      r.swipe.flying < 20 ||
      r.swipe.airborneFrames < 45 ||
      !(r.swipe.peakRenderY > 2.0) ||
      !(r.swipe.laterRenderY < r.swipe.peakRenderY - 0.4) ||
      r.swipe.distinctHeights < 10 ||
      r.swipe.maxMeshLag > 0.002 ||
      r.fever.banner < 1 ||
      !r.fever.fever ||
      !(r.wokDrag.after < r.wokDrag.before - 0.3) ||
      !(r.wokDrag.afterScreen < r.wokDrag.beforeScreen - 15),
  ) ||
  extras.some((r) => (r.extra === "clear" && (!r.overlayVisible || r.clear.phase !== "clear")) || (r.extra === "rush" && (!r.gameoverVisible || r.rush.phase !== "gameover")));

if (failed) {
  console.error("LIVE VERIFICATION FAILED");
  process.exitCode = 1;
} else {
  console.log("LIVE VERIFICATION PASSED");
}
