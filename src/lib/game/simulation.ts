import {
  BURN_INTERVAL,
  BURN_PENALTY,
  FEVER_DECAY,
  FEVER_DURATION,
  FEVER_GAIN_CATCH,
  FEVER_GAIN_GOLDEN,
  FEVER_HEAT_SCALE,
  FIXED_SEED,
  GOLDEN_BONUS,
  GOLDEN_HIGH,
  GOLDEN_LOW,
  HEAT_START,
  PLATE_BONUS,
  RUSH_DISH_ORDER,
  RUSH_DISH_SECONDS,
  RUSH_DURATION,
  TOSS_ANIM_TIME,
  TOSS_COOL,
  WOK_SPEED,
  WOK_X_LIMIT,
} from "./constants";
import { DISHES, dishRank, rushRank } from "./dishes";
import { WokPhysics, type CatchEvent, type LaunchConfig, type MissEvent } from "./physics";
import { catchesToNextTier, effectiveMultiplier, feverMultiplier, formatScore, heatZoneOf } from "./scoring";
import { mulberry32, clamp, type Rng } from "./rng";
import type {
  DishId,
  GameEvent,
  HudSnapshot,
  Mode,
  Phase,
  Rank,
  RushRecord,
  TossZone,
} from "./types";

export interface TossResult {
  ok: boolean;
  zone: TossZone;
  launched: number;
  points: number;
}

const LAUNCH_CFG: Record<DishId, LaunchConfig> = {
  rice: { launchSpeed: DISHES.rice.launchSpeed, spread: DISHES.rice.spread, zSpread: DISHES.rice.zSpread },
  hofun: { launchSpeed: DISHES.hofun.launchSpeed, spread: DISHES.hofun.spread, zSpread: DISHES.hofun.zSpread },
  crab: { launchSpeed: DISHES.crab.launchSpeed, spread: DISHES.crab.spread, zSpread: DISHES.crab.zSpread },
};

export interface SimInit {
  seed?: number;
  record?: RushRecord;
}

/**
 * The whole wok-tossing game state machine: heat, golden-zone tosses, flying ingredients,
 * catches/misses, combo + fever multiplier, plates, classic dish stages and Rush mode.
 * Pure TypeScript — no DOM / Three.js / React.
 */
export class GameSim {
  phase: Phase = "title";
  mode: Mode = "rice";
  dish: DishId = "rice";
  seed: number;
  rng: Rng;
  physics: WokPhysics;

  events: GameEvent[] = [];

  score = 0;
  bestRush = 0;
  bestRank: Rank | null = null;
  bestByDish: Record<DishId, number> = { rice: 0, hofun: 0, crab: 0 };

  combo = 0;
  maxCombo = 0;

  heat = HEAT_START;
  burnTimer = 0;
  burnTicks = 0;

  fever = false;
  feverTime = 0;
  feverMeter = 0;

  wokX = 0;
  wokTargetX = 0;

  plateProgress = 0;
  platesServed = 0;

  time = 0;
  rushLeft = RUSH_DURATION;
  rushDishIndex = 0;

  catches = 0;
  misses = 0;
  tosses = 0;
  goldenTosses = 0;

  rank: Rank | null = null;
  newBest = false;
  reason: string | null = null;

  /** Toss flip animation countdown for the 3D wok. */
  tossAnim = 0;
  /** Last direction the wok was pushed (for lean). */
  wokVx = 0;

  private lastMult = 1;
  private smokeT = 0;

  constructor(init: SimInit = {}) {
    this.seed = init.seed ?? FIXED_SEED;
    this.rng = mulberry32(this.seed);
    this.physics = new WokPhysics(this.rng);
    if (init.record) {
      this.bestRush = init.record.bestRush;
      this.bestRank = init.record.bestRank;
      this.bestByDish = { ...init.record.bestByDish };
    }
    this.physics.reset(DISHES.rice.pieces);
  }

  /* ------------------------------------------------------------------ helpers */

  get dishCfg() {
    return DISHES[this.dish];
  }

  get multiplier(): number {
    return effectiveMultiplier(this.combo, this.fever);
  }

