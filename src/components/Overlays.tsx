"use client";

import type { HudSnapshot, Mode } from "@/lib/game/types";
import { DISHES, DISH_ORDER, nextDish, rankLabel } from "@/lib/game/dishes";
import { formatScore } from "@/lib/game/scoring";
import { ClockIcon, FlameIcon, PlayIcon, RetryIcon, StarIcon, TossIcon, TrophyIcon, WokIcon } from "@/components/icons";

interface OverlayProps {
  hud: HudSnapshot;
  selectedMode: Mode;
  onSelectMode: (mode: Mode) => void;
  onStart: (mode?: Mode) => void;
  onNext: () => void;
  onRetry: () => void;
  onHome: () => void;
  onResume: () => void;
}

const MODE_ORDER: Mode[] = ["rice", "hofun", "crab", "rush"];

function modeMeta(mode: Mode, hud: HudSnapshot) {
  if (mode === "rush") {
    return {
      emoji: "🌃",
      name: "夜市 Rush",
      en: "Endless Night Market",
      tagline: "60 秒三味輪流炒，限時衝最高分",
      best: hud.bestRush,
      bestLabel: hud.bestRank ? `最高 ${formatScore(hud.bestRush)}・${hud.bestRank} 級` : "未上榜",
      testId: "mode-rush",
    };
  }
  const d = DISHES[mode];
  const best = hud.bestByDish?.[mode] ?? 0;
  return {
    emoji: d.emoji,
    name: d.name,
    en: d.nameEn,
    tagline: d.tagline,
    best,
    bestLabel: best > 0 ? `最佳 ${formatScore(best)}` : "未開鑊",
    testId: `mode-${mode}`,
  };
}

function RankBadge({ rank, size = "big" }: { rank: string; size?: "big" | "small" }) {
  return (
    <div className={`rank-badge rank-${rank.toLowerCase()} ${size}`} data-testid="rank-badge" data-rank={rank}>
      <span className="rank-letter">{rank}</span>
    </div>
  );
}

