"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Hud, type ToastItem, type ToastTone } from "@/components/Hud";
import { Overlays } from "@/components/Overlays";
import { DISHES, nextDish } from "@/lib/game/dishes";
import { WOK_SPEED } from "@/lib/game/constants";
import { GameSim, type TossResult } from "@/lib/game/simulation";
import { loadRecord, saveRecord } from "@/lib/game/storage";
import type { GameEvent, HudSnapshot, Mode, RushRecord } from "@/lib/game/types";
import { GameAudio } from "@/lib/scene/audio";
import {
  GameWorld,
  type IngredientAudit,
  type WokScreen,
  type WorldDiagnostics,
} from "@/lib/scene/world";

export interface WokState extends HudSnapshot {
  diagnostics: WorldDiagnostics;
  pools: {
    ingredientMeshes: number;
    visibleIngredientMeshes: number;
    activeParticles: number;
    activeSmoke: number;
    sceneChildren: number;
    wokVisible: boolean;
  };
  muted: boolean;
  seed: number;
  canvas: { w: number; h: number };
  wok: { x: number; targetX: number; screen: WokScreen; tossAnim: number };
  pieces: { total: number; ready: number; flying: number; bouncing: number; missed: number };
}

export interface FlightFrame {
  frame: number;
  t: number;
  airborne: number;
  maxSimY: number;
  maxRenderY: number;
  maxLag: number;
  minLag: number;
}

interface WokDebugApi {
  readonly ready: boolean;
  getState: () => WokState;
  advance: (seconds: number) => WokState;
  stepFrames: (n: number, dt?: number) => WokState;
  sampleFlight: (frames?: number, dt?: number) => FlightFrame[];
  start: (mode?: Mode, seed?: number) => WokState;
  retry: (seed?: number) => WokState;
  home: () => WokState;
  pause: () => WokState;
  resume: () => WokState;
  togglePause: () => void;
  setMuted: (m: boolean) => void;
  toss: () => TossResult;
  setWok: (x: number) => WokState;
  moveWok: (dx: number) => WokState;
  holdDir: (dir: -1 | 0 | 1) => WokState;
  forceFever: () => WokState;
  forceHeat: (heat: number) => WokState;
  wokScreen: () => WokScreen;
  ingredientAudit: () => IngredientAudit[];
  loseContext: () => boolean;
  restoreContext: () => boolean;
}

function debugWindow(): { __wok?: WokDebugApi } {
  return window as unknown as { __wok?: WokDebugApi };
}

const TOAST_MS = 1400;
const SWIPE_UP_PX = 28;

