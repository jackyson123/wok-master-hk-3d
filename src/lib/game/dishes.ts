import type { DishId, PieceKind, Rank } from "./types";
import { DISH_PAR, RUSH_RANK_A, RUSH_RANK_B, RUSH_RANK_S } from "./constants";

export interface DishConfig {
  id: DishId;
  name: string;
  nameEn: string;
  emoji: string;
  tagline: string;
  /** One entry per ingredient slot in the wok. */
  pieces: PieceKind[];
  /** Base points per caught ingredient. */
  pieceValue: number;
  /** Upward launch speed (units / s). */
  launchSpeed: number;
  /** How far pieces scatter sideways from the wok centre (units). */
  spread: number;
  /** Heat gained per second while cooking. */
  heatRate: number;
  /** Catches needed to serve one plate. */
  plateTarget: number;
  /** Plates served to clear a classic stage. */
  plates: number;
  /** How much the pieces spread in z as they fly. */
  zSpread: number;
}

const RICE_PIECES: PieceKind[] = [
  ...Array<PieceKind>(16).fill("rice"),
  ...Array<PieceKind>(4).fill("shrimp"),
  ...Array<PieceKind>(3).fill("charsiu"),
  ...Array<PieceKind>(3).fill("scallion"),
];

const HOFUN_PIECES: PieceKind[] = [
  ...Array<PieceKind>(6).fill("noodle"),
  ...Array<PieceKind>(2).fill("beef"),
  ...Array<PieceKind>(2).fill("onion"),
];

const CRAB_PIECES: PieceKind[] = [
  ...Array<PieceKind>(4).fill("crab"),
  ...Array<PieceKind>(2).fill("garlic"),
  ...Array<PieceKind>(2).fill("chili"),
];

export const DISHES: Record<DishId, DishConfig> = {
  rice: {
    id: "rice",
    name: "揚州炒飯",
    nameEn: "Yangzhou Fried Rice",
    emoji: "🍚",
    tagline: "輕身多粒，拋起散開要接得準",
    pieces: RICE_PIECES,
    pieceValue: 10,
    launchSpeed: 7.8,
    spread: 1.62,
    heatRate: 0.142,
    plateTarget: 30,
    plates: 3,
    zSpread: 0.42,
  },
  hofun: {
    id: "hofun",
    name: "乾炒牛河",
    nameEn: "Dry-fried Beef Ho Fun",
    emoji: "🍜",
    tagline: "易黐底、火候升得快，要密密拋",
    pieces: HOFUN_PIECES,
    pieceValue: 20,
    launchSpeed: 6.5,
    spread: 1.3,
    heatRate: 0.2,
    plateTarget: 22,
    plates: 3,
    zSpread: 0.36,
  },
  crab: {
    id: "crab",
    name: "避風塘炒蟹",
    nameEn: "Typhoon Shelter Crab",
    emoji: "🦀",
    tagline: "重身大件配蒜酥辣椒，拋高節奏感強",
    pieces: CRAB_PIECES,
    pieceValue: 32,
    launchSpeed: 7.1,
    spread: 1.38,
    heatRate: 0.165,
    plateTarget: 16,
    plates: 3,
    zSpread: 0.3,
  },
};

export const DISH_ORDER: readonly DishId[] = ["rice", "hofun", "crab"];

export const PIECE_LABELS: Record<PieceKind, string> = {
  rice: "飯粒",
  shrimp: "蝦仁",
  charsiu: "叉燒",
  scallion: "蔥花",
  noodle: "河粉",
  beef: "牛肉",
  onion: "洋蔥",
  crab: "蟹塊",
  garlic: "蒜酥",
  chili: "辣椒",
};

export function nextDish(id: DishId): DishId | null {
  const i = DISH_ORDER.indexOf(id);
  return i >= 0 && i < DISH_ORDER.length - 1 ? DISH_ORDER[i + 1] : null;
}

export function rushRank(score: number): Rank {
  if (score >= RUSH_RANK_S) return "S";
  if (score >= RUSH_RANK_A) return "A";
  if (score >= RUSH_RANK_B) return "B";
  return "C";
}

/** Classic clear rank from the par score plus burn / accuracy cleanliness. */
export function dishRank(dish: DishId, score: number, burnTicks: number, catches: number, misses: number): Rank {
  const par = DISH_PAR[dish] ?? 4000;
  const total = catches + misses;
  const accuracy = total > 0 ? catches / total : 0;
  if (score >= par * 1.25 && burnTicks === 0 && accuracy >= 0.85) return "S";
  if (score >= par * 0.85 && burnTicks <= 1 && accuracy >= 0.68) return "A";
  return "B";
}

export function rankLabel(rank: Rank): string {
  switch (rank) {
    case "S":
      return "神級鑊氣";
    case "A":
      return "大牌檔主廚";
    case "B":
      return "小炒新丁";
    default:
      return "仲要練吓";
  }
}
