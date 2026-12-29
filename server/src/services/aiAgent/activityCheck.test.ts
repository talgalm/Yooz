import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCheck, checkPrompt, checkSchema, type CheckInput } from './activityCheck';
import type { DraftStation, StationKind } from './types';

const base = { sourceIds: ['P1'] };
const question = (n: number) => ({ ...base, text: `מה עושים בשלב מספר ${n}?`, answers: [`נועלים ${n}`, `ממשיכים ${n}`, `מחכים ${n}`, `יוצאים ${n}`], correctIndex: 0, explanation: `בשלב ${n} נועלים.` });
const statement = (n: number, isTrue: boolean) => ({ ...base, text: `עובד מספר ${n} נעל את המכונה.`, isTrue });
const throwing = (n: number) => ({ ...base, text: `מה תולים בשלב ${n}?`, correct: `תגית ${n}`, wrong: [`קסדה ${n}`, `חבל ${n}`, `דגל ${n}`] });

const CONTENTS: Record<StationKind, () => Record<string, unknown>> = {
  trivia: () => ({ questions: [1, 2, 3].map(question) }),
  trueFalse: () => ({ statements: [statement(1, true), statement(2, true), statement(3, true), statement(4, false)] }),
  order: () => ({ rounds: [{ ...base, title: 'סדרו את השלבים', cards: ['לעצור', 'לנתק', 'לנעול'] }] }),
  ballGame: () => ({ questions: [1, 2, 3].map(throwing) }),
  enteringText: () => ({ title: 'השלימו', fields: [{ ...base, statement: 'במה נועלים את המכונה?', rightAnswer: 'מנעול אישי', keywords: ['מנעול'] }] }),
  feedback: () => ({ title: 'משוב', introText: 'נשמח לשמוע', items: [{ type: 'slider', text: 'כמה נהניתם?' }, { type: 'text', text: 'מה לשפר?' }] }),
  photoTask: () => ({ header: 'מצלמים', description: 'תמונות מהעבודה', missions: [{ title: 'צלמו מנעול', description: 'מנעול אישי תלוי' }] }),
  text: () => ({ ...base, content: 'לפני כל טיפול במכונה עוצרים אותה ונועלים במנעול אישי. '.repeat(4).trim() }),
  riddle: () => ({ ...base, clue: 'אני שומר על המכונה כבויה', answer: 'מנעול', successMessage: 'נכון מאוד' }),
};
const station = (kind: StationKind): DraftStation => ({ kind, title: `תחנת ${kind}`, description: 'תיאור', content: CONTENTS[kind](), evidenceIds: ['P1'], problems: [], attempts: 1 });

function input(kinds: StationKind[], extra: Partial<CheckInput> = {}): CheckInput {
  return {
    prompt: 'פעילות על נעילת מכונות',
    topics: ['נעילה', 'ניתוק'],
    language: 'he',
    evidence: [{ id: 'P1', kind: 'bank', documentTitle: 'נוהל נעילה', text: 'עוצרים, מנתקים ונועלים.' }, { id: 'P2', kind: 'bank', documentTitle: 'נוהל אחר', text: 'קטע שאף תחנה לא נשענת עליו.' }],
    draft: { title: 'נעילה בטוחה', intro: 'ברוכים הבאים', outro: 'כל הכבוד', stations: kinds.map(station) },
    ...extra,
  };
}

const fix = (stationNumber: number, item: number, fields: object) => ({ station: stationNumber, item, problem: `בעיה ${stationNumber}.${item}`, ...fields });
const contentOf = (checked: ReturnType<typeof applyCheck>, position: number, list?: string, item = 0) => {
  const { content } = checked.draft.stations[position];
  return list ? (content[list] as Record<string, unknown>[])[item] : content;
};

