import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeEvidenceBoard, servedEvidenceBoard } from './evidenceBoard';

const raw = {
  enabled: true,
  suspects: [
    { id: 's1', name: '  First suspect ', role: 'Neighbour', gender: 'female', image: 'https://media/s1.jpg' },
    { id: 's2', name: 'Second suspect', gender: 'other' },
  ],
  pages: [{ id: 'p1', title: 'What happened?' }],
  evidence: [
    { id: 'e1', title: 'A letter', text: 'From the detective', itemIndex: 2, suspects: ['s1', 's2', 'gone'] },
    { id: 'e2', title: 'A photo', itemIndex: 0, page: 'p1', suspects: ['s1'] },
  ],
};

test('a board keeps its suspects, pages and evidence, trimmed', () => {
  assert.deepEqual(sanitizeEvidenceBoard(raw, 3), {
    enabled: true,
    suspects: [
      { id: 's1', name: 'First suspect', role: 'Neighbour', image: 'https://media/s1.jpg', gender: 'female' },
      { id: 's2', name: 'Second suspect', gender: 'male' },
    ],
    pages: [{ id: 'p1', title: 'What happened?' }],
    evidence: [
      { id: 'e1', title: 'A letter', text: 'From the detective', itemIndex: 2, suspects: ['s1', 's2'] },
      { id: 'e2', title: 'A photo', itemIndex: 0, page: 'p1' },
    ],
  });
});

test('a board that is switched off keeps its content but is not served', () => {
  const off = sanitizeEvidenceBoard({ ...raw, enabled: false }, 3);
  assert.equal(off?.evidence.length, 2);
  assert.equal(servedEvidenceBoard(off, [0, 1, 2]), undefined);
});

test('an empty or broken board is not saved', () => {
  assert.equal(sanitizeEvidenceBoard(undefined, 3), undefined);
  assert.equal(sanitizeEvidenceBoard({ enabled: true, suspects: 'x', pages: [], evidence: [] }, 3), undefined);
  assert.equal(sanitizeEvidenceBoard({ enabled: true, suspects: [{ id: '$bad id' }] }, 3), undefined);
});

test('a second entry with the same id is dropped', () => {
  const board = sanitizeEvidenceBoard({ ...raw, pages: [{ id: 'p1', title: 'One' }, { id: 'p1', title: 'Two' }] }, 3);
  assert.deepEqual(board?.pages, [{ id: 'p1', title: 'One' }]);
});

test('a station that does not exist leaves the evidence without one', () => {
  assert.equal(sanitizeEvidenceBoard(raw, 2)?.evidence[0].itemIndex, undefined);
});

test('evidence follows its station to the position this group plays it in', () => {
  const served = servedEvidenceBoard(sanitizeEvidenceBoard(raw, 3), [2, 0]);
  assert.deepEqual(served?.evidence.map((e) => [e.id, e.itemIndex]), [['e1', 0], ['e2', 1]]);
});

test('evidence that cannot be discovered or has no place on the board is not served', () => {
  const board = sanitizeEvidenceBoard({
    ...raw,
    evidence: [...raw.evidence, { id: 'e3', title: 'Nowhere', itemIndex: 1 }, { id: 'e4', title: '', itemIndex: 1, page: 'p1' }, { id: 'e5', title: 'No station', page: 'p1' }],
  }, 3);
  assert.deepEqual(servedEvidenceBoard(board, [0, 1])?.evidence.map((e) => e.id), ['e2']);
});
