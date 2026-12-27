import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimedAt, keepWritten, withExtraEvidence, withoutBlockingStations } from './agentRunner';
import type { DraftActivity, DraftStation, PlannedActivity, PlannedStation } from './types';

test('a rewrite instruction adds the passages it found to the station, without repeating the ones it had', () => {
  const planned = { kind: 'text' as const, title: 'מהי עבודה בגובה?', teaches: '', topic: 'הגדרה', evidenceIds: ['P1'] };
  assert.deepEqual(withExtraEvidence(planned, ['P7', 'P1', 'P9', 'P7']).evidenceIds, ['P1', 'P7', 'P9']);
  assert.equal(withExtraEvidence(planned, ['P1']), planned);
  assert.equal(withExtraEvidence(planned, []), planned);
});

const planned = (title: string): PlannedStation => ({ kind: 'trivia', title, teaches: '', topic: '', evidenceIds: ['P1'] });
const drafted = (title: string, content: Record<string, unknown> = {}): DraftStation => ({ kind: 'trivia', title, description: '', content, evidenceIds: ['P1'], problems: [], attempts: 1 });
const activity = (title: string, stations: PlannedStation[]): PlannedActivity => ({ title, intro: 'פתיחה', outro: 'סיום', stations });

test('a station that could not be written is left out of the plan and the drafts together, so their places still match', () => {
  const plan = [activity('א', [planned('1'), planned('2'), planned('3')]), activity('ב', [planned('4')])];
  const kept = keepWritten(plan, [[drafted('1'), undefined, drafted('3')], [undefined]]);
  assert.deepEqual(kept.activities.map((a) => a.stations.map((s) => s.title)), [['1', '3']]);
  assert.deepEqual(kept.drafts.map((d) => d.stations.map((s) => s.title)), [['1', '3']]);
  assert.deepEqual(kept.drafts[0].intro, 'פתיחה');
  assert.deepEqual(kept.dropped.map((s) => s.title), ['2', '4']);
  assert.deepEqual(keepWritten(plan, [[undefined, undefined, undefined], [undefined]]).drafts, []);
});

test('an off topic station is aimed at its new subject, and an order station becomes trivia unless a person chose the kinds', () => {
  const order: PlannedStation = { ...planned('שלבי הטיפול בדליפה'), kind: 'order', teaches: 'נושא אחר' };
  assert.deepEqual(aimedAt(order, 'Test access rules.', false), { ...order, kind: 'trivia', title: '', teaches: 'Test access rules.' });
  assert.equal(aimedAt(order, 'Test access rules.', true).kind, 'order');
  assert.equal(aimedAt({ ...order, kind: 'ballGame' }, 'Test access rules.', false).kind, 'ballGame');
});

const question = (text: string, sourceIds: string[]) => ({ text, answers: ['קסדה', 'כפפות', 'נעליים', 'אפוד'], correctIndex: 0, explanation: 'כך כתוב בנוהל.', sourceIds });

test('a test published without review keeps only items with a real source, and drops a station left too short', () => {
  const sources = new Set(['P1', 'P2']);
  const trivia = drafted('טריוויה', { questions: [question('מה מגן על הראש?', ['P1']), question('מה חובה באתר?', []), question('מה לובשים בגובה?', ['P2']), question('מה בודקים לפני?', ['P9']), question('מי אחראי באתר?', ['P1', 'P2'])] });
  const short = drafted('קצרה', { questions: [question('שאלה ראשונה?', ['P1']), question('שאלה שנייה?', []), question('שאלה שלישית?', ['P1', 'P7'])] });
  const text: DraftStation = { ...drafted('הסבר'), kind: 'text', content: { content: 'הסבר '.repeat(40), sourceIds: [] } };
  const feedback: DraftStation = { ...drafted('משוב'), kind: 'feedback', content: { title: 'משוב', introText: '', items: [{ type: 'slider', text: 'כמה נהניתם?' }, { type: 'slider', text: 'כמה למדתם?' }] } };
  const drafts: DraftActivity[] = [{ title: 'שבועי', intro: '', outro: '', stations: [trivia, short, text, feedback] }];
  const [published] = withoutBlockingStations(drafts, sources);
  assert.deepEqual(published.stations.map((s) => s.title), ['טריוויה', 'משוב']);
  assert.deepEqual((published.stations[0].content.questions as { text: string }[]).map((q) => q.text), ['מה מגן על הראש?', 'מה לובשים בגובה?', 'מי אחראי באתר?']);
  assert.equal((trivia.content.questions as unknown[]).length, 5);
});
