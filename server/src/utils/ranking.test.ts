import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePointsThenTime, rankGroupTotals, rankGroupsByAverage, rankWith, withSharedRanks } from './ranking';

test('a small group with better players beats a big group with a higher sum', () => {
  const members = [
    ...[40, 40, 40, 40, 40].map((totalScore) => ({ group: 'Big', totalScore })),
    ...[80, 80].map((totalScore) => ({ group: 'Small', totalScore })),
  ];
  const ranked = rankGroupsByAverage(members);
  assert.deepEqual(ranked.map((g) => `${g.rank}:${g.name}:${g.averageScore}`), ['1:Small:80', '2:Big:40']);
  assert.deepEqual(ranked.map((g) => g.totalScore), [160, 200]);
});

test('members who joined but never started do not pull their group down', () => {
  const ranked = rankGroupsByAverage([
    { group: 'A', totalScore: 60 },
    { group: 'A' },
    { group: 'A', totalScore: undefined },
    { group: 'B', totalScore: 50 },
  ]);
  const a = ranked.find((g) => g.name === 'A')!;
  assert.equal(a.averageScore, 60);
  assert.equal(a.memberCount, 3);
  assert.equal(a.scoredCount, 1);
  assert.equal(ranked[0].name, 'A');
});

test('a member who started and scored zero counts in the average', () => {
  const [group] = rankGroupsByAverage([{ group: 'A', totalScore: 90 }, { group: 'A', totalScore: 0 }]);
  assert.equal(group.averageScore, 45);
});

test('averages keep one decimal and equal averages share a place', () => {
  const ranked = rankGroupTotals([
    { name: 'A', total: 100, scoredCount: 3, memberCount: 3 },
    { name: 'B', total: 200, scoredCount: 6, memberCount: 6 },
    { name: 'C', total: 90, scoredCount: 1, memberCount: 1 },
    { name: 'D', total: 10, scoredCount: 1, memberCount: 1 },
  ]);
  assert.deepEqual(ranked.map((g) => `${g.rank}:${g.name}:${g.averageScore}`), ['1:C:90', '2:A:33.3', '2:B:33.3', '4:D:10']);
});

test('preset groups with nobody in them still appear, last, with an average of zero', () => {
  const ranked = rankGroupsByAverage([{ group: 'Red', totalScore: 30 }], ['Blue', 'Red']);
  assert.deepEqual(ranked.map((g) => `${g.rank}:${g.name}:${g.memberCount}`), ['1:Red:1', '2:Blue:0']);
});

test('members without a group are left out', () => {
  assert.deepEqual(rankGroupsByAverage([{ group: '', totalScore: 99 }, { totalScore: 50 }]), []);
});

test('shared ranks skip the places a tie takes, like the Olympics', () => {
  const ranked = withSharedRanks([{ id: 'a', s: 5 }, { id: 'b', s: 9 }, { id: 'c', s: 9 }], (x) => x.s);
  assert.deepEqual(ranked.map((x) => `${x.rank}:${x.id}`), ['1:b', '1:c', '3:a']);
});

test('points and time: more points first, then the faster finisher, then those still playing', () => {
  const ranked = rankWith(
    [
      { id: 'slow', score: 80, durationMs: 600000 },
      { id: 'playing', score: 80 },
      { id: 'fast', score: 80, durationMs: 300000 },
      { id: 'top', score: 95, durationMs: 900000 },
    ],
    comparePointsThenTime,
  );
  assert.deepEqual(ranked.map((x) => `${x.rank}:${x.id}`), ['1:top', '2:fast', '3:slow', '4:playing']);
});

test('points and time: the same points and the same time share a place', () => {
  const ranked = rankWith([{ id: 'a', score: 50, durationMs: 1000 }, { id: 'b', score: 50, durationMs: 1000 }], comparePointsThenTime);
  assert.deepEqual(ranked.map((x) => x.rank), [1, 1]);
});
