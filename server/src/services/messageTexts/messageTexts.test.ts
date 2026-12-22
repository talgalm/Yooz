import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_CODES, languageOf } from '../../utils/languages';
import { contactMessage, lessonMessage, outgoingMessage, personalLinkMessage, refreshMessage, retestInstructions, retestMessage, type OutgoingMessage } from '../learning/messages';
import { weeklyReminderMessage, weeklyMissedMessage } from '../weekly/deadlineMessages';
import { newWeeklyMessage, weeklyFailedMessage } from '../weekly/messages';
import { claimCodeMessage } from '../workerClaimMessage';
import { languageFromCell } from '../workerLanguage';
import { MESSAGE_TEXTS, textsFor } from '.';

const due = new Date('2026-12-24T16:00:00Z');

function everyMessage(language: string): OutgoingMessage[] {
  const lang = language as never;
  return [
    lessonMessage({ language: lang, name: 'N', testName: 'T', topics: ['a', 'b'], daysUntilRetest: 2, link: 'L' }),
    lessonMessage({ language: lang, name: 'N', testName: 'T', topics: ['a'], daysUntilRetest: 0, hoursUntilRetest: 1.5, link: 'L', round: 2 }),
    refreshMessage({ language: lang, name: 'N', testName: 'T', topics: ['a'], questionCount: 5, dueAt: due, link: 'L', reminder: false }),
    retestMessage({ language: lang, name: 'N', topics: ['a'], dueAt: due, link: 'L', reminder: true, lessonRead: false }),
    personalLinkMessage({ language: lang, name: 'N', link: 'L' }),
    contactMessage({ employeeName: 'E', employeeContact: 'c', testName: 'T', firstScore: 40, passMark: 60, lessonOpened: false, retestDone: false, dueAt: due, weakTopics: ['w'], reportLink: 'R', rounds: 2, language: lang }),
    newWeeklyMessage({ language: lang, workerName: 'W', organization: 'O', activityName: 'A', url: 'U' }),
    weeklyFailedMessage({ organization: 'O', unit: 'Un', when: due, reason: 'no_material', attempts: 2, url: 'U', language: lang }),
    weeklyReminderMessage({ language: lang, workerName: 'W', organization: 'O', activityName: 'A', dueAt: due, url: 'U' }),
    weeklyMissedMessage({ language: lang, organization: 'O', unit: null, activityName: 'A', dueAt: due, done: 3, total: 5, missed: [{ name: 'x', unit: null }, { name: 'y', unit: 'u' }], url: 'U' } as never),
    claimCodeMessage({ language: lang, code: '123456', organization: 'O', validMinutes: 10 }),
  ];
}

test('every site language has its own message texts, and nothing else does', () => {
  assert.deepEqual(Object.keys(MESSAGE_TEXTS).sort(), [...LANGUAGE_CODES].sort());
});

test('every message renders in every language, in that language direction', () => {
  for (const code of LANGUAGE_CODES) {
    for (const message of everyMessage(code)) {
      assert.ok(message.subject.trim(), `${code}: empty subject`);
      assert.equal(message.dir, languageOf(code).dir);
      for (const part of [message.subject, message.text, message.sms, message.html]) {
        assert.doesNotMatch(part, /undefined|NaN|\[object /, `${code}: ${part.slice(0, 80)}`);
      }
    }
    const instructions = retestInstructions({ language: code as never, questionCount: 5, topics: ['a'], secondsPerQuestion: 20, passMark: 60 });
    assert.ok(Object.values(instructions).every((value) => (Array.isArray(value) ? value.every(Boolean) : Boolean(value))), code);
  }
});

test('the date of a message is written in the language of the message', () => {
  for (const code of LANGUAGE_CODES) {
    assert.doesNotThrow(() => new Intl.DateTimeFormat(textsFor(code).dateLocale));
  }
  const [hebrew, english] = ['he', 'en'].map((code) => weeklyReminderMessage({ language: code as never, workerName: 'W', organization: 'O', activityName: 'A', dueAt: due, url: 'U' }).subject);
  assert.match(hebrew, /חמישי/);
  assert.match(english, /Thursday/);
});

test('an Excel language cell is read by the names each language lists, with no name claimed twice', () => {
  const seen = new Map<string, string>();
  for (const code of LANGUAGE_CODES) {
    assert.ok(MESSAGE_TEXTS[code].excelNames.includes(code), `${code} lists its own code`);
    for (const name of MESSAGE_TEXTS[code].excelNames) {
      assert.equal(seen.get(name), undefined, `"${name}" is listed by ${seen.get(name)} and ${code}`);
      seen.set(name, code);
      assert.equal(languageFromCell(` ${name.toUpperCase()} `), code);
    }
  }
});

test('an unknown language falls back to the default texts', () => {
  assert.equal(textsFor('xx'), MESSAGE_TEXTS.he);
  assert.equal(outgoingMessage('he', 's', ['l'], 'sms').text, 'l');
});
