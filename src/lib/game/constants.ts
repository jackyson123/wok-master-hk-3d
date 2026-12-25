/* ------------------------------------------------------------------ world / physics */

/** The wok slides left-right within ±WOK_X_LIMIT metres. */
export const WOK_X_LIMIT = 1.95;

/** Height of the wok rim opening (catch plane) above the pavement. */
export const WOK_RIM_Y = 1.0;

/** Elliptical catch opening of the wok (x radius, z radius). */
export const WOK_CATCH_RX = 1.05;
export const WOK_CATCH_RZ = 0.74;

/** Gravity for ingredients (cartoon-heavy so a toss reads clearly on screen). */
export const GRAVITY = 12.5;

/** Rest height of ingredients sitting inside the wok bowl (above the pavement). */
export const WOK_REST_Y = 0.86;

/** How much of the landing velocity a caught piece keeps when it bounces in the wok. */
export const BOUNCE_RESTITUTION = 0.34;

/** Seconds before a missed piece is topped up back into the wok. */
export const RESPAWN_TIME = 1.25;

/** Wok slide speed (units / second) toward the pointer target. */
export const WOK_SPEED = 8.5;

/** Toss animation length (seconds) for the HUD / 3D flip. */
export const TOSS_ANIM_TIME = 0.42;

/* ------------------------------------------------------------------ heat / wok hei */

export const HEAT_START = 0.25;
export const GOLDEN_LOW = 0.55;
export const GOLDEN_HIGH = 0.88;
export const TOSS_COOL = 0.34;
export const BURN_INTERVAL = 1.0;
export const BURN_PENALTY = 80;
export const BURN_BEAT = 0.28;

/* ------------------------------------------------------------------ scoring */

export const GOLDEN_BONUS = 60;
export const PLATE_BONUS = 300;
export const FEVER_GAIN_GOLDEN = 0.18;
export const FEVER_GAIN_CATCH = 0.008;
export const FEVER_DECAY = 0.018;
export const FEVER_DURATION = 8;
export const FEVER_HEAT_SCALE = 0.65;

/** Consecutive catches needed for normal x2, x3, x5. */
export const COMBO_TIER_2 = 8;
export const COMBO_TIER_3 = 20;
export const COMBO_TIER_5 = 40;

/* ------------------------------------------------------------------ rush mode */

export const RUSH_DURATION = 60;
export const RUSH_DISH_SECONDS = 15;
export const RUSH_DISH_ORDER: readonly ("rice" | "hofun" | "crab")[] = ["rice", "hofun", "crab"];

/** Score thresholds for the Rush night-market rank. */
export const RUSH_RANK_S = 9000;
export const RUSH_RANK_A = 5000;
export const RUSH_RANK_B = 2200;

/** Classic-dish par scores used for the S/A/B clear rank. */
export const DISH_PAR: Record<string, number> = {
  rice: 3800,
  hofun: 6800,
  crab: 7300,
};

export const FIXED_SEED = 20261225;
