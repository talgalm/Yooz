import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { styled, keyframes } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { texts } from './ArStation.i18n';
import { COIN_HEIGHT_M, createCoinScene, type CoinScene, type ScreenSpot } from './arCoins3d';
import { ExitButton } from './ArLoading';
import ArRiddleCard, { PauseBars } from './ArRiddleCard';
import {
  EYE_HEIGHT_M,
  cameraFromQuat,
  easeQuat,
  edgeMarker,
  floorForward,
  focalForViewport,
  multiplyQuat,
  quatFromAxisAngle,
  quatFromDeviceOrientation,
  quatFromYawPitch,
  radarDot,
  yawOf,
  type ArCamera,
  type Quat,
} from '../../utils/arCamera';
import {
  REACH_STEPS_M,
  REACH_TRACKED_M,
  collectedCount,
  createArGame,
  createSuitcaseHunt,
  heatOf,
  huntClockStep,
  inReach,
  isArGameOver,
  nearestCoin,
  pingIntervalSeconds,
  resumeHunt,
  resumedAtSeconds,
  seededRandom,
  shuffledOrder,
  stepArGame,
  stepToward,
  tryCollect,
  walkHelpFor,
  withRiddleCoin,
  type ArGameState,
  type FloorPoint,
  type HeatLevel,
  type HuntProgress,
  type WalkHelp,
} from '../../utils/arGame';
import { STRIDE_M, createWalkBudget, createWalkDetector, motionSampleOf, type WalkBudget } from '../../utils/arSteps';
import { useBackCamera } from '../../hooks/useBackCamera';
import { settleWithin } from '../../utils/settleWithin';
import type { Sound } from '../../utils/sound';
import { AR_COLLECTIBLE_ART, arHints, arRiddle, arTarget, type ArRunResult, type ArStationSettings } from '../../utils/arStation';

const FALLBACK_PITCH_DEG = -8;
const ORIENTATION_EASE = 0.35;
const COUNTDOWN_STEP_MS = 800;
const FINISH_DELAY_MS = 1200;
const SESSION_END_PATIENCE_MS = 1500;
const FIRST_TRACKING_PATIENCE_MS = 10000;
const PERMISSION_PATIENCE_MS = 15000;
const EARLY_SESSION_END_MS = 3000;
const SCENE_REVIVE_MS = 500;
const MAX_SCENE_REVIVES = 3;
const MAX_BROKEN_FRAMES = 10;
const FROZEN_SESSION_MS = 6000;
const FROZEN_CHECK_MS = 1000;
const SAVE_EVERY_S = 5;
const NOTHING_YET: HuntProgress = { collected: 0, elapsedSeconds: 0, riddle: 'open' };
const DRAG_START_PX = 8;
const DRAG_LOWEST_PITCH_DEG = -60;
const DRAG_HIGHEST_PITCH_DEG = 40;
const TAP_WALK_MPS = 2;
const TAP_WALK_STOP_SHARE = 0.85;
const TRACKING_GRACE_S = 1;
const MAX_STEP_S = 0.05;
const LOW_TIME_SECONDS = 10;
const RIDDLE_ORDER_SALT = 0x5bd1e995;
const RIDDLE_RIGHT_RATE = 1.3;
const RIDDLE_RIGHT_BUZZ = [30, 50, 30];
const RIDDLE_WRONG_BUZZ = 90;
const TOAST_MS = 2400;
const POSITION_EASE_RATE = 7;
const KEY_WALK_MPS = 1.3;
const KEY_TURN_DEG_PER_S = 75;
const ARROW_INSET_PX = 26;
const RADAR_SIZE_PX = 116;
const RADAR_RANGE_FACTOR = 1.25;
const FLOOR_EASE = 0.1;
const FLOOR_BELOW_EYE_M = 0.6;
const POPUP_MS = 900;
const POPUP_HEIGHT_RATIO = 0.42;
const BUBBLE_GAP_PX = 6;
const BUBBLE_TOP_SAFE_PX = 190;
const BUBBLE_EDGE_PX = 76;
const FLY_MS = 620;
const FLY_MIN_PX = 36;
const FLY_MAX_PX = 72;
const LAND_BUMP_MS = 280;
const FLY_SPIN_FRAMES = 16;
const FLY_SPIN_MS = 480;
const PING_LOW_RATE = 0.85;
const PING_HIGH_RATE = 1.35;
const PING_HOLD_S = 1.2;
const PING_VIBRATE_MS = 12;
const GLOW_PULSE_MS = 420;
const HEAT_GLOW: Record<HeatLevel, { rgb: string; strength: number }> = {
  cold: { rgb: '47, 123, 255', strength: 0.6 },
  warm: { rgb: '242, 165, 22', strength: 0.7 },
  hot: { rgb: '255, 106, 26', strength: 0.8 },
  burning: { rgb: '232, 32, 42', strength: 0.85 },
};

function glowShadow(level: HeatLevel): string {
  const { rgb } = HEAT_GLOW[level];
  return `inset 0 0 64px 18px rgba(${rgb}, 0.62), inset 0 0 16px 3px rgba(${rgb}, 0.7)`;
}
const DEG = Math.PI / 180;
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

type OrientationReading = { alpha: number; beta: number; gamma: number };
type PlayPhase = 'waiting' | 'countdown' | 'playing' | 'riddle' | 'over';
type Popup = { key: number; x: number; y: number; text: string };
type Coach = 'search' | 'walk' | 'tap';

function screenAngle(): number {
  const legacy = (window as Window & { orientation?: number }).orientation;
  return window.screen?.orientation?.angle ?? legacy ?? 0;
}

