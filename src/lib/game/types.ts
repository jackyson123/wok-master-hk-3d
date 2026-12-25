export type Phase = "title" | "playing" | "paused" | "clear" | "gameover";

export type Mode = "rice" | "hofun" | "crab" | "rush";

export type DishId = "rice" | "hofun" | "crab";

export type Rank = "S" | "A" | "B" | "C";

export type PieceKind =
  | "rice"
  | "shrimp"
  | "charsiu"
  | "scallion"
  | "noodle"
  | "beef"
  | "onion"
  | "crab"
  | "garlic"
  | "chili";

export type PieceState = "ready" | "flying" | "bouncing" | "missed";

export type HeatZone = "early" | "golden" | "over" | "burning";

export type TossZone = "early" | "golden" | "over" | "empty";

export type GameEvent =
  | { type: "start"; mode: Mode; dish: DishId; heat: number }
  | { type: "toss"; zone: TossZone; launched: number; wokX: number }
  | { type: "golden"; points: number; mult: number; wokX: number }
  | { type: "catch"; id: number; kind: PieceKind; points: number; mult: number; combo: number; x: number; z: number; y: number }
  | { type: "miss"; id: number; kind: PieceKind; x: number; z: number }
  | { type: "respawn"; id: number; kind: PieceKind }
  | { type: "combo"; combo: number; mult: number; fever: boolean }
  | { type: "feverStart"; mult: number; wokX: number }
  | { type: "feverEnd" }
  | { type: "burn"; penalty: number; wokX: number }
  | { type: "plate"; served: number; bonus: number; mult: number }
  | { type: "dishChange"; dish: DishId; index: number }
  | { type: "clear"; dish: DishId; score: number; rank: Rank; newBest: boolean }
  | { type: "gameover"; mode: Mode; score: number; rank: Rank; newBest: boolean; reason: "timeup" };

export interface HudSnapshot {
  phase: Phase;
  mode: Mode;
  dish: DishId;
  dishName: string;
  dishNameEn: string;
  dishEmoji: string;
  plateIndex: number;
  plateCount: number;
  plateProgress: number;
  plateTarget: number;
  score: number;
  best: number;
  bestRush: number;
  bestRank: Rank | null;
  bestByDish: Record<DishId, number>;
  combo: number;
  maxCombo: number;
  mult: number;
  nextTier: number;
  heat: number;
  heatZone: HeatZone;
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
  rank: Rank | null;
  newBest: boolean;
  reason: string | null;
}

export interface RushRecord {
  bestRush: number;
  bestRank: Rank | null;
  bestByDish: Record<DishId, number>;
  muted: boolean;
}
