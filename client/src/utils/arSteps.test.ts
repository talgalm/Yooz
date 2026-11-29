import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRIDE_M, createWalkBudget, createWalkDetector, type Vec3, type WalkStep } from './arSteps';

const SAMPLE_MS = 1000 / 60;
const UPRIGHT: Vec3 = { x: 0, y: 9.81, z: 0 };
const TILTED: Vec3 = { x: 0, y: 9.81 * Math.cos(1), z: 9.81 * Math.sin(1) };

function tremor(seconds: number, size: number): number {
  return size * (Math.sin(seconds * 2 * Math.PI * 7.3) + Math.sin(seconds * 2 * Math.PI * 11.9 + 1) + Math.sin(seconds * 2 * Math.PI * 4.1 + 2)) / 3;
}

function run(along: Vec3, motion: (seconds: number) => Vec3, seconds: number, withUser = true, turn: (seconds: number) => number = () => 8): WalkStep[] {
  const detector = createWalkDetector();
  const found: WalkStep[] = [];
  for (let ms = 0; ms <= seconds * 1000; ms += SAMPLE_MS) {
    const user = motion(ms / 1000);
    const withGravity = { x: along.x + user.x, y: along.y + user.y, z: along.z + user.z };
    const step = detector.push({ withGravity, user: withUser ? user : null, turnDegPerS: turn(ms / 1000) }, ms);
    if (step) found.push(step);
  }
  return found;
}

const count = (steps: WalkStep[]) => steps.reduce((sum, step) => sum + step.steps, 0);

function bounce(along: Vec3, size: number, perSecond: number, noise = 0.05): (seconds: number) => Vec3 {
  const unit = Math.hypot(along.x, along.y, along.z);
  return (seconds) => {
    const lift = size * Math.sin(seconds * 2 * Math.PI * perSecond) + tremor(seconds, noise);
    return { x: tremor(seconds + 3, noise), y: (along.y / unit) * lift, z: (along.z / unit) * lift };
  };
}

test('a normal walk with the phone held up counts close to every step', () => {
  const steps = count(run(UPRIGHT, bounce(UPRIGHT, 1.2, 1.8), 6));
  assert.ok(steps >= 10 && steps <= 12, `counted ${steps}`);
});

test('a slow, careful indoor walk still counts', () => {
  const steps = count(run(UPRIGHT, bounce(UPRIGHT, 0.5, 1.3), 8));
  assert.ok(steps >= 9 && steps <= 11, `counted ${steps}`);
});

test('a phone tilted down at the floor counts the same walk', () => {
  const steps = count(run(TILTED, bounce(TILTED, 0.6, 1.6), 6));
  assert.ok(steps >= 8 && steps <= 10, `counted ${steps}`);
});

test('without the separate user acceleration the walk still counts', () => {
  const steps = count(run(UPRIGHT, bounce(UPRIGHT, 0.8, 1.6), 6, false));
  assert.ok(steps >= 8 && steps <= 10, `counted ${steps}`);
});

test('a hand held still counts nothing', () => {
  assert.equal(count(run(UPRIGHT, (s) => ({ x: tremor(s + 5, 0.1), y: tremor(s, 0.12), z: tremor(s + 9, 0.1) }), 8)), 0);
});

test('shaking sideways is not walking', () => {
  assert.equal(count(run(UPRIGHT, (s) => ({ x: 3 * Math.sin(s * 2 * Math.PI * 2), y: 0, z: 0 }), 6)), 0);
});

test('lifting the phone once to look at something is not a step', () => {
  const lift = (s: number): Vec3 => ({ x: 0, y: s > 2 && s < 2.6 ? 2 * Math.sin((s - 2) * 2 * Math.PI / 0.6) : 0, z: 0 });
  assert.equal(count(run(UPRIGHT, lift, 5)), 0);
});

test('standing still and turning the phone to look around moves nothing', () => {
  const sway = bounce(UPRIGHT, 0.9, 1.3);
  const lookAround = (s: number) => 50 + 70 * Math.abs(Math.sin(s * Math.PI * 0.6));
  assert.equal(count(run(UPRIGHT, sway, 8, true, lookAround)), 0);
});

test('tilting the phone down and back up slowly is not walking', () => {
  assert.equal(count(run(UPRIGHT, bounce(UPRIGHT, 1, 0.45), 8)), 0);
});

test('the normal sway of a phone held while walking does not stop the count', () => {
  const sway = (s: number) => 22 + 14 * Math.sin(s * 2 * Math.PI * 1.6);
  const steps = count(run(UPRIGHT, bounce(UPRIGHT, 1, 1.6), 6, true, sway));
  assert.ok(steps >= 8 && steps <= 10, `counted ${steps}`);
});

test('after looking around, walking counts again', () => {
  const lookThenWalk = (s: number) => (s < 3 ? 120 : 10);
  const steps = run(UPRIGHT, bounce(UPRIGHT, 1, 1.6), 7, true, lookThenWalk);
  const walked = count(steps);
  assert.ok(walked >= 5 && walked <= 7, `counted ${walked}`);
});

test('walking starts on the second step and credits both, then reports the pace', () => {
  const steps = run(UPRIGHT, bounce(UPRIGHT, 1, 2), 4);
  assert.equal(steps[0].steps, 2);
  assert.ok(steps.slice(1).every((step) => step.steps === 1));
  assert.ok(steps.every((step) => Math.abs(step.interval - 0.5) < 0.06), JSON.stringify(steps.map((step) => step.interval)));
});

function spend(budget: ReturnType<typeof createWalkBudget>, seconds: number): number {
  let moved = 0;
  for (let t = 0; t < seconds; t += 1 / 60) moved += budget.take(1 / 60);
  return moved;
}

test('a step is spent smoothly over the walker\'s own pace, not all at once', () => {
  const budget = createWalkBudget();
  budget.add({ steps: 1, interval: 0.6 }, STRIDE_M);
  const firstFrame = budget.take(1 / 60);
  assert.ok(firstFrame < STRIDE_M / 20, `moved ${firstFrame} in one frame`);
  const rest = spend(budget, 0.6);
  assert.ok(Math.abs(firstFrame + rest - STRIDE_M) < 1e-9);
  assert.equal(budget.take(1 / 60), 0);
});

test('the two steps that start a walk catch up faster and the total distance is kept', () => {
  const budget = createWalkBudget();
  budget.add({ steps: 2, interval: 0.5 }, STRIDE_M);
  assert.ok(Math.abs(spend(budget, 0.9) - 2 * STRIDE_M) < 1e-9);
});

test('clearing the budget stops the walk on the spot', () => {
  const budget = createWalkBudget();
  budget.add({ steps: 2, interval: 0.5 }, STRIDE_M);
  budget.take(0.1);
  budget.clear();
  assert.equal(budget.take(0.1), 0);
});
