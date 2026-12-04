export const STRIDE_M = 0.7;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MotionSample {
  withGravity: Vec3;
  user: Vec3 | null;
  turnDegPerS?: number | null;
}

export interface WalkStep {
  steps: number;
  interval: number;
}

export interface WalkDetector {
  push: (sample: MotionSample, timeMs: number) => WalkStep | null;
}

const FALLBACK_SAMPLE_S = 1 / 60;
const LONGEST_SAMPLE_GAP_S = 0.2;
const GRAVITY_FADE_S = 0.6;
const SMOOTH_FADE_S = 0.05;
const DRIFT_FADE_S = 1;
const ENVELOPE_FADE_S = 2;
const MIN_PEAK = 0.3;
const PEAK_SHARE = 0.45;
const REARM_SHARE = 0.4;
const MIN_STEP_S = 0.28;
const MAX_STEP_S = 1.6;
const MAX_FIRST_STEP_S = 1.2;
const BOUNCE_WINDOW_S = 0.7;
const TURNING_DEG_PER_S = 60;
const TURN_FADE_S = 0.12;
const TURN_SETTLE_S = 0.3;
const MIN_GRAVITY = 4;

function finiteVec(value: DeviceMotionEventAcceleration | null): Vec3 | null {
  if (!value || value.x === null || value.y === null || value.z === null) return null;
  if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.z)) return null;
  return { x: value.x, y: value.y, z: value.z };
}

function turnSpeedOf(rate: DeviceMotionEventRotationRate | null): number | null {
  if (!rate || rate.alpha === null || rate.beta === null || rate.gamma === null) return null;
  const speed = Math.hypot(rate.alpha, rate.beta, rate.gamma);
  return Number.isFinite(speed) ? speed : null;
}

export function motionSampleOf(event: DeviceMotionEvent): MotionSample | null {
  const withGravity = finiteVec(event.accelerationIncludingGravity);
  if (!withGravity) return null;
  return { withGravity, user: finiteVec(event.acceleration), turnDegPerS: turnSpeedOf(event.rotationRate) };
}

const length = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
const fade = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

export function createWalkDetector(): WalkDetector {
  let lastTime: number | null = null;
  let gravity: Vec3 | null = null;
  let smooth = 0;
  let drift = 0;
  let envelope = 0;
  let armed = false;
  let armedAt = 0;
  let turning = 0;
  let stillUntil = 0;
  let walking = false;
  let lastPeakAt = Number.NEGATIVE_INFINITY;

  const verticalOf = (sample: MotionSample, dt: number): number => {
    const { withGravity, user } = sample;
    if (!gravity) gravity = { ...withGravity };
    const share = fade(dt, GRAVITY_FADE_S);
    gravity = {
      x: gravity.x + (withGravity.x - gravity.x) * share,
      y: gravity.y + (withGravity.y - gravity.y) * share,
      z: gravity.z + (withGravity.z - gravity.z) * share,
    };
    let down = gravity;
    let moving = { x: withGravity.x - gravity.x, y: withGravity.y - gravity.y, z: withGravity.z - gravity.z };
    if (user) {
      const fused = { x: withGravity.x - user.x, y: withGravity.y - user.y, z: withGravity.z - user.z };
      if (length(fused) > MIN_GRAVITY) {
        down = fused;
        moving = user;
      }
    }
    const size = length(down);
    if (size < MIN_GRAVITY) return 0;
    return (moving.x * down.x + moving.y * down.y + moving.z * down.z) / size;
  };

  return {
    push(sample, timeMs) {
      const time = timeMs / 1000;
      const dt = lastTime === null ? FALLBACK_SAMPLE_S : Math.min(LONGEST_SAMPLE_GAP_S, Math.max(0.001, time - lastTime));
      lastTime = time;
      smooth += (verticalOf(sample, dt) - smooth) * fade(dt, SMOOTH_FADE_S);
      drift += (smooth - drift) * fade(dt, DRIFT_FADE_S);
      const bounce = smooth - drift;
      envelope = Math.max(Math.abs(bounce), envelope * Math.exp(-dt / ENVELOPE_FADE_S));
      if (typeof sample.turnDegPerS === 'number') turning += (sample.turnDegPerS - turning) * fade(dt, TURN_FADE_S);
      if (turning > TURNING_DEG_PER_S) stillUntil = time + TURN_SETTLE_S;
      const rise = Math.max(MIN_PEAK, PEAK_SHARE * envelope);
      if (bounce < -rise * REARM_SHARE) {
        armed = true;
        armedAt = time;
      }
      if (armed && time - armedAt > BOUNCE_WINDOW_S) armed = false;
      if (!armed || bounce < rise) return null;
      armed = false;
      if (time < stillUntil) {
        walking = false;
        lastPeakAt = Number.NEGATIVE_INFINITY;
        return null;
      }
      const since = time - lastPeakAt;
      if (since < MIN_STEP_S) return null;
      lastPeakAt = time;
      if (since > (walking ? MAX_STEP_S : MAX_FIRST_STEP_S)) {
        walking = false;
        return null;
      }
      const steps = walking ? 1 : 2;
      walking = true;
      return { steps, interval: since };
    },
  };
}

export interface WalkBudget {
  add: (step: WalkStep, strideM: number) => void;
  take: (dt: number) => number;
  clear: () => void;
}

const FASTEST_STEP_S = 0.35;
const SLOWEST_STEP_S = 1;
const BACKLOG_STEPS = 1.5;
const BACKLOG_PACE = 2;

export function createWalkBudget(): WalkBudget {
  let pending = 0;
  let speed = 0;
  let stride = STRIDE_M;
  return {
    add(step, strideM) {
      stride = strideM;
      pending += step.steps * strideM;
      speed = strideM / Math.min(SLOWEST_STEP_S, Math.max(FASTEST_STEP_S, step.interval));
    },
    take(dt) {
      if (pending <= 0) return 0;
      const pace = pending > BACKLOG_STEPS * stride ? BACKLOG_PACE : 1;
      const distance = Math.min(pending, speed * pace * dt);
      pending -= distance;
      return distance;
    },
    clear() {
      pending = 0;
    },
  };
}
