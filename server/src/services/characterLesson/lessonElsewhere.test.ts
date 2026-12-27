import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { Station } from '../../models';
import { STATION_TYPES } from '../../models/Station';
import { docMentions } from '../../utils/mediaInUse';
import { applyTranslations, collectProse } from '../contentTranslation';
import { testedItemCount, testGameRefs } from '../learning/gameLoader';
import { CHARACTER_LESSON, type CharacterLessonSettings } from './types';

afterEach(() => mock.restoreAll());

const IMAGE_KEY = 'yooz/ai-images/character-1';

const settings: CharacterLessonSettings = {
  style: 'scene',
  characterName: 'רונית',
  characterRole: 'מדריכת בטיחות',
  characterImage: `https://cdn.example.com/${IMAGE_KEY}.png`,
  title: 'עבודה בגובה',
  intro: 'שלום לכולם.',
  points: [{ title: 'רתמה', text: 'בודקים את הרתמה.' }, { title: 'מעקה', text: 'בודקים את המעקה.' }],
  question: { text: 'מה בודקים?', answers: ['רתמה ומעקה', 'קפה', 'מזג אוויר'], correct: 0, explanation: 'שניהם מונעים נפילה.' },
  takeaway: 'קודם בודקים.',
};

test('the station model knows the type and stores its settings', () => {
  assert.ok(STATION_TYPES.includes(CHARACTER_LESSON));
  const station = new Station({ name: 'שיעור', type: CHARACTER_LESSON, settings });
  assert.equal(station.validateSync(), undefined);
  assert.deepEqual(station.toObject().settings, settings);
});

test('every text of a lesson is translated, and the style, the image and the right answer stay as they are', () => {
  const sources = [...collectProse({ stations: [{ type: CHARACTER_LESSON, settings }] })];
  assert.equal(sources.length, 14);
  const translated = applyTranslations(settings, new Map(sources.map((source) => [source, `en:${source}`])));
  assert.deepEqual([translated.style, translated.characterImage, translated.question?.correct], [settings.style, settings.characterImage, 0]);
  const texts = [translated.characterName, translated.characterRole, translated.title, translated.intro, translated.takeaway, ...translated.points.flatMap((point) => [point.title, point.text]), translated.question?.text, translated.question?.explanation, ...(translated.question?.answers ?? [])];
  assert.ok(texts.every((text) => text?.startsWith('en:')));
});

test('the character image counts as used, so the cleanup keeps it', () => {
  assert.ok(docMentions({ name: 'שיעור', type: CHARACTER_LESSON, settings }, IMAGE_KEY));
});

test('a lesson is not one of the tested items, so it never adds a retest station or a graded game', async () => {
  const [lesson, text, game] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
  const activity = { module: { type: 'story' as const, items: [{ type: 'station' as const, ref: lesson }, { type: 'station' as const, ref: text }, { type: 'game' as const, ref: game }] } };
  const counted = mock.method(Station, 'countDocuments', async () => 1);
  assert.equal(await testedItemCount(activity), 2);
  assert.deepEqual((counted.mock.calls[0].arguments as unknown[])[0], { _id: { $in: [lesson, text] }, type: CHARACTER_LESSON });
  assert.deepEqual(testGameRefs(activity), [game]);
});
