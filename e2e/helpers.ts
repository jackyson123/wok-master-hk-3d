import { expect, type CDPSession, type Page } from "@playwright/test";

export interface WokSnapshot {
  phase: "title" | "playing" | "paused" | "clear" | "gameover";
  mode: "rice" | "hofun" | "crab" | "rush";
  dish: "rice" | "hofun" | "crab";
  dishName: string;
  dishEmoji: string;
  plateIndex: number;
  plateCount: number;
  plateProgress: number;
  plateTarget: number;
  score: number;
  best: number;
  bestRush: number;
  bestRank: string | null;
  bestByDish: Record<string, number>;
  combo: number;
  maxCombo: number;
  mult: number;
  nextTier: number;
  heat: number;
  heatZone: "early" | "golden" | "over" | "burning";
  burnTimer: number;
  fever: boolean;
  feverMult: number;
  feverTime: number;
  feverMeter: number;
  rush: boolean;
  rushLeft: number;
  time: number;
  catches: number;
  misses: number;
  tosses: number;
  goldenTosses: number;
  burnTicks: number;
  rank: string | null;
  newBest: boolean;
  reason: string | null;
  diagnostics: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    programs: number;
    dpr: number;
    width: number;
    height: number;
    contextLost: boolean;
    restores: number;
    camera: { x: number; y: number; z: number; fov: number };
  };
  pools: {
    ingredientMeshes: number;
    visibleIngredientMeshes: number;
    activeParticles: number;
    activeSmoke: number;
    sceneChildren: number;
    wokVisible: boolean;
  };
  muted: boolean;
  seed: number;
  canvas: { w: number; h: number };
  wok: { x: number; targetX: number; screen: { x: number; y: number; visible: boolean }; tossAnim: number };
  pieces: { total: number; ready: number; flying: number; bouncing: number; missed: number };
}

export interface IngredientAuditRow {
  id: number;
  kind: string;
  state: string;
  group: number;
  sim: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  render: { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number };
  rotDot: number;
  lag: number;
}

export interface FlightFrame {
  frame: number;
  t: number;
  airborne: number;
  maxSimY: number;
  maxRenderY: number;
  maxLag: number;
  minLag: number;
}

export interface AutopilotResult {
  done: boolean;
  steps: number;
  t: number;
  phase: string;
  score: number;
  rank: string | null;
  catches: number;
  misses: number;
  plates: number;
  maxCombo: number;
  golden: number;
  burns: number;
}

declare global {
  interface Window {
    __wok?: {
      readonly ready: boolean;
      getState: () => WokSnapshot;
      advance: (seconds: number) => WokSnapshot;
      stepFrames: (n: number, dt?: number) => WokSnapshot;
      sampleFlight: (frames?: number, dt?: number) => FlightFrame[];
      start: (mode?: string, seed?: number) => WokSnapshot;
      retry: (seed?: number) => WokSnapshot;
      home: () => WokSnapshot;
      pause: () => WokSnapshot;
      resume: () => WokSnapshot;
      togglePause: () => void;
      setMuted: (m: boolean) => void;
      toss: () => { ok: boolean; zone: string; launched: number; points: number };
      setWok: (x: number) => WokSnapshot;
      moveWok: (dx: number) => WokSnapshot;
      holdDir: (dir: -1 | 0 | 1) => WokSnapshot;
      forceFever: () => WokSnapshot;
      forceHeat: (heat: number) => WokSnapshot;
      wokScreen: () => { x: number; y: number; visible: boolean };
      ingredientAudit: () => IngredientAuditRow[];
      loseContext: () => boolean;
      restoreContext: () => boolean;
    };
  }
}

/** Chromium in this headless Linux sandbox has no audio output device; the browser itself logs
 *  this line whenever a WebAudio context starts. It is environment noise, not an app error. */
