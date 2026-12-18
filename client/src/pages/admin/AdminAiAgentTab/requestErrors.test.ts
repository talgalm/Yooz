import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texts } from './requestErrors.i18n';
import { saveErrorText } from './requestErrors';

const t = texts.he;

test('a raw error code from saving is never shown as is', () => {
  for (const code of ['not_ready', 'busy', 'not_found', 'save_failed', 'Request failed', '']) {
    const message = saveErrorText(t, new Error(code));
    assert.notEqual(message, code);
    assert.ok(message.length > 10);
  }
  assert.equal(saveErrorText(t, new Error('not_ready')), t.saveNotReady);
  assert.equal(saveErrorText(t, new Error('busy')), t.saveBusy);
  assert.equal(saveErrorText(t, 'not an error'), t.saveFailed);
});

test('stations that block saving are named, with the activity only when there are several', () => {
  assert.equal(saveErrorText(t, new Error('invalid_stations: 1.3: empty | 1.5: count')), t.saveInvalid('תחנה 3, תחנה 5'));
  assert.equal(saveErrorText(t, new Error('invalid_stations: 1.2: empty | 2.1: count')), t.saveInvalid('פעילות 1 תחנה 2, פעילות 2 תחנה 1'));
});
