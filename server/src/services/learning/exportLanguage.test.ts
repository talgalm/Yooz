import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { knowledgeWorkbook, periodLabel } from './knowledgeExport';
import type { CompanyKnowledge } from './knowledgeStore';
import { learningWorkbook, type LearningCounters, type LearningRow } from './report';

const HEBREW_LETTER = /[\u05d0-\u05ea]/;

const knowledge: CompanyKnowledge = {
  totals: { workers: 2, tested: 1, needsAttention: 1, topics: 1, openProcesses: 0, results: 3, readiness: 50, companyAverage: null, retests: { taken: 0, passed: 0 } },
  histogram: { scope: 'company', buckets: [], untested: 1 },
  topics: [{ topic: 'Ladders', weakWorkers: ['Dana'], workers: 1, strong: 0, ok: 0, weak: 1, forgetting: 0, stale: 0, average: 41.6 }],
  questions: [],
  workers: [{
    id: 'w1',
    name: 'Dana',
    email: 'dana@example.com',
    registered: true,
    siteId: null,
    departmentId: null,
    readiness: { assigned: 2, done: 1, percent: 50 },
    summary: { level: 41.6, strong: 0, topics: 1, weak: ['Ladders'], forgetting: [], stale: ['Fire'], lastSeen: new Date('2026-12-01T10:00:00Z') },
    forgetting: [{ topic: 'Scaffolds', best: 90, latest: 40 }],
    stale: [{ topic: 'Fire', days: 1 }],
    open: null,
    attention: ['failed_again', 'stale'],
  }],
  tests: [{ id: 't1', name: 'Safety', code: 'ABC123', audience: 'company', date: null, passMark: 60, average: 41.6, scored: 1, passed: 0, counters: { tested: 1, failedFirst: 1, passedAfter: 0, needsAttention: 1, inProgress: 0, refreshes: 0, refreshPassed: 0 }, refresh: false }],
};

async function load(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook;
}

const rowText = (sheet: ExcelJS.Worksheet, row: number): string[] => (sheet.getRow(row).values as unknown[]).slice(1).map((value) => String(value ?? ''));

test('the knowledge export downloaded from an English screen is English and left to right', async () => {
  const workbook = await load(await knowledgeWorkbook('Acme', 30, knowledge, 'en'));
  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ['Topics', 'Workers', 'Tests']);
  for (const sheet of workbook.worksheets) assert.equal(sheet.views[0]?.rightToLeft ?? false, false);
  const [topics, workers, tests] = workbook.worksheets;
  assert.equal(rowText(topics, 1)[0], 'Worker knowledge - Acme');
  assert.equal(rowText(topics, 2)[0], 'Period: The last 30 days');
  assert.equal(rowText(topics, 4)[0], 'Topic');
  const worker = rowText(workers, 2);
  assert.equal(worker[6], 'Scaffolds (90% to 40%)');
  assert.equal(worker[7], 'Fire (1 day)');
  assert.equal(worker[9], 'Did not pass the last round, Not tested lately');
  assert.equal(rowText(tests, 1)[3], 'Failed the first time');
  const everything = workbook.worksheets.flatMap((sheet) => sheet.getSheetValues().flat().map((value) => String(value ?? '')));
  assert.equal(everything.some((text) => HEBREW_LETTER.test(text)), false);
});

test('the same export in Hebrew keeps its Hebrew sheets, right to left', async () => {
  const workbook = await load(await knowledgeWorkbook('אקמה', 0, knowledge, 'he'));
  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ['נושאים', 'עובדים', 'מבחנים']);
  for (const sheet of workbook.worksheets) assert.equal(sheet.views[0]?.rightToLeft, true);
  assert.equal(rowText(workbook.worksheets[0], 2)[0], 'תקופה: כל הזמן');
  assert.equal(periodLabel(7, 'en'), 'The last 7 days');
  assert.equal(periodLabel(0), 'כל הזמן');
});

test('the remedial learning export follows the language it was asked in', async () => {
  const counters: LearningCounters = { tested: 3, failedFirst: 1, passedAfter: 0, needsAttention: 1, inProgress: 0, refreshes: 1, refreshPassed: 0 };
  const row: LearningRow = {
    _id: 'p1',
    employee: { name: 'Dana', email: 'dana@example.com' },
    status: 'failed_again',
    kind: 'remedial',
    round: 2,
    external: false,
    createdAt: new Date('2026-12-01T08:00:00Z'),
    firstScore: 40,
    passMark: 60,
    weakTopics: ['Ladders'],
    lessonSentAt: new Date('2026-12-01T09:00:00Z'),
    lessonOpenedAt: new Date('2026-12-01T10:00:00Z'),
    costUsd: 0,
  };
  const english = await load(await learningWorkbook('Safety', { counters, rows: [row] }, 'en'));
  const sheet = english.worksheets[0];
  assert.equal(sheet.name, 'Remedial learning');
  assert.equal(sheet.views[0]?.rightToLeft ?? false, false);
  assert.equal(rowText(sheet, 1)[0], 'Remedial learning - Safety');
  assert.deepEqual(rowText(sheet, 2), ['Tested: 3', 'Failed the first test: 1', 'Passed after learning: 0', 'Need attention: 1', 'Refresh quizzes: 1, passed: 0']);
  assert.equal(rowText(sheet, 4)[0], 'Employee');
  const data = rowText(sheet, 5);
  assert.equal(data[3], 'Remedial learning');
  assert.equal(data[9], 'Yes');
  assert.equal(data[13], 'Failed again');
  const hebrew = await load(await learningWorkbook('בטיחות', { counters, rows: [row] }, 'he'));
  assert.equal(hebrew.worksheets[0].name, 'למידה מתקנת');
  assert.equal(hebrew.worksheets[0].views[0]?.rightToLeft, true);
  assert.equal(rowText(hebrew.worksheets[0], 5)[13], 'נכשל שוב');
});
