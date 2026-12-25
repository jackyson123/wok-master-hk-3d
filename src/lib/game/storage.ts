import type { DishId, Rank, RushRecord } from "./types";

const KEY = "wok-master-hk-3d:v1";

export const DEFAULT_RECORD: RushRecord = {
  bestRush: 0,
  bestRank: null,
  bestByDish: { rice: 0, hofun: 0, crab: 0 },
  muted: false,
};

function isRank(v: unknown): v is Rank {
  return v === "S" || v === "A" || v === "B" || v === "C";
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export function loadRecord(): RushRecord {
  if (typeof window === "undefined") return { ...DEFAULT_RECORD, bestByDish: { ...DEFAULT_RECORD.bestByDish } };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_RECORD, bestByDish: { ...DEFAULT_RECORD.bestByDish } };
    const p = JSON.parse(raw) as Partial<RushRecord> & { bestByDish?: Partial<Record<DishId, number>> };
    const byDish: Partial<Record<DishId, number>> = p.bestByDish ?? {};
    return {
      bestRush: num(p.bestRush),
      bestRank: isRank(p.bestRank) ? p.bestRank : null,
      bestByDish: {
        rice: num(byDish.rice),
        hofun: num(byDish.hofun),
        crab: num(byDish.crab),
      },
      muted: Boolean(p.muted),
    };
  } catch {
    return { ...DEFAULT_RECORD, bestByDish: { ...DEFAULT_RECORD.bestByDish } };
  }
}

export function saveRecord(r: RushRecord): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    // storage disabled — record just won't persist
  }
}

export function clearRecord(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