test('a fix changes only the fields it names, in every kind of station', () => {
  const kinds: StationKind[] = ['trivia', 'trueFalse', 'order', 'ballGame', 'enteringText', 'feedback', 'photoTask', 'text', 'riddle'];
  const source = input(kinds);
  const longText = 'קודם מנתקים את החשמל ורק אחר כך נועלים במנעול אישי. '.repeat(4).trim();
  const checked = applyCheck(source, {
    fixes: [
      fix(1, 2, { correctIndex: 1 }),
      fix(2, 4, { text: 'עובד מספר 4 דילג על הנעילה.' }),
      fix(3, 1, { cards: ['לעצור', 'לנעול', 'לנתק'] }),
      fix(4, 3, { correct: 'תגית אזהרה' }),
      fix(5, 1, { keywords: ['מנעול', 'מנעול אישי'] }),
      fix(5, 0, { formTitle: 'השלימו את החסר' }),
      fix(6, 1, { text: 'כמה למדתם?' }),
      fix(7, 0, { formTitle: 'מצלמים בעבודה', introText: 'תמונות מהמשמרת' }),
      fix(8, 0, { title: 'קודם מנתקים', content: `**${longText}**` }),
      fix(9, 0, { clue: 'בלעדיי מישהו עלול להפעיל את המכונה' }),
    ],
  });
  assert.equal(checked.fixed.length, 10);
  assert.deepEqual(contentOf(checked, 0, 'questions', 1), { ...question(2), correctIndex: 1 });
  assert.deepEqual(contentOf(checked, 1, 'statements', 3), { ...statement(4, false), text: 'עובד מספר 4 דילג על הנעילה.' });
  assert.deepEqual(contentOf(checked, 2, 'rounds'), { ...base, title: 'סדרו את השלבים', cards: ['לעצור', 'לנעול', 'לנתק'] });
  assert.equal(contentOf(checked, 3, 'questions', 2).correct, 'תגית אזהרה');
  assert.deepEqual(contentOf(checked, 4, 'fields').keywords, ['מנעול', 'מנעול אישי']);
  assert.equal(contentOf(checked, 4).title, 'השלימו את החסר');
  assert.equal(checked.draft.stations[4].title, 'תחנת enteringText');
  assert.deepEqual(contentOf(checked, 5, 'items'), { type: 'slider', text: 'כמה למדתם?' });
  assert.equal(contentOf(checked, 6).header, 'מצלמים בעבודה');
  assert.equal(contentOf(checked, 6).description, 'תמונות מהמשמרת');
  assert.equal(checked.draft.stations[6].description, 'תיאור');
  assert.equal(checked.draft.stations[7].title, 'קודם מנתקים');
  assert.equal(contentOf(checked, 7).content, longText);
  assert.equal(contentOf(checked, 8).clue, 'בלעדיי מישהו עלול להפעיל את המכונה');
  assert.deepEqual(source, input(kinds));
});

test('a fix that breaks its station or points nowhere is undone, and a good one beside it stays', () => {
  const source = input(['trivia', 'trueFalse', 'riddle']);
  const good = fix(1, 3, { text: 'מה עושים אחרי שלב 3?' });
  const bad = [
    fix(1, 1, { answers: ['א', 'ב', 'ג'] }),
    fix(1, 1, { answers: ['א', 'ב', 'ג', 'ג'] }),
    fix(1, 1, { correctIndex: 4 }),
    fix(1, 1, { text: question(2).text }),
    fix(1, 1, { text: ' ' }),
    fix(1, 1, { text: 'א'.repeat(200) }),
    fix(1, 1, { text: question(1).text }),
    fix(1, 9, { text: 'שאלה שאין כזאת בתחנה?' }),
    fix(8, 1, { text: 'תחנה שאין כזאת?' }),
    fix(2, 4, { isTrue: true }),
    fix(3, 1, { clue: 'פריט שאין בחידה' }),
    fix(3, 0, { clue: 'אני מנעול על המכונה' }),
  ];
  for (const each of bad) {
    const checked = applyCheck(source, { fixes: [each, good] });
    assert.deepEqual(checked.fixed, ['1.3 בעיה 1.3'], JSON.stringify(each));
    assert.deepEqual(checked.draft.stations.slice(1), source.draft.stations.slice(1));
    assert.deepEqual(contentOf(checked, 0, 'questions', 0), question(1));
  }
});

test('two corrected marks that only fit together are both taken', () => {
  const checked = applyCheck(input(['trueFalse']), { fixes: [fix(1, 4, { isTrue: true }), fix(1, 1, { isTrue: false })] });
  assert.deepEqual((checked.draft.stations[0].content.statements as { isTrue: boolean }[]).map((s) => s.isTrue), [false, true, true, true]);
});

