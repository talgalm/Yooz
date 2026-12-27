import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALL_STAGE, ballStageScale, roomSideWall } from './ballStage.js';

test('a phone keeps the full screen game', () => {
  assert.equal(ballStageScale(390, 844), null);
  assert.equal(ballStageScale(767, 1000), null);
});

test('on a computer the phone sized stage grows or shrinks to the height of the window', () => {
  for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440], [1280, 600]]) {
    const scale = ballStageScale(width, height)!;
    assert.equal(Math.round(BALL_STAGE.top + BALL_STAGE.floor * scale), height);
    assert.ok(BALL_STAGE.width * scale < width);
  }
});

test('a tall narrow window is limited by its width', () => {
  assert.ok(BALL_STAGE.width * ballStageScale(768, 2000)! <= 768);
});

test('the walls of the room stand at the sides of the stage, as they do on a phone', () => {
  assert.equal(roomSideWall(390, null), 5);
  const wall = roomSideWall(1950, 1);
  assert.equal(Math.round(wall), 41);
  assert.equal(Math.round((wall / 100) * 1950 - (1950 - BALL_STAGE.width) / 2), Math.round(BALL_STAGE.width * 0.05));
});