export function Overlays({ hud, selectedMode, onSelectMode, onStart, onNext, onRetry, onHome, onResume }: OverlayProps) {
  if (hud.phase === "title") {
    const sel = modeMeta(selectedMode, hud);
    return (
      <div className="overlay title" data-testid="title-overlay">
        <div className="title-wrap">
          <div className="title-hero">
            <div className="title-kicker">
              <WokIcon style={{ width: 24, height: 18 }} /> HONG KONG · DAI PAI DONG · 宵夜檔
            </div>
            <h1 className="title-main">
              香港大牌檔
              <span className="accent">鑊氣神廚 3D</span>
            </h1>
            <p className="title-sub">WOK MASTER HK 3D · 一鑊一鏟炒出鑊氣</p>
            <div className="title-howto">
              <span className="howto-item">
                <span className="howto-ico up">
                  <TossIcon style={{ width: 15, height: 15 }} />
                </span>
                向上掃 / 空白鍵 / W 拋鑊
              </span>
              <span className="howto-item">
                <span className="howto-ico side">↔</span>
                左右拖曳 / A D 移動鐵鑊接住食材
              </span>
              <span className="howto-item">
                <span className="howto-ico fire">
                  <FlameIcon style={{ width: 15, height: 15 }} />
                </span>
                火候入黃金區拋鑊 → 鑊氣爆發 ×2/×3/×5
              </span>
            </div>
          </div>

          <div className="mode-grid" role="radiogroup" aria-label="揀菜式">
            {MODE_ORDER.map((m) => {
              const meta = modeMeta(m, hud);
              const active = selectedMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  className={`mode-card${active ? " selected" : ""}${m === "rush" ? " rush" : ""}`}
                  role="radio"
                  aria-checked={active}
                  data-testid={meta.testId}
                  onClick={() => onSelectMode(m)}
                >
                  <span className="mode-emoji" aria-hidden="true">
                    {meta.emoji}
                  </span>
                  <span className="mode-text">
                    <span className="mode-name">{meta.name}</span>
                    <span className="mode-en">{meta.en}</span>
                    <span className="mode-tag">{meta.tagline}</span>
                    <span className="mode-best">
                      <TrophyIcon style={{ width: 13, height: 13 }} /> {meta.bestLabel}
                    </span>
                  </span>
                  {active && <span className="mode-check">✓</span>}
                </button>
              );
            })}
          </div>

          <button type="button" className="btn primary big" data-testid="start-button" onClick={() => onStart(selectedMode)}>
            <PlayIcon style={{ width: 22, height: 22 }} />
            {selectedMode === "rush" ? "開始夜市 Rush！60 秒衝分" : `開鑊炒 ${sel.name}！`}
          </button>
          <div className="title-foot">
            {hud.bestRush > 0 ? (
              <>
                夜市最佳 <strong>{formatScore(hud.bestRush)}</strong>・{trophyLabel(hud.bestRank)}・{" "}
              </>
            ) : null}
            一開即玩：向上掃拋鑊，左右拖曳接住飛出嘅食材
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === "clear") {
    const next = nextDish(hud.dish);
    const allDone = next === null;
    return (
      <div className="overlay" data-testid="clear-overlay">
        <div className="modal" role="dialog" aria-label="菜式完成">
          <div className="modal-kicker">{allDone ? "🎉 三味小炒全部出齊！" : "✅ 出菜成功！"}</div>
          <h2 className="modal-title">
            {hud.dishEmoji} {hud.dishName}
          </h2>
          <div className="modal-rank-row">
            <RankBadge rank={hud.rank ?? "B"} />
            <div className="modal-rank-text">
              <div className="rank-label">{rankLabel(hud.rank ?? "B")}</div>
              <div className="modal-score" data-testid="final-score">
                {formatScore(hud.score)}
              </div>
              {hud.newBest && (
                <span className="new-best" data-testid="new-best">
                  <StarIcon style={{ width: 14, height: 14 }} /> 新紀錄！
                </span>
              )}
            </div>
          </div>
          <div className="modal-stats">
            <div className="stat">
              <span className="k">最高連擊</span>
              <span className="v" data-testid="final-combo">
                {hud.maxCombo}
              </span>
            </div>
            <div className="stat">
              <span className="k">黃金拋鑊</span>
              <span className="v" data-testid="final-golden">
                {hud.goldenTosses}
              </span>
            </div>
            <div className="stat">
              <span className="k">接住 / 漏咗</span>
              <span className="v">
                {hud.catches} / {hud.misses}
              </span>
            </div>
            <div className="stat">
              <span className="k">燶底</span>
              <span className="v" data-testid="final-burn">
                {hud.burnTicks} 次
              </span>
            </div>
          </div>
          <div className="modal-actions">
            {next ? (
              <button type="button" className="btn primary" data-testid="next-dish-button" onClick={onNext}>
                <WokIcon style={{ width: 24, height: 18 }} /> 下一味：{DISHES[next].name}
              </button>
            ) : (
              <button type="button" className="btn primary" data-testid="retry-button" onClick={onRetry}>
                <RetryIcon style={{ width: 18, height: 18 }} /> 再炒一次
              </button>
            )}
            {next && (
              <button type="button" className="btn secondary" data-testid="retry-button" onClick={onRetry}>
                <RetryIcon style={{ width: 18, height: 18 }} /> 再炒一次
              </button>
            )}
            <button type="button" className="btn secondary" data-testid="home-button" onClick={onHome}>
              返回主頁
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === "gameover") {
    return (
      <div className="overlay" data-testid="gameover-overlay">
        <div className="modal" role="dialog" aria-label="夜市收檔">
          <div className="modal-kicker">
            <ClockIcon style={{ width: 16, height: 16 }} /> 夜市收檔！時間到
          </div>
          <h2 className="modal-title">🌃 夜市 Rush 成績</h2>
          <div className="modal-rank-row">
            <RankBadge rank={hud.rank ?? "C"} />
            <div className="modal-rank-text">
              <div className="rank-label">{rankLabel(hud.rank ?? "C")}</div>
              <div className="modal-score" data-testid="final-score">
                {formatScore(hud.score)}
              </div>
              {hud.newBest && (
                <span className="new-best" data-testid="new-best">
                  <StarIcon style={{ width: 14, height: 14 }} /> 新紀錄！
                </span>
              )}
            </div>
          </div>
          <div className="modal-stats">
            <div className="stat">
              <span className="k">夜市最佳</span>
              <span className="v" data-testid="best-rush">
                {formatScore(hud.bestRush)}
              </span>
            </div>
            <div className="stat">
              <span className="k">最高連擊</span>
              <span className="v" data-testid="final-combo">
                {hud.maxCombo}
              </span>
            </div>
            <div className="stat">
              <span className="k">出菜碟數</span>
              <span className="v" data-testid="final-plates">
                {hud.plateIndex}
              </span>
            </div>
            <div className="stat">
              <span className="k">黃金拋鑊</span>
              <span className="v" data-testid="final-golden">
                {hud.goldenTosses}
              </span>
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn primary" data-testid="replay-button" onClick={onRetry}>
              <RetryIcon style={{ width: 18, height: 18 }} /> 再戰夜市！
            </button>
            <button type="button" className="btn secondary" data-testid="home-button" onClick={onHome}>
              返回主頁
            </button>
          </div>
          <div className="modal-hint">
            <kbd>Enter</kbd> 即刻再嚟・S ≥ 9,000・A ≥ 5,000・B ≥ 2,200
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === "paused") {
    return (
      <div className="overlay" data-testid="pause-overlay">
        <div className="modal" role="dialog" aria-label="暫停">
          <div className="modal-kicker">⏸ 暫停</div>
          <h2 className="modal-title">唞一唞先</h2>
          <p className="modal-sub">
            {DISHES[DISH_ORDER[0]].emoji} 鑊仲熱緊，火候唔等人的！
          </p>
          <div className="modal-actions">
            <button type="button" className="btn primary" data-testid="resume-modal-button" onClick={onResume}>
              <PlayIcon style={{ width: 18, height: 18 }} /> 繼續炒
            </button>
            <button type="button" className="btn secondary" data-testid="restart-button" onClick={onRetry}>
              <RetryIcon style={{ width: 18, height: 18 }} /> 重新開始
            </button>
            <button type="button" className="btn secondary" data-testid="pause-home-button" onClick={onHome}>
              返回主頁
            </button>
          </div>
          <div className="modal-hint">
            <kbd>Esc</kbd> 繼續・<kbd>M</kbd> 靜音
          </div>
        </div>
      </div>
    );
  }

  return null;
}

function trophyLabel(rank: string | null): string {
  if (!rank) return "未分級";
  return `${rank} 級・${rankLabel(rank as "S" | "A" | "B" | "C")}`;
}
