import test from 'node:test';
import assert from 'node:assert/strict';
import { formatImagePosition, imageCropStyle, moveRegion, parseImagePosition, visibleRegion } from './imagePosition.js';

function assertRegion(
  actual: { left: number; top: number; width: number; height: number },
  expected: { left: number; top: number; width: number; height: number }
) {
  for (const key of ['left', 'top', 'width', 'height'] as const) {
    assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key}: ${actual[key]} != ${expected[key]}`);
  }
}

test('stored values parse, and anything unusable falls back to the centre', () => {
  assert.deepEqual(parseImagePosition('0% 100%'), { x: 0, y: 100, zoom: 1 });
  assert.deepEqual(parseImagePosition(' 50% 0% '), { x: 50, y: 0, zoom: 1 });
  assert.deepEqual(parseImagePosition('37% 12% 1.85'), { x: 37, y: 12, zoom: 1.85 });
  for (const bad of [undefined, null, '', 'top', '50%', '150% 0%', '-10% 20%', '50% 50% 9', '50% 50% 0.5', 42]) {
    assert.deepEqual(parseImagePosition(bad), { x: 50, y: 50, zoom: 1 }, String(bad));
  }
  assert.equal(formatImagePosition({ x: 100, y: 0, zoom: 1 }), '100% 0%');
  assert.equal(formatImagePosition({ x: 36.6, y: -4, zoom: 1.849 }), '37% 0% 1.85');
});

test('the centre needs no inline style; a pick moves the picture and a zoom grows it around the pick', () => {
  assert.equal(imageCropStyle(undefined), undefined);
  assert.equal(imageCropStyle('50% 50%'), undefined);
  assert.equal(imageCropStyle('garbage'), undefined);
  assert.deepEqual(imageCropStyle('50% 0%'), { objectPosition: '50% 0%' });
  assert.deepEqual(imageCropStyle('20% 0% 2'), { objectPosition: '20% 0%', transform: 'scale(2)', transformOrigin: '20% 0%' });
});

test('a zoom shows a smaller part, and dragging the frame lands where it was dropped', () => {
  const zoomed = '50% 50% 2';
  const region = visibleRegion(300, 600, 1, zoomed);
  assertRegion(region, { left: 0.25, top: 0.375, width: 0.5, height: 0.25 });
  assert.equal(moveRegion(zoomed, region, 0, 0), '0% 0% 2');
  assert.equal(moveRegion(zoomed, region, 9, 9), '100% 100% 2');
  assertRegion(visibleRegion(300, 600, 1, moveRegion(zoomed, region, 0.1, 0.3)), { left: 0.1, top: 0.3, width: 0.5, height: 0.25 });
});

test('a side that already shows whole keeps its place when dragged', () => {
  const region = visibleRegion(300, 600, 1, '50% 0%');
  assert.equal(moveRegion('50% 0%', region, 0.4, 0.5), '50% 100%');
});

test('a wide image in a square frame keeps its full height and loses its sides', () => {
  assertRegion(visibleRegion(600, 300, 1, '0% 50%'), { left: 0, top: 0, width: 0.5, height: 1 });
  assertRegion(visibleRegion(600, 300, 1, '50% 100%'), { left: 0.25, top: 0, width: 0.5, height: 1 });
  assertRegion(visibleRegion(600, 300, 1, '100% 0%'), { left: 0.5, top: 0, width: 0.5, height: 1 });
});

test('a tall image in a square frame keeps its full width and loses top and bottom', () => {
  assertRegion(visibleRegion(300, 900, 1, '50% 0%'), { left: 0, top: 0, width: 1, height: 1 / 3 });
  assertRegion(visibleRegion(300, 900, 1, '0% 50%'), { left: 0, top: 1 / 3, width: 1, height: 1 / 3 });
  assertRegion(visibleRegion(300, 900, 1, '100% 100%'), { left: 0, top: 2 / 3, width: 1, height: 1 / 3 });
});

test('an image that already matches the frame is shown whole, whatever the pick', () => {
  assertRegion(visibleRegion(400, 400, 1, '0% 0%'), { left: 0, top: 0, width: 1, height: 1 });
  assertRegion(visibleRegion(0, 400, 1, '0% 0%'), { left: 0, top: 0, width: 1, height: 1 });
});
