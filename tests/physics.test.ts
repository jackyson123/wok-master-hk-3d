import { describe, expect, it } from "vitest";
import { DISHES } from "@/lib/game/dishes";
import { mulberry32 } from "@/lib/game/rng";
import { WokPhysics, isInsideWok, type Piece } from "@/lib/game/physics";
import {
  BOUNCE_RESTITUTION,
  GRAVITY,
  RESPAWN_TIME,
  WOK_CATCH_RX,
  WOK_REST_Y,
  WOK_RIM_Y,
} from "@/lib/game/constants";

function make(seed = 7) {
  const rng = mulberry32(seed);
  const phys = new WokPhysics(rng);
  return { phys, rng };
}

function stepFor(phys: WokPhysics, seconds: number, wokX = 0, onStep?: (dt: number) => void) {
  const dt = 1 / 60;
  let left = seconds;
  const totals = { catches: 0, misses: 0, respawns: 0, settles: 0 };
  while (left > 1e-9) {
    const h = Math.min(dt, left);
    const ev = phys.step(h, wokX);
    totals.catches += ev.catches.length;
    totals.misses += ev.misses.length;
    totals.respawns += ev.respawns.length;
    totals.settles += ev.settles.length;
    onStep?.(h);
    left -= h;
  }
  return totals;
}

describe("WokPhysics · reset & launch", () => {
  it("scatters every ingredient at rest inside the wok opening", () => {
    const { phys } = make();
    phys.reset(DISHES.rice.pieces);
    expect(phys.pieces).toHaveLength(26);
    expect(phys.readyCount()).toBe(26);
    for (const p of phys.pieces) {
      expect(p.state).toBe("ready");
      expect(isInsideWok(p.restX, p.restZ, 0)).toBe(true);
      expect(p.restY).toBeGreaterThan(WOK_REST_Y - 0.1);
      expect(p.restY).toBeLessThan(WOK_REST_Y + 0.1);
    }
  });

  it("assigns sequential per-kind group indices for instanced meshes", () => {
    const { phys } = make();
    phys.reset(DISHES.rice.pieces);
    const byKind = new Map<string, number[]>();
    for (const p of phys.pieces) {
      const arr = byKind.get(p.kind) ?? [];
      arr.push(p.group);
      byKind.set(p.kind, arr);
    }
    for (const [, arr] of byKind) {
      expect(arr).toEqual(arr.map((_, i) => i));
    }
    expect(byKind.get("rice")).toHaveLength(16);
    expect(byKind.get("shrimp")).toHaveLength(4);
  });

  it("launches every ready piece upward with spin and leaves none behind", () => {
    const { phys } = make(11);
    phys.reset(DISHES.hofun.pieces);
    const launched = phys.launch(0, DISHES.hofun);
    expect(launched).toBe(10);
    expect(phys.readyCount()).toBe(0);
    expect(phys.airborneCount()).toBe(10);
    for (const p of phys.pieces) {
      expect(p.state).toBe("flying");
      expect(p.vy).toBeGreaterThan(5);
      expect(Math.abs(p.avx) + Math.abs(p.avy) + Math.abs(p.avz)).toBeGreaterThan(0);
    }
  });

  it("is deterministic for the same seed", () => {
    const a = make(123);
    const b = make(123);
    a.phys.reset(DISHES.crab.pieces);
    b.phys.reset(DISHES.crab.pieces);
    a.phys.launch(0.2, DISHES.crab);
    b.phys.launch(0.2, DISHES.crab);
    stepFor(a.phys, 1.5, 0.2);
    stepFor(b.phys, 1.5, 0.2);
    expect(a.phys.pieces.map((p) => [p.state, p.x.toFixed(4), p.y.toFixed(4), p.z.toFixed(4)])).toEqual(
      b.phys.pieces.map((p) => [p.state, p.x.toFixed(4), p.y.toFixed(4), p.z.toFixed(4)]),
    );
  });
});