const AUDIO_ENV_NOISE = /AudioContext encountered an error from the audio device|WebAudio renderer|Failed to start the audio device/i;

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && !AUDIO_ENV_NOISE.test(msg.text())) errors.push(`console: ${msg.text()}`);
    if (msg.type() === "warning" && /hydrat|did not match/i.test(msg.text())) errors.push(`hydration: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${String(err)}`));
  page.on("requestfailed", (req) => errors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText ?? ""}`));
  return errors;
}

export async function boot(page: Page, quality: "low" | "high" = "low"): Promise<void> {
  await page.goto(quality === "high" ? "/" : "/?quality=low", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForFunction(() => Boolean(window.__wok?.ready), null, { timeout: 120_000 });
  await expect(page.getByTestId("hud")).toBeVisible();
  await expect(page.getByTestId("title-overlay")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

export async function state(page: Page): Promise<WokSnapshot> {
  return page.evaluate(() => window.__wok!.getState());
}

export async function advance(page: Page, seconds: number): Promise<WokSnapshot> {
  return page.evaluate((s) => window.__wok!.advance(s), seconds);
}

export async function stepFrames(page: Page, n: number, dt = 1 / 60): Promise<WokSnapshot> {
  return page.evaluate(([count, h]) => window.__wok!.stepFrames(count, h), [n, dt] as const);
}

export async function startGame(page: Page, mode = "rice", seed = 101): Promise<WokSnapshot> {
  return page.evaluate(([m, s]) => window.__wok!.start(m, s), [mode, seed] as const);
}

export async function forceHeat(page: Page, heat: number): Promise<WokSnapshot> {
  return page.evaluate((h) => window.__wok!.forceHeat(h), heat);
}

export async function overflow(page: Page): Promise<{ scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number }> {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
}

/** Dispatch a real touch drag through CDP (mobile) — pointerdown → move → pointerup. */
export async function touchDrag(
  cdp: CDPSession,
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps = 6,
  holdAtEnd = false,
): Promise<void> {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
  for (let i = 1; i <= steps; i += 1) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id: 1 }] });
  }
  if (!holdAtEnd) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
}

/** A real mouse drag (desktop/tablet): press, move in steps, release. */
export async function mouseDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 6): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
}

/**
 * Plays the current run to completion in the browser through the real game API:
 * steers the wok (moveWok, the same path the arrow buttons take) toward the densest cluster
 * of airborne ingredients, and tosses in the golden heat zone. Uses stepFrames so every
 * frame still runs the real sim + 3D sync.
 */
export async function autoplay(page: Page, maxSeconds = 120): Promise<AutopilotResult> {
  return page.evaluate((limitSeconds) => {
    const api = window.__wok!;
    const dt = 1 / 60;
    const chunk = 4;
    let steps = 0;
    let t = 0;
    const maxSteps = Math.ceil(limitSeconds / (chunk * dt));
    while (steps < maxSteps) {
      const s = api.getState();
      if (s.phase !== "playing") {
        return {
          done: true,
          steps,
          t: Number(t.toFixed(1)),
          phase: s.phase,
          score: s.score,
          rank: s.rank,
          catches: s.catches,
          misses: s.misses,
          plates: s.plateIndex,
          maxCombo: s.maxCombo,
          golden: s.goldenTosses,
          burns: s.burnTicks,
        };
      }
      // steer toward the densest cluster of ingredients that are on their way down
      const audit = api.ingredientAudit();
      const xs: number[] = [];
      for (const a of audit) {
        if ((a.state === "flying" || a.state === "bouncing") && a.sim.y < 2.6) xs.push(a.sim.x);
      }
      if (!xs.length) {
        for (const a of audit) if (a.state === "flying" || a.state === "bouncing") xs.push(a.sim.x);
      }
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
      if (s.heat >= 0.62 && s.heat < 0.85 && s.pieces.ready === s.pieces.total && s.pieces.flying === 0 && s.pieces.bouncing === 0) {
        api.toss();
      } else if (s.heat >= 0.92 && s.pieces.ready >= s.pieces.total * 0.7) {
        api.toss();
      }
      api.stepFrames(chunk, dt);
      steps += 1;
      t += chunk * dt;
    }
    const s = api.getState();
    return {
      done: false,
      steps,
      t: Number(t.toFixed(1)),
      phase: s.phase,
      score: s.score,
      rank: s.rank,
      catches: s.catches,
      misses: s.misses,
      plates: s.plateIndex,
      maxCombo: s.maxCombo,
      golden: s.goldenTosses,
      burns: s.burnTicks,
    };
  }, maxSeconds);
}

/** Pick the click/tap point in the middle of the playfield (away from HUD controls). */
export function playfieldPoint(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const s = window.__wok!.getState();
    const w = s.canvas.w;
    const h = s.canvas.h;
    return { x: Math.round(w * 0.5), y: Math.round(h * 0.62) };
  });
}