  get rush(): boolean {
    return this.mode === "rush";
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /* ------------------------------------------------------------------ lifecycle */

  start(mode: Mode, seed?: number): void {
    if (seed !== undefined) {
      this.seed = seed;
      this.rng = mulberry32(seed);
      this.physics.rng = this.rng;
    } else {
      this.seed += 1;
      this.rng = mulberry32(this.seed);
      this.physics.rng = this.rng;
    }
    this.mode = mode;
    this.dish = mode === "rush" ? RUSH_DISH_ORDER[0] : mode;
    this.rushDishIndex = 0;

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.heat = HEAT_START;
    this.burnTimer = 0;
    this.burnTicks = 0;
    this.fever = false;
    this.feverTime = 0;
    this.feverMeter = 0;
    this.lastMult = 1;

    this.wokX = 0;
    this.wokTargetX = 0;
    this.wokVx = 0;
    this.tossAnim = 0;

    this.plateProgress = 0;
    this.platesServed = 0;
    this.time = 0;
    this.rushLeft = RUSH_DURATION;

    this.catches = 0;
    this.misses = 0;
    this.tosses = 0;
    this.goldenTosses = 0;

    this.rank = null;
    this.newBest = false;
    this.reason = null;
    this.smokeT = 0;

    this.physics.reset(this.dishCfg.pieces);
    this.phase = "playing";
    this.events.push({ type: "start", mode, dish: this.dish, heat: this.heat });
  }

  retry(seed?: number): void {
    this.start(this.mode, seed);
  }

  toTitle(): void {
    this.phase = "title";
    this.combo = 0;
    this.fever = false;
    this.feverTime = 0;
    this.feverMeter = 0;
    this.heat = HEAT_START;
    this.burnTimer = 0;
    this.tossAnim = 0;
    this.wokTargetX = 0;
    this.physics.reset(this.dishCfg.pieces);
  }

  pause(): void {
    if (this.phase === "playing") this.phase = "paused";
  }

  resume(): void {
    if (this.phase === "paused") this.phase = "playing";
  }

  /* ------------------------------------------------------------------ input */

  setWokTarget(x: number): void {
    this.wokTargetX = clamp(x, -WOK_X_LIMIT, WOK_X_LIMIT);
  }

  nudgeWok(dx: number): void {
    this.wokTargetX = clamp(this.wokTargetX + dx, -WOK_X_LIMIT, WOK_X_LIMIT);
  }

  /** Snap the wok immediately (tests / camera snap). */
  snapWok(x: number): void {
    this.wokTargetX = clamp(x, -WOK_X_LIMIT, WOK_X_LIMIT);
    this.wokX = this.wokTargetX;
  }

  toss(): TossResult {
    if (this.phase !== "playing") return { ok: false, zone: "empty", launched: 0, points: 0 };
    const heatBefore = this.heat;
    const zone: TossZone = heatBefore >= GOLDEN_HIGH ? "over" : heatBefore >= GOLDEN_LOW ? "golden" : "early";

    // The physical lift always throws off heat and resets the burn timer.
    this.heat = Math.max(0, this.heat - TOSS_COOL);
    this.burnTimer = 0;
    this.tossAnim = TOSS_ANIM_TIME;

    const ready = this.physics.readyCount();
    if (ready === 0) {
      this.events.push({ type: "toss", zone: "empty", launched: 0, wokX: this.wokX });
      return { ok: true, zone: "empty", launched: 0, points: 0 };
    }

    const launched = this.physics.launch(this.wokX, LAUNCH_CFG[this.dish]);
    this.tosses += 1;
    let points = 0;
    if (zone === "golden") {
      this.goldenTosses += 1;
      const mult = this.multiplier;
      points = GOLDEN_BONUS * mult;
      this.score += points;
      this.lastMult = mult;
      this.events.push({ type: "golden", points, mult, wokX: this.wokX });
      this.addFeverMeter(FEVER_GAIN_GOLDEN);
    }
    this.events.push({ type: "toss", zone, launched, wokX: this.wokX });
    return { ok: true, zone, launched, points };
  }

  /* ------------------------------------------------------------------ fever */

  private addFeverMeter(amount: number): void {
    if (this.fever) return;
    this.feverMeter = Math.min(1, this.feverMeter + amount);
    if (this.feverMeter >= 1) this.startFever();
  }

  private startFever(): void {
    this.fever = true;
    this.feverTime = FEVER_DURATION;
    this.feverMeter = 1;
    this.lastMult = this.multiplier;
    this.events.push({ type: "feverStart", mult: this.lastMult, wokX: this.wokX });
  }

  /** Test / demo helper: trigger Wok Hei Fever immediately. */
  forceFever(): void {
    if (this.phase !== "playing") return;
    this.startFever();
  }

  /* ------------------------------------------------------------------ step */

  step(dtRaw: number): void {
    if (this.phase !== "playing") return;
    const dt = clamp(dtRaw, 0, 0.05);
    if (dt <= 0) return;
    this.time += dt;
    const cfg = this.dishCfg;

    // Rush mode: rotate dishes every RUSH_DISH_SECONDS and count down the clock.
    if (this.rush) {
      this.rushLeft = Math.max(0, this.rushLeft - dt);
      const idxRaw = Math.floor((RUSH_DURATION - this.rushLeft) / RUSH_DISH_SECONDS);
      const idx = idxRaw % RUSH_DISH_ORDER.length;
      if (idx !== this.rushDishIndex && this.rushLeft > 0) this.switchDish(RUSH_DISH_ORDER[idx], idx);
    }

    // wok glides toward the pointer / key target
    const prevX = this.wokX;
    const dx = this.wokTargetX - this.wokX;
    const maxStep = WOK_SPEED * dt;
    this.wokX += clamp(dx, -maxStep, maxStep);
    this.wokVx = dt > 0 ? (this.wokX - prevX) / dt : 0;

    if (this.tossAnim > 0) this.tossAnim = Math.max(0, this.tossAnim - dt);

    // heat climbs; at 1.0 the wok starts burning (燶底)
    const rate = cfg.heatRate * (this.fever ? FEVER_HEAT_SCALE : 1);
    this.heat = Math.min(1, this.heat + rate * dt);
    if (this.heat >= 1) {
      this.burnTimer += dt;
      this.smokeT += dt;
      while (this.burnTimer >= BURN_INTERVAL) {
        this.burnTimer -= BURN_INTERVAL;
        this.burnTicks += 1;
        this.score = Math.max(0, this.score - BURN_PENALTY);
        this.combo = 0;
        this.lastMult = this.multiplier;
        this.events.push({ type: "burn", penalty: BURN_PENALTY, wokX: this.wokX });
      }
    } else {
      this.burnTimer = 0;
    }

    // ingredient physics: launch arcs, catch, bounce, miss, respawn
    const pe = this.physics.step(dt, this.wokX);
    for (const c of pe.catches) this.registerCatch(c);
    for (const m of pe.misses) this.registerMiss(m);
    for (const r of pe.respawns) this.events.push({ type: "respawn", id: r.pieceId, kind: r.kind });

    // Wok Hei Fever timer / meter decay
    if (this.fever) {
      this.feverTime -= dt;
      this.feverMeter = Math.max(0, this.feverTime / FEVER_DURATION);
      if (this.feverTime <= 0) {
        this.fever = false;
        this.feverTime = 0;
        this.feverMeter = 0;
        this.lastMult = this.multiplier;
        this.events.push({ type: "feverEnd" });
      }
    } else if (this.feverMeter > 0) {
      this.feverMeter = Math.max(0, this.feverMeter - FEVER_DECAY * dt);
    }

    // classic stage clears once the last plate is served
    if (!this.rush && this.phase === "playing" && this.platesServed >= cfg.plates) {
      this.finishClear();
      return;
    }
    // rush clock runs out
    if (this.rush && this.rushLeft <= 0) {
      this.finishRush();
    }
  }

  private switchDish(next: DishId, index: number): void {
    this.dish = next;
    this.rushDishIndex = index;
    this.plateProgress = 0;
    this.physics.reset(DISHES[next].pieces);
    this.events.push({ type: "dishChange", dish: next, index });
  }

  private registerCatch(e: CatchEvent): void {
    const cfg = this.dishCfg;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.catches += 1;
    const mult = this.multiplier;
    const points = Math.round(cfg.pieceValue * mult);
    this.score += points;

    this.events.push({
      type: "catch",
      id: e.pieceId,
      kind: e.kind,
      points,
      mult,
      combo: this.combo,
      x: e.x,
      z: e.z,
      y: e.y,
    });

    if (mult > this.lastMult) {
      this.events.push({ type: "combo", combo: this.combo, mult, fever: this.fever });
    }
    this.lastMult = mult;

    if (!this.fever) this.addFeverMeter(FEVER_GAIN_CATCH);

    this.plateProgress += 1;
    if (this.plateProgress >= cfg.plateTarget) {
      this.plateProgress = 0;
      this.platesServed += 1;
      const bonus = PLATE_BONUS * this.multiplier;
      this.score += bonus;
      this.events.push({ type: "plate", served: this.platesServed, bonus, mult: this.multiplier });
    }
  }

  private registerMiss(e: MissEvent): void {
    this.combo = 0;
    this.misses += 1;
    this.lastMult = this.multiplier;
    this.events.push({ type: "miss", id: e.pieceId, kind: e.kind, x: e.x, z: e.z });
  }

  private finishClear(): void {
    const cfg = this.dishCfg;
    this.phase = "clear";
    this.reason = null;
    this.rank = dishRank(this.dish, this.score, this.burnTicks, this.catches, this.misses);
    this.newBest = this.score > this.bestByDish[this.dish];
    if (this.newBest) this.bestByDish[this.dish] = this.score;
    this.events.push({ type: "clear", dish: this.dish, score: this.score, rank: this.rank, newBest: this.newBest });
    void cfg;
  }

  private finishRush(): void {
    this.phase = "gameover";
    this.reason = "timeup";
    this.rank = rushRank(this.score);
    this.newBest = this.score > this.bestRush;
    if (this.newBest) {
      this.bestRush = this.score;
      this.bestRank = this.rank;
    }
    this.events.push({
      type: "gameover",
      mode: "rush",
      score: this.score,
      rank: this.rank,
      newBest: this.newBest,
      reason: "timeup",
    });
  }

  /* ------------------------------------------------------------------ snapshot */

  getHud(): HudSnapshot {
    const cfg = this.dishCfg;
    return {
      phase: this.phase,
      mode: this.mode,
      dish: this.dish,
      dishName: cfg.name,
      dishNameEn: cfg.nameEn,
      dishEmoji: cfg.emoji,
      plateIndex: this.platesServed,
      plateCount: cfg.plates,
      plateProgress: this.plateProgress,
      plateTarget: cfg.plateTarget,
      score: this.score,
      best: this.rush ? this.bestRush : this.bestByDish[this.dish],
      bestRush: this.bestRush,
      bestRank: this.bestRank,
      bestByDish: { ...this.bestByDish },
      combo: this.combo,
      maxCombo: this.maxCombo,
      mult: this.multiplier,
      nextTier: catchesToNextTier(this.combo),
      heat: this.heat,
      heatZone: heatZoneOf(this.heat),
      burnTimer: this.burnTimer,
      fever: this.fever,
      feverMult: feverMultiplier(this.combo),
      feverTime: this.feverTime,
      feverMeter: this.feverMeter,
      rush: this.rush,
      rushLeft: this.rushLeft,
      time: this.time,
      catches: this.catches,
      misses: this.misses,
      tosses: this.tosses,
      goldenTosses: this.goldenTosses,
      burnTicks: this.burnTicks,
      rank: this.rank,
      newBest: this.newBest,
      reason: this.reason,
    };
  }

  /** Compact stable key so React only re-renders when something visible changes. */
  hudKey(): string {
    const h = this.getHud();
    return [
      h.phase,
      h.mode,
      h.dish,
      h.plateIndex,
      h.plateProgress,
      h.score,
      h.best,
      h.combo,
      h.mult,
      h.fever ? 1 : 0,
      Math.round(h.feverTime * 10),
      Math.round(h.feverMeter * 50),
      Math.round(h.heat * 100),
      Math.round(h.burnTimer * 10),
      h.rush ? Math.ceil(h.rushLeft) : 0,
      h.rank ?? "",
      h.newBest ? 1 : 0,
    ].join("|");
  }

  /** "12,345" formatted score for debug / tests. */
  formattedScore(): string {
    return formatScore(this.score);
  }
}
