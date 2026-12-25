import {
  BOUNCE_RESTITUTION,
  GRAVITY,
  RESPAWN_TIME,
  WOK_CATCH_RX,
  WOK_CATCH_RZ,
  WOK_REST_Y,
  WOK_RIM_Y,
} from "./constants";
import { bell, clamp, type Rng } from "./rng";
import type { PieceKind, PieceState } from "./types";

export interface Piece {
  id: number;
  kind: PieceKind;
  /** Index within the dish's per-kind instance group (for instanced rendering). */
  group: number;
  state: PieceState;
  /** World position (flying / bouncing / falling). For ready pieces use pieceWorld(). */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  avx: number;
  avy: number;
  avz: number;
  /** Resting spot inside the wok, relative to the wok centre. */
  restX: number;
  restZ: number;
  restY: number;
  /** Countdown until a missed piece is topped up into the wok. */
  respawnTimer: number;
  /** How many times the piece bounced inside the wok on its current flight. */
  bounces: number;
  /** Fixed decorative base orientation for when it rests. */
  baseRx: number;
  baseRy: number;
  baseRz: number;
}

export interface CatchEvent {
  pieceId: number;
  kind: PieceKind;
  x: number;
  y: number;
  z: number;
}

export interface MissEvent {
  pieceId: number;
  kind: PieceKind;
  x: number;
  z: number;
}

export interface RespawnEvent {
  pieceId: number;
  kind: PieceKind;
}

export interface SettleEvent {
  pieceId: number;
  kind: PieceKind;
}

export interface StepEvents {
  catches: CatchEvent[];
  misses: MissEvent[];
  respawns: RespawnEvent[];
  settles: SettleEvent[];
}

export interface LaunchConfig {
  launchSpeed: number;
  spread: number;
  zSpread: number;
}

const SUBSTEP = 1 / 120;

function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  a = a % twoPi;
  if (a > Math.PI) a -= twoPi;
  if (a < -Math.PI) a += twoPi;
  return a;
}

function restHeight(restX: number, restZ: number): number {
  const r = Math.hypot(restX / 0.72, restZ / 0.5);
  return WOK_REST_Y - 0.07 + 0.11 * Math.min(1, r * r);
}

/**
 * Pure ingredient physics: launch from the wok, ballistic arcs, catch test against the
 * wok's elliptical opening, bounce inside the wok, settle back, miss + respawn.
 * No Three.js here — the 3D world copies these values into meshes every frame.
 */
export class WokPhysics {
  pieces: Piece[] = [];
  rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  /** Build the ingredient slots for a dish, scattered at rest inside the wok. */
  reset(kinds: PieceKind[], rng?: Rng): void {
    if (rng) this.rng = rng;
    const counts = new Map<PieceKind, number>();
    const out: Piece[] = [];
    const n = kinds.length;
    for (let i = 0; i < n; i += 1) {
      const kind = kinds[i];
      const group = counts.get(kind) ?? 0;
      counts.set(kind, group + 1);
      // golden-angle spiral so pieces spread evenly across the wok bowl
      const a = i * 2.399963 + 0.7;
      const rr = Math.sqrt((i + 0.55) / n) * 0.7;
      const restX = clamp(Math.cos(a) * rr, -0.68, 0.68);
      const restZ = clamp(Math.sin(a) * rr * 0.68, -0.46, 0.46);
      const restY = restHeight(restX, restZ);
      out.push({
        id: i,
        kind,
        group,
        state: "ready",
        x: restX,
        y: restY,
        z: restZ,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        avx: 0,
        avy: 0,
        avz: 0,
        restX,
        restZ,
        restY,
        respawnTimer: 0,
        bounces: 0,
        baseRx: (this.rng() - 0.5) * 0.5,
        baseRy: this.rng() * Math.PI * 2,
        baseRz: (this.rng() - 0.5) * 0.5,
      });
    }
    this.pieces = out;
  }

  readyCount(): number {
    let c = 0;
    for (const p of this.pieces) if (p.state === "ready") c += 1;
    return c;
  }

  airborneCount(): number {
    let c = 0;
    for (const p of this.pieces) if (p.state === "flying" || p.state === "bouncing") c += 1;
    return c;
  }

  /** World position of a piece given the current wok centre (ready pieces ride the wok). */
  static worldPos(p: Piece, wokX: number, elapsed = 0): { x: number; y: number; z: number } {
    if (p.state === "ready") {
      const bob = Math.sin(elapsed * 2.4 + p.id * 1.7) * 0.012;
      return { x: wokX + p.restX, y: p.restY + bob, z: p.restZ };
    }
    return { x: p.x, y: p.y, z: p.z };
  }

