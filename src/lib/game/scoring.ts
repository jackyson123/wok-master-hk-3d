import {
  COMBO_TIER_2,
  COMBO_TIER_3,
  COMBO_TIER_5,
  GOLDEN_HIGH,
  GOLDEN_LOW,
} from "./constants";
import type { HeatZone } from "./types";

/** Normal (non-fever) catch multiplier from the running combo. */
export function comboMultiplier(combo: number): number {
  if (combo >= COMBO_TIER_5) return 5;
  if (combo >= COMBO_TIER_3) return 3;
  if (combo >= COMBO_TIER_2) return 2;
  return 1;
}

/** Fever multiplier: x2 at any combo, x3 from an x2 combo, x5 from an x3 combo. */
export function feverMultiplier(combo: number): number {
  if (combo >= COMBO_TIER_3) return 5;
  if (combo >= COMBO_TIER_2) return 3;
  return 2;
}

/** The multiplier actually applied to points right now. */
export function effectiveMultiplier(combo: number, fever: boolean): number {
  return fever ? feverMultiplier(combo) : comboMultiplier(combo);
}

/** Catches still needed before the next multiplier tier (0 when already at x5). */
export function catchesToNextTier(combo: number): number {
  if (combo >= COMBO_TIER_5) return 0;
  if (combo >= COMBO_TIER_3) return COMBO_TIER_5 - combo;
  if (combo >= COMBO_TIER_2) return COMBO_TIER_3 - combo;
  return COMBO_TIER_2 - combo;
}

/** Progress (0..1) toward the next tier. */
export function comboProgress(combo: number): number {
  if (combo >= COMBO_TIER_5) return 1;
  if (combo >= COMBO_TIER_3) return (combo - COMBO_TIER_3) / (COMBO_TIER_5 - COMBO_TIER_3);
  if (combo >= COMBO_TIER_2) return (combo - COMBO_TIER_2) / (COMBO_TIER_3 - COMBO_TIER_2);
  return combo / COMBO_TIER_2;
}

export function heatZoneOf(heat: number): HeatZone {
  if (heat >= 1) return "burning";
  if (heat >= GOLDEN_HIGH) return "over";
  if (heat >= GOLDEN_LOW) return "golden";
  return "early";
}

/** Locale-independent thousand grouping (SSR and browser always agree). */
export function formatScore(n: number): string {
  return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Timer display without locale formatting (e.g. "0:07"). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}
