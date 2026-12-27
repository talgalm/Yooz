import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzePrompt, planPrompt, writePrompt } from './agentPrompts';
import type { PlannedStation, RequestSettings } from './types';

const settings: RequestSettings = {
  stationCount: 4,
  activityCount: 1,
  language: 'he',
  documentIds: [],
  webSearch: 'off',
  approvePlan: true,
  manualKinds: [],
};

function plan(language: RequestSettings['language'], mode: 'topic' | 'gaps' | 'manual' = 'topic'): string {
  return planPrompt({
    mode,
    prompt: 'עזרה ראשונה באתר',
    settings: { ...settings, language },
    analysis: { title: 'עזרה ראשונה', audience: 'עובדים חדשים', learnerLevel: 'מתחילים', topics: ['ארגז עזרה ראשונה', 'דיווח'] },
    coverage: [
      { topic: 'ארגז עזרה ראשונה', status: 'covered', evidenceIds: ['b1'] },
      { topic: 'דיווח', status: 'missing', evidenceIds: [] },
    ],
    evidence: [],
  });
}

test('ordered content becomes an order station in every planned mode, but a manual list of kinds is kept as given', () => {
  for (const mode of ['topic', 'gaps'] as const) {
    assert.match(plan('he', mode), /any list that has a right order: order\. Never turn an ordered list into a trivia/);
    assert.match(plan('he', mode), /a fixed sequence \(numbered steps, stages, first\/then\), that topic gets an order station/);
  }
  assert.doesNotMatch(plan('he', 'manual'), /Pick the kind of every station from the shape/);
});

test('the plan notes are asked for in the activity language, without the prompt\'s own labels', () => {
  assert.match(plan('he'), /Write the notes in Hebrew, in plain words/);
  assert.match(plan('en'), /Write the notes in English, in plain words/);
  assert.match(plan('he'), /Do not copy ids or labels from these instructions/);
  assert.match(plan('he'), /do not list them again/);
});

test('the analysis sees the company results, weakest first, only when there are any', () => {
  const withResults = analyzePrompt('topic', 'פעילות על הנושאים שרוב העובדים חלשים בהם', settings, [
    { topic: 'דיווח על מפגעים', tested: 10, weak: 7, average: 42 },
    { topic: 'עבודה בגובה', tested: 10, weak: 2, average: 78 },
  ]);
  assert.match(withResults, /If the request refers to what the workers are weak at/);
  assert.match(withResults, /- דיווח על מפגעים: 7 of 10 weak, average 42%/);
  assert.ok(withResults.indexOf('דיווח על מפגעים') < withResults.indexOf('עבודה בגובה'));
  assert.doesNotMatch(analyzePrompt('topic', 'עזרה ראשונה', settings), /test results by topic/);
});

test('a station is written knowing what the other stations of its activity already check', () => {
  const station = (kind: PlannedStation['kind'], teaches: string): PlannedStation => ({ kind, title: teaches, teaches, topic: 'עזרה ראשונה', evidenceIds: [] });
  const stations = [station('trivia', 'מה יש בארגז עזרה ראשונה'), station('trueFalse', 'למי מדווחים על פציעה')];
  const write = (otherStations?: PlannedStation[]) => writePrompt({ settings, analysis: { audience: 'עובדים', learnerLevel: 'מתחילים' }, activityTitle: 'עזרה ראשונה', station: stations[0], otherStations, passages: [] });
  assert.match(write(stations), /already check these, so do not ask about their facts here:\n- למי מדווחים על פציעה/);
  assert.doesNotMatch(write(stations), /- מה יש בארגז עזרה ראשונה/);
  assert.doesNotMatch(write(), /already check these/);
  assert.match(write(), /Every item checks a different fact/);
});

test('a request that lists the other subjects of its file is told they are not topics, only where the topic comes from the request', () => {
  assert.match(analyzePrompt('topic', 'x', settings), /keywords for a new activity\.\nThe topic of the activity is what the request asks[\s\S]*never take a topic from it/);
  for (const mode of ['gaps', 'manual'] as const) assert.doesNotMatch(analyzePrompt(mode, 'x', settings), /never take a topic from it/);
});

test('questions are asked to check understanding, and a list without an order is kept out of order rounds', () => {
  const write = (kind: PlannedStation['kind']) => writePrompt({ settings, analysis: { audience: '', learnerLevel: '' }, activityTitle: 'x', station: { kind, title: '', teaches: '', topic: '', evidenceIds: [] }, passages: [] });
  for (const kind of ['trivia', 'trueFalse', 'ballGame', 'enteringText'] as const) assert.match(write(kind), /not even in other words\.\nCheck understanding, not memory/);
  assert.match(write('order'), /has no order: never turn it into an order round/);
  for (const kind of ['text', 'riddle', 'feedback', 'photoTask'] as const) assert.doesNotMatch(write(kind), /Check understanding|order round/);
});
