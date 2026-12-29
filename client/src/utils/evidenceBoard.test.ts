import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_BOARD_MEMORY, SUSPECTS_PAGE, addIds, discoveredEvidence, evidenceAbout, evidenceOnPage, finishedItems, restoreBoardMemory,
  type EvidenceBoardData,
} from './evidenceBoard';

const board: EvidenceBoardData = {
  suspects: [
    { id: 'boy', name: 'The boy', gender: 'male' },
    { id: 'owner', name: 'The owner', gender: 'female' },
  ],
  pages: [{ id: 'where', title: 'Where is the file?' }],
  evidence: [
    { id: 'letter', title: 'A letter', itemIndex: 4, suspects: ['boy', 'owner'] },
    { id: 'form', title: 'A form', itemIndex: 1, page: 'where' },
    { id: 'north', title: 'The north', itemIndex: 4, page: 'where' },
  ],
};
const ids = (list: { id: string }[]) => list.map((e) => e.id);

test('evidence is listed in the order its stations were finished', () => {
  assert.deepEqual(ids(discoveredEvidence(board, [])), []);
  assert.deepEqual(ids(discoveredEvidence(board, [0, 1, 2, 3])), ['form']);
  assert.deepEqual(ids(discoveredEvidence(board, [0, 1, 2, 3, 4])), ['form', 'letter', 'north']);
  assert.deepEqual(ids(discoveredEvidence(board, [4, 1])), ['letter', 'north', 'form']);
});

test('the station in progress counts only once the activity is over', () => {
  assert.deepEqual(finishedItems({ current: 0, over: false }), []);
  assert.deepEqual(finishedItems({ current: 3, over: false }), [0, 1, 2]);
  assert.deepEqual(finishedItems({ current: 3, over: true }), [0, 1, 2, 3]);
  assert.deepEqual(finishedItems({ current: 4, over: false, picked: [2, 4] }), [2, 4]);
  assert.deepEqual(finishedItems({ current: 4, over: true, picked: new Set([2, 4]) }), [2, 4]);
  assert.deepEqual(finishedItems({ current: 1, over: true, picked: [2, 4] }), [2, 4, 1]);
});

test('one evidence shows under each of its suspects and once on the suspects page', () => {
  assert.deepEqual(ids(evidenceAbout(board.evidence, 'boy')), ['letter']);
  assert.deepEqual(ids(evidenceAbout(board.evidence, 'owner')), ['letter']);
  assert.deepEqual(ids(evidenceOnPage(board.evidence, SUSPECTS_PAGE)), ['letter']);
  assert.deepEqual(ids(evidenceOnPage(board.evidence, 'where')), ['form', 'north']);
});

test('the board remembers across a refresh and survives a broken save', () => {
  assert.deepEqual(restoreBoardMemory({ noticed: ['a'], opened: ['a', 5], cleared: ['boy'] }), { noticed: ['a'], opened: ['a'], cleared: ['boy'] });
  assert.deepEqual(restoreBoardMemory(undefined), EMPTY_BOARD_MEMORY);
  assert.deepEqual(restoreBoardMemory('x'), EMPTY_BOARD_MEMORY);
});

test('adding ids keeps the same list when nothing is new', () => {
  const known = ['a', 'b'];
  assert.equal(addIds(known, ['b']), known);
  assert.deepEqual(addIds(known, ['b', 'c']), ['a', 'b', 'c']);
});
