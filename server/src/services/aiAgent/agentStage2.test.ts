import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bankAllowed } from './access';
import { imageFromResponse, imageRequestBody } from './gemini';
import { illustrates, imagePrompt, seriesTitles, withImage, withoutPartMark } from './illustrations';
import { gapsPrompt, promptTopics, summarizeTopicResults } from './resultGaps';
import { freeSlotsFor } from '../weekly/weeklyRunner';
import { periodLabel } from '../learning/knowledgeExport';
import type { DraftActivity, DraftStation } from './types';

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 10));

function station(kind: DraftStation['kind'], content: Record<string, unknown>): DraftStation {
  return { kind, title: 'עבודה בגובה', description: '', content, evidenceIds: [], problems: [], attempts: 1 };
}

test('only explanation and trivia stations get an image', () => {
  assert.equal(illustrates({ kind: 'text' }), true);
  assert.equal(illustrates({ kind: 'trivia' }), true);
  assert.equal(illustrates({ kind: 'order' }), false);
});

test('the image prompt describes the station and forbids text and answers', () => {
  const prompt = imagePrompt(station('trivia', { questions: [{ text: 'מאיזה גובה עבודה נחשבת לעבודה בגובה?', answers: ['2 מטר'] }] }), 'בטיחות באתר');
  assert.match(prompt, /מאיזה גובה/);
  assert.match(prompt, /בטיחות באתר/);
  assert.match(prompt, /Do not write any text/);
  assert.match(prompt, /Do not show the answer/);
  assert.match(prompt, /Do not draw a phone/);
  assert.doesNotMatch(prompt, /on a phone/);
  assert.match(imagePrompt(station('text', { content: 'רתמה מחוברת לנקודת עיגון' }), 'x'), /רתמה מחוברת/);
});

test('an image lands on the text station or on the first trivia question', () => {
  assert.deepEqual(withImage('text', { content: 'a' }, 'https://cdn/x.png'), { content: 'a', imageUrl: 'https://cdn/x.png' });
  const trivia = withImage('trivia', { questions: [{ text: 'q1' }, { text: 'q2' }] }, 'https://cdn/x.png') as { questions: Record<string, unknown>[] };
  assert.equal(trivia.questions[0].media, 'https://cdn/x.png');
  assert.equal(trivia.questions[1].media, undefined);
  assert.deepEqual(withImage('order', { rounds: [] }, 'https://cdn/x.png'), { rounds: [] });
  assert.deepEqual(withImage('text', { content: 'a' }, undefined), { content: 'a' });
});

test('series parts are named in order, once', () => {
  const drafts: DraftActivity[] = [{ title: 'יסודות', intro: '', outro: '', stations: [] }, { title: 'מתקדם', intro: '', outro: '', stations: [] }];
  const named = seriesTitles(drafts, 'he');
  assert.deepEqual(named.map((d) => d.title), ['חלק 1 מתוך 2: יסודות', 'חלק 2 מתוך 2: מתקדם']);
  assert.deepEqual(seriesTitles(named, 'he').map((d) => d.title), named.map((d) => d.title));
  assert.equal(seriesTitles(drafts, 'en')[1].title, 'Part 2 of 2: מתקדם');
  assert.deepEqual(seriesTitles([drafts[0]], 'he'), [drafts[0]]);
  assert.equal(withoutPartMark('בטיחות באתר - חלק 1: ציוד מגן אישי'), 'בטיחות באתר - ציוד מגן אישי');
  assert.equal(withoutPartMark('Part 2 of 3: Height'), 'Height');
  assert.equal(withoutPartMark('OSHA Part 1926 fall protection'), 'OSHA Part 1926 fall protection');
  assert.equal(withoutPartMark('Counterpart 3 roles'), 'Counterpart 3 roles');
  assert.equal(seriesTitles([{ ...drafts[0], title: 'בטיחות - חלק 1: ציוד' }, drafts[1]], 'he')[0].title, 'חלק 1 מתוך 2: בטיחות - ציוד');
});

test('topic results use each participant latest result and rank the weakest first', () => {
  const topics = summarizeTopicResults([
    { who: 'a', topic: 'גובה', percent: 30, at: day(1) },
    { who: 'a', topic: 'גובה', percent: 90, at: day(3) },
    { who: 'b', topic: 'גובה', percent: 40, at: day(2) },
    { who: 'a', topic: 'ציוד', percent: 100, at: day(1) },
    { who: 'b', topic: 'ציוד', percent: 85, at: day(1) },
  ]);
  assert.deepEqual(topics, [
    { topic: 'גובה', tested: 2, weak: 1, average: 65 },
    { topic: 'ציוד', tested: 2, weak: 0, average: 93 },
  ]);
  assert.deepEqual(promptTopics(topics).map((t) => t.topic), ['גובה']);
  assert.deepEqual(promptTopics([{ topic: 'ציוד', tested: 2, weak: 0, average: 93 }]).map((t) => t.topic), ['ציוד']);
});

test('the gaps prompt lists the weak topics with their numbers', () => {
  const prompt = gapsPrompt({ activityName: 'מבחן בטיחות', participants: 2, topics: [{ topic: 'גובה', tested: 2, weak: 1, average: 65 }] }, 'he');
  assert.match(prompt, /ב"מבחן בטיחות"/);
  assert.match(prompt, /- גובה: 1 מתוך 2 חלשים, ממוצע 65%/);
  assert.match(gapsPrompt({ activityName: null, participants: 1, topics: [{ topic: 'Height', tested: 1, weak: 1, average: 20 }] }, 'en'), /1 of 1 are weak/);
});

test('a client manager reaches only the banks of their companies, never the general one', () => {
  assert.equal(bankAllowed('general', null), true);
  assert.equal(bankAllowed('org1', null), true);
  assert.equal(bankAllowed('org1', ['org1']), true);
  assert.equal(bankAllowed('org2', ['org1']), false);
  assert.equal(bankAllowed('general', ['org1']), false);
});

test('image requests ask for an image only and read the inline data back', () => {
  assert.deepEqual((imageRequestBody('x').generationConfig as Record<string, unknown>).responseModalities, ['IMAGE']);
  const image = imageFromResponse({ candidates: [{ content: { parts: [{ text: 'here' }, { inlineData: { mimeType: 'image/png', data: Buffer.from('png!').toString('base64') } }] } }] });
  assert.equal(image?.mimeType, 'image/png');
  assert.equal(image?.bytes.toString(), 'png!');
  assert.equal(imageFromResponse({ candidates: [{ content: { parts: [{ text: 'no image' }] } }] }), null);
});

test('a series takes the next free weeks of the schedule', () => {
  const slots = [day(6), day(13), day(20), day(27)];
  const taken = [
    { slot: day(6), status: 'planned', topic: 'פינוי' },
    { slot: day(13), status: 'skipped' },
    { slot: day(20), status: 'planned' },
  ];
  assert.deepEqual(freeSlotsFor(slots, taken, 2), [day(20), day(27)]);
  assert.deepEqual(freeSlotsFor(slots, [{ slot: day(27), status: 'planned', activityId: 'a1' }], 5), [day(6), day(13), day(20)]);
});

test('the export names its period', () => {
  assert.equal(periodLabel(0), 'כל הזמן');
  assert.equal(periodLabel(90), '90 הימים האחרונים');
});