interface SavedHunt {
  game: ArGameState | null;
  player: FloorPoint;
  view: Quat;
  yawFix: Quat | null;
  manualYaw: number;
  manualPitch: number;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function bump(element: HTMLElement | null, scale: number, durationMs: number) {
  element?.animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: durationMs, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
}

function flyCoin(stage: HTMLElement, from: ScreenSpot, target: HTMLElement, spinSrc: string, onLand: () => void) {
  const size = Math.min(FLY_MAX_PX, Math.max(FLY_MIN_PX, from.radius * 2));
  const box = stage.getBoundingClientRect();
  const goal = target.getBoundingClientRect();
  const dx = goal.left - box.left + goal.width / 2 - from.x;
  const dy = goal.top - box.top + goal.height / 2 - from.y;
  const across = document.createElement('div');
  const up = document.createElement('div');
  const coin = document.createElement('div');
  Object.assign(across.style, { position: 'absolute', left: `${from.x - size / 2}px`, top: `${from.y - size / 2}px`, width: `${size}px`, height: `${size}px`, pointerEvents: 'none' });
  Object.assign(up.style, { width: '100%', height: '100%' });
  Object.assign(coin.style, { width: '100%', height: '100%', backgroundImage: `url(${spinSrc})`, backgroundSize: `${FLY_SPIN_FRAMES * 100}% 100%`, backgroundRepeat: 'no-repeat' });
  up.append(coin);
  across.append(up);
  stage.append(across);
  const timing = { duration: FLY_MS, fill: 'forwards' as const };
  across.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { ...timing, easing: 'cubic-bezier(0.55, 0, 0.75, 0.45)' });
  up.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${dy}px)` }], { ...timing, easing: 'cubic-bezier(0.2, 0.65, 0.35, 1)' });
  coin.animate([{ backgroundPosition: '0% 0%' }, { backgroundPosition: '100% 0%' }], { duration: FLY_SPIN_MS, iterations: Infinity, easing: `steps(${FLY_SPIN_FRAMES}, jump-none)` });
  const shrink = coin.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.2)', offset: 0.2 },
      { transform: `scale(${goal.width / size})` },
    ],
    { ...timing, easing: 'ease-in' },
  );
  shrink.onfinish = () => {
    across.remove();
    onLand();
  };
}

function pulseGlow(glow: HTMLElement | null, level: HeatLevel) {
  const base = HEAT_GLOW[level].strength;
  glow?.animate([{ opacity: base }, { opacity: Math.min(1, base + 0.15) }, { opacity: base }], { duration: GLOW_PULSE_MS, easing: 'ease-out' });
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const pulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
`;

const popIn = keyframes`
  0% { transform: scale(0.4); opacity: 0; }
  35% { transform: scale(1.15); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
`;

const nudge = keyframes`
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(4px); }
`;

const floatUp = keyframes`
  0% { transform: translate(-50%, -50%) scale(0.6); opacity: 0; }
  20% { transform: translate(-50%, -90%) scale(1.15); opacity: 1; }
  100% { transform: translate(-50%, -220%) scale(1); opacity: 0; }
`;

const Stage = styled('div', { shouldForwardProp: (prop) => prop !== 'immersive' })<{ immersive: boolean }>(({ immersive }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: 1300,
  background: immersive ? 'transparent' : '#1d0838',
  overflow: 'hidden',
  touchAction: 'none',
  overscrollBehavior: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
}));

const CameraVideo = styled('video')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
});

const SceneCanvas = styled('canvas')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
});

const TopBar = styled('div')({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  padding: 'calc(env(safe-area-inset-top, 0px) + 14px) 14px 0',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
});

const Spacer = styled('div')({
  flex: 1,
});

const Pill = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  height: 44,
  padding: '0 16px',
  borderRadius: 999,
  background: 'rgba(29, 8, 56, 0.72)',
  border: '2px solid rgba(255, 255, 255, 0.85)',
  color: '#fff',
  fontSize: 21,
  fontWeight: 900,
  direction: 'ltr',
  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
});

const TimerPill = styled(Pill, { shouldForwardProp: (prop) => prop !== 'low' && prop !== 'paused' })<{ low: boolean; paused: boolean }>(({ low, paused }) => ({
  minWidth: 92,
  justifyContent: 'center',
  background: paused ? '#6a3df0' : low ? '#d62839' : 'rgba(29, 8, 56, 0.72)',
  animation: low && !paused ? `${pulse} 0.8s ease-in-out infinite` : 'none',
}));

const ClockFace = styled('span')({
  position: 'relative',
  width: 18,
  height: 18,
  borderRadius: '50%',
  border: '2.5px solid currentColor',
  boxSizing: 'border-box',
  '&::before': {
    content: '""',
    position: 'absolute',
    left: 5.5,
    top: 1.5,
    width: 2.5,
    height: 6,
    borderRadius: 2,
    background: 'currentColor',
  },
});

const CoinIcon = styled('span')({
  width: 26,
  height: 26,
  backgroundPosition: 'center',
  backgroundSize: 'contain',
  backgroundRepeat: 'no-repeat',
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
});

const CountdownWrap = styled('div')({
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
});

const CountdownBubble = styled('div')({
  minWidth: 132,
  height: 132,
  padding: '0 26px',
  borderRadius: 999,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxSizing: 'border-box',
  background: 'linear-gradient(135deg, #8f63ff 0%, #d63384 100%)',
  border: '5px solid #fff',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
  color: '#fff',
  fontSize: 64,
  fontWeight: 900,
  animation: `${popIn} 0.45s ease-out`,
});

const EdgeArrow = styled('div')({
  position: 'absolute',
  left: 0,
  top: 0,
  width: 22,
  height: 22,
  marginLeft: -11,
  marginTop: -11,
  display: 'none',
  pointerEvents: 'none',
  filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.55))',
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    background: 'rgba(255, 255, 255, 0.92)',
    clipPath: 'polygon(30% 6%, 82% 50%, 30% 94%, 18% 80%, 54% 50%, 18% 20%)',
    animation: `${nudge} 1.1s ease-in-out infinite`,
  },
});

