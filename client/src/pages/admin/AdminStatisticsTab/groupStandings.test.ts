import test from 'node:test';
import assert from 'node:assert/strict';
import { groupWinners, podiumSteps, rankGroups } from './groupStandings';

const groups = [
  { group: 'Blue', avgPoints: 340 },
  { group: 'Red', avgPoints: 520 },
  { group: 'Green', avgPoints: 340 },
  { group: 'Gold', avgPoints: 90 },
];

test('groups rank by their average per member, and a tie shares the place', () => {
  assert.deepEqual(rankGroups(groups).map((g) => `${g.rank}:${g.group}`), ['1:Red', '2:Blue', '2:Green', '4:Gold']);
});

test('the winner is the highest average, every group in a tie, and nobody before anyone scores', () => {
  assert.deepEqual(groupWinners(groups).map((g) => g.group), ['Red']);
  assert.deepEqual(groupWinners([{ group: 'A', avgPoints: 50 }, { group: 'B', avgPoints: 50 }]).map((g) => g.group), ['A', 'B']);
  assert.deepEqual(groupWinners([{ group: 'A', avgPoints: 0 }]), []);
  assert.deepEqual(groupWinners([]), []);
});

test('the podium takes the top three places, a tie shares a step, and groups without points stay off', () => {
  assert.deepEqual(podiumSteps(groups).map((step) => step.map((g) => g.group)), [['Red'], ['Blue', 'Green']]);
  const three = [{ group: 'A', avgPoints: 30 }, { group: 'B', avgPoints: 20 }, { group: 'C', avgPoints: 10 }, { group: 'D', avgPoints: 5 }, { group: 'E', avgPoints: 0 }];
  assert.deepEqual(podiumSteps(three).map((step) => step.map((g) => g.group)), [['A'], ['B'], ['C']]);
  assert.deepEqual(podiumSteps([{ group: 'A', avgPoints: 10 }, { group: 'B', avgPoints: 0 }]).map((step) => step.map((g) => g.group)), [['A']]);
});

test('like the Olympics, a tie for first leaves no second place and ranks past third get no step', () => {
  const tie = [{ group: 'A', avgPoints: 9 }, { group: 'B', avgPoints: 9 }, { group: 'C', avgPoints: 5 }, { group: 'D', avgPoints: 1 }];
  assert.deepEqual(podiumSteps(tie).map((step) => step.map((g) => `${g.rank}:${g.group}`)), [['1:A', '1:B'], ['3:C']]);
  const crowded = [{ group: 'A', avgPoints: 9 }, { group: 'B', avgPoints: 9 }, { group: 'C', avgPoints: 9 }, { group: 'D', avgPoints: 4 }];
  assert.deepEqual(podiumSteps(crowded).map((step) => step.length), [3]);
});

test('a big group does not win on size alone: the higher average wins even with a lower sum', () => {
  const sized = [
    { group: 'Big', avgPoints: 40, totalScore: 400 },
    { group: 'Small', avgPoints: 80, totalScore: 160 },
  ];
  assert.deepEqual(groupWinners(sized).map((g) => g.group), ['Small']);
  assert.deepEqual(rankGroups(sized).map((g) => `${g.rank}:${g.group}`), ['1:Small', '2:Big']);
});