  /** Launch every resting ingredient upward with a scattered landing spread. */
  launch(wokX: number, cfg: LaunchConfig): number {
    let launched = 0;
    const heavy = cfg.launchSpeed < 7.0 ? 0.65 : 1;
    for (const p of this.pieces) {
      if (p.state !== "ready") continue;
      const vy = cfg.launchSpeed * (0.93 + 0.14 * this.rng());
      const flight = (2 * vy) / GRAVITY;
      const startX = wokX + p.restX;
      const off = clamp(bell(this.rng) * cfg.spread, -cfg.spread * 1.15, cfg.spread * 1.15);
      const targetX = wokX + off;
      const targetZ = p.restZ * 0.45 + bell(this.rng) * cfg.zSpread;
      p.state = "flying";
      p.x = startX;
      p.y = p.restY + 0.02;
      p.z = p.restZ;
      p.vx = (targetX - startX) / flight;
      p.vz = (targetZ - p.restZ) / flight;
      p.vy = vy;
      p.rx = p.baseRx;
      p.ry = p.baseRy;
      p.rz = p.baseRz;
      p.avx = (this.rng() - 0.5) * 9 * heavy;
      p.avy = (this.rng() - 0.5) * 7 * heavy;
      p.avz = (this.rng() - 0.5) * 9 * heavy;
      p.bounces = 0;
      p.respawnTimer = 0;
      launched += 1;
    }
    return launched;
  }

  /** Advance the ingredient physics by dt seconds in fixed substeps. */
  step(dt: number, wokX: number): StepEvents {
    const ev: StepEvents = { catches: [], misses: [], respawns: [], settles: [] };
    let left = Math.max(0, Math.min(0.25, dt));
    let guard = 0;
    while (left > 1e-9 && guard < 64) {
      const h = Math.min(SUBSTEP, left);
      this.substep(h, wokX, ev);
      left -= h;
      guard += 1;
    }
    return ev;
  }

  private substep(dt: number, wokX: number, ev: StepEvents): void {
    for (const p of this.pieces) {
      if (p.state === "ready") continue;

      if (p.state === "missed") {
        // keep tumbling to the pavement, then top the piece up back into the wok
        if (p.y > 0.06) {
          p.vy -= GRAVITY * dt;
          p.y = Math.max(0.06, p.y + p.vy * dt);
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          p.rx = wrapAngle(p.rx + p.avx * dt);
          p.ry = wrapAngle(p.ry + p.avy * dt);
          p.rz = wrapAngle(p.rz + p.avz * dt);
        } else {
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
          p.avx = 0;
          p.avy = 0;
          p.avz = 0;
        }
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.state = "ready";
          p.restX = clamp(bell(this.rng) * 0.42, -0.6, 0.6);
          p.restZ = clamp(bell(this.rng) * 0.3, -0.42, 0.42);
          p.restY = restHeight(p.restX, p.restZ);
          p.rx = p.baseRx;
          p.ry = p.baseRy;
          p.rz = p.baseRz;
          p.bounces = 0;
          ev.respawns.push({ pieceId: p.id, kind: p.kind });
        }
        continue;
      }

      // flying / bouncing
      const prevY = p.y;
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx = wrapAngle(p.rx + p.avx * dt);
      p.ry = wrapAngle(p.ry + p.avy * dt);
      p.rz = wrapAngle(p.rz + p.avz * dt);

      const descending = p.vy < 0;
      const crossedRim = descending && prevY > WOK_RIM_Y && p.y <= WOK_RIM_Y;
      if (crossedRim) {
        const dx = p.x - wokX;
        const dz = p.z;
        const inside = (dx / WOK_CATCH_RX) ** 2 + (dz / WOK_CATCH_RZ) ** 2 <= 1;
        if (inside) {
          if (p.state === "flying") {
            // caught! bounce inside the wok (the "鏘" of wok and ingredients)
            p.state = "bouncing";
            p.bounces += 1;
            const impact = Math.abs(p.vy);
            p.y = WOK_RIM_Y;
            p.vy = impact * BOUNCE_RESTITUTION;
            p.vx *= 0.18;
            p.vz *= 0.18;
            p.avx *= 0.45;
            p.avy *= 0.45;
            p.avz *= 0.45;
            ev.catches.push({ pieceId: p.id, kind: p.kind, x: p.x, y: p.y, z: p.z });
          } else {
            // second (or later) descent inside the wok: come to rest
            p.state = "ready";
            p.restX = clamp(dx, -0.72, 0.72);
            p.restZ = clamp(dz, -0.48, 0.48);
            p.restY = restHeight(p.restX, p.restZ);
            p.vx = 0;
            p.vy = 0;
            p.vz = 0;
            p.avx = 0;
            p.avy = 0;
            p.avz = 0;
            p.rx = p.baseRx;
            p.ry = p.baseRy;
            p.rz = p.baseRz;
            ev.settles.push({ pieceId: p.id, kind: p.kind });
          }
        } else {
          // slipped past the rim — missed
          const wasFlying = p.state === "flying";
          p.state = "missed";
          p.respawnTimer = RESPAWN_TIME;
          p.bounces = 0;
          if (wasFlying) ev.misses.push({ pieceId: p.id, kind: p.kind, x: p.x, z: p.z });
          else ev.misses.push({ pieceId: p.id, kind: p.kind, x: p.x, z: p.z });
        }
      }

      if (p.state !== "ready" && p.y <= 0.06 && p.state !== "missed") {
        // safety net: anything that drops below the pavement is a miss
        p.state = "missed";
        p.y = 0.06;
        p.respawnTimer = RESPAWN_TIME;
        ev.misses.push({ pieceId: p.id, kind: p.kind, x: p.x, z: p.z });
      }
    }
  }
}

/** Screen-space-independent catch helper used by unit tests. */
export function isInsideWok(x: number, z: number, wokX: number): boolean {
  const dx = x - wokX;
  return (dx / WOK_CATCH_RX) ** 2 + (z / WOK_CATCH_RZ) ** 2 <= 1;
}
