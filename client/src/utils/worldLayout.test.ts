import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CABINETS,
  CABINET_ARRIVE_M,
  CABINET_CENTER_X,
  CABINET_STAND,
  CELL,
  COUNTER,
  DRAWER_COUNT,
  FALLEN_CABINET,
  FALLEN_CABINET_SPOT,
  OBSTACLES,
  START,
  WALK_DISTANCE_M,
  distanceBetween,
  isWalkable,
  lineIsClear,
  movementScale,
  randomDrawer,
  stepToward,
  yawToward,
} from './worldLayout';
import { STRIDE_M } from './arSteps';
import { emptyWorldSettings, worldScore, worldSettingsFrom, worldSettingsToSave, WORLD_FIND_POINTS, WORLD_LABEL_MAX_CHARS } from './worldStation';

test('the start spot and the cabinet stand are both walkable', () => {
  assert.ok(isWalkable(START));
  assert.ok(isWalkable(CABINET_STAND));
});

test('the walk from the door to the cabinet is one clear straight line, straight ahead', () => {
  assert.ok(lineIsClear(START, CABINET_STAND));
  assert.ok(Math.abs(yawToward(START, CABINET_STAND) - START.yaw) < 1e-9);
});

test('furniture and the cell are not walkable', () => {
  assert.equal(isWalkable({ x: 3.3, z: -3.2 }), false);
  assert.equal(isWalkable({ x: (CELL.minX + CELL.maxX) / 2, z: -8 }), false);
  assert.equal(isWalkable({ x: 9, z: -20 }), false);
  assert.ok(COUNTER.minX > CABINET_STAND.x);
});

test('the file can hide in every one of the six drawers, evenly', () => {
  assert.equal(DRAWER_COUNT, 6);
  const picked = Array.from({ length: 600 }, (_, i) => randomDrawer(() => i / 600));
  for (let drawer = 0; drawer < DRAWER_COUNT; drawer += 1) assert.equal(picked.filter((d) => d === drawer).length, 100);
  assert.equal(randomDrawer(() => 1), DRAWER_COUNT - 1);
});

test('the two standing cabinets face the stand and the fallen one is out of the way', () => {
  assert.ok(Math.abs((CABINETS.minX + CABINETS.maxX) / 2 - CABINET_CENTER_X) < 1e-9);
  assert.equal(isWalkable(FALLEN_CABINET_SPOT), false);
  assert.ok(FALLEN_CABINET.maxX < CABINETS.minX);
});

test('walking into furniture slides along it and never enters it', () => {
  let spot = { x: 2.5, z: -2.2 };
  const goal = { x: 3.4, z: -4 };
  for (let i = 0; i < 200; i += 1) {
    spot = stepToward(spot, goal, 0.05);
    assert.ok(isWalkable(spot), JSON.stringify(spot));
  }
  assert.ok(OBSTACLES.every((rect) => !(spot.x > rect.minX && spot.x < rect.maxX && spot.z > rect.minZ && spot.z < rect.maxZ)));
});

test('real steps are scaled so the configured walk reaches the cabinet', () => {
  assert.ok(Math.abs(movementScale(WALK_DISTANCE_M) - 1) < 1e-9);
  assert.ok(Math.abs(movementScale(5) * 5 - WALK_DISTANCE_M) < 1e-9);
  assert.ok(movementScale(0) > 0);
});

test('walking straight ahead from the door arrives within the configured number of meters', () => {
  for (const meters of [3, 6, 12]) {
    const scale = movementScale(meters);
    let spot = { x: START.x, z: START.z };
    let steps = 0;
    while (distanceBetween(spot, CABINET_STAND) >= CABINET_ARRIVE_M && steps < 100) {
      spot = stepToward(spot, { x: spot.x, z: spot.z - STRIDE_M * scale }, STRIDE_M * scale);
      steps += 1;
    }
    assert.ok(steps * STRIDE_M <= meters + STRIDE_M, `${meters}m took ${steps} steps`);
  }
});

test('settings fall back to defaults and trim on save', () => {
  assert.deepEqual(worldSettingsFrom(null), emptyWorldSettings());
  const loaded = worldSettingsFrom({ findPoints: '5000', documentLabel: 'x'.repeat(60), finishText: '  bye  ' });
  assert.equal(loaded.findPoints, WORLD_FIND_POINTS.max);
  assert.equal(loaded.documentLabel.length, WORLD_LABEL_MAX_CHARS);
  assert.equal(worldSettingsToSave(loaded).finishText, 'bye');
  assert.equal(worldSettingsFrom({}).sign, '');
  assert.equal(worldSettingsToSave({ ...loaded, sign: '  Library  ' }).sign, 'Library');
  assert.equal(worldSettingsFrom({ sign: 'x'.repeat(60) }).sign.length, WORLD_LABEL_MAX_CHARS);
  assert.equal(worldSettingsFrom({ findPoints: 0 }).findPoints, 0);
  assert.equal(worldSettingsFrom({ walkMeters: 1 }).walkMeters, 3);
  assert.equal(worldSettingsFrom({}).walkMeters, 6);
  assert.equal(worldSettingsFrom({}).skipAfterSeconds, 90);
  assert.equal(worldSettingsFrom({ skipAfterSeconds: 2 }).skipAfterSeconds, 10);
  assert.equal(worldSettingsFrom({ skipAfterSeconds: 45 }).skipAfterSeconds, 45);
});

test('finding the document scores the configured points', () => {
  assert.deepEqual(worldScore(true, { findPoints: 80 }), { score: 80, maxPossibleScore: 80 });
  assert.deepEqual(worldScore(false, { findPoints: 80 }), { score: 0, maxPossibleScore: 80 });
});
