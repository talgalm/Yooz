import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandColumns, bandEdges, labelAnchor, scalePosition, type ScoreBand } from './scoreBands';

const tenBands = (workers: number[]): ScoreBand[] => workers.map((count, index) => ({ from: index * 10, to: index === 9 ? 100 : index * 10 + 9, workers: count }));

test('each band is as tall as its share of the fullest band, and a band of one still shows', () => {
  const { columns, tested } = bandColumns(tenBands([0, 0, 0, 0, 1, 50, 25, 0, 0, 4]));
  assert.equal(tested, 80);
  assert.equal(columns[5].share, 1);
  assert.equal(columns[6].share, 0.5);
  assert.equal(columns[4].share, 0.04);
  assert.equal(columns[0].share, 0);
  assert.deepEqual([columns[9].from, columns[9].to], [90, 100]);
});

test('no tested worker means nothing to draw', () => {
  const { columns, tested } = bandColumns(tenBands(Array(10).fill(0)));
  assert.equal(tested, 0);
  assert.ok(columns.every((column) => column.share === 0));
  assert.deepEqual(bandColumns([]), { columns: [], tested: 0 });
});

test('the axis marks every band edge from 0 to 100', () => {
  assert.deepEqual(bandEdges(tenBands(Array(10).fill(0))), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.deepEqual(bandEdges([]), []);
});

test('the pass mark stays on the scale', () => {
  assert.equal(scalePosition(60), 60);
  assert.equal(scalePosition(120), 100);
  assert.equal(scalePosition(-5), 0);
});

test('a pass mark near either end keeps its label inside the chart', () => {
  assert.equal(labelAnchor(60), 'center');
  assert.equal(labelAnchor(90), 'center');
  assert.equal(labelAnchor(95), 'flex-end');
  assert.equal(labelAnchor(100), 'flex-end');
  assert.equal(labelAnchor(5), 'flex-start');
});
