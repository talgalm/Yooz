import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { styled, keyframes } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { texts } from './WorldStation.i18n';
import { REVEAL_DONE_AT_S, REVEAL_OPEN_AT_S, REVEAL_STAMP_AT_S, createWorldScene, type WorldScene } from './worldScene3d';
import type { WorldLabels } from './worldTextures';
import { SkipIcon } from './WorldStation.icons';
import type { Sound } from '../../utils/sound';
import { STRIDE_M, createWalkBudget, createWalkDetector, motionSampleOf } from '../../utils/arSteps';
import {
  cameraFromQuat,
  easeQuat,
  floorForward,
  multiplyQuat,
  quatFromAxisAngle,
  quatFromDeviceOrientation,
  quatFromYawPitch,
  yawOf,
  type Quat,
} from '../../utils/arCamera';
import {
  CABINET_ARRIVE_M,
  CABINET_CENTER_X,
  CABINET_FRONT_Z,
  CABINET_NEAR_M,
  CABINET_STAND,
  EYE_HEIGHT_M,
  START,
  distanceBetween,
  movementScale,
  randomDrawer,
  stepToward,
  type FloorSpot,
} from '../../utils/worldLayout';

const DEG = Math.PI / 180;
const DRAG_DEG_PER_PX = 0.32;
const PITCH_LIMIT_DEG = 60;
const START_PITCH_DEG = -5;
const TAP_SLOP_PX = 10;
const TAP_MAX_MS = 500;
const KEY_TURN_DEG_PER_S = 80;
const KEY_WALK_MPS = 1.3;
const ORIENTATION_EASE = 0.35;
const CALIBRATION_S = 1.2;
const POSITION_EASE_RATE = 6;
const BOB_AMPLITUDE_M = 0.012;
const BOB_FREQUENCY = 7.5;
const LEAVE_MARGIN_M = 0.8;
const DRAWER_CLEARANCE_M = 0.35;
const CLOSEST_TO_DRAWER_Z = CABINET_STAND.z - DRAWER_CLEARANCE_M;
const ALIGN_X_RATIO = 0.2;
const ALIGN_Y_RATIO = 0.35;
const ALIGN_BUZZ_MS = 18;
const BUZZ_REARM_S = 1.2;
const BUZZ_COOLDOWN_S = 3;
const DRAWER_BUZZ = [12, 70, 12];
const DRAWER_SETTLE_S = 0.6;
const WRONG_DRAWER_OPEN_S = 2.6;
const FOUND_BUZZ_MS = 40;
const LOOK_HINT_AFTER_MOVE_S = 4;
const NO_SENSORS_AFTER_S = 1.5;
const CABINET_NUDGE_S = 25;
const PULL_NUDGE_S = 5;
const OPEN_NUDGE_S = 9;
const TOAST_MS = 2400;
const FONT_WAIT_MS = 1500;
const CABINET_FRONT: FloorSpot = { x: CABINET_CENTER_X, z: CABINET_FRONT_Z };
const WALK_KEYS: Record<string, { walk: number; turn: number }> = {
  ArrowUp: { walk: 1, turn: 0 },
  ArrowDown: { walk: -1, turn: 0 },
  ArrowLeft: { walk: 0, turn: 1 },
  ArrowRight: { walk: 0, turn: -1 },
  w: { walk: 1, turn: 0 },
  s: { walk: -1, turn: 0 },
  a: { walk: 0, turn: 1 },
  d: { walk: 0, turn: -1 },
};

type Phase = 'explore' | 'cabinet' | 'reveal';
type Coach = 'look' | 'keys' | 'cabinet' | 'aim' | 'open' | 'pull' | null;

const fadeIn = keyframes`
  0% { opacity: 0; }
  100% { opacity: 1; }
`;

const skipIn = keyframes`
  0% { opacity: 0; transform: translateY(-8px) scale(0.94); }
  100% { opacity: 1; transform: none; }
`;

const stampIn = keyframes`
  0% { transform: translateX(-50%) rotate(-8deg) scale(2.4); opacity: 0; }
  55% { transform: translateX(-50%) rotate(-8deg) scale(0.92); opacity: 1; }
  75% { transform: translateX(-50%) rotate(-8deg) scale(1.06); }
  100% { transform: translateX(-50%) rotate(-8deg) scale(1); opacity: 1; }
`;

const Stage = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 1300,
  background: '#0b0e15',
  overflow: 'hidden',
  touchAction: 'none',
  overscrollBehavior: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
});

