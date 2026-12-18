import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { docxSections, ExtractionError, extractSections, kindFromFileName, linesFromItems, orderLine, pagesWithLittleText, slideText, tidySpacing, withReadPages, wordParagraphText } from './extraction';
import { chunkSections, wordCount } from './chunking';
import { straightenBrackets, withoutPageFurniture } from './extraction';
import { sentencePieces } from './sectionChunks';

test('a Hebrew PDF line laid out right to left comes back in reading order', () => {
  const visual = [
    { str: 'במסמך', x: 10 },
    { str: 'מה', x: 60 },
    { str: '.', x: 90 },
    { str: '1', x: 95 },
  ];
  assert.equal(orderLine(visual), '1. מה במסמך');
});

test('English words inside a Hebrew line keep their own order', () => {
  const visual = [
    { str: 'בבטחה', x: 0 },
    { str: 'Vector', x: 30 },
    { str: 'Search', x: 60 },
    { str: 'עם', x: 100 },
    { str: 'עבודה', x: 130 },
  ];
  assert.equal(orderLine(visual), 'עבודה עם Vector Search בבטחה');
});

test('brackets stored mirrored in a Hebrew line are flipped back', () => {
  const visual = [
    { str: '(', x: 0 },
    { str: 'סעיף', x: 10 },
    { str: ')', x: 40 },
    { str: 'מתוך', x: 60 },
  ];
  assert.equal(orderLine(visual), 'מתוך (סעיף)');
});

test('an English line stays left to right', () => {
  assert.equal(orderLine([{ str: 'world', x: 50 }, { str: 'hello', x: 0 }]), 'hello world');
});

test('lines are grouped by height and read top to bottom', () => {
  const lines = linesFromItems([
    { str: 'שנייה', transform: [1, 0, 0, 1, 10, 100] },
    { str: 'ראשונה', transform: [1, 0, 0, 1, 10, 200] },
    { str: 'שורה', transform: [1, 0, 0, 1, 80, 201] },
  ]);
  assert.deepEqual(lines, ['שורה ראשונה', 'שנייה']);
});

test('spaces before punctuation are removed', () => {
  assert.equal(tidySpacing('פיצ \' רים , יחד .'), "פיצ'רים, יחד.");
});

test('Word headings start new sections and entities are decoded', () => {
  const xml = '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>נוהל</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t xml:space="preserve">שורה &amp; </w:t></w:r><w:r><w:t>ראשונה</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>שנייה</w:t></w:r></w:p>';
  assert.deepEqual(docxSections(xml), [{ page: null, heading: 'נוהל', text: 'שורה & ראשונה\nשנייה' }]);
});

test('slide text keeps one line per paragraph', () => {
  assert.equal(slideText('<a:p><a:r><a:t>כותרת</a:t></a:r></a:p><a:p><a:r><a:t>שורה</a:t></a:r></a:p>'), 'כותרת\nשורה');
  assert.equal(slideText('<a:p><a:r><a:t>שורה</a:t></a:r><a:br><a:rPr lang="he-IL"/></a:br><a:r><a:t>שנייה</a:t></a:r></a:p>'), 'שורה\nשנייה');
});

test('Word tabs, line and page breaks keep the words apart, and tab stops are not text', () => {
  const xml = '<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr><w:r><w:t>עמודה</w:t><w:tab/><w:t>שנייה</w:t><w:br/><w:t>שורה</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>עמוד</w:t><w:br w:type="page"/><w:t xml:space="preserve"> הבא</w:t><w:cr/><w:t>מס</w:t><w:noBreakHyphen/><w:t>3</w:t></w:r></w:p>';
  assert.deepEqual(docxSections(xml), [{ page: null, heading: '', text: 'עמודה\tשנייה\nשורה\nעמוד\nהבא\nמס-3' }]);
  assert.equal(wordParagraphText('<w:r><w:tab/></w:r>'), '');
});

test('a text file in the old Hebrew encoding or with a byte order mark reads as Hebrew', async () => {
  const hebrew = 'נוהל עבודה בגובה - סעיף ראשון, שורה שנייה עם עוד מילים';
  const legacy = Buffer.from([...hebrew].map((ch) => (ch >= 'א' && ch <= 'ת' ? ch.charCodeAt(0) - 0x5d0 + 0xe0 : ch.charCodeAt(0))));
  assert.equal((await extractSections(legacy, 'text'))[0].text, hebrew);
  assert.equal((await extractSections(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(hebrew)]), 'text'))[0].text, hebrew);
  assert.equal((await extractSections(Buffer.from(hebrew), 'text'))[0].text, hebrew);
});

test('an Office file that unpacks past the limit is too large, and a broken one is unreadable', async () => {
  const zip = new JSZip();
  zip.file('word/document.xml', `<w:p><w:r><w:t>${'א'.repeat(40 * 1024 * 1024)}</w:t></w:r></w:p>`);
  const bomb = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  await assert.rejects(() => extractSections(bomb, 'docx'), (err: unknown) => err instanceof ExtractionError && err.reason === 'too_large');
  await assert.rejects(() => extractSections(Buffer.from('not a zip'), 'pptx'), (err: unknown) => err instanceof ExtractionError && err.reason === 'unreadable');
});

