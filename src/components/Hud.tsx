"use client";

import { useEffect, useRef, useState } from "react";
import type { HudSnapshot } from "@/lib/game/types";
import { GOLDEN_HIGH, GOLDEN_LOW } from "@/lib/game/constants";
import { formatClock, formatScore } from "@/lib/game/scoring";
import {
  ClockIcon,
  FlameIcon,
  LeftIcon,
  PauseIcon,
  PlayIcon,
  RightIcon,
  SoundOffIcon,
  SoundOnIcon,
  TossIcon,
  WokIcon,
} from "@/components/icons";

export type ToastTone = "default" | "good" | "gold" | "fever" | "bad" | "info";

export interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}

interface HudProps {
  hud: HudSnapshot;
  toasts: ToastItem[];
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToss: () => void;
  onHoldDir: (dir: -1 | 0 | 1) => void;
  leftHeld: boolean;
  rightHeld: boolean;
}

export function Hud({ hud, toasts, muted, onToggleMute, onTogglePause, onToss, onHoldDir, leftHeld, rightHeld }: HudProps) {
  const playing = hud.phase === "playing";
  const inRun = hud.phase === "playing" || hud.phase === "paused";
  const heatPct = Math.round(Math.max(0, Math.min(1, hud.heat)) * 100);
  const heiPct = Math.round(Math.max(0, Math.min(1, hud.feverMeter)) * 100);
  const goldenLeft = Math.round(GOLDEN_LOW * 100);
  const goldenWidth = Math.round((GOLDEN_HIGH - GOLDEN_LOW) * 100);

  const heatState =
    hud.heatZone === "burning"
      ? { key: "burning", label: "燶底！快啲拋鑊", full: "燶底！" }
      : hud.heatZone === "over"
        ? { key: "over", label: "太猛火！就嚟燶", full: "太猛火" }
        : hud.heatZone === "golden"
          ? { key: "golden", label: "黃金區間！拋鑊！", full: "黃金區間" }
          : { key: "early", label: "未夠鑊氣…等火喉", full: "未夠火候" };

  // score pop
  const [popKey, setPopKey] = useState(0);
  const prevScore = useRef(hud.score);
  useEffect(() => {
    if (hud.score !== prevScore.current) {
      prevScore.current = hud.score;
      setPopKey((k) => k + 1);
    }
  }, [hud.score]);

  // combo multiplier bump
  const [bumpKey, setBumpKey] = useState(0);
  const prevMult = useRef(hud.mult);
  useEffect(() => {
    if (hud.mult !== prevMult.current) {
      prevMult.current = hud.mult;
      if (hud.mult > 1) setBumpKey((k) => k + 1);
    }
  }, [hud.mult]);

  const plateShown = Math.min(hud.plateCount, hud.plateIndex + (hud.phase === "clear" ? 0 : 1));
  const platePct = Math.round((hud.plateProgress / Math.max(1, hud.plateTarget)) * 100);
  const nextMult = hud.combo < 8 ? 2 : hud.combo < 20 ? 3 : hud.combo < 40 ? 5 : 5;

  return (
    <>
      <header className="brand" data-testid="brand">
        <span className="brand-badge" aria-hidden="true">
          <WokIcon style={{ width: 30, height: 23 }} />
        </span>
        <span className="brand-text">
          <span className="brand-cn" data-testid="brand-cn">
            香港大牌檔・鑊氣神廚 3D
          </span>
          <span className="brand-en">Wok Master HK 3D</span>
        </span>
      </header>

      <div className="hud" data-testid="hud">
        <div className="hud-top">
          {inRun && (
            <div className="top-cards">
              <div className="card score-card">
                <div className="card-label">分數 SCORE</div>
                <div className="score-value" data-testid="score-value" key={popKey}>
                  {formatScore(hud.score)}
                </div>
                <div className="card-sub" data-testid="best-line">
                  最佳 <strong>{formatScore(hud.best)}</strong>
                </div>
              </div>

              <div className={`card dish-card${hud.fever ? " fever" : ""}`} data-testid="dish-card">
                {hud.rush ? (
                  <>
                    <div className="card-label">
                      <ClockIcon style={{ width: 15, height: 15 }} /> 夜市 RUSH
                    </div>
                    <div className="rush-clock" data-testid="rush-clock">
                      {formatClock(hud.rushLeft)}
                    </div>
                    <div className="card-sub" data-testid="plate-progress">
                      {hud.dishEmoji} {hud.dishName}・已出 {hud.plateIndex} 碟
                    </div>
                  </>
                ) : (
                  <>
                    <div className="card-label">
                      {hud.dishEmoji} 第 {Math.min(hud.plateCount, plateShown)} / {hud.plateCount} 碟
                    </div>
                    <div className="dish-name" data-testid="dish-name">
                      {hud.dishName}
                    </div>
                    <div className="plate-bar" aria-label="出菜進度">
                      <div className="plate-fill" style={{ width: `${platePct}%` }} />
                    </div>
                    <div className="card-sub" data-testid="plate-progress">
                      {hud.plateProgress} / {hud.plateTarget} 粒・{plateShown}/{hud.plateCount} 碟
                    </div>
                  </>
                )}
              </div>

              <div className={`card combo-card${hud.fever ? " fever" : ""}`}>
                <div className="card-label">連擊 COMBO</div>
                <div className="combo-row">
                  <span className="combo-mult" data-testid="combo-mult" key={bumpKey}>
                    ×{hud.mult}
                  </span>
                  <span className="combo-count" data-testid="combo-count">
                    {hud.combo} 連擊
                  </span>
                </div>
                <div className="card-sub">
                  {hud.fever
                    ? `鑊氣 ×${hud.feverMult} 爆發中`
                    : hud.nextTier > 0
                      ? `再 ${hud.nextTier} 次 → ×${nextMult}`
                      : "最高倍數 ×5！"}
                </div>
              </div>
            </div>
          )}
        </div>

        {inRun && (
          <div className="heat-panel" data-testid="heat-panel">
            <div className="heat-row">
              <span className="heat-label">
                <FlameIcon style={{ width: 20, height: 20 }} /> 火候
              </span>
              <div
                className={`heat-bar zone-${heatState.key}`}
                data-testid="heat-bar"
                data-heat={hud.heat.toFixed(3)}
                data-zone={hud.heatZone}
                role="meter"
                aria-label="火候"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={heatPct}
              >
                <div className="heat-golden" style={{ left: `${goldenLeft}%`, width: `${goldenWidth}%` }}>
                  <span>黃金區</span>
                </div>
                <div className="heat-burn" style={{ left: "88%" }} />
                <div className="heat-fill" style={{ width: `${heatPct}%` }} />
                <div className="heat-marker" data-testid="heat-marker" style={{ left: `${heatPct}%` }} />
              </div>
              <span className={`heat-state ${heatState.key}`} data-testid="heat-state">
                {heatState.label}
              </span>
            </div>
            <div className="hei-row">
              <span className="hei-label">🔥 鑊氣</span>
              <div className={`hei-bar${hud.fever ? " on" : ""}`} data-testid="wok-hei-bar" data-value={hud.feverMeter.toFixed(3)}>
                <div className="hei-fill" data-testid="wok-hei-fill" style={{ width: `${heiPct}%` }} />
              </div>
              <span className="hei-hint" data-testid="wok-hei-hint">
                {hud.fever ? `爆發 ×${hud.feverMult}・${Math.max(0, Math.ceil(hud.feverTime))}s` : `${heiPct}% 滿咗即爆發`}
              </span>
            </div>
          </div>
        )}

        {hud.fever && playing && (
          <div className="fever-banner" data-testid="fever-banner">
            🔥 鑊氣爆發 ×{hud.feverMult}・{Math.max(0, Math.ceil(hud.feverTime))}s！
          </div>
        )}

        <div className="hud-bottom">
          {playing && (
            <>
              <div className="hint-chip" data-testid="hint-chip">
                <span className="hint-desktop">
                  <kbd>↑</kbd> 向上掃 / <kbd>Space</kbd> / <kbd>W</kbd> 拋鑊・<kbd>A</kbd> <kbd>D</kbd> / 左右拖曳移動鐵鑊
                </span>
                <span className="hint-mobile">向上掃或撳「拋鑊」・左右拖曳移動鐵鑊</span>
              </div>
              <div className="pad" data-testid="pad">
                <button
                  type="button"
                  className={`pad-btn side${leftHeld ? " held" : ""}`}
                  aria-label="向左移鑊"
                  data-testid="left-button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHoldDir(-1);
                  }}
                  onPointerUp={() => onHoldDir(0)}
                  onPointerLeave={() => onHoldDir(0)}
                  onPointerCancel={() => onHoldDir(0)}
                >
                  <LeftIcon style={{ width: 26, height: 26 }} />
                </button>
                <button
                  type="button"
                  className="pad-btn toss"
                  aria-label="拋鑊"
                  data-testid="toss-button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onToss();
                  }}
                >
                  <TossIcon style={{ width: 26, height: 26 }} />
                  <span>拋鑊</span>
                </button>
                <button
                  type="button"
                  className={`pad-btn side${rightHeld ? " held" : ""}`}
                  aria-label="向右移鑊"
                  data-testid="right-button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHoldDir(1);
                  }}
                  onPointerUp={() => onHoldDir(0)}
                  onPointerLeave={() => onHoldDir(0)}
                  onPointerCancel={() => onHoldDir(0)}
                >
                  <RightIcon style={{ width: 26, height: 26 }} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="top-buttons">
        {playing && (
          <button
            type="button"
            className="round-btn"
            aria-label="暫停"
            data-testid="pause-button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePause();
            }}
          >
            <PauseIcon style={{ width: 19, height: 19 }} />
          </button>
        )}
        {hud.phase === "paused" && (
          <button
            type="button"
            className="round-btn"
            aria-label="繼續"
            data-testid="resume-button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePause();
            }}
          >
            <PlayIcon style={{ width: 19, height: 19 }} />
          </button>
        )}
        <button
          type="button"
          className="round-btn"
          aria-label={muted ? "開聲" : "靜音"}
          data-testid="mute-button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
        >
          {muted ? <SoundOffIcon style={{ width: 19, height: 19 }} /> : <SoundOnIcon style={{ width: 19, height: 19 }} />}
        </button>
      </div>

      {toasts.length > 0 && (
        <div className="toast-layer" data-testid="toast-layer" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast tone-${t.tone}`} data-testid="toast">
              {t.text}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