const bubbleBob = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
`;

const TapBubble = styled('div')({
  position: 'absolute',
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  display: 'none',
  justifyContent: 'center',
  alignItems: 'flex-end',
  '&[data-side="below"]': {
    alignItems: 'flex-start',
  },
});

const TapBubbleBody = styled('div')({
  position: 'relative',
  flex: 'none',
  marginBottom: 10,
  padding: '9px 20px',
  borderRadius: 20,
  background: '#ffffff',
  color: '#1d0838',
  fontSize: 20,
  fontWeight: 900,
  whiteSpace: 'nowrap',
  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.28)',
  cursor: 'pointer',
  animation: `${bubbleBob} 1.4s ease-in-out infinite`,
  '&::after': {
    content: '""',
    position: 'absolute',
    left: '50%',
    bottom: -7,
    width: 16,
    height: 16,
    marginLeft: -8,
    background: '#ffffff',
    borderRadius: 3,
    transform: 'rotate(45deg)',
  },
  '[data-side="below"] > &': {
    marginBottom: 0,
    marginTop: 10,
    '&::after': {
      bottom: 'auto',
      top: -7,
    },
  },
  '@media (prefers-reduced-motion: reduce)': {
    animation: 'none',
  },
});

const BottomDock = styled('div')({
  position: 'absolute',
  left: '50%',
  bottom: 'calc(env(safe-area-inset-bottom, 0px) + 22px)',
  transform: 'translateX(-50%)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  pointerEvents: 'none',
  '@media (max-height: 480px)': {
    left: 'auto',
    right: 14,
    bottom: 12,
    transform: 'none',
  },
});

const NearestTag = styled('div')({
  padding: '6px 14px',
  borderRadius: 999,
  background: 'rgba(29, 8, 56, 0.72)',
  border: '2px solid rgba(255, 255, 255, 0.85)',
  color: '#fff',
  fontSize: 15,
  fontWeight: 800,
  whiteSpace: 'nowrap',
  visibility: 'hidden',
});

const RadarCanvas = styled('canvas')({
  width: RADAR_SIZE_PX,
  height: RADAR_SIZE_PX,
  borderRadius: '50%',
  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.3)',
});

const HeatGlow = styled('div')({
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  transition: 'box-shadow 0.5s ease, opacity 0.5s ease',
});

const PointsPopup = styled('div')({
  position: 'absolute',
  fontSize: 52,
  fontWeight: 900,
  color: '#ffd54f',
  WebkitTextStroke: '2px #1d0838',
  paintOrder: 'stroke fill',
  direction: 'ltr',
  pointerEvents: 'none',
  animation: `${floatUp} ${POPUP_MS}ms ease-out forwards`,
});

function drawRadar(canvas: HTMLCanvasElement, game: ArGameState | null, player: FloorPoint, camera: ArCamera, range: number) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.round(RADAR_SIZE_PX * ratio);
  if (canvas.width !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const half = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(29, 8, 56, 0.66)';
  ctx.beginPath();
  ctx.arc(half, half, half - 1.5 * ratio, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2.5 * ratio;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.2 * ratio;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  const cone = ctx.createRadialGradient(half, half, 0, half, half, half);
  cone.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
  cone.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(half, half);
  ctx.arc(half, half, half - 3 * ratio, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(half, half - 7 * ratio);
  ctx.lineTo(half + 5.5 * ratio, half + 5 * ratio);
  ctx.lineTo(half - 5.5 * ratio, half + 5 * ratio);
  ctx.closePath();
  ctx.fill();
  const reach = half - 9 * ratio;
  for (const coin of game?.coins ?? []) {
    if (coin.collectedAt !== null) continue;
    const dot = radarDot(coin, player, camera, range);
    ctx.globalAlpha = dot.inRange ? 1 : 0.55;
    ctx.fillStyle = coin.riddle ? '#a27dff' : '#ffcf33';
    ctx.strokeStyle = coin.riddle ? '#2e1170' : '#7a4a00';
    ctx.lineWidth = 1.5 * ratio;
    ctx.beginPath();
    ctx.arc(half + dot.x * reach, half + dot.y * reach, (dot.inRange ? 5 : 3.5) * ratio, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function coinSceneOrNull(canvas: HTMLCanvasElement, settings: ArStationSettings): CoinScene | null {
  try {
    return createCoinScene(canvas, arTarget(settings));
  } catch {
    return null;
  }
}

interface ArPlayfieldProps {
  settings: ArStationSettings;
  seed: number;
  session: XRSession | null;
  motionAnswered: boolean;
  overlayRoot: HTMLElement;
  sound: Sound | null;
  ping: Sound | null;
  resume: HuntProgress | null;
  onProgress: (progress: HuntProgress) => void;
  onOver: (result: ArRunResult) => void;
  onFinish: (result: ArRunResult) => void;
  onExit: () => void;
  onSessionLost: () => void;
  onTrackingFailed: () => void;
}

export default function ArPlayfield({ settings, seed, session, motionAnswered, overlayRoot, sound, ping, resume, onProgress, onOver, onFinish, onExit, onSessionLost, onTrackingFailed }: ArPlayfieldProps) {
  const t = useTranslations(texts);
  const immersive = session !== null;
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const radarRef = useRef<HTMLCanvasElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const nearestRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLDivElement>(null);
  const coinIconRef = useRef<HTMLSpanElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const readingRef = useRef<OrientationReading | null>(null);
  const countsStepsRef = useRef(false);
  const savedHuntRef = useRef<SavedHunt | null>(null);
  const revivesRef = useRef(0);
  const keysRef = useRef<Set<string>>(new Set());
  const stepsRef = useRef<FloorPoint>({ x: 0, z: 0 });
  const walkBudgetRef = useRef<WalkBudget>(createWalkBudget());
  const phaseRef = useRef<PlayPhase>('waiting');
  const callbacksRef = useRef({ onProgress, onOver, onFinish, onExit, onSessionLost, onTrackingFailed, sound, ping, t });
  const [secondsLeft, setSecondsLeft] = useState(() => Math.ceil(settings.timeLimitSeconds - resumedAtSeconds(resume, settings.timeLimitSeconds)));
  const [collected, setCollected] = useState(resume?.collected ?? 0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [tracking, setTracking] = useState(false);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [walkHelp, setWalkHelp] = useState<WalkHelp>('none');
  const [sceneRound, setSceneRound] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [riddleOpen, setRiddleOpen] = useState(false);
  const [riddlePick, setRiddlePick] = useState<number | null>(null);
  const progressRef = useRef<HuntProgress>(resume ?? NOTHING_YET);
  const saveNowRef = useRef<() => void>(() => undefined);
  const riddle = useMemo(() => arRiddle(settings), [settings]);
  const riddleOrder = useMemo(() => (riddle ? shuffledOrder(riddle.answers.length, seededRandom(seed ^ RIDDLE_ORDER_SALT)) : []), [riddle, seed]);
  const [inFlight, setInFlight] = useState(0);
  const [heat, setHeat] = useState<HeatLevel | null>(null);
  const camera = useBackCamera(videoRef, !immersive);
  const permissionsAnswered = camera !== 'opening' && motionAnswered;

  useEffect(() => {
    callbacksRef.current = { onProgress, onOver, onFinish, onExit, onSessionLost, onTrackingFailed, sound, ping, t };
  }, [onProgress, onOver, onFinish, onExit, onSessionLost, onTrackingFailed, sound, ping, t]);

  useEffect(() => {
    if (immersive) return;
    const id = window.setTimeout(() => setTracking(true), permissionsAnswered ? 0 : PERMISSION_PATIENCE_MS);
    return () => window.clearTimeout(id);
  }, [immersive, permissionsAnswered]);

  useEffect(() => {
    if (camera === 'failed') setToast(callbacksRef.current.t.noCamera);
  }, [camera]);

  useEffect(() => {
    if (immersive) return;
    const walker = createWalkDetector();
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;
      readingRef.current = { alpha: event.alpha ?? 0, beta: event.beta, gamma: event.gamma };
    };
    const onMotion = (event: DeviceMotionEvent) => {
      const sample = motionSampleOf(event);
      if (sample) countsStepsRef.current = true;
      const stepped = sample && walker.push(sample, event.timeStamp);
      if (!stepped || phaseRef.current !== 'playing') return;
      walkBudgetRef.current.add(stepped, STRIDE_M);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!WALK_KEYS[event.key]) return;
      event.preventDefault();
      keysRef.current.add(event.key);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.key);
    };
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [immersive]);

  useEffect(() => {
    if (!tracking || phaseRef.current !== 'waiting') return;
    phaseRef.current = 'countdown';
    setCountdown(3);
  }, [tracking]);

  useEffect(() => {
    if (!immersive || tracking || phaseRef.current !== 'waiting') return;
    const id = window.setTimeout(() => callbacksRef.current.onTrackingFailed(), FIRST_TRACKING_PATIENCE_MS);
    return () => window.clearTimeout(id);
  }, [immersive, tracking]);

  useEffect(() => {
    if (countdown === null) return;
    const id = window.setTimeout(() => {
      if (countdown > 0) {
        setCountdown(countdown - 1);
        if (countdown === 1) phaseRef.current = 'playing';
      } else {
        setCountdown(null);
      }
    }, COUNTDOWN_STEP_MS);
    return () => window.clearTimeout(id);
  }, [countdown]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const coins = coinSceneOrNull(canvas, settings);
    if (!coins) {
      if (immersive) callbacksRef.current.onTrackingFailed();
      else callbacksRef.current.onExit();
      return;
    }
    const saved = savedHuntRef.current;
    savedHuntRef.current = null;
    const spinSrc = AR_COLLECTIBLE_ART[settings.collectible].spin;
    new Image().src = spinSrc;
    const { renderer, camera: threeCamera } = coins;
    const random = seededRandom(seed);
    const reach = immersive ? REACH_TRACKED_M : REACH_STEPS_M;
    const pointsPerTarget = settings.mode === 'suitcase' ? settings.findPoints : settings.pointsPerCoin;
    const hotCold = arHints(settings) === 'hotCold';
    const hasRiddle = arRiddle(settings) !== null;
    const calm = prefersReducedMotion();
    let game: ArGameState | null = saved?.game ?? null;
    let view: Quat = saved?.view ?? quatFromYawPitch(0, FALLBACK_PITCH_DEG);
    let yawFix: Quat | null = saved?.yawFix ?? null;
    let manualYaw = saved?.manualYaw ?? 0;
    let manualPitch = saved?.manualPitch ?? FALLBACK_PITCH_DEG;
    let degreesPerPixel = 0;
    let walkingToId: number | null = null;
    let player: FloorPoint = saved?.player ?? { x: 0, z: 0 };
    let floorY = immersive ? Number.NaN : 0;
    let eyeAtStart = Number.NaN;
    let lastTime: number | null = null;
    let shownSeconds = settings.timeLimitSeconds;
    let shownCollected = 0;
    let shownNearest = '';
    let shownCoach: Coach | null = null;
    let finishTimer = 0;
    let finishing = false;
    let hitSource: XRHitTestSource | null = null;
    let popupKey = 0;
    let bubbleTargetId: number | null = null;
    let shownHeat: HeatLevel | null = null;
    let nextPingAt = 0;
    let holdPings = false;
    let disposed = false;
    let lastCamera: ArCamera | null = null;
    let trackedAt = Number.NEGATIVE_INFINITY;
    let shownTracking = !immersive;
    let lostSeconds = 0;
    let shownWalkHelp: WalkHelp = 'none';
    let drag: { id: number; fromX: number; fromY: number; x: number; y: number; moved: boolean } | null = null;
    let sizedFor = '';
    let brokenFrames = 0;
    let reviveTimer = 0;
    const openedAt = performance.now();
    let sessionEnded = false;
    let framedAt = openedAt;
    const resumed = progressRef.current.collected > 0 ? progressRef.current : null;
    const saveProgress = (current: ArGameState) => {
      progressRef.current = { ...progressRef.current, collected: collectedCount(current), elapsedSeconds: current.elapsedSeconds };
      callbacksRef.current.onProgress(progressRef.current);
    };
    const saveNow = () => {
      if (game && !finishing) saveProgress(game);
    };
    saveNowRef.current = saveNow;
    const freshHunt = (heading: FloorPoint): ArGameState => {
      const spread = settings.mode === 'suitcase'
        ? createSuitcaseHunt(player, settings.areaRadiusMeters, random)
        : createArGame(settings.coinCount, player, heading, settings.areaRadiusMeters, random);
      const hunt = hasRiddle ? withRiddleCoin(spread, random) : spread;
      return resumed ? resumeHunt(hunt, resumed, settings.timeLimitSeconds) : hunt;
    };

    if (session) {
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local');
      renderer.xr.setSession(session).catch(() => {
        if (!disposed) callbacksRef.current.onTrackingFailed();
      });
      session
        .requestReferenceSpace('viewer')
        .then((viewer) => session.requestHitTestSource?.({ space: viewer }))
        .then((source) => {
          hitSource = source ?? null;
        })
        .catch(() => undefined);
    }
    const onSessionEnd = () => {
      sessionEnded = true;
      if (finishing) return;
      saveNow();
      const neverStarted = phaseRef.current === 'waiting' && performance.now() - openedAt < EARLY_SESSION_END_MS;
      if (neverStarted) callbacksRef.current.onTrackingFailed();
      else callbacksRef.current.onSessionLost();
    };
    session?.addEventListener('end', onSessionEnd);

    const reviveScene = () => {
      if (document.visibilityState !== 'visible') {
        reviveTimer = window.setTimeout(reviveScene, SCENE_REVIVE_MS);
        return;
      }
      savedHuntRef.current = { game, player, view, yawFix, manualYaw, manualPitch };
      setInFlight(0);
      setSceneRound((round) => round + 1);
    };
    const onPictureLost = () => {
      if (finishing) return;
      saveNow();
      if (immersive) {
        callbacksRef.current.onTrackingFailed();
        return;
      }
      revivesRef.current += 1;
      if (revivesRef.current > MAX_SCENE_REVIVES) callbacksRef.current.onExit();
      else reviveTimer = window.setTimeout(reviveScene, SCENE_REVIVE_MS);
    };
    canvas.addEventListener('webglcontextlost', onPictureLost);

    const tapAt = (event: PointerEvent) => {
      if (phaseRef.current !== 'playing' || !game) return;
      const box = stage.getBoundingClientRect();
      const onBubble = event.target instanceof Node && Boolean(bubbleRef.current?.contains(event.target));
      const id = onBubble ? bubbleTargetId : coins.pick(event.clientX - box.left, event.clientY - box.top, stage.clientWidth, stage.clientHeight);
      if (id === null) return;
      const spot = coins.screenOf(id, stage.clientWidth, stage.clientHeight);
      const result = tryCollect(game, id, player, reach);
      if (result.collected) {
        game = result.state;
        const riddleCoin = game.coins.some((coin) => coin.id === id && coin.riddle);
        holdPings = true;
        callbacksRef.current.sound?.play();
        navigator.vibrate?.(30);
        shownCollected = collectedCount(game);
        setCollected(shownCollected);
        saveProgress(game);
        if (pointsPerTarget > 0) {
          const key = ++popupKey;
          const at = spot ?? { x: stage.clientWidth / 2, y: stage.clientHeight * POPUP_HEIGHT_RATIO, radius: 0 };
          setPopups((list) => [...list, { key, x: at.x, y: at.y - at.radius, text: `+${pointsPerTarget}` }]);
          window.setTimeout(() => setPopups((list) => list.filter((popup) => popup.key !== key)), POPUP_MS);
        }
        const icon = coinIconRef.current;
        if (riddleCoin) {
          phaseRef.current = 'riddle';
          bump(counterRef.current, 1.22, LAND_BUMP_MS);
          setRiddlePick(null);
          setRiddleOpen(true);
        } else if (settings.mode === 'coins' && spot && icon && !calm) {
          setInFlight((count) => count + 1);
          flyCoin(stage, spot, icon, spinSrc, () => {
            if (disposed) return;
            setInFlight((count) => Math.max(0, count - 1));
            bump(counterRef.current, 1.22, LAND_BUMP_MS);
          });
        } else {
          bump(counterRef.current, 1.22, LAND_BUMP_MS);
        }
        return;
      }
      if (shownWalkHelp !== 'none') {
        walkingToId = id;
        return;
      }
      setToast(callbacksRef.current.t.tooFar(Math.max(0.1, result.meters - reach).toFixed(1)));
    };

    const onFingerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('button')) return;
      if (shownWalkHelp !== 'dragAndTap') {
        tapAt(event);
        return;
      }
      drag = { id: event.pointerId, fromX: event.clientX, fromY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
    };
    const onFingerMove = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      drag.moved ||= Math.hypot(event.clientX - drag.fromX, event.clientY - drag.fromY) > DRAG_START_PX;
      if (drag.moved) {
        manualYaw += (event.clientX - drag.x) * degreesPerPixel;
        manualPitch = Math.min(DRAG_HIGHEST_PITCH_DEG, Math.max(DRAG_LOWEST_PITCH_DEG, manualPitch + (event.clientY - drag.y) * degreesPerPixel));
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
    };
    const onFingerUp = (event: PointerEvent) => {
      const tapped = drag?.id === event.pointerId && !drag.moved;
      if (drag?.id === event.pointerId) drag = null;
      if (tapped) tapAt(event);
    };
    const onFingerLost = () => {
      drag = null;
    };
    stage.addEventListener('pointerdown', onFingerDown);
    stage.addEventListener('pointermove', onFingerMove);
    stage.addEventListener('pointerup', onFingerUp);
    stage.addEventListener('pointercancel', onFingerLost);

    const walkToTapped = (dt: number) => {
      const goal = walkingToId === null ? null : game?.coins.find((coin) => coin.id === walkingToId);
      if (!goal || goal.collectedAt !== null) {
        walkingToId = null;
        return;
      }
      const next = stepToward(stepsRef.current, goal, reach * TAP_WALK_STOP_SHARE, TAP_WALK_MPS * dt);
      if (next === stepsRef.current) walkingToId = null;
      stepsRef.current = next;
    };

    const sensorCamera = (dt: number, width: number, height: number): ArCamera => {
      let turn = 0;
      let walk = 0;
      keysRef.current.forEach((key) => {
        turn += WALK_KEYS[key].turn;
        walk += WALK_KEYS[key].walk;
      });
      manualYaw += turn * KEY_TURN_DEG_PER_S * dt;
      const reading = readingRef.current;
      let target = quatFromYawPitch(manualYaw, manualPitch);
      if (reading) {
        const raw = quatFromDeviceOrientation(reading.alpha, reading.beta, reading.gamma, screenAngle());
        if (!yawFix) yawFix = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, (manualYaw - yawOf(cameraFromQuat(raw))) * DEG);
        target = multiplyQuat(yawFix, raw);
      }
      view = easeQuat(view, target, ORIENTATION_EASE);
      const heading = floorForward(cameraFromQuat(view));
      if (walk !== 0 && phaseRef.current === 'playing') {
        stepsRef.current = { x: stepsRef.current.x + heading.x * walk * KEY_WALK_MPS * dt, z: stepsRef.current.z + heading.z * walk * KEY_WALK_MPS * dt };
      }
      const stride = walkBudgetRef.current.take(dt);
      if (stride > 0 && phaseRef.current === 'playing') {
        stepsRef.current = { x: stepsRef.current.x + heading.x * stride, z: stepsRef.current.z + heading.z * stride };
      }
      if (phaseRef.current === 'playing') walkToTapped(dt);
      const ease = Math.min(1, POSITION_EASE_RATE * dt);
      player = { x: player.x + (stepsRef.current.x - player.x) * ease, z: player.z + (stepsRef.current.z - player.z) * ease };
      const camera = cameraFromQuat(view, { x: player.x, y: EYE_HEIGHT_M, z: player.z });
      const video = videoRef.current;
      const focal = focalForViewport(width, height, video?.videoWidth, video?.videoHeight);
      degreesPerPixel = (2 * Math.atan(width / 2 / focal)) / DEG / Math.max(1, width);
      threeCamera.fov = (2 * Math.atan(height / 2 / focal)) / DEG;
      threeCamera.aspect = width / height;
      threeCamera.position.set(camera.position.x, camera.position.y, camera.position.z);
      threeCamera.quaternion.set(view.x, view.y, view.z, view.w);
      threeCamera.updateProjectionMatrix();
      return camera;
    };

    const immersiveCamera = (frame: XRFrame): ArCamera | null => {
      const space = renderer.xr.getReferenceSpace();
      const pose = space ? frame.getViewerPose(space) : undefined;
      if (!space || !pose) return null;
      const { position, orientation } = pose.transform;
      if (Number.isNaN(eyeAtStart)) {
        eyeAtStart = position.y;
        floorY = position.y - EYE_HEIGHT_M;
      }
      const hit = hitSource ? frame.getHitTestResults(hitSource)[0]?.getPose(space) : undefined;
      if (hit && hit.transform.position.y < eyeAtStart - FLOOR_BELOW_EYE_M) floorY += (hit.transform.position.y - floorY) * FLOOR_EASE;
      player = { x: position.x, z: position.z };
      return cameraFromQuat({ x: orientation.x, y: orientation.y, z: orientation.z, w: orientation.w }, { x: position.x, y: position.y, z: position.z });
    };

    const finish = (total: number) => {
      finishing = true;
      const result: ArRunResult = { collected: total, riddleSolved: progressRef.current.riddle === 'right' };
      callbacksRef.current.onOver(result);
      finishTimer = window.setTimeout(() => {
        const done = () => callbacksRef.current.onFinish(result);
        if (session) settleWithin(session.end(), SESSION_END_PATIENCE_MS).then(done);
        else done();
      }, FINISH_DELAY_MS);
    };

    const frame = (timeMs: number, xrFrame?: XRFrame) => {
      if (immersive && !xrFrame) return;
      framedAt = performance.now();
      const time = timeMs / 1000;
      const passed = lastTime === null ? 0 : time - lastTime;
      const dt = Math.min(MAX_STEP_S, passed);
      lastTime = time;
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!immersive && sizedFor !== `${width}x${height}`) {
        sizedFor = `${width}x${height}`;
        renderer.setSize(width, height, false);
      }
      const freshCamera = xrFrame ? immersiveCamera(xrFrame) : sensorCamera(dt, width, height);
      if (freshCamera) {
        lastCamera = freshCamera;
        trackedAt = time;
      }
      const camera = lastCamera;
      if (!camera) {
        coins.render();
        return;
      }
      const seesRoom = !immersive || time - trackedAt < TRACKING_GRACE_S;
      if (seesRoom !== shownTracking) {
        shownTracking = seesRoom;
        setTracking(seesRoom);
      }
      const radarRange = settings.areaRadiusMeters * RADAR_RANGE_FACTOR;
      if (!game && phaseRef.current === 'waiting') {
        if (radarRef.current) drawRadar(radarRef.current, null, player, camera, radarRange);
        coins.render();
        return;
      }
      if (!game) game = freshHunt(floorForward(camera));

      if (phaseRef.current === 'playing') {
        const clock = huntClockStep(passed, seesRoom, lostSeconds);
        lostSeconds = clock.lostSeconds;
        game = stepArGame(game, clock.seconds);
        if (isArGameOver(game, settings.timeLimitSeconds)) {
          phaseRef.current = 'over';
          setOver(true);
          finish(collectedCount(game));
        }
      }

      const seconds = Math.ceil(settings.timeLimitSeconds - game.elapsedSeconds);
      if (seconds !== shownSeconds) {
        shownSeconds = seconds;
        setSecondsLeft(seconds);
        if (phaseRef.current === 'playing' && seconds % SAVE_EVERY_S === 0) saveProgress(game);
      }
      const total = collectedCount(game);
      if (total !== shownCollected) {
        shownCollected = total;
        setCollected(total);
      }

      const playing = phaseRef.current === 'playing';
      const nextWalkHelp = immersive || !playing ? shownWalkHelp : walkHelpFor(readingRef.current !== null, countsStepsRef.current);
      if (nextWalkHelp !== shownWalkHelp) {
        shownWalkHelp = nextWalkHelp;
        setWalkHelp(nextWalkHelp);
      }
      const current = game;
      const reachable = new Set(playing ? current.coins.filter((coin) => inReach(coin, player, reach)).map((coin) => coin.id) : []);
      coins.update(current, time, dt, floorY, reachable);

      const nearest = phaseRef.current === 'over' || phaseRef.current === 'riddle' ? null : nearestCoin(game, player);
      if (hotCold) {
        const warmth = playing && nearest ? heatOf(nearest.meters, reach, settings.areaRadiusMeters) : null;
        const level = warmth?.level ?? null;
        if (level !== shownHeat) {
          shownHeat = level;
          setHeat(level);
        }
        if (holdPings) {
          holdPings = false;
          nextPingAt = time + PING_HOLD_S;
        }
        if (warmth && time >= nextPingAt) {
          nextPingAt = time + pingIntervalSeconds(warmth.closeness);
          callbacksRef.current.ping?.play(PING_LOW_RATE + (PING_HIGH_RATE - PING_LOW_RATE) * warmth.closeness);
          navigator.vibrate?.(PING_VIBRATE_MS);
          if (!calm) pulseGlow(glowRef.current, warmth.level);
        }
      }
      const bubble = bubbleRef.current;
      const onScreen = (point: { x: number; y: number } | null) => Boolean(point && point.x > 0 && point.x < width && point.y > 0 && point.y < height);
      let spot: ReturnType<typeof coins.screenOf> = null;
      let readyId: number | null = null;
      let readyGap = Number.POSITIVE_INFINITY;
      for (const coin of current.coins) {
        if (!reachable.has(coin.id)) continue;
        const gap = Math.hypot(coin.x - player.x, coin.z - player.z);
        const candidate = coins.screenOf(coin.id, width, height);
        if (onScreen(candidate) && gap < readyGap) {
          readyGap = gap;
          readyId = coin.id;
          spot = candidate;
        }
      }
      bubbleTargetId = readyId;
      if (bubble) {
        bubble.style.display = spot ? 'flex' : 'none';
        if (spot) {
          const above = spot.y - spot.radius - BUBBLE_GAP_PX;
          const below = above < BUBBLE_TOP_SAFE_PX;
          const x = Math.min(width - BUBBLE_EDGE_PX, Math.max(BUBBLE_EDGE_PX, spot.x));
          const y = below ? spot.y + spot.radius + BUBBLE_GAP_PX : above;
          bubble.dataset.side = below ? 'below' : 'above';
          bubble.style.transform = `translate(${x}px, ${y}px)`;
        }
      }
      const inView = onScreen(nearest ? coins.screenOf(nearest.coin.id, width, height) : null);
      const nextCoach: Coach | null = !playing ? null : spot ? 'tap' : inView ? 'walk' : 'search';
      if (nextCoach !== shownCoach) {
        shownCoach = nextCoach;
        setCoach(nextCoach);
      }
      const arrow = arrowRef.current;
      if (arrow) {
        const viewport = { width, height, focal: coins.focalPixels(height) };
        const marker = nearest ? edgeMarker({ x: nearest.coin.x, y: floorY + COIN_HEIGHT_M, z: nearest.coin.z }, camera, viewport, ARROW_INSET_PX) : null;
        arrow.style.display = marker && !marker.onScreen ? 'block' : 'none';
        if (marker && !marker.onScreen) arrow.style.transform = `translate(${marker.x}px, ${marker.y}px) rotate(${marker.angle}rad)`;
      }
      const label = nearest ? (settings.mode === 'suitcase' ? callbacksRef.current.t.suitcaseDistance : callbacksRef.current.t.nearest)(nearest.meters.toFixed(1)) : '';
      if (nearestRef.current && label !== shownNearest) {
        shownNearest = label;
        nearestRef.current.textContent = label;
        nearestRef.current.style.visibility = label ? 'visible' : 'hidden';
      }
      if (radarRef.current) drawRadar(radarRef.current, game, player, camera, radarRange);
      coins.render();
    };

    const giveUpOnBrokenScene = () => {
      if (finishing) return;
      saveNow();
      if (immersive) callbacksRef.current.onTrackingFailed();
      else callbacksRef.current.onExit();
    };
    const guardedFrame = (timeMs: number, xrFrame?: XRFrame) => {
      try {
        frame(timeMs, xrFrame);
        brokenFrames = 0;
      } catch (error) {
        brokenFrames += 1;
        if (brokenFrames !== MAX_BROKEN_FRAMES) return;
        console.error('The hunt stopped drawing:', error);
        giveUpOnBrokenScene();
      }
    };

    renderer.setAnimationLoop(guardedFrame);
    const frozenCheck = window.setInterval(() => {
      if (!session || finishing || phaseRef.current === 'waiting' || session.visibilityState === 'hidden') return;
      if (performance.now() - framedAt <= FROZEN_SESSION_MS) return;
      saveNow();
      callbacksRef.current.onTrackingFailed();
    }, FROZEN_CHECK_MS);
    return () => {
      disposed = true;
      window.clearInterval(frozenCheck);
      window.clearTimeout(finishTimer);
      window.clearTimeout(reviveTimer);
      session?.removeEventListener('end', onSessionEnd);
      canvas.removeEventListener('webglcontextlost', onPictureLost);
      stage.removeEventListener('pointerdown', onFingerDown);
      stage.removeEventListener('pointermove', onFingerMove);
      stage.removeEventListener('pointerup', onFingerUp);
      stage.removeEventListener('pointercancel', onFingerLost);
      coins.dispose();
      if (session && !sessionEnded) session.addEventListener('end', coins.freeMemory, { once: true });
      else coins.freeMemory();
    };
  }, [settings, seed, session, immersive, sceneRound]);

  const leave = () => {
    saveNowRef.current();
    onExit();
  };

  const pickRiddleAnswer = (answer: number) => {
    if (!riddle || riddlePick !== null) return;
    const right = answer === riddle.correct;
    progressRef.current = { ...progressRef.current, riddle: right ? 'right' : 'wrong' };
    onProgress(progressRef.current);
    setRiddlePick(answer);
    if (right) sound?.play(RIDDLE_RIGHT_RATE);
    navigator.vibrate?.(right ? RIDDLE_RIGHT_BUZZ : RIDDLE_WRONG_BUZZ);
  };

  const continueAfterRiddle = () => {
    setRiddleOpen(false);
    phaseRef.current = 'playing';
  };

  const target = arTarget(settings);
  const suitcase = target === 'suitcase';
  const hints = arHints(settings);
  const coaches = {
    coin: { hotCold: t.coachHotColdCoins, search: t.coachSearchCoins, walk: t.coachWalkCoins, tap: t.coachTapCoins },
    key: { hotCold: t.coachHotColdKeys, search: t.coachSearchKeys, walk: t.coachWalkKeys, tap: t.coachTapKeys },
    suitcase: { hotCold: t.coachHotColdSuitcase, search: t.coachSearchSuitcase, walk: t.coachWalkSuitcase, tap: t.coachTapSuitcase },
  }[target];
  const coachText = coach === null ? '' : {
    search: walkHelp === 'dragAndTap' ? t.coachDrag : hints === 'hotCold' ? coaches.hotCold : coaches.search,
    walk: walkHelp === 'none' ? coaches.walk : t.coachTapToWalk,
    tap: coaches.tap,
  }[coach];
  const notice = tracking ? toast ?? coachText : immersive ? t.scanRoom : t.openingCamera;

  return createPortal(
    <Stage ref={stageRef} immersive={immersive}>
      {!immersive && <CameraVideo ref={videoRef} playsInline muted autoPlay />}
      <SceneCanvas key={sceneRound} ref={canvasRef} />
      {!over && hints === 'hotCold' && (
        <HeatGlow ref={glowRef} style={{ boxShadow: heat ? glowShadow(heat) : 'none', opacity: heat ? HEAT_GLOW[heat].strength : 0 }} />
      )}
      {settings.showMap && <EdgeArrow ref={arrowRef} />}
      <TapBubble ref={bubbleRef}>
        <TapBubbleBody>{t.tapLabel}</TapBubbleBody>
      </TapBubble>
      {popups.map((popup) => (
        <PointsPopup key={popup.key} style={{ left: popup.x, top: popup.y }}>{popup.text}</PointsPopup>
      ))}
      {riddleOpen && riddle && (
        <ArRiddleCard
          riddle={riddle}
          order={riddleOrder}
          picked={riddlePick}
          onPick={pickRiddleAnswer}
          onContinue={continueAfterRiddle}
          badgeSrc={AR_COLLECTIBLE_ART[settings.collectible].riddle}
          kicker={target === 'key' ? t.keysRiddleKicker : t.riddleKicker}
        />
      )}
      <TopBar>
        {!over && <ExitButton type="button" aria-label={t.exit} onClick={leave}>✕</ExitButton>}
        <Spacer />
        {!suitcase && (
          <Pill ref={counterRef} aria-live="polite">
            <CoinIcon ref={coinIconRef} style={{ backgroundImage: `url(${AR_COLLECTIBLE_ART[settings.collectible].face})` }} />
            {collected - inFlight}/{settings.coinCount}
          </Pill>
        )}
        <TimerPill low={secondsLeft <= LOW_TIME_SECONDS && !over} paused={riddleOpen}>
          {riddleOpen ? <PauseBars /> : <ClockFace />}
          {formatClock(secondsLeft)}
        </TimerPill>
      </TopBar>
      {notice && !over && !riddleOpen && <Notice>{notice}</Notice>}
      {countdown !== null && (
        <CountdownWrap>
          <CountdownBubble key={countdown}>{countdown > 0 ? countdown : t.go}</CountdownBubble>
        </CountdownWrap>
      )}
      {!over && hints === 'map' && (
        <BottomDock style={{ opacity: riddleOpen ? 0 : 1 }}>
          <NearestTag ref={nearestRef} />
          <RadarCanvas ref={radarRef} aria-label={target === 'key' ? t.keysRadar : t.radar} />
        </BottomDock>
      )}
    </Stage>,
    overlayRoot,
  );
}