test('PDF pages with almost no text are picked out to be read from the page image, and replaced by what was read', () => {
  const pages = [{ page: 1, heading: '', text: 'נוהל '.repeat(20) }, { page: 2, heading: '', text: '' }, { page: 3, heading: '', text: 'חותמת' }];
  assert.deepEqual(pagesWithLittleText(pages), [2, 3]);
  assert.deepEqual(pagesWithLittleText([{ page: null, heading: '', text: '' }]), []);
  const read = withReadPages(pages, [{ page: 3, heading: '', text: 'חותמת ועוד טקסט סרוק' }]);
  assert.deepEqual(read.map((p) => p.text), [pages[0].text, '', 'חותמת ועוד טקסט סרוק']);
});

test('file kinds come from the extension', () => {
  assert.equal(kindFromFileName('Procedure.PDF'), 'pdf');
  assert.equal(kindFromFileName('a.pptx'), 'pptx');
  assert.equal(kindFromFileName('notes.txt'), 'text');
  assert.equal(kindFromFileName('scan.jpg'), null);
});

test('chunks hold about the set number of words, overlap, and keep the page they start on', () => {
  const text = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ');
  const chunks = chunkSections([{ page: 1, heading: '', text: text(15, 'a') }, { page: 2, heading: '', text: text(10, 'b') }], 10, 2);
  assert.deepEqual(chunks.map((c) => wordCount(c.text)), [10, 10, 9]);
  assert.deepEqual(chunks.map((c) => c.page), [1, 1, 2]);
  assert.ok(chunks[1].text.startsWith('a8 a9'));
});

test('a new heading starts a new chunk and short tails are not lost', () => {
  const chunks = chunkSections([
    { page: null, heading: 'א', text: 'one two three' },
    { page: null, heading: 'ב', text: 'four five' },
  ], 10, 2);
  assert.deepEqual(chunks.map((c) => [c.heading, c.text]), [['א', 'one two three'], ['ב', 'four five']]);
});

test('pieces that touch make one word and pieces with a gap make two, in either direction', () => {
  const piece = (str: string, x: number, width: number, dir = 'rtl') => ({ str, x, width, size: 10, dir });
  assert.equal(orderLine([piece('עיגון', 10, 20), piece('קו', 33, 10)]), 'קו עיגון');
  assert.equal(orderLine([piece('י', 10, 4), piece('״', 14, 3), piece('ע', 17, 5)]), 'ע״י');
  assert.equal(orderLine([piece('25-', 10, 14, 'ltr'), piece('תקנה ו', 24, 30)]), 'תקנה ו-25');
  assert.equal(orderLine([piece('2007-ז', 10, 30, 'ltr'), piece('״', 40, 3), piece('התשס', 43, 25)]), 'התשס״ז-2007');
  assert.equal(orderLine([piece('work', 10, 20, 'ltr'), piece('height', 33, 25, 'ltr')]), 'work height');
});

test('brackets that come out backwards in a Hebrew line are turned, and correct ones stay', () => {
  assert.equal(straightenBrackets(')א(מבצע לא יעסיק עובד'), '(א) מבצע לא יעסיק עובד');
  assert.equal(straightenBrackets('8.)א(מבצע לפי תקנה 9)6(הכל'), '8. (א) מבצע לפי תקנה 9(6) הכל');
  assert.equal(straightenBrackets('(1) העובד לפי תקנה 9)6(הכל'), '(1) העובד לפי תקנה 9(6) הכל');
  assert.equal(straightenBrackets('תקנות (עבודה בגובה) ותקנה 5(2)'), 'תקנות (עבודה בגובה) ותקנה 5(2)');
  assert.equal(straightenBrackets('English )a( text'), 'English )a( text');
});

const filler = (n: number, word: string) => Array.from({ length: n }, (_, i) => `${word}${i}`).join(' ');

test('regulations are cut by section and definition, and a later part keeps its section title', () => {
  const definitions = ['אזור סכנה', 'נקודת עיגון', 'סולם', 'עבודה בגובה', 'רתמה'].map((term) => `”${term}“ – ${filler(60, 'מילה')};`);
  const text = ['1.', 'הגדרות', 'בתקנות אלה:', ...definitions, '2.', 'אחריות', filler(40, 'חובה'), '3.', 'תחולה', filler(40, 'מקום')].join('\n');
  const chunks = chunkSections([{ page: null, heading: '', text }]);
  const height = chunks.filter((c) => c.text.includes('”עבודה בגובה“'));
  assert.equal(height.length, 1);
  assert.equal(height[0].heading, '1. הגדרות');
  assert.ok(chunks.every((c) => wordCount(c.text) <= 150));
  assert.ok(chunks.some((c) => c.text.startsWith('2. אחריות')));
  assert.equal(chunks.map((c) => c.text).join(' '), text.replace(/\n/g, ' '));
  assert.deepEqual(chunks.map((c) => c.index), chunks.map((_, i) => i));
});