describe("WokPhysics · arcs, catch & bounce", () => {
  it("rises to an apex then falls back to the rim, bounces and settles in the wok", () => {
    const { phys } = make(21);
    // tight spread so the centred wok catches everything
    phys.reset(DISHES.rice.pieces);
    const cfg = { ...DISHES.rice, spread: 0.15 };
    phys.launch(0, cfg);
    let maxY = 0;
    let sawAscending = false;
    let sawDescending = false;
    const totals = { catches: 0, misses: 0, respawns: 0, settles: 0 };
    for (let i = 0; i < 300; i += 1) {
      const ev = phys.step(1 / 60, 0);
      totals.catches += ev.catches.length;
      totals.misses += ev.misses.length;
      totals.settles += ev.settles.length;
      for (const p of phys.pieces) {
        if (p.y > maxY) maxY = p.y;
        if (p.state === "flying" && p.vy > 0) sawAscending = true;
        if (p.state === "flying" && p.vy < 0) sawDescending = true;
      }
    }
    expect(sawAscending).toBe(true);
    expect(sawDescending).toBe(true);
    expect(maxY).toBeGreaterThan(WOK_RIM_Y + 1.4);
    expect(totals.catches).toBe(26);
    expect(totals.misses).toBe(0);
    expect(totals.settles).toBe(26);
    expect(phys.readyCount()).toBe(26);
  });

  it("bounces once inside the wok before settling (restitution applied)", () => {
    const { phys } = make(22);
    phys.reset(DISHES.crab.pieces);
    const cfg = { ...DISHES.crab, spread: 0.1 };
    phys.launch(0, cfg);
    let sawBounce = false;
    let bouncedVy = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 240; i += 1) {
      phys.step(dt, 0);
      for (const p of phys.pieces) {
        if (p.state === "bouncing" && !sawBounce) {
          sawBounce = true;
          bouncedVy = p.vy;
        }
      }
      if (sawBounce && i < 42) {
        // keep checking that the bounce is a real upward arc
        const b = phys.pieces.find((q) => q.state === "bouncing");
        if (b) expect(b.vy).toBeLessThan(0); // gravity pulls it back
      }
    }
    expect(sawBounce).toBe(true);
    expect(bouncedVy).toBeGreaterThan(0);
    expect(bouncedVy).toBeLessThan(GRAVITY * 0.6);
    expect(BOUNCE_RESTITUTION).toBeLessThan(0.5);
    expect(phys.readyCount()).toBe(8);
  });

  it("counts a miss when the wok is moved away, then respawns the piece", () => {
    const { phys } = make(23);
    phys.reset(DISHES.hofun.pieces);
    phys.launch(0, { ...DISHES.hofun, spread: 0.1 });
    // let them fall, but dodge the wok far to the right before they reach the rim
    stepFor(phys, 0.75, 0);
    const res = stepFor(phys, 1.0, 1.95);
    expect(res.catches).toBe(0);
    expect(res.misses).toBe(10);
    expect(phys.readyCount()).toBe(0);
    // after the respawn delay every piece is topped up into the wok again
    const res2 = stepFor(phys, RESPAWN_TIME + 0.2, 1.95);
    expect(res2.respawns).toBe(10);
    expect(phys.readyCount()).toBe(10);
  });

  it("catches a piece under its own landing point and misses the ones opposite", () => {
    const { phys } = make(31);
    phys.reset(DISHES.rice.pieces);
    phys.launch(0, DISHES.rice);
    // find where pieces will land: run the flight once with a tiny dodge wok
    const flight = (2 * 7.8 * 1.0) / GRAVITY;
    const landing = phys.pieces.map((p) => p.x + p.vx * flight);
    const maxIdx = landing.indexOf(Math.max(...landing));
    const target = Math.max(...landing);
    expect(target).toBeGreaterThan(WOK_CATCH_RX * 0.5);
    const caught = stepFor(phys, 1.4, target - 0.2);
    expect(caught.catches).toBeGreaterThan(0);
    expect(caught.misses).toBeGreaterThan(0);
    void maxIdx;
  });

  it("crossing the rim outside the ellipse is a miss even with the wok centred", () => {
    const { phys } = make(41);
    phys.reset(DISHES.rice.pieces);
    phys.launch(0, { ...DISHES.rice, spread: 2.4 });
    const res = stepFor(phys, 1.4, 0);
    expect(res.catches + res.misses).toBe(26);
    expect(res.misses).toBeGreaterThanOrEqual(2);
  });
});

describe("WokPhysics · worldPos helper", () => {
  it("ready pieces ride the wok; flying pieces use their world coordinates", () => {
    const { phys } = make();
    phys.reset(DISHES.hofun.pieces);
    const p = phys.pieces[0] as Piece;
    const a = WokPhysics.worldPos(p, 1.2);
    expect(a.x).toBeCloseTo(1.2 + p.restX, 5);
    phys.launch(1.2, DISHES.hofun);
    const b = WokPhysics.worldPos(p, -1.2);
    expect(b.x).toBeCloseTo(p.x, 5);
    expect(b.y).toBeCloseTo(p.y, 5);
  });
});