test('a station that already had a problem can still be fixed, and its list of problems is written again', () => {
  const source = input(['ballGame']);
  const questions = source.draft.stations[0].content.questions as Record<string, unknown>[];
  questions[0].correct = 'תשובה ארוכה מדי בשביל כדור קטן';
  source.draft.stations[0].problems = ['too_long (item 1): 31 > 24'];
  const stillLong = applyCheck(source, { fixes: [fix(1, 1, { correct: 'תשובה נכונה וארוכה מדי לכדור' })] });
  assert.equal(stillLong.fixed.length, 1);
  assert.match(stillLong.draft.stations[0].problems.join(), /^too_long \(item 1\): \d+ > 24$/);
  const short = applyCheck(source, { fixes: [fix(1, 1, { correct: 'תגית' })] });
  assert.deepEqual(short.draft.stations[0].problems, []);
});

test('an off topic station is sent to rewriting without its fixes, and a feedback form never is', () => {
  const source = input(['trivia', 'trueFalse', 'feedback']);
  const answer = {
    offTopic: [1, 1, 3, 7].map((number) => ({ station: number, reason: 'נושא אחר', instruction: 'Test locking.' })),
    fixes: [fix(1, 1, { text: 'שאלה שתיכתב מחדש ממילא?' }), fix(3, 1, { text: 'כמה למדתם?' })],
  };
  const checked = applyCheck(source, answer);
  assert.deepEqual(checked.rewrites, [{ position: 0, reason: 'נושא אחר', instruction: 'Test locking.' }]);
  assert.deepEqual(checked.fixed, ['3.1 בעיה 3.1']);
  const second = applyCheck({ ...source, rewritten: [0] }, answer);
  assert.deepEqual(second.rewrites, []);
  assert.deepEqual(second.fixed, ['1.1 בעיה 1.1']);
});

const round = (n: number, ...cards: string[]) => ({ ...base, title: `סדרו את השלבים ${n}`, cards });
const RULES = ['לא נועלים בשביל אחר', 'לא משאילים מפתח', 'לא עוקפים מנעול'];
const orderInput = (extra: Partial<CheckInput> = {}, ...rounds: object[]) => {
  const source = input(['trivia', 'order'], extra);
  source.draft.stations[1].content = { rounds };
  return source;
};
const REAL = round(1, 'לעצור', 'לנתק', 'לנעול');
const FALSE = round(2, ...RULES);

test('an ordering round without a real order is taken out while another round stays, and its fix is ignored', () => {
  for (const extra of [{}, { planApproved: true }, { kindsChosen: true }]) {
    const source = orderInput(extra, FALSE, REAL);
    const checked = applyCheck(source, {
      noOrder: [{ station: 2, item: 1 }, { station: 2, item: 7 }, { station: 1, item: 1 }, { station: 9, item: 1 }, null],
      fixes: [fix(2, 1, { title: 'סדרו את הכללים' }), fix(2, 2, { title: 'סדרו את הנעילה' })],
    });
    assert.deepEqual(checked.draft.stations[1].content.rounds, [{ ...REAL, title: 'סדרו את הנעילה' }]);
    assert.deepEqual(checked.draft.stations[1].problems, []);
    assert.deepEqual(checked.draft.stations[0], source.draft.stations[0]);
    assert.deepEqual(checked.fixed, ['2.2 בעיה 2.2', '2.1 אין סדר אמיתי בין הכרטיסים, והסבב הוסר']);
    assert.deepEqual(checked.rewrites, []);
  }
});

