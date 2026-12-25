import { describe, expect, it } from "vitest";
import {
  FEVER_DURATION,
  GOLDEN_BONUS,
  HEAT_START,
  PLATE_BONUS,
  RUSH_DISH_SECONDS,
  RUSH_DURATION,
  TOSS_COOL,
  WOK_X_LIMIT,
  BURN_PENALTY,
} from "@/lib/game/constants";
import { DISHES, rushRank } from "@/lib/game/dishes";
import { GameSim } from "@/lib/game/simulation";
import { effectiveMultiplier } from "@/lib/game/scoring";
import { clamp } from "@/lib/game/rng";
import type { GameEvent, PieceKind, RushRecord } from "@/lib/game/types";

function castCatch(sim: GameSim, kind: PieceKind = "rice") {
  (
    sim as unknown as {
      registerCatch(e: { pieceId: number; kind: PieceKind; x: number; y: number; z: number }): void;
    }
  ).registerCatch({ pieceId: 0, kind, x: sim.wokX, y: 1, z: 0 });
}

/** A simple "smart wok" that slides under the median landing point of descending pieces. */
function steer(sim: GameSim) {
  const lands: number[] = [];
  for (const p of sim.physics.pieces) {
    if (p.state === "flying" && p.vy < 0) {
      const t = (p.y - 1.0) / -p.vy;
      lands.push(p.x + p.vx * t);
    }
  }
  if (!lands.length) return;
  lands.sort((a, b) => a - b);
  const mid = lands[Math.floor(lands.length / 2)];
  sim.snapWok(clamp(mid, -WOK_X_LIMIT, WOK_X_LIMIT));
}

function run(sim: GameSim, seconds: number, events: GameEvent[] = [], auto = false): GameEvent[] {
  const dt = 1 / 60;
  let left = seconds;
  while (left > 1e-9) {
    const h = Math.min(dt, left);
    if (auto) steer(sim);
    sim.step(h);
    events.push(...sim.drainEvents());
    left -= h;
  }
  return events;
}

const RECORD: RushRecord = { bestRush: 0, bestRank: null, bestByDish: { rice: 0, hofun: 0, crab: 0 }, muted: false };

describe("GameSim · start & toss zones", () => {
  it("starts a classic dish with every ingredient resting in the wok", () => {
    const sim = new GameSim({ record: RECORD });
    sim.start("rice", 101);
    expect(sim.phase).toBe("playing");
    expect(sim.dish).toBe("rice");
    expect(sim.physics.pieces).toHaveLength(DISHES.rice.pieces.length);
    expect(sim.physics.readyCount()).toBe(DISHES.rice.pieces.length);
    expect(sim.heat).toBe(HEAT_START);
    expect(sim.score).toBe(0);
    expect(sim.hudKey()).toContain("playing");
    const hud = sim.getHud();
    expect(hud.dishName).toBe("揚州炒飯");
    expect(hud.plateCount).toBe(3);
    expect(hud.mult).toBe(1);
    expect(hud.heatZone).toBe("early");
    const ev = sim.drainEvents();
    expect(ev[0].type).toBe("start");
  });

  it("an early toss launches the ingredients but earns no golden bonus", () => {
    const sim = new GameSim();
    sim.start("rice", 5);
    const r = sim.toss();
    expect(r.ok).toBe(true);
    expect(r.zone).toBe("early");
    expect(r.launched).toBe(26);
    expect(r.points).toBe(0);
    expect(sim.tosses).toBe(1);
    expect(sim.goldenTosses).toBe(0);
    expect(sim.score).toBe(0);
    expect(sim.heat).toBeCloseTo(Math.max(0, HEAT_START - TOSS_COOL), 6);
    expect(sim.tossAnim).toBeGreaterThan(0);
    expect(sim.physics.readyCount()).toBe(0);
    expect(sim.physics.airborneCount()).toBe(26);
  });

  it("a golden-zone toss pays the golden bonus, fills the wok-hei meter and cools the wok", () => {
    const sim = new GameSim();
    sim.start("rice", 5);
    sim.heat = 0.7;
    const r = sim.toss();
    expect(r.zone).toBe("golden");
    expect(r.points).toBe(GOLDEN_BONUS);
    expect(sim.score).toBe(GOLDEN_BONUS);
    expect(sim.goldenTosses).toBe(1);
    expect(sim.feverMeter).toBeCloseTo(0.18, 6);
    expect(sim.heat).toBeCloseTo(0.36, 6);
    const ev = sim.drainEvents();
    expect(ev.some((e) => e.type === "golden" && e.points === GOLDEN_BONUS)).toBe(true);
  });

  it("an over-hot toss gives no golden bonus but still lifts heat off the wok", () => {
    const sim = new GameSim();
    sim.start("hofun", 5);
    sim.heat = 0.93;
    const r = sim.toss();
    expect(r.zone).toBe("over");
    expect(r.points).toBe(0);
    expect(sim.score).toBe(0);
    expect(sim.heat).toBeCloseTo(0.59, 6);
  });

  it("tossing with nothing in the wok is an empty toss (cools only)", () => {
    const sim = new GameSim();
    sim.start("crab", 5);
    sim.heat = 0.7;
    sim.toss();
    const heatAfterFirst = sim.heat;
    const tosses = sim.tosses;
    sim.heat = 0.7;
    const r2 = sim.toss();
    expect(r2.zone).toBe("empty");
    expect(r2.launched).toBe(0);
    expect(sim.tosses).toBe(tosses);
    expect(sim.heat).toBeCloseTo(0.36, 6);
    expect(heatAfterFirst).toBeCloseTo(0.36, 6);
  });

  it("toss does nothing outside playing", () => {
    const sim = new GameSim();
    expect(sim.phase).toBe("title");
    const r = sim.toss();
    expect(r.ok).toBe(false);
    expect(sim.tosses).toBe(0);
  });
});