export function GameShell() {
  const holder = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<GameSim | null>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const audioRef = useRef<GameAudio | null>(null);
  const recordRef = useRef<RushRecord>({ bestRush: 0, bestRank: null, bestByDish: { rice: 0, hofun: 0, crab: 0 }, muted: false });
  const mutedRef = useRef(false);
  const toastIdRef = useRef(0);
  const hudKeyRef = useRef("");
  const elapsedRef = useRef(0);
  const readyRef = useRef(false);
  const selectedModeRef = useRef<Mode>("rice");
  const holdDirRef = useRef<-1 | 0 | 1>(0);
  const actionsRef = useRef<{
    start: (mode?: Mode, seed?: number) => void;
    retry: (seed?: number) => void;
    next: () => void;
    home: () => void;
    resume: () => void;
    togglePause: () => void;
    toss: () => void;
    holdDir: (dir: -1 | 0 | 1) => void;
  } | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [muted, setMutedState] = useState(false);
  const [selectedMode, setSelectedMode] = useState<Mode>("rice");
  const [leftHeld, setLeftHeld] = useState(false);
  const [rightHeld, setRightHeld] = useState(false);

  const pushHud = useCallback((sim: GameSim, force = false) => {
    const next = sim.getHud();
    const key = sim.hudKey();
    if (force || key !== hudKeyRef.current) {
      hudKeyRef.current = key;
      setHud(next);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMutedState(next);
    audioRef.current?.setMuted(next);
    recordRef.current = { ...recordRef.current, muted: next };
    saveRecord(recordRef.current);
    if (!next) audioRef.current?.unlock();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const container = holder.current;
    if (!container) return;

    const timers = new Set<number>();
    const rafRef = { id: 0 };
    let ro: ResizeObserver | null = null;
    let audio: GameAudio | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let removeListeners: (() => void) | null = null;

    const boot = async () => {
      // wait for the CJK webfont so the painted/neon canvas textures render properly
      try {
        if (document.fonts?.ready) await document.fonts.ready;
      } catch {
        // ignore
      }
      if (cancelled || !holder.current) return;

      const record = loadRecord();
      recordRef.current = record;
      mutedRef.current = record.muted;
      setMutedState(record.muted);

      canvas = document.createElement("canvas");
      canvas.className = "game-canvas";
      canvas.setAttribute("aria-label", "香港大牌檔・鑊氣神廚 3D 遊戲畫面");
      canvas.tabIndex = 0;
      container.appendChild(canvas);

      const params = new URLSearchParams(window.location.search);
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const quality: "low" | "high" = params.get("quality") === "low" || reduced ? "low" : "high";

      audio = new GameAudio();
      audio.setMuted(record.muted);
      audioRef.current = audio;

      const simInstance = new GameSim({ record });
      simRef.current = simInstance;

      let worldInstance: GameWorld;
      try {
        worldInstance = new GameWorld(canvas, { quality });
      } catch (err) {
        setError(err instanceof Error ? err.message : "WebGL 未能啟動，請更新瀏覽器再試");
        canvas.remove();
        return;
      }
      worldRef.current = worldInstance;

      worldInstance.resize(container.clientWidth, container.clientHeight);
      worldInstance.snapCamera(0);
      worldInstance.sync(simInstance, 1 / 60, 0);
      pushHud(simInstance, true);
      readyRef.current = true;
      setReady(true);

      /* ---------- toasts ---------- */
      const showToast = (text: string, tone: ToastTone) => {
        toastIdRef.current += 1;
        const id = toastIdRef.current;
        setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, TOAST_MS);
        timers.add(timer);
      };

      let lastCatchSound = 0;
      let lastMissSound = 0;
      const persist = () => {
        const next: RushRecord = {
          bestRush: simInstance.bestRush,
          bestRank: simInstance.bestRank,
          bestByDish: { ...simInstance.bestByDish },
          muted: mutedRef.current,
        };
        recordRef.current = next;
        saveRecord(next);
      };

      /* ---------- events → audio / effects / toasts ---------- */
      const handleEvents = (events: GameEvent[]) => {
        for (const ev of events) {
          switch (ev.type) {
            case "start":
              audio?.start();
              worldInstance.resetEffects();
              worldInstance.snapCamera(simInstance.wokX);
              worldInstance.burst("start", simInstance.wokX, 1.0, 0);
              break;
            case "toss":
              if (ev.launched > 0) {
                audio?.toss(ev.zone);
                if (ev.zone === "golden") worldInstance.burst("golden", ev.wokX, 1.0, 0);
                else if (ev.zone === "over") worldInstance.shake(0.16);
                else worldInstance.shake(0.06);
              } else {
                audio?.toss("empty");
              }
              break;
            case "golden":
              showToast(`黃金拋鑊！+${ev.points}`, "gold");
              break;
            case "catch": {
              const now = performance.now();
              if (now - lastCatchSound > 45) {
                lastCatchSound = now;
                audio?.catch(ev.combo);
              }
              worldInstance.burst("catch", ev.x, 1.0, ev.z);
              break;
            }
            case "miss": {
              const now = performance.now();
              if (now - lastMissSound > 90) {
                lastMissSound = now;
                audio?.miss();
                showToast("跌咗出鑊！連擊清零", "bad");
              }
              worldInstance.burst("miss", ev.x, 0.1, ev.z);
              break;
            }
            case "respawn":
              break;
            case "combo":
              audio?.combo(ev.mult);
              showToast(`連擊 ×${ev.mult}！`, "good");
              break;
            case "feverStart":
              audio?.fever();
              worldInstance.burst("fever", simInstance.wokX, 1.0, 0);
              worldInstance.shake(0.5);
              showToast(`🔥 鑊氣爆發 ×${ev.mult}！`, "fever");
              break;
            case "feverEnd":
              audio?.feverEnd();
              break;
            case "burn":
              audio?.burn();
              worldInstance.burst("burn", ev.wokX, 1.0, 0);
              worldInstance.shake(0.55);
              showToast(`燶底！-${ev.penalty}`, "bad");
              break;
            case "plate":
              audio?.plate();
              worldInstance.burst("plate", simInstance.wokX, 1.0, 0);
              showToast(`出菜！+${ev.bonus}`, "good");
              break;
            case "dishChange":
              audio?.ui();
              showToast(`轉菜式：${DISHES[ev.dish].name}`, "info");
              break;
            case "clear":
              audio?.clear();
              persist();
              break;
            case "gameover":
              audio?.gameover();
              persist();
              break;
          }
        }
      };

      /* ---------- actions ---------- */
      const doToss = (): TossResult => {
        audio?.unlock();
        const r = simInstance.toss();
        handleEvents(simInstance.drainEvents());
        pushHud(simInstance);
        return r;
      };
      const startGame = (mode?: Mode, seed?: number) => {
        audio?.unlock();
        const m = mode ?? selectedModeRef.current;
        simInstance.start(m, seed);
        handleEvents(simInstance.drainEvents());
        worldInstance.resetEffects();
        worldInstance.snapCamera(simInstance.wokX);
        worldInstance.sync(simInstance, 1 / 60, elapsedRef.current);
        pushHud(simInstance, true);
        (document.activeElement as HTMLElement | null)?.blur?.();
      };
      const retryGame = (seed?: number) => {
        audio?.unlock();
        simInstance.retry(seed);
        handleEvents(simInstance.drainEvents());
        worldInstance.resetEffects();
        worldInstance.snapCamera(simInstance.wokX);
        worldInstance.sync(simInstance, 1 / 60, elapsedRef.current);
        pushHud(simInstance, true);
        (document.activeElement as HTMLElement | null)?.blur?.();
      };
      const nextGame = () => {
        const nd = nextDish(simInstance.dish);
        if (nd) startGame(nd);
        else retryGame();
      };
      const goHome = () => {
        simInstance.toTitle();
        simInstance.drainEvents();
        worldInstance.resetEffects();
        worldInstance.snapCamera(0);
        worldInstance.sync(simInstance, 1 / 60, elapsedRef.current);
        pushHud(simInstance, true);
        (document.activeElement as HTMLElement | null)?.blur?.();
      };
      const resumeGame = () => {
        simInstance.resume();
        pushHud(simInstance, true);
        (document.activeElement as HTMLElement | null)?.blur?.();
      };
      const togglePause = () => {
        if (simInstance.phase === "playing") {
          simInstance.pause();
          pushHud(simInstance, true);
          (document.activeElement as HTMLElement | null)?.blur?.();
        } else if (simInstance.phase === "paused") {
          resumeGame();
        }
      };
      const setHold = (dir: -1 | 0 | 1) => {
        holdDirRef.current = dir;
        setLeftHeld(dir === -1);
        setRightHeld(dir === 1);
      };

      actionsRef.current = {
        start: (mode?: Mode, seed?: number) => startGame(mode, seed),
        retry: (seed?: number) => retryGame(seed),
        next: nextGame,
        home: goHome,
        resume: resumeGame,
        togglePause,
        toss: () => {
          doToss();
        },
        holdDir: setHold,
      };

      /* ---------- keyboard ---------- */
      const heldKeys = new Set<string>();
      const onKeyDown = (e: KeyboardEvent) => {
        const code = e.code;
        const playing = simInstance.phase === "playing";
        if (code === "Space" || code === "KeyW" || code === "ArrowUp") {
          e.preventDefault();
          if (e.repeat) return;
          audio?.unlock();
          if (simInstance.phase === "title") startGame();
          else if (simInstance.phase === "clear") nextGame();
          else if (simInstance.phase === "gameover") retryGame();
          else if (simInstance.phase === "paused") resumeGame();
          else doToss();
          return;
        }
        if (code === "Enter") {
          e.preventDefault();
          if (e.repeat) return;
          audio?.unlock();
          if (simInstance.phase === "title") startGame();
          else if (simInstance.phase === "clear") nextGame();
          else if (simInstance.phase === "gameover") retryGame();
          else if (simInstance.phase === "paused") resumeGame();
          return;
        }
        if (code === "ArrowLeft" || code === "KeyA" || code === "ArrowRight" || code === "KeyD") {
          if (playing) {
            e.preventDefault();
            audio?.unlock();
            const dir = code === "ArrowLeft" || code === "KeyA" ? -1 : 1;
            if (!heldKeys.has(code)) simInstance.nudgeWok(dir * 0.28);
            heldKeys.add(code);
          }
          return;
        }
        if (code === "Escape" || code === "KeyP") {
          if (simInstance.phase === "playing" || simInstance.phase === "paused") {
            e.preventDefault();
            togglePause();
          }
          return;
        }
        if (code === "KeyM") toggleMute();
      };
      const onKeyUp = (e: KeyboardEvent) => {
        heldKeys.delete(e.code);
      };

      /* ---------- pointer / touch: drag left-right to move wok, swipe up (or tap) to toss ---------- */
      let swipe: {
        id: number;
        startX: number;
        startY: number;
        startWokX: number;
        moved: boolean;
        tossed: boolean;
        pointerType: string;
      } | null = null;

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        audio?.unlock();
        swipe = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          startWokX: simInstance.wokTargetX,
          moved: false,
          tossed: false,
          pointerType: e.pointerType,
        };
        try {
          canvas?.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!swipe || e.pointerId !== swipe.id || !canvas) return;
        const dx = e.clientX - swipe.startX;
        const dy = e.clientY - swipe.startY;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) swipe.moved = true;
        if (simInstance.phase !== "playing") return;
        const thresh = swipe.pointerType === "mouse" ? 24 : SWIPE_UP_PX;
        if (!swipe.tossed && dy < -thresh && Math.abs(dy) > Math.abs(dx) * 0.65) {
          doToss();
          swipe.tossed = true;
          swipe.startX = e.clientX;
          swipe.startY = e.clientY;
          swipe.startWokX = simInstance.wokTargetX;
          return;
        }
        if (!swipe.tossed) {
          const pxToWorld = (worldInstance.viewHalfWidth() * 2) / Math.max(1, container.clientWidth);
          simInstance.setWokTarget(swipe.startWokX + dx * pxToWorld);
        }
      };
      const finishSwipe = (e: PointerEvent) => {
        if (!swipe || e.pointerId !== swipe.id) return;
        const wasTossed = swipe.tossed;
        const moved = swipe.moved;
        swipe = null;
        try {
          canvas?.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (simInstance.phase === "playing" && !wasTossed && !moved) doToss();
      };
      const onPointerCancel = (e: PointerEvent) => {
        if (swipe && e.pointerId === swipe.id) swipe = null;
      };
      const onContextMenu = (e: Event) => e.preventDefault();
      const onVisibility = () => {
        if (document.hidden && simInstance.phase === "playing") {
          simInstance.pause();
          setHold(0);
          pushHud(simInstance, true);
        }
      };

      /* ---------- resize ---------- */
      const onResize = () => worldInstance.resize(container.clientWidth, container.clientHeight);
      ro = new ResizeObserver(onResize);
      ro.observe(container);
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", finishSwipe);
      canvas.addEventListener("pointercancel", onPointerCancel);
      canvas.addEventListener("lostpointercapture", onPointerCancel);
      canvas.addEventListener("contextmenu", onContextMenu);
      window.addEventListener("resize", onResize);
      window.addEventListener("orientationchange", onResize);
      document.addEventListener("visibilitychange", onVisibility);

      removeListeners = () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        canvas?.removeEventListener("pointerdown", onPointerDown);
        canvas?.removeEventListener("pointermove", onPointerMove);
        canvas?.removeEventListener("pointerup", finishSwipe);
        canvas?.removeEventListener("pointercancel", onPointerCancel);
        canvas?.removeEventListener("lostpointercapture", onPointerCancel);
        canvas?.removeEventListener("contextmenu", onContextMenu);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("orientationchange", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
        ro?.disconnect();
      };

      /* ---------- debug hooks for tests ---------- */
      let loseExt: WEBGL_lose_context | null = null;
      const snapshot = (): WokState => {
        const h = simInstance.getHud();
        let readyN = 0;
        let flyingN = 0;
        let bouncingN = 0;
        let missedN = 0;
        for (const p of simInstance.physics.pieces) {
          if (p.state === "ready") readyN += 1;
          else if (p.state === "flying") flyingN += 1;
          else if (p.state === "bouncing") bouncingN += 1;
          else missedN += 1;
        }
        return {
          ...h,
          diagnostics: worldInstance.diagnostics(),
          pools: worldInstance.poolStats(),
          muted: mutedRef.current,
          seed: simInstance.seed,
          canvas: { w: canvas?.clientWidth ?? 0, h: canvas?.clientHeight ?? 0 },
          wok: {
            x: Number(simInstance.wokX.toFixed(3)),
            targetX: Number(simInstance.wokTargetX.toFixed(3)),
            screen: worldInstance.wokScreen(),
            tossAnim: Number(simInstance.tossAnim.toFixed(3)),
          },
          pieces: {
            total: simInstance.physics.pieces.length,
            ready: readyN,
            flying: flyingN,
            bouncing: bouncingN,
            missed: missedN,
          },
        };
      };
      const tick = (dt: number) => {
        elapsedRef.current += dt;
        if (simInstance.phase === "playing") simInstance.step(dt);
        handleEvents(simInstance.drainEvents());
        worldInstance.sync(simInstance, dt, elapsedRef.current, false);
        if (simInstance.phase === "playing" && simInstance.fever) worldInstance.feverEmbers(simInstance.wokX, dt);
      };
      const afterTicks = () => {
        worldInstance.render();
        audio?.setHeat(simInstance.phase === "title" ? 0.4 : simInstance.heat, simInstance.fever);
        pushHud(simInstance, true);
      };
      const advance = (seconds: number): WokState => {
        let left = Math.max(0, seconds);
        let guard = 0;
        let stepped = 0;
        while (left > 1e-9 && guard < 12000) {
          const dt = Math.min(1 / 60, left);
          tick(dt);
          left -= dt;
          guard += 1;
          stepped += 1;
        }
        if (stepped > 0) afterTicks();
        return snapshot();
      };
      debugWindow().__wok = {
        get ready() {
          return readyRef.current;
        },
        getState: snapshot,
        advance,
        stepFrames: (n, dt = 1 / 60) => {
          const frames = Math.max(0, Math.min(12000, Math.floor(n)));
          for (let i = 0; i < frames; i += 1) tick(dt);
          if (frames > 0) afterTicks();
          return snapshot();
        },
        sampleFlight: (frames = 90, dt = 1 / 60) => {
          const out: FlightFrame[] = [];
          const n = Math.max(1, Math.min(1200, Math.floor(frames)));
          for (let i = 0; i < n; i += 1) {
            tick(dt);
            const audit = worldInstance.ingredientAudit(simInstance);
            let airborne = 0;
            let maxSimY = 0;
            let maxRenderY = 0;
            let maxLag = 0;
            let minLag = Infinity;
            for (const a of audit) {
              if (a.state === "flying" || a.state === "bouncing") {
                airborne += 1;
                maxSimY = Math.max(maxSimY, a.sim.y);
                maxRenderY = Math.max(maxRenderY, a.render.y);
                const lag = Math.hypot(a.render.x - a.sim.x, a.render.y - a.sim.y, a.render.z - a.sim.z);
                maxLag = Math.max(maxLag, lag);
                minLag = Math.min(minLag, lag);
              }
            }
            out.push({
              frame: i,
              t: Number(((i + 1) * dt).toFixed(3)),
              airborne,
              maxSimY: Number(maxSimY.toFixed(3)),
              maxRenderY: Number(maxRenderY.toFixed(3)),
              maxLag: Number(maxLag.toFixed(4)),
              minLag: airborne > 0 ? Number(minLag.toFixed(4)) : 0,
            });
          }
          afterTicks();
          return out;
        },
        start: (mode?: Mode, seed?: number) => {
          startGame(mode, seed);
          return snapshot();
        },
        retry: (seed?: number) => {
          retryGame(seed);
          return snapshot();
        },
        home: () => {
          goHome();
          return snapshot();
        },
        pause: () => {
          simInstance.pause();
          pushHud(simInstance, true);
          return snapshot();
        },
        resume: () => {
          simInstance.resume();
          pushHud(simInstance, true);
          return snapshot();
        },
        togglePause,
        setMuted: (m: boolean) => {
          mutedRef.current = m;
          setMutedState(m);
          audio?.setMuted(m);
          recordRef.current = { ...recordRef.current, muted: m };
          saveRecord(recordRef.current);
        },
        toss: () => doToss(),
        setWok: (x: number) => {
          simInstance.snapWok(x);
          worldInstance.sync(simInstance, 1 / 60, elapsedRef.current, false);
          worldInstance.render();
          pushHud(simInstance, true);
          return snapshot();
        },
        moveWok: (dx: number) => {
          simInstance.nudgeWok(dx);
          pushHud(simInstance, true);
          return snapshot();
        },
        holdDir: (dir: -1 | 0 | 1) => {
          setHold(dir);
          return snapshot();
        },
        forceFever: () => {
          simInstance.forceFever();
          handleEvents(simInstance.drainEvents());
          worldInstance.burst("fever", simInstance.wokX, 1.0, 0);
          pushHud(simInstance, true);
          return snapshot();
        },
        forceHeat: (heat: number) => {
          simInstance.heat = Math.max(0, Math.min(1, heat));
          simInstance.burnTimer = 0;
          pushHud(simInstance, true);
          return snapshot();
        },
        wokScreen: () => worldInstance.wokScreen(),
        ingredientAudit: () => {
          worldInstance.sync(simInstance, 1 / 60, elapsedRef.current, false);
          return worldInstance.ingredientAudit(simInstance);
        },
        loseContext: () => {
          const gl = canvas?.getContext("webgl2") ?? canvas?.getContext("webgl");
          const ext = (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context");
          if (!ext) return false;
          loseExt = ext;
          ext.loseContext();
          return true;
        },
        restoreContext: () => {
          if (!loseExt) return false;
          loseExt.restoreContext();
          return true;
        },
      };

      /* ---------- main loop ---------- */
      let last = performance.now();
      const frame = (now: number) => {
        if (cancelled) return;
        rafRef.id = requestAnimationFrame(frame);
        let dt = (now - last) / 1000;
        last = now;
        if (!Number.isFinite(dt) || dt < 0) dt = 0;
        dt = Math.min(dt, 0.05);
        elapsedRef.current += dt;
        if (holdDirRef.current !== 0 && simInstance.phase === "playing") {
          simInstance.nudgeWok(holdDirRef.current * WOK_SPEED * dt * 1.15);
        }
        if (simInstance.phase === "playing") simInstance.step(dt);
        handleEvents(simInstance.drainEvents());
        worldInstance.sync(simInstance, dt, elapsedRef.current, true);
        if (simInstance.phase === "playing" && simInstance.fever) worldInstance.feverEmbers(simInstance.wokX, dt);
        audio?.setHeat(simInstance.phase === "title" ? 0.4 : simInstance.heat, simInstance.fever);
        pushHud(simInstance);
      };
      rafRef.id = requestAnimationFrame(frame);
    };

    void boot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.id);
      for (const t of timers) window.clearTimeout(t);
      timers.clear();
      removeListeners?.();
      if (debugWindow().__wok) delete debugWindow().__wok;
      actionsRef.current = null;
      worldRef.current?.dispose();
      worldRef.current = null;
      simRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
      canvas?.remove();
      readyRef.current = false;
      setReady(false);
    };
  }, [pushHud, toggleMute]);

  /* ---------- React-facing callbacks ---------- */
  const onSelectMode = useCallback((m: Mode) => {
    selectedModeRef.current = m;
    setSelectedMode(m);
    audioRef.current?.unlock();
    audioRef.current?.ui();
  }, []);
  const onStart = useCallback((mode?: Mode) => {
    if (mode) {
      selectedModeRef.current = mode;
      setSelectedMode(mode);
    }
    actionsRef.current?.start(mode);
  }, []);
  const onRetry = useCallback(() => actionsRef.current?.retry(), []);
  const onNext = useCallback(() => actionsRef.current?.next(), []);
  const onHome = useCallback(() => actionsRef.current?.home(), []);
  const onResume = useCallback(() => actionsRef.current?.resume(), []);
  const onTogglePause = useCallback(() => actionsRef.current?.togglePause(), []);
  const onToss = useCallback(() => actionsRef.current?.toss(), []);
  const onHoldDir = useCallback((dir: -1 | 0 | 1) => actionsRef.current?.holdDir(dir), []);

  return (
    <main className="game-root" ref={holder} data-testid="game-root">
      {hud && (
        <Hud
          hud={hud}
          toasts={toasts}
          muted={muted}
          onToggleMute={toggleMute}
          onTogglePause={onTogglePause}
          onToss={onToss}
          onHoldDir={onHoldDir}
          leftHeld={leftHeld}
          rightHeld={rightHeld}
        />
      )}
      {hud && (
        <Overlays
          hud={hud}
          selectedMode={selectedMode}
          onSelectMode={onSelectMode}
          onStart={onStart}
          onNext={onNext}
          onRetry={onRetry}
          onHome={onHome}
          onResume={onResume}
        />
      )}
      {(!ready || !hud) && (
        <div className={`loading-screen${error ? " error" : ""}`} data-testid="loading-screen">
          <div className="loading-wok" aria-hidden="true">
            <svg viewBox="0 0 96 72" width="96" height="72">
              <g fill="none" stroke="#ffd9a0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 28h60c0 18-13 30-30 30S12 46 12 28Z" fill="#2b2740" />
                <path d="M72 28h14" stroke="#c98850" strokeWidth="7" />
                <path d="M22 20c6-7 15-10 24-10s17 3 24 9" strokeDasharray="4 7" />
              </g>
              <circle cx="30" cy="17" r="3.4" fill="#ffe7b6" />
              <circle cx="46" cy="11" r="3" fill="#ff8b63" />
              <circle cx="62" cy="16" r="3" fill="#63c64c" />
            </svg>
          </div>
          <p>{error ?? "香港大牌檔・開爐中…"}</p>
        </div>
      )}
    </main>
  );
}
