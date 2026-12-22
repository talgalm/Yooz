import test from 'node:test';
import assert from 'node:assert/strict';
import { isLightFix } from './proofread';

test('a proofreading fix is taken only when it fixes spelling and keeps the meaning', () => {
  assert.ok(isLightFix('מבחןון שעות נהיגה', 'מבחן שעות נהיגה'));
  assert.ok(isLightFix('יש לשטוף 15 דקות ברציפוּת', 'יש לשטוף 15 דקות ברציפות'));
  assert.ok(!isLightFix('מותר לנהוג 12 שעות ביממה', 'אסור לנהוג 12 שעות ביממה'));
  assert.ok(!isLightFix('יש לשטוף 15 דקות', 'יש לשטוף 10 דקות'));
  assert.ok(!isLightFix('יש לנעול את הגלגלים לפני העלייה לפיגום', 'לפני שעולים על פיגום בודקים שהוא יציב ונעול'));
  assert.ok(!isLightFix('כן', 'לא'));
  assert.ok(!isLightFix('משהו', ''));
});