describe("GameSim · catching, combo and multipliers", () => {
  it("steps the wok physics, catches ingredients with the smart wok and scores each catch", () => {
    const sim = new GameSim();
    sim.start("rice", 2024);
    sim.heat = 0.7;
    const events: GameEvent[] = [];
    events.push(...sim.drainEvents());
    sim.toss();
    events.push(...sim.drainEvents());
    run(sim, 2.8, events, true);
    const catches = events.filter((e) => e.type === "catch");
    expect(catches.length).toBeGreaterThan(14);
    expect(sim.catches).toBe(catches.length);
    expect(sim.score).toBeGreaterThan(0);
    expect(sim.plateProgress + (sim.platesServed * DISHES.rice.plateTarget)).toBe(catches.length);
    // every catch event's points match the piece value × the multiplier at that combo
    for (const c of catches) {
      if (c.type === "catch") expect(c.points).toBe(DISHES.rice.pieceValue * c.mult);
    }
    // after the flight everything is back in the wok or topped up
    expect(sim.physics.readyCount()).toBeGreaterThanOrEqual(22);
  });

  it("raises the combo multiplier at 8 and 20 catches", () => {
    const sim = new GameSim();
    sim.start("rice", 1);
    for (let i = 0; i < 7; i += 1) castCatch(sim);
    expect(sim.combo).toBe(7);
    expect(sim.getHud().mult).toBe(1);
    expect(sim.score).toBe(70);
    // the 8th catch itself is already worth x2
    castCatch(sim);
    expect(sim.combo).toBe(8);
    expect(sim.getHud().mult).toBe(2);
    expect(sim.score).toBe(70 + 20);
    for (let i = 0; i < 11; i += 1) castCatch(sim);
    expect(sim.combo).toBe(19);
    expect(sim.getHud().mult).toBe(2);
    sim.drainEvents();
    castCatch(sim); // 20th
    expect(sim.combo).toBe(20);
    expect(sim.getHud().mult).toBe(3);
    expect(sim.score).toBe(90 + 11 * 20 + 30);
    castCatch(sim); // 21st → x3
    const last = sim.drainEvents().filter((e) => e.type === "catch");
    expect(last[0].type === "catch" && last[0].points === 30).toBe(true);
    const comboEvents = sim
      .drainEvents()
      .filter((e) => e.type === "combo");
    expect(comboEvents).toEqual([]);
  });

  it("a miss resets the combo", () => {
    const sim = new GameSim();
    sim.start("rice", 1);
    for (let i = 0; i < 10; i += 1) castCatch(sim);
    expect(sim.combo).toBe(10);
    sim.drainEvents();
    (sim as unknown as { registerMiss(e: { pieceId: number; kind: PieceKind; x: number; z: number }): void }).registerMiss({
      pieceId: 0,
      kind: "rice",
      x: 2,
      z: 0,
    });
    expect(sim.combo).toBe(0);
    expect(sim.getHud().mult).toBe(1);
    expect(sim.drainEvents().some((e) => e.type === "miss")).toBe(true);
  });

  it("fills the wok-hei meter with golden tosses and triggers Fever at 100%", () => {
    const sim = new GameSim();
    sim.start("rice", 3);
    sim.heat = 0.7;
    sim.toss();
    expect(sim.fever).toBe(false);
    // 0.18 from the golden toss + 0.008 per catch → 103 catches fill the rest
    for (let i = 0; i < 102; i += 1) castCatch(sim);
    expect(sim.fever).toBe(false);
    castCatch(sim);
    expect(sim.fever).toBe(true);
    expect(sim.feverTime).toBeCloseTo(FEVER_DURATION, 5);
    expect(sim.feverMeter).toBe(1);
    const ev = sim.drainEvents();
    expect(ev.some((e) => e.type === "feverStart")).toBe(true);
  });

  it("Fever multiplies points by x2 / x3 / x5 depending on the combo", () => {
    const sim = new GameSim();
    sim.start("rice", 4);
    for (let i = 0; i < 8; i += 1) castCatch(sim);
    sim.drainEvents();
    sim.heat = 0.15;
    sim.forceFever();
    expect(sim.fever).toBe(true);
    expect(sim.getHud().mult).toBe(3);
    expect(sim.getHud().feverMult).toBe(3);
    castCatch(sim); // combo 9 → fever x3
    const ev1 = sim.drainEvents().filter((e) => e.type === "catch");
    expect(ev1[0].type === "catch" && ev1[0].points === 30).toBe(true);
    for (let i = 0; i < 11; i += 1) castCatch(sim);
    expect(sim.combo).toBe(20);
    expect(sim.getHud().mult).toBe(5);
    sim.drainEvents();
    castCatch(sim); // combo 21 → fever x5 → 10 × 5 = 50
    expect(sim.combo).toBe(21);
    const ev2 = sim.drainEvents().filter((e) => e.type === "catch");
    expect(ev2[0].type === "catch" && ev2[0].mult === 5 && ev2[0].points === 50).toBe(true);
  });

  it("Fever x2 at a low combo, slows heating and ends after 8 seconds", () => {
    const sim = new GameSim();
    sim.start("rice", 4);
    sim.heat = 0.15;
    sim.forceFever();
    expect(sim.getHud().mult).toBe(2);
    const events = run(sim, 1, [], false);
    expect(sim.fever).toBe(true);
    expect(sim.heat).toBeCloseTo(0.15 + DISHES.rice.heatRate * 0.65, 2);
    expect(events.some((e) => e.type === "feverEnd")).toBe(false);
    run(sim, 7.3, events, false);
    expect(sim.fever).toBe(false);
    expect(sim.feverTime).toBe(0);
    expect(sim.feverMeter).toBe(0);
    expect(events.some((e) => e.type === "feverEnd")).toBe(true);
    expect(sim.getHud().mult).toBe(1);
  });

  it("effectiveMultiplier stays consistent with the HUD", () => {
    const sim = new GameSim();
    sim.start("crab", 9);
    sim.forceFever();
    for (let i = 0; i < 25; i += 1) castCatch(sim, "crab");
    const hud = sim.getHud();
    expect(hud.mult).toBe(effectiveMultiplier(hud.combo, hud.fever));
    expect(hud.maxCombo).toBe(25);
  });
});

