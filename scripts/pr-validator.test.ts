import test from 'node:test';
import assert from 'node:assert/strict';
import { authRemovals, relevantMemory, score, smsText, type Signals } from './pr-validator';

const clean: Signals = {
  gate: 'success',
  docs: 'success',
  files: [{ path: 'client/src/pages/Foo.tsx', added: 20, removed: 5 }],
  review: { summary: 'ok', findings: [], costUsd: 0 },
  authRemoved: [],
};

test('a small green PR with a clean review is safe to approve', () => {
  assert.equal(score(clean).score, 100);
  assert.match(score(clean).verdict, /Safe/);
});

test('a red gate always needs fixes', () => {
  assert.match(score({ ...clean, gate: 'failure' }).verdict, /Needs fixes/);
});

test('one AI blocker needs fixes even when everything else is green', () => {
  const review = { summary: '', costUsd: 0, findings: [{ severity: 'blocker' as const, file: 'a.ts', issue: 'x', fix: 'y' }] };
  assert.match(score({ ...clean, review }).verdict, /Needs fixes/);
});

test('risky areas, missing tests and a missing AI review lower confidence into "look first"', () => {
  const result = score({ ...clean, review: null, files: [{ path: 'server/src/middleware/auth.ts', added: 30, removed: 2 }] });
  assert.equal(result.score, 70);
  assert.match(result.verdict, /Look/);
});

test('lockfiles and the guideline baseline do not count toward diff size', () => {
  assert.equal(score({ ...clean, files: [...clean.files, { path: 'package-lock.json', added: 5000, removed: 0 }] }).score, 100);
});

test('the SMS carries the verdict, score, findings and link', () => {
  const review = { summary: '', costUsd: 0, findings: [{ severity: 'minor' as const, file: 'a.ts', issue: 'x', fix: 'y' }] };
  const signals = { ...clean, review };
  const text = smsText(signals, score(signals), { number: '7', title: 'x'.repeat(80), author: 'dev', url: 'https://github.com/o/r/pull/7' });
  assert.match(text, /^Yooz PR #7 by dev: x{57}\.\.\.\n/);
  assert.match(text, /Safe to approve 98\/100 \(1 minor\)\./);
  assert.match(text, /pull\/7$/);
});

test('relevantMemory keeps the core sections and the ones naming a changed file', () => {
  const memory = '# T\n## 1. What\na\n## 9. Games\nTriviaGame here\n## 12. Collage\nnothing\n';
  const picked = relevantMemory(memory, ['client/src/pages/TriviaGame/index.tsx']);
  assert.match(picked, /## 1\. What/);
  assert.match(picked, /## 9\. Games/);
  assert.doesNotMatch(picked, /Collage/);
});

test('authRemovals reports auth checks the diff takes away, not ones it moves', () => {
  const removed = "--- a/r.ts\n+++ b/r.ts\n-router.use(authenticateAdmin, requireRole('admin'));\n-  if (!(await canUseBank(req, id))) return null;\n";
  assert.deepEqual(authRemovals(removed).sort(), ['authenticateAdmin', 'canUseBank', 'requireRole']);
  const moved = "-router.use(authenticateAdmin);\n+router.get('/x', authenticateAdmin, handler);\n";
  assert.deepEqual(authRemovals(moved), []);
});

test('removed auth, an edited validator or a partial review keep a perfect PR out of "safe"', () => {
  for (const signals of [
    { ...clean, authRemoved: ['canUseBank'] },
    { ...clean, files: [...clean.files, { path: 'scripts/pr-validator.ts', added: 1, removed: 1 }] },
    { ...clean, review: { ...clean.review!, partial: true } },
  ]) assert.match(score(signals).verdict, /Look/);
});
