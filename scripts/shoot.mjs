/**
 * Capture the README / docs screenshots from a running build.
 *   BASE=http://127.0.0.1:3418 node scripts/shoot.mjs
 * Saves to docs/screenshots/ (or OUT).
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3418";
const OUT = process.env.OUT ?? "docs/screenshots";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-lcd-text", "--disable-dev-shm-usage"],
});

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
    return api.getState();
  }, maxSeconds);
}

async function shot(page, path, tries = 4) {
  for (let i = 0; i < tries; i += 1) {
    try {
      await page.screenshot({ path, timeout: 45_000, animations: "disabled" });
      return true;
    } catch (err) {
      console.log("retry screenshot", path, String(err).slice(0, 120));
      await page.waitForTimeout(600);
    }
  }
  console.log("FAILED screenshot", path);
  return false;
}

async function open(name, width, height, mobile) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
    locale: "zh-HK",
    timezoneId: "Asia/Hong_Kong",
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForFunction(() => Boolean(window.__wok?.ready), null, { timeout: 120_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2200);
  return { ctx, page, name };
}

const targets = [
  { name: "desktop", w: 1440, h: 900, mobile: false },
  { name: "tablet", w: 980, h: 1400, mobile: false },
  { name: "mobile", w: 390, h: 844, mobile: true },
];

for (const t of targets) {
  const { ctx, page, name } = await open(t.name, t.w, t.h, t.mobile);

  // title screen
  await shot(page, `${OUT}/${name}-title.png`);

  // start 揚州炒飯 and watch the wok
  await page.evaluate(() => window.__wok.start("rice", 777));
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__wok.forceHeat(0.7));
  await page.waitForTimeout(250);
  await shot(page, `${OUT}/${name}-play.png`);

  // golden toss → near the apex of the flight
  await page.evaluate(() => window.__wok.toss());
  await page.evaluate(() => window.__wok.stepFrames(34, 1 / 60));
  await page.waitForTimeout(450);
  await shot(page, `${OUT}/${name}-flight.png`);

  // let them land, then clear the whole dish with the autopilot for the result modal
  await page.evaluate(() => window.__wok.stepFrames(140, 1 / 60));
  if (name !== "tablet") {
    await page.evaluate(() => {
      window.__wok.forceHeat(0.66);
      window.__wok.toss();
    });
    const res = await autopilot(page, 60);
    await page.waitForTimeout(350);
    await shot(page, `${OUT}/${name}-clear.png`);
    console.log(name, "clear", JSON.stringify({ phase: res.phase, score: res.score, rank: res.rank, catches: res.catches }));
  } else {
    // tablet: fever shot instead of clear
    await page.evaluate(() => window.__wok.forceFever());
    await page.evaluate(() => {
      window.__wok.forceHeat(0.72);
      window.__wok.toss();
    });
    await page.evaluate(() => window.__wok.stepFrames(26, 1 / 60));
    await page.waitForTimeout(450);
    await shot(page, `${OUT}/${name}-fever.png`);
  }

  // fever shot on desktop + mobile
  if (name !== "tablet") {
    await page.evaluate(() => window.__wok.start("crab", 888));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__wok.forceFever());
    await page.evaluate(() => {
      window.__wok.forceHeat(0.74);
      window.__wok.toss();
    });
    await page.evaluate(() => window.__wok.stepFrames(26, 1 / 60));
    await page.waitForTimeout(450);
    await shot(page, `${OUT}/${name}-fever.png`);
  }
  await page.evaluate(() => window.__wok.home());
  await ctx.close();
}

await browser.close();
console.log("screenshots saved to", OUT);