describe("GameSim · heat, burning and cooling", () => {
  it("heats up at the dish rate while playing", () => {
    const sim = new GameSim();
    sim.start("hofun", 7);
    run(sim, 1.0);
    expect(sim.heat).toBeCloseTo(HEAT_START + DISHES.hofun.heatRate, 2);
    expect(sim.getHud().heatZone).toBe("early");
  });

  it("burns at full heat: deducts points, resets the combo and emits burn events every second", () => {
    const sim = new GameSim();
    sim.start("rice", 7);
    for (let i = 0; i < 10; i += 1) castCatch(sim);
    const scoreBefore = sim.score;
    sim.heat = 1;
    const events = run(sim, 0.9);
    expect(sim.burnTicks).toBe(0);
    expect(sim.getHud().heatZone).toBe("burning");
    run(sim, 0.2, events);
    expect(sim.burnTicks).toBe(1);
    expect(sim.score).toBe(Math.max(0, scoreBefore - BURN_PENALTY));
    expect(sim.combo).toBe(0);
    expect(events.filter((e) => e.type === "burn")).toHaveLength(1);
    run(sim, 1.0, events);
    expect(sim.burnTicks).toBe(2);
  });

  it("tossing off the heat clears the burn timer", () => {
    const sim = new GameSim();
    sim.start("rice", 7);
    sim.heat = 1;
    run(sim, 0.6);
    expect(sim.burnTimer).toBeGreaterThan(0.4);
    sim.toss();
    expect(sim.burnTimer).toBe(0);
    expect(sim.heat).toBeCloseTo(1 - TOSS_COOL, 5);
    run(sim, 0.8);
    expect(sim.burnTicks).toBe(0);
  });

  it("classic stages heat at different rates (ho fun is the fastest)", () => {
    const a = new GameSim();
    const b = new GameSim();
    const c = new GameSim();
    a.start("rice", 1);
    b.start("hofun", 1);
    c.start("crab", 1);
    run(a, 1);
    run(b, 1);
    run(c, 1);
    expect(b.heat).toBeGreaterThan(c.heat);
    expect(c.heat).toBeGreaterThan(a.heat);
  });
});

