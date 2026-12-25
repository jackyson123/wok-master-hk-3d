import { describe, expect, it } from "vitest";
import {
  catchesToNextTier,
  comboMultiplier,
  comboProgress,
  effectiveMultiplier,
  feverMultiplier,
  formatClock,
  formatScore,
  heatZoneOf,
} from "@/lib/game/scoring";
import { dishRank, nextDish, rushRank } from "@/lib/game/dishes";
import { GOLDEN_HIGH, GOLDEN_LOW, RUSH_RANK_A, RUSH_RANK_B, RUSH_RANK_S } from "@/lib/game/constants";

describe("combo & fever multipliers", () => {
  it("raises the normal multiplier at 8 / 20 / 40 catches", () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(7)).toBe(1);
    expect(comboMultiplier(8)).toBe(2);
    expect(comboMultiplier(19)).toBe(2);
    expect(comboMultiplier(20)).toBe(3);
    expect(comboMultiplier(39)).toBe(3);
    expect(comboMultiplier(40)).toBe(5);
    expect(comboMultiplier(999)).toBe(5);
  });

  it("fever multiplier is x2 / x3 / x5", () => {
    expect(feverMultiplier(0)).toBe(2);
    expect(feverMultiplier(7)).toBe(2);
    expect(feverMultiplier(8)).toBe(3);
    expect(feverMultiplier(19)).toBe(3);
    expect(feverMultiplier(20)).toBe(5);
    expect(feverMultiplier(80)).toBe(5);
  });

  it("effective multiplier uses fever while fever is active", () => {
    expect(effectiveMultiplier(0, false)).toBe(1);
    expect(effectiveMultiplier(0, true)).toBe(2);
    expect(effectiveMultiplier(10, false)).toBe(2);
    expect(effectiveMultiplier(10, true)).toBe(3);
    expect(effectiveMultiplier(25, false)).toBe(3);
    expect(effectiveMultiplier(25, true)).toBe(5);
    expect(effectiveMultiplier(50, false)).toBe(5);
    expect(effectiveMultiplier(50, true)).toBe(5);
  });

  it("counts catches to the next tier", () => {
    expect(catchesToNextTier(0)).toBe(8);
    expect(catchesToNextTier(7)).toBe(1);
    expect(catchesToNextTier(8)).toBe(12);
    expect(catchesToNextTier(20)).toBe(20);
    expect(catchesToNextTier(40)).toBe(0);
  });

  it("combo progress stays within 0..1", () => {
    expect(comboProgress(0)).toBe(0);
    expect(comboProgress(8)).toBe(0);
    expect(comboProgress(40)).toBe(1);
    expect(comboProgress(50)).toBe(1);
    expect(comboProgress(14)).toBeCloseTo(0.5, 5);
  });
});

describe("heat zones", () => {
  it("classifies the heat bar into early / golden / over / burning", () => {
    expect(heatZoneOf(0)).toBe("early");
    expect(heatZoneOf(GOLDEN_LOW - 0.001)).toBe("early");
    expect(heatZoneOf(GOLDEN_LOW)).toBe("golden");
    expect(heatZoneOf(0.7)).toBe("golden");
    expect(heatZoneOf(GOLDEN_HIGH - 0.001)).toBe("golden");
    expect(heatZoneOf(GOLDEN_HIGH)).toBe("over");
    expect(heatZoneOf(0.999)).toBe("over");
    expect(heatZoneOf(1)).toBe("burning");
  });
});

describe("ranks", () => {
  it("rush rank thresholds S / A / B / C", () => {
    expect(rushRank(RUSH_RANK_S)).toBe("S");
    expect(rushRank(RUSH_RANK_S - 1)).toBe("A");
    expect(rushRank(RUSH_RANK_A)).toBe("A");
    expect(rushRank(RUSH_RANK_A - 1)).toBe("B");
    expect(rushRank(RUSH_RANK_B)).toBe("B");
    expect(rushRank(RUSH_RANK_B - 1)).toBe("C");
  });

  it("classic dish rank rewards score, no burns and accuracy", () => {
    expect(dishRank("rice", 7000, 0, 90, 5)).toBe("S");
    expect(dishRank("rice", 7000, 1, 90, 5)).toBe("A");
    expect(dishRank("rice", 5000, 0, 80, 30)).toBe("A");
    expect(dishRank("rice", 5000, 0, 50, 60)).toBe("B");
    expect(dishRank("rice", 1000, 0, 90, 5)).toBe("B");
    expect(dishRank("rice", 5200, 1, 85, 10)).toBe("A");
    expect(dishRank("rice", 1200, 4, 40, 40)).toBe("B");
  });

  it("dish order helper", () => {
    expect(nextDish("rice")).toBe("hofun");
    expect(nextDish("hofun")).toBe("crab");
    expect(nextDish("crab")).toBeNull();
  });
});

describe("locale-independent formatters", () => {
  it("formats scores with thousand separators", () => {
    expect(formatScore(0)).toBe("0");
    expect(formatScore(999)).toBe("999");
    expect(formatScore(1000)).toBe("1,000");
    expect(formatScore(1234567)).toBe("1,234,567");
    expect(formatScore(-50)).toBe("0");
  });

  it("formats countdown clocks", () => {
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(59.2)).toBe("1:00");
    expect(formatClock(7.01)).toBe("0:08");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-2)).toBe("0:00");
  });
});