test('a station with no real order at all is written again as questions about its cards', () => {
  const source = orderInput({}, FALSE);
  const noOrder = [{ station: 2, item: 1 }];
  const { rewrites, draft, fixed } = applyCheck(source, { noOrder, fixes: [] });
  assert.deepEqual(rewrites, [{ position: 1, reason: 'אין סדר אמיתי בין הכרטיסים', instruction: `Ask about these rules, which have no fixed order: ${RULES.join('; ')}` }]);
  assert.deepEqual(draft.stations[1].content, source.draft.stations[1].content);
  assert.match(draft.stations[1].problems.join(), /no real order/);
  assert.deepEqual(fixed, []);
  const offTopicToo = applyCheck(source, { noOrder, offTopic: [{ station: 2, reason: 'נושא אחר', instruction: 'Test locking.' }], fixes: [] });
  assert.deepEqual(offTopicToo.rewrites.map(({ instruction }) => instruction), ['Test locking.']);
});

test('a station a person chose or approved is never replaced, only marked for the person to see', () => {
  for (const extra of [{ planApproved: true }, { kindsChosen: true }, { rewritten: [1] }]) {
    const source = orderInput(extra, FALSE);
    const { rewrites, draft } = applyCheck(source, { noOrder: [{ station: 2, item: 1 }], fixes: [] });
    assert.deepEqual(rewrites, []);
    assert.deepEqual(draft.stations[1].content, source.draft.stations[1].content);
    assert.deepEqual(draft.stations[1].problems, ['order: the material gives no real order for these cards']);
  }
});

test('the check is told about the mistakes seen before, only for the kinds it has, and about items that look alike', () => {
  const withOrder = checkPrompt(input(['trivia', 'order']));
  assert.match(withOrder, /Two right answers/);
  assert.match(withOrder, /false order[\s\S]*in noOrder/);
  assert.match(withOrder, /The same fact asked twice/);
  const riddle = checkPrompt(input(['riddle']));
  assert.doesNotMatch(riddle, /Two right answers|noOrder|The same fact asked twice|share many words/);
  assert.match(riddle, /A rule that lost its condition/);
  assert.deepEqual([true, false].map((order) => 'noOrder' in (checkSchema(true, order).properties as object)), [true, false]);
  const source = input(['trivia', 'enteringText']);
  source.draft.stations[1].content = { title: 'השלימו', fields: [{ ...base, statement: 'מה עושים בשלב מספר 2?', rightAnswer: 'נועלים', keywords: ['נועלים'] }] };
  assert.match(checkPrompt(source), /check first whether they ask about the same fact: .*1\.2 and 2\.1/);
});

test('the title, intro and outro change only when the check says they were wrong', () => {
  const texts = { problem: 'שגיאת כתיב', title: 'נעילה נכונה', intro: 'ברוכים הבאים לפעילות', outro: '' };
  const { draft } = applyCheck(input(['trivia']), { activity: { changed: true, ...texts }, fixes: [] });
  assert.deepEqual([draft.title, draft.intro, draft.outro], ['נעילה נכונה', 'ברוכים הבאים לפעילות', 'כל הכבוד']);
  assert.equal(applyCheck(input(['trivia']), { activity: { changed: false, ...texts }, fixes: [] }).draft.title, 'נעילה בטוחה');
});

test('the second check shows only the rewritten stations, under their own numbers, and does not ask about the topic again', () => {
  const kinds: StationKind[] = ['trivia', 'order', 'riddle'];
  const first = checkPrompt(input(kinds));
  assert.match(first, /The activity below was built from the company documents/);
  assert.match(first, /goes in offTopic/);
  assert.match(first, /STATION 1 \(trivia\)[\s\S]*STATION 2 \(order\)[\s\S]*STATION 3 \(riddle\)/);
  assert.match(first, /item 0: \{"title":"תחנת riddle","description":"תיאור","clue":"אני שומר על המכונה כבויה","answer":"מנעול","successMessage":"נכון מאוד","sources":\["P1"\]\}/);
  assert.match(first, /עוצרים, מנתקים ונועלים/);
  assert.doesNotMatch(first, /קטע שאף תחנה לא נשענת עליו/);
  const second = checkPrompt(input(kinds, { rewritten: [1] }));
  assert.doesNotMatch(second, /offTopic|STATION 1|STATION 3/);
  assert.match(second, /STATION 2 \(order\)/);
  assert.deepEqual([true, false].map((withTopic) => 'offTopic' in (checkSchema(withTopic).properties as object)), [true, false]);
  assert.match(checkPrompt(input(kinds, { language: 'en' })), /Write in natural English/);
});