test('one long paragraph is split on sentence ends, and a continuation that starts with a number is not a new section', () => {
  const sentence = (i: number) => `המבצע ידאג שהעובד ישתמש ברתמה תקינה בכל עבודה מספר ${i}.`;
  const paragraph = Array.from({ length: 50 }, (_, i) => sentence(i)).join(' ').replace(sentence(20), `${sentence(20)} 7.`);
  const sections = ['1.', 'הגדרות', filler(40, 'מילה'), '2.', 'אחריות', paragraph, '3.', 'תחולה', filler(40, 'מקום'), '4.', 'סוף', filler(10, 'x'), '5.', 'עוד', filler(10, 'y')].join('\n');
  const chunks = chunkSections([{ page: null, heading: '', text: sections }]);
  const parts = chunks.filter((c) => c.text.includes('רתמה'));
  assert.ok(parts.length >= 3);
  assert.ok(chunks.every((c) => wordCount(c.text) <= 150));
  assert.ok(parts.slice(0, -1).every((c) => /\.$/.test(c.text)));
  assert.ok(parts.every((c) => c.heading === '' || c.heading.startsWith('2.')));
  assert.equal(chunks.map((c) => c.text).join(' '), sections.replace(/\n/g, ' '));
  assert.deepEqual(sentencePieces('a b. c d e. f', 3), ['a b.', 'c d e.', 'f']);
  assert.deepEqual(sentencePieces('one two three four five', 2), ['one two', 'three four', 'five']);
});

test('a section that runs over a page break is kept together and starts on its first page', () => {
  const sections = [1, 2, 3].map((page) => ({ page, heading: '', text: `${page}. סעיף ${page}\n${filler(120, 'א')}\nהמשך` }));
  const chunks = chunkSections([
    { ...sections[0], text: `${sections[0].text}\n4. סעיף שנחתך` },
    { page: 2, heading: '', text: `סוף הסעיף\n${sections[1].text}` },
    sections[2],
    { page: 4, heading: '', text: '5. סוף' },
  ]);
  const cut = chunks.find((c) => c.text.includes('סעיף שנחתך'));
  assert.ok(cut?.text.includes('4. סעיף שנחתך סוף הסעיף'));
  assert.equal(cut?.page, 1);
});

test('ordinary text with a few numbers keeps the long overlapping chunks', () => {
  const text = `${filler(600, 'מילה')}\n1. ראשון\n2. שני\n${filler(600, 'מילה')}`;
  assert.deepEqual(chunkSections([{ page: null, heading: '', text }]).map((c) => wordCount(c.text)).slice(0, 2), [400, 400]);
});

const WORDS = ['רתמה', 'סולם', 'פיגום', 'מעקה', 'עיגון', 'קסדה', 'גג', 'פתח', 'רשת', 'חבל'];
const body = (n: number) => Array.from({ length: 7 }, (_, i) => `${n}.${i} ${WORDS[(n + i) % 10]} ${WORDS[(n * 3 + i) % 10]} ${WORDS[(n + i * 7) % 10]}`);

test('a running foot with its page number on either side, page numbers and rule lines are dropped', () => {
  const pages = Array.from({ length: 10 }, (_, i) => i + 1).map((n) => [
    ...(n <= 2 ? ['תקנות הבטיחות בעבודה (עבודה בגובה)'] : []),
    ...body(n),
    '__________',
    n % 2 ? `${755 + n} קובץ התקנות 6583, 1.5.2007` : `קובץ התקנות 6583, 1.5.2007 ${755 + n}`,
  ]);
  const clean = withoutPageFurniture(pages);
  assert.deepEqual(clean[0], ['תקנות הבטיחות בעבודה (עבודה בגובה)', ...body(1)]);
  assert.deepEqual(clean[9], body(10));
  assert.deepEqual(withoutPageFurniture([['5', ...body(1), 'עמוד 5 מתוך 9'], [...body(2), '6']]), [body(1), body(2)]);
});

test('a short document loses a header it repeats, but nothing on a single page and no repeat inside the text', () => {
  const repeated = 'יש לוודא שהציוד נבדק';
  const pages = [['כבאות והצלה לישראל - בטיחות', ...body(1).slice(0, 3), repeated, ...body(1).slice(3)], ['כבאות והצלה לישראל- בטיחות', ...body(2).slice(0, 3), repeated, ...body(2).slice(3)]];
  const clean = withoutPageFurniture(pages);
  assert.deepEqual(clean.map((p) => p[0]), [body(1)[0], body(2)[0]]);
  assert.ok(clean.every((p) => p.includes(repeated)));
  assert.deepEqual(withoutPageFurniture([['כותרת המסמך הזה', '4', 'תוכן']]), [['כותרת המסמך הזה', '4', 'תוכן']]);
});

test('section headings that differ only by their number stay, even at the top of every page', () => {
  const pages = [1, 2, 3, 4].map((n) => [`סעיף ${n}`, ...body(n)]);
  assert.deepEqual(withoutPageFurniture(pages), pages);
});
