import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_BOARD, boardDraftFrom, boardPayload, missingParts, moved, newEvidence, withoutPage, withoutSuspect, type BoardDraft } from './evidenceDraft';

const items = [{ uid: 'a' }, { uid: 'b' }, { uid: 'c' }];
const saved = {
  enabled: true,
  suspects: [{ id: 's1', name: 'The boy', gender: 'male' as const }, { id: 's2', name: 'The owner', gender: 'female' as const }],
  pages: [{ id: 'p1', title: 'Where?' }],
  evidence: [
    { id: 'e1', title: 'A letter', itemIndex: 2, suspects: ['s1', 's2'] },
    { id: 'e2', title: 'A form', itemIndex: 0, page: 'p1' },
  ],
};

test('evidence stays with its station when stations are reordered or removed', () => {
  const draft = boardDraftFrom(saved, items);
  const indexes = (list: { uid: string }[]) => boardPayload(draft, list)?.evidence.map((e) => e.itemIndex);
  assert.deepEqual(indexes(items), [2, 0]);
  assert.deepEqual(indexes([items[2], items[1], items[0]]), [0, 2]);
  assert.deepEqual(indexes([items[1], items[2]]), [1, undefined]);
});

test('turning the board off keeps what was written', () => {
  const off = { ...boardDraftFrom(saved, items), enabled: false };
  assert.equal(boardPayload(off, items)?.enabled, false);
  assert.equal(boardPayload(off, items)?.evidence.length, 2);
  assert.equal(boardPayload(EMPTY_BOARD, items), undefined);
  assert.equal(boardPayload({ ...EMPTY_BOARD, enabled: true, evidence: [newEvidence()] }, items), undefined);
});

test('what an evidence still needs is listed', () => {
  const draft: BoardDraft = boardDraftFrom(saved, items);
  assert.deepEqual(missingParts(draft.evidence[0], draft, items), []);
  assert.deepEqual(missingParts(newEvidence(), draft, items), ['title', 'station', 'place']);
  assert.deepEqual(missingParts(draft.evidence[0], draft, [items[0]]), ['station']);
});

test('removing a suspect or a page frees the evidence that pointed at it', () => {
  const draft = boardDraftFrom(saved, items);
  assert.deepEqual(withoutSuspect(draft, 's1').evidence[0].suspects, ['s2']);
  const noPage = withoutPage(draft, 'p1');
  assert.deepEqual(missingParts(noPage.evidence[1], noPage, items), ['place']);
});

test('moving stops at the ends of the list', () => {
  assert.deepEqual(moved([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(moved([1, 2, 3], 0, -1), [1, 2, 3]);
  assert.deepEqual(moved([1, 2, 3], 2, 1), [1, 2, 3]);
});