describe("GameSim · plates, clear and records", () => {
  it("serves a plate every plateTarget catches and clears the dish after 3 plates", () => {
    const sim = new GameSim();
    sim.start("rice", 8);
    const cfg = DISHES.rice;
    for (let i = 0; i < cfg.plateTarget; i += 1) castCatch(sim);
    expect(sim.platesServed).toBe(1);
    expect(sim.plateProgress).toBe(0);
    const plateEv = sim.drainEvents().filter((e) => e.type === "plate");
    expect(plateEv).toHaveLength(1);
    expect(sim.phase).toBe("playing");
    for (let i = 0; i < cfg.plateTarget * 2; i += 1) castCatch(sim);
    expect(sim.platesServed).toBe(3);
    // the stage only clears after the next step notices the last plate
    sim.step(1 / 60);
    expect(sim.phase).toBe("clear");
    expect(sim.rank).not.toBeNull();
    expect(sim.newBest).toBe(true);
    expect(sim.bestByDish.rice).toBe(sim.score);
    expect(sim.getHud().best).toBe(sim.score);
    const ev = sim.drainEvents();
    expect(ev.some((e) => e.type === "clear")).toBe(true);
  });

  it("marks newBest false when the score does not beat the stored record", () => {
    const sim = new GameSim({ record: { ...RECORD, bestByDish: { rice: 999999, hofun: 0, crab: 0 } } });
    sim.start("rice", 8);
    for (let i = 0; i < 90; i += 1) castCatch(sim);
    sim.step(1 / 60);
    expect(sim.phase).toBe("clear");
    expect(sim.newBest).toBe(false);
    expect(sim.bestByDish.rice).toBe(999999);
    expect(sim.getHud().best).toBe(999999);
  });

  it("plate bonus scales with the multiplier at serve time", () => {
    const sim = new GameSim();
    sim.start("rice", 8);
    for (let i = 0; i < 8; i += 1) castCatch(sim);
    sim.drainEvents();
    for (let i = 0; i < 22; i += 1) castCatch(sim);
    expect(sim.platesServed).toBe(1);
    const plate = sim.drainEvents().find((e) => e.type === "plate");
    expect(plate?.type === "plate" && plate.bonus).toBeGreaterThanOrEqual(PLATE_BONUS);
  });
});

