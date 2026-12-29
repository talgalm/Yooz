import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitSideBySide } from './answerLayout';

test('short answers sit two in a row', () => {
  assert.ok(fitSideBySide(['5', '2', '3', '4']));
  assert.ok(fitSideBySide(['שמש', 'ספר', 'מגדלי יוקרה חדשים']));
});

test('a long answer or a long word keeps one answer in a row', () => {
  assert.ok(!fitSideBySide(['כן', 'לא', 'רק אחרי שמבקשים אישור מהמנהל']));
  assert.ok(!fitSideBySide(['כן', 'לא', 'אינטראקטיביות']));
});

test('two answers keep a row each', () => {
  assert.ok(!fitSideBySide(['נכון', 'לא נכון']));
});