const SceneCanvas = styled('canvas')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  display: 'block',
});

const Vignette = styled('div')({
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  background: 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 55%, rgba(0, 0, 0, 0.55) 100%)',
});

const SkipButton = styled('button')({
  position: 'absolute',
  top: 'calc(env(safe-area-inset-top, 0px) + 14px)',
  insetInlineEnd: 14,
  minHeight: 44,
  paddingInlineStart: 18,
  paddingInlineEnd: 14,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  borderRadius: 999,
  border: '1px solid rgba(255, 255, 255, 0.24)',
  background: 'rgba(14, 16, 24, 0.5)',
  backdropFilter: 'blur(12px) saturate(140%)',
  WebkitBackdropFilter: 'blur(12px) saturate(140%)',
  color: '#fff',
  fontFamily: 'inherit',
  fontSize: 15,
  fontWeight: 700,
  letterSpacing: 0.2,
  cursor: 'pointer',
  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
  WebkitTapHighlightColor: 'transparent',
  transition: 'transform 0.15s ease-out, background 0.15s ease-out',
  animation: `${skipIn} 0.45s cubic-bezier(0.2, 0.8, 0.3, 1) both`,
  '&:active': { transform: 'scale(0.96)', background: 'rgba(14, 16, 24, 0.65)' },
  '@media (prefers-reduced-motion: reduce)': {
    animation: `${fadeIn} 0.3s ease-out both`,
  },
});

const SkipGlyph = styled('span')({
  display: 'inline-flex',
  opacity: 0.85,
  '[dir="rtl"] &': { transform: 'scaleX(-1)' },
});

const Notice = styled('div')({
  position: 'absolute',
  top: 'calc(env(safe-area-inset-top, 0px) + 74px)',
  left: '50%',
  transform: 'translateX(-50%)',
  width: 'max-content',
  maxWidth: 'calc(100% - 32px)',
  padding: '9px 16px',
  borderRadius: 18,
  background: 'rgba(0, 0, 0, 0.62)',
  color: '#fff',
  fontSize: 15,
  fontWeight: 700,
  textAlign: 'center',
  lineHeight: 1.35,
  pointerEvents: 'none',
  animation: `${fadeIn} 0.3s ease-out`,
});

const Loading = styled('div')({
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'rgba(255, 255, 255, 0.85)',
  fontSize: 18,
  fontWeight: 800,
  pointerEvents: 'none',
});

const FoundStamp = styled('div')({
  position: 'absolute',
  left: '50%',
  top: 'calc(env(safe-area-inset-top, 0px) + 16%)',
  transform: 'translateX(-50%) rotate(-8deg)',
  padding: '10px 22px',
  border: '5px solid #fff',
  borderRadius: 14,
  color: '#fff',
  fontSize: 34,
  fontWeight: 900,
  whiteSpace: 'nowrap',
  WebkitTextStroke: '1.5px #1d0838',
  paintOrder: 'stroke fill',
  textShadow: '0 4px 0 #1d0838',
  background: 'rgba(178, 30, 30, 0.82)',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
  pointerEvents: 'none',
  animation: `${stampIn} 0.55s cubic-bezier(0.2, 0.8, 0.3, 1) both`,
  '@media (prefers-reduced-motion: reduce)': {
    animation: 'none',
  },
});

interface WorldPlayfieldProps {
  labels: WorldLabels;
  walkMeters: number;
  overlayRoot: HTMLElement;
  sound: Sound | null;
  skipAfterSeconds: number;
  onFound: () => void;
  onSkip: () => void;
}

function screenAngle(): number {
  const legacy = (window as Window & { orientation?: number }).orientation;
  return window.screen?.orientation?.angle ?? legacy ?? 0;
}

