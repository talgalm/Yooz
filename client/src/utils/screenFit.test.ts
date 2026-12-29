import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_SCREEN, SMALLEST_SCALE, fitToDesign, viewportContent } from './screenFit';

function laidOut(width: number, height: number) {
  const fit = fitToDesign({ width, height });
  assert.ok(fit);
  return { width: fit.width, height: height / fit.scale, scale: fit.scale };
}

test('a phone at least as big as the design is left alone', () => {
  assert.equal(fitToDesign(DESIGN_SCREEN), null);
  assert.equal(fitToDesign({ width: 430, height: 740 }), null);
});

test('a smaller phone lays the page out on at least the design screen', () => {
  for (const [width, height] of [[322, 511], [360, 560], [375, 553], [360, 664], [385, 660]]) {
    const page = laidOut(width, height);
    assert.ok(page.width >= DESIGN_SCREEN.width - 1, `${width}x${height}`);
    assert.ok(page.height >= DESIGN_SCREEN.height - 3, `${width}x${height}`);
    assert.ok(page.scale < 1);
  }
});

test('the text never shrinks below the smallest scale', () => {
  const page = laidOut(320, 330);
  assert.ok(Math.abs(page.scale - SMALLEST_SCALE) < 0.005);
});

test('a phone on its side, a tablet and a computer are left alone', () => {
  assert.equal(fitToDesign({ width: 664, height: 340 }), null);
  assert.equal(fitToDesign({ width: 820, height: 1100 }), null);
  assert.equal(fitToDesign({ width: 1440, height: 800 }), null);
  assert.equal(fitToDesign({ width: 0, height: 0 }), null);
});

test('the browser gets one fixed scale, so focusing a field does not zoom', () => {
  assert.equal(
    viewportContent({ width: 418, scale: 322 / 418 }),
    'width=418, initial-scale=0.7703, minimum-scale=0.7703, maximum-scale=0.7703, user-scalable=no, viewport-fit=cover',
  );
});