describe("GameSim · Rush mode", () => {
  it("rotates all three dishes every 15 seconds and ends after 60 seconds", () => {
    const sim = new GameSim();
    sim.start("rush", 31);
    expect(sim.mode).toBe("rush");
    expect(sim.rush).toBe(true);
    expect(sim.dish).toBe("rice");
    expect(sim.getHud().rushLeft).toBe(RUSH_DURATION);
    const events: GameEvent[] = [...sim.drainEvents()];
    run(sim, RUSH_DISH_SECONDS + 0.05, events);
    expect(sim.dish).toBe("hofun");
    expect(sim.physics.pieces).toHaveLength(DISHES.hofun.pieces.length);
    run(sim, RUSH_DISH_SECONDS, events);
    expect(sim.dish).toBe("crab");
    run(sim, RUSH_DISH_SECONDS, events);
    expect(sim.dish).toBe("rice");
    expect(sim.phase).toBe("playing");
    run(sim, RUSH_DISH_SECONDS, events);
    expect(sim.phase).toBe("gameover");
    expect(sim.rushLeft).toBe(0);
    expect(sim.reason).toBe("timeup");
    expect(events.filter((e) => e.type === "dishChange")).toHaveLength(3);
    const go = events.find((e) => e.type === "gameover");
    expect(go?.type === "gameover" && go.mode === "rush").toBe(true);
  });

  it("records the rush best score and rank in localStorage-backed state", () => {
    const sim = new GameSim({ record: { ...RECORD, bestRush: 100, bestRank: "C" } });
    sim.start("rush", 41);
    // jump close to the end, cool the wok down, stack up a score, then let the clock run out
    sim.rushLeft = 0.3;
    sim.heat = 0.1;
    for (let i = 0; i < 70; i += 1) castCatch(sim);
    expect(sim.score).toBeGreaterThan(2200);
    sim.drainEvents();
    run(sim, 0.35);
    expect(sim.phase).toBe("gameover");
    expect(sim.rank).toBe(rushRank(sim.score));
    expect(sim.newBest).toBe(true);
    expect(sim.bestRush).toBe(sim.score);
    expect(sim.bestRank).toBe(sim.rank);
    expect(sim.getHud().bestRush).toBe(sim.score);
  });

  it("serving plates in rush keeps the run going instead of clearing", () => {
    const sim = new GameSim();
    sim.start("rush", 51);
    for (let i = 0; i < DISHES.rice.plateTarget; i += 1) castCatch(sim);
    sim.step(1 / 60);
    expect(sim.platesServed).toBe(1);
    expect(sim.phase).toBe("playing");
  });
});

describe("GameSim · wok movement, pause and lifecycle", () => {
  it("glides the wok toward the target and clamps to the range", () => {
    const sim = new GameSim();
    sim.start("rice", 61);
    sim.setWokTarget(10);
    expect(sim.wokTargetX).toBe(WOK_X_LIMIT);
    run(sim, 0.5);
    expect(sim.wokX).toBeCloseTo(WOK_X_LIMIT, 2);
    sim.nudgeWok(-0.5);
    expect(sim.wokTargetX).toBeCloseTo(WOK_X_LIMIT - 0.5, 5);
    run(sim, 0.5);
    expect(sim.wokX).toBeCloseTo(WOK_X_LIMIT - 0.5, 2);
    sim.snapWok(0);
    expect(sim.wokX).toBe(0);
  });

  it("pausing freezes the simulation and resuming continues it", () => {
    const sim = new GameSim();
    sim.start("rice", 61);
    run(sim, 0.5);
    sim.pause();
    expect(sim.phase).toBe("paused");
    const t = sim.time;
    const h = sim.heat;
    run(sim, 1);
    expect(sim.time).toBe(t);
    expect(sim.heat).toBe(h);
    sim.resume();
    expect(sim.phase).toBe("playing");
    run(sim, 0.5);
    expect(sim.time).toBeGreaterThan(t);
  });

  it("returning to title resets the run state but keeps records", () => {
    const sim = new GameSim({ record: { ...RECORD, bestRush: 5555, bestRank: "A" } });
    sim.start("rush", 61);
    for (let i = 0; i < 5; i += 1) castCatch(sim);
    sim.toTitle();
    expect(sim.phase).toBe("title");
    expect(sim.combo).toBe(0);
    expect(sim.fever).toBe(false);
    expect(sim.bestRush).toBe(5555);
    expect(sim.bestRank).toBe("A");
    const hud = sim.getHud();
    expect(hud.score).toBeGreaterThan(0); // score stays as-is until the next start
  });

  it("retry restarts the same mode with a fresh score", () => {
    const sim = new GameSim();
    sim.start("crab", 71);
    for (let i = 0; i < 5; i += 1) castCatch(sim, "crab");
    sim.retry();
    expect(sim.mode).toBe("crab");
    expect(sim.dish).toBe("crab");
    expect(sim.score).toBe(0);
    expect(sim.combo).toBe(0);
    expect(sim.phase).toBe("playing");
    expect(sim.physics.readyCount()).toBe(DISHES.crab.pieces.length);
  });

  it("hudKey changes when the HUD would visibly change", () => {
    const sim = new GameSim();
    sim.start("rice", 1);
    const k0 = sim.hudKey();
    sim.heat = 0.75;
    expect(sim.hudKey()).not.toBe(k0);
    const k1 = sim.hudKey();
    run(sim, 0.1);
    expect(sim.hudKey()).not.toBe(k1);
  });
});