export default function WorldPlayfield({ labels, walkMeters, overlayRoot, sound, skipAfterSeconds, onFound, onSkip }: WorldPlayfieldProps) {
  const t = useTranslations(texts);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacksRef = useRef({ onFound, onSkip, sound, t });
  const labelsRef = useRef(labels);
  const walkMetersRef = useRef(walkMeters);
  const [ready, setReady] = useState(false);
  const [coach, setCoach] = useState<Coach>('look');
  const [toast, setToast] = useState<string | null>(null);
  const [stamped, setStamped] = useState(false);
  const [skippable, setSkippable] = useState(false);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    callbacksRef.current = { onFound, onSkip, sound, t };
  }, [onFound, onSkip, sound, t]);

  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => setSkippable(true), skipAfterSeconds * 1000);
    return () => window.clearTimeout(id);
  }, [ready, skipAfterSeconds]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const scale = movementScale(walkMetersRef.current);
    const hiddenDrawer = randomDrawer();
    let scene: WorldScene | null = null;
    let disposed = false;
    let raf = 0;
    let last = performance.now();
    const player = { x: START.x, z: START.z, walked: 0 };
    let target: FloorSpot = { x: START.x, z: START.z };
    let heading: FloorSpot = { x: 0, z: -1 };
    let reading: { alpha: number; beta: number; gamma: number } | null = null;
    let yawFix: Quat | null = null;
    let manualYawDeg = START.yaw / DEG;
    let manualPitchDeg = START_PITCH_DEG;
    let view = quatFromYawPitch(manualYawDeg, manualPitchDeg);
    let calibratedAt = Number.NEGATIVE_INFINITY;
    let calibrationFrom: Quat | null = null;
    let framesShown = 0;
    let phase: Phase = 'explore';
    let openDrawer = -1;
    let openedAt = -1;
    let toldWrong = false;
    let idleSince = 0;
    let folderSeenAt = -1;
    let shownCoach: Coach = 'look';
    let exploreSince = performance.now() / 1000;
    let readyAt = exploreSince;
    let movedAt = -1;
    let wasNearStand = false;
    let alignArmed = true;
    let alignLostAt = -1;
    let lastBuzz = Number.NEGATIVE_INFINITY;
    let drawerBuzzed = false;
    let stampShown = false;
    let soundPlayed = false;
    let finished = false;
    let pointer: { id: number; x: number; y: number; moved: number; at: number } | null = null;
    const keys = new Set<string>();
    const walker = createWalkDetector();
    const walkBudget = createWalkBudget();

    const resize = () => scene?.resize(stage.clientWidth, stage.clientHeight);
    const nowSeconds = () => performance.now() / 1000;
    const buzz = (pattern: number | number[]) => {
      try {
        navigator.vibrate?.(pattern);
      } catch {
        return;
      }
    };
    const noteMove = () => {
      if (movedAt < 0) movedAt = nowSeconds();
    };

    const arriveAtCabinet = (time: number) => {
      phase = 'cabinet';
      idleSince = time;
      walkBudget.clear();
      target = { ...CABINET_STAND };
    };

    const closeDrawer = (time: number) => {
      scene?.closeDrawers();
      openDrawer = -1;
      idleSince = time;
    };

    const search = (drawer: number, time: number) => {
      scene?.openDrawer(drawer);
      openDrawer = drawer;
      openedAt = time;
      toldWrong = false;
      setToast(null);
    };

    const pull = () => {
      if (!scene || phase !== 'cabinet') return;
      phase = 'reveal';
      setRevealing(true);
      walkBudget.clear();
      target = { x: player.x, z: player.z };
      scene.startReveal(nowSeconds());
    };

    const tap = (x: number, y: number) => {
      if (!scene || phase === 'reveal') return;
      const hit = scene.pick(x, y);
      if (!hit || hit.kind === 'floor') return;
      if (hit.kind === 'fallen') {
        setToast(callbacksRef.current.t.fallenCabinet);
        return;
      }
      if (phase !== 'cabinet') {
        const meters = Math.max(0.1, (distanceBetween(player, CABINET_STAND) - CABINET_ARRIVE_M) / scale);
        setToast(callbacksRef.current.t.tooFar(meters.toFixed(1)));
        return;
      }
      const time = nowSeconds();
      const touched = hit.kind === 'drawer' ? hit.drawer : -1;
      if (openDrawer === hiddenDrawer) {
        const settled = time - openedAt > DRAWER_SETTLE_S;
        if (settled && (hit.kind === 'folder' || touched === hiddenDrawer)) pull();
        return;
      }
      if (touched < 0) return;
      if (touched === openDrawer) closeDrawer(time);
      else search(touched, time);
    };

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;
      reading = { alpha: event.alpha ?? 0, beta: event.beta, gamma: event.gamma };
    };
    const onMotion = (event: DeviceMotionEvent) => {
      const sample = motionSampleOf(event);
      const stepped = sample && walker.push(sample, event.timeStamp);
      if (!stepped || phase === 'reveal' || !scene) return;
      noteMove();
      walkBudget.add(stepped, STRIDE_M * scale);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (pointer || (event.target as HTMLElement).closest('button')) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0, at: performance.now() };
      stage.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pointer || event.pointerId !== pointer.id) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.moved += Math.hypot(dx, dy);
      if (reading || pointer.moved <= TAP_SLOP_PX || phase === 'reveal') return;
      noteMove();
      manualYawDeg += dx * DRAG_DEG_PER_PX;
      manualPitchDeg = Math.min(PITCH_LIMIT_DEG, Math.max(-PITCH_LIMIT_DEG, manualPitchDeg + dy * DRAG_DEG_PER_PX));
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!pointer || event.pointerId !== pointer.id) return;
      const wasTap = pointer.moved <= TAP_SLOP_PX && performance.now() - pointer.at < TAP_MAX_MS;
      pointer = null;
      if (!wasTap) return;
      const box = stage.getBoundingClientRect();
      tap(event.clientX - box.left, event.clientY - box.top);
    };
    const onPointerCancel = () => {
      pointer = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!WALK_KEYS[event.key]) return;
      event.preventDefault();
      keys.add(event.key);
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.key);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      if (!scene) return;

      let turn = 0;
      let walk = 0;
      keys.forEach((key) => {
        turn += WALK_KEYS[key].turn;
        walk += WALK_KEYS[key].walk;
      });
      if (phase === 'reveal') walk = 0;
      if (turn) {
        noteMove();
        manualYawDeg += turn * KEY_TURN_DEG_PER_S * dt;
      }
      let goal = quatFromYawPitch(manualYawDeg, manualPitchDeg);
      if (reading) {
        const raw = quatFromDeviceOrientation(reading.alpha, reading.beta, reading.gamma, screenAngle());
        if (!yawFix) {
          yawFix = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, START.yaw - yawOf(cameraFromQuat(raw)) * DEG);
          if (framesShown > 0) {
            calibratedAt = time;
            calibrationFrom = view;
          }
        }
        goal = multiplyQuat(yawFix, raw);
      }
      const calibrating = (time - calibratedAt) / CALIBRATION_S;
      if (framesShown === 0) view = goal;
      else if (calibrationFrom && calibrating < 1) view = easeQuat(calibrationFrom, goal, calibrating * calibrating * (3 - 2 * calibrating));
      else view = easeQuat(view, goal, ORIENTATION_EASE);
      heading = floorForward(cameraFromQuat(view));
      if (walk) {
        noteMove();
        target = { x: target.x + heading.x * walk * KEY_WALK_MPS * scale * dt, z: target.z + heading.z * walk * KEY_WALK_MPS * scale * dt };
      }
      const stride = walkBudget.take(dt);
      if (stride > 0) target = { x: target.x + heading.x * stride, z: target.z + heading.z * stride };

      if (phase !== 'explore') target = { x: target.x, z: Math.max(target.z, CLOSEST_TO_DRAWER_Z) };
      const ease = Math.min(1, POSITION_EASE_RATE * dt);
      const want = { x: player.x + (target.x - player.x) * ease, z: player.z + (target.z - player.z) * ease };
      const wanted = distanceBetween(player, want);
      if (wanted > 1e-5) {
        const next = stepToward(player, want, wanted);
        if (distanceBetween(next, want) > 1e-3) target = { ...next };
        player.walked += distanceBetween(player, next);
        player.x = next.x;
        player.z = next.z;
      }

      const nearStand = distanceBetween(player, CABINET_STAND) < CABINET_ARRIVE_M;
      if (phase === 'explore' && nearStand && !wasNearStand) arriveAtCabinet(time);
      if (phase === 'cabinet' && distanceBetween(player, CABINET_STAND) > CABINET_ARRIVE_M + LEAVE_MARGIN_M) {
        phase = 'explore';
        exploreSince = time;
      }
      if (openDrawer >= 0 && openDrawer !== hiddenDrawer) {
        const openFor = time - openedAt;
        if (!toldWrong && openFor > DRAWER_SETTLE_S) {
          toldWrong = true;
          setToast(callbacksRef.current.t.wrongDrawer);
        }
        if (openFor > WRONG_DRAWER_OPEN_S) closeDrawer(time);
      }
      wasNearStand = nearStand;

      const bob = Math.sin(player.walked * BOB_FREQUENCY) * BOB_AMPLITUDE_M;
      scene.setPose(player.x, EYE_HEIGHT_M + bob, player.z, view);
      scene.update(time, dt);
      scene.render();
      framesShown += 1;

      if (phase === 'reveal') {
        const age = scene.revealAge(time);
        if (age >= REVEAL_OPEN_AT_S && !soundPlayed) {
          soundPlayed = true;
          callbacksRef.current.sound?.play();
          buzz(FOUND_BUZZ_MS);
        }
        if (age >= REVEAL_STAMP_AT_S && !stampShown) {
          stampShown = true;
          setStamped(true);
        }
        if (age >= REVEAL_DONE_AT_S && !finished) {
          finished = true;
          callbacksRef.current.onFound();
        }
      }

      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const near = distanceBetween(player, CABINET_FRONT) < CABINET_NEAR_M;
      const cabinetSpot = phase === 'explore' && near ? scene.screenOf('cabinet') : null;
      const aligned = Boolean(cabinetSpot?.visible && Math.abs(cabinetSpot.x - width / 2) < width * ALIGN_X_RATIO && Math.abs(cabinetSpot.y - height / 2) < height * ALIGN_Y_RATIO);
      if (aligned) {
        alignLostAt = -1;
        if (alignArmed && time - lastBuzz > BUZZ_COOLDOWN_S) {
          buzz(ALIGN_BUZZ_MS);
          lastBuzz = time;
          alignArmed = false;
        }
      } else {
        if (alignLostAt < 0) alignLostAt = time;
        if (time - alignLostAt > BUZZ_REARM_S) alignArmed = true;
      }
      const fileInSight = phase === 'cabinet' && openDrawer === hiddenDrawer && time - openedAt > DRAWER_SETTLE_S;
      if (fileInSight && !drawerBuzzed) {
        drawerBuzzed = true;
        buzz(DRAWER_BUZZ);
      }
      const folderSpot = fileInSight ? scene.screenOf('folder') : null;
      if (folderSpot?.visible && folderSeenAt < 0) folderSeenAt = time;

      let nextCoach: Coach = null;
      if (phase === 'explore') {
        if (movedAt < 0 || time - movedAt < LOOK_HINT_AFTER_MOVE_S) nextCoach = !reading && time - readyAt > NO_SENSORS_AFTER_S ? 'keys' : 'look';
        else if (time - exploreSince > CABINET_NUDGE_S) nextCoach = 'cabinet';
      } else if (fileInSight) {
        if (!folderSpot?.visible && folderSeenAt < 0) nextCoach = 'aim';
        else if (time - openedAt > PULL_NUDGE_S) nextCoach = 'pull';
      } else if (phase === 'cabinet' && openDrawer < 0) {
        if (!scene.screenOf('drawers')?.visible) nextCoach = 'aim';
        else if (openedAt < 0 || time - idleSince > OPEN_NUDGE_S) nextCoach = 'open';
      }
      if (nextCoach !== shownCoach) {
        shownCoach = nextCoach;
        setCoach(nextCoach);
      }
    };

    const begin = () => {
      if (disposed) return;
      try {
        scene = createWorldScene(canvas, labelsRef.current, hiddenDrawer);
      } catch {
        callbacksRef.current.onFound();
        return;
      }
      resize();
      exploreSince = nowSeconds();
      readyAt = exploreSince;
      yawFix = null;
      setReady(true);
      raf = requestAnimationFrame(frame);
    };

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    Promise.race([fontsReady, new Promise((resolve) => window.setTimeout(resolve, FONT_WAIT_MS))]).then(begin);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', onPointerUp);
      stage.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
      scene?.dispose();
    };
  }, []);

  const coachText = {
    look: t.coachLook,
    keys: t.coachKeys,
    cabinet: t.coachCabinet,
    aim: t.coachAim,
    open: t.coachOpen,
    pull: t.coachPull,
  };

  return createPortal(
    <Stage ref={stageRef}>
      <SceneCanvas ref={canvasRef} />
      <Vignette />
      {!ready && <Loading>{t.loading}</Loading>}
      {ready && coach && !toast && <Notice key={coach}>{coachText[coach]}</Notice>}
      {toast && <Notice key={toast}>{toast}</Notice>}
      {stamped && <FoundStamp>{t.foundHeadline}</FoundStamp>}
      {skippable && !revealing && (
        <SkipButton type="button" onClick={() => callbacksRef.current.onSkip()}>
          <span>{t.skip}</span>
          <SkipGlyph>
            <SkipIcon />
          </SkipGlyph>
        </SkipButton>
      )}
    </Stage>,
    overlayRoot,
  );
}
