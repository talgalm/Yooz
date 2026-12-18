import { getDocumentProxy } from 'unpdf';
import { readZipTexts, ZipLimitError } from '../../utils/zipArchive';
import { decodeText } from './textDecoding';

export type DocumentKind = 'pdf' | 'docx' | 'pptx' | 'text' | 'url';

export interface TextSection {
  page: number | null;
  heading: string;
  text: string;
}

export interface PositionedText {
  str: string;
  x: number;
  width?: number;
  size?: number;
  dir?: string;
}

export type ExtractionFailure = 'no_text' | 'no_content' | 'unsupported' | 'unreadable' | 'too_large';

export class ExtractionError extends Error {
  constructor(readonly reason: ExtractionFailure, message: string) {
    super(message);
  }
}

const HEBREW = /[֐-׿]/;
const LATIN_OR_DIGIT = /[A-Za-z0-9]/;
const LATIN = /[A-Za-z]/;
const MIRRORED: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' };
const LINE_TOLERANCE = 2;
const WORD_GAP = 0.1;
const MIN_TEXT_CHARS = 40;

export function kindFromFileName(name: string): DocumentKind | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'pptx') return 'pptx';
  if (['txt', 'md', 'csv'].includes(ext)) return 'text';
  return null;
}

function isLtrToken(str: string): boolean {
  return !HEBREW.test(str) && LATIN_OR_DIGIT.test(str);
}

function mirror(str: string): string {
  return [...str].map((ch) => MIRRORED[ch] ?? ch).join('');
}

export function tidySpacing(line: string): string {
  return line
    .replace(/\s+([.,:;!?)\]%])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .replace(/\s+'\s*/g, "'")
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function spaceBetween(left: PositionedText, right: PositionedText): string {
  if (left.width === undefined || !left.size) return ' ';
  return right.x - (left.x + left.width) > left.size * WORD_GAP ? ' ' : '';
}

function unpairedBrackets(line: string): number {
  let open = 0;
  let unpaired = 0;
  for (const ch of line) {
    if (ch === '(' || ch === '[') open += 1;
    else if ((ch === ')' || ch === ']') && open > 0) open -= 1;
    else if (ch === ')' || ch === ']') unpaired += 1;
  }
  return unpaired + open;
}

export function straightenBrackets(line: string): string {
  if (!HEBREW.test(line)) return line;
  const [numbering] = /^\s*(\([א-ת\d]{1,3}\)\s*)*/.exec(line) ?? [''];
  const rest = line.slice(numbering.length);
  const turned = mirror(rest);
  if (unpairedBrackets(turned) >= unpairedBrackets(rest)) return line;
  return numbering + turned.replace(/([א-ת]|^\d+[א-ת]?\.)([([])/g, '$1 $2').replace(/([)\]])(?=[א-ת])/g, '$1 ');
}

function inReadingOrder(item: PositionedText): string {
  if (!HEBREW.test(item.str)) return mirror([...item.str].reverse().join(''));
  if (item.dir !== 'ltr' || LATIN.test(item.str) || /\s/.test(item.str)) return item.str;
  const runs = item.str.match(/[\u0590-\u05FF"'״׳]+|\d[\d.,:/]*|./gu) ?? [];
  return mirror(runs.reverse().join(''));
}

export function orderLine(items: PositionedText[]): string {
  const visual = [...items].sort((a, b) => a.x - b.x);
  const hebrew = visual.filter((i) => HEBREW.test(i.str)).length;
  const latin = visual.filter((i) => isLtrToken(i.str)).length;
  const join = (row: PositionedText[]) => row.map((item, i) => (i === 0 ? '' : spaceBetween(row[i - 1], item)) + item.str).join('');
  if (hebrew === 0 || latin > hebrew) return tidySpacing(join(visual));
  const groups: PositionedText[][] = [];
  for (const item of visual) {
    const previous = groups.at(-1);
    if (previous && isLtrToken(item.str) && isLtrToken(previous[0].str)) previous.push(item);
    else groups.push([item]);
  }
  const line = groups.reverse().map((group, i) => {
    const text = isLtrToken(group[0].str) ? join(group).replace(/^(\d[\d.,:/]*)([-–])$/, '$2$1') : inReadingOrder(group[0]);
    return (i === 0 ? '' : spaceBetween(group[group.length - 1], groups[i - 1][0])) + text;
  }).join('');
  return straightenBrackets(tidySpacing(line));
}

interface PdfTextItem {
  str: string;
  transform: number[];
  width?: number;
  dir?: string;
}

export function linesFromItems(items: PdfTextItem[]): string[] {
  const rows: { y: number; items: PositionedText[] }[] = [];
  for (const item of items) {
    const str = item.str.trim();
    if (!str) continue;
    const y = item.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) <= LINE_TOLERANCE);
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ str, x: item.transform[4], width: item.width, size: Math.hypot(item.transform[0], item.transform[1]), dir: item.dir });
  }
  return rows.sort((a, b) => b.y - a.y).map((row) => orderLine(row.items)).filter(Boolean);
}

const EDGE_LINES = 3;
const RUNNING_SHARE = 0.4;
const MIN_KEY_LETTERS = 8;
const PAGE_NUMBER = /^[\s\-–—]*(עמוד|עמ['׳]|page|p\.)?\s*\d{1,4}(\s*(מתוך|of|\/)\s*\d{1,4})?[\s\-–—]*$/i;
const SEPARATOR = /^[\s_\-–—=.·•]{5,}$/;

function letterKey(line: string): string {
  return line.replace(/[^\p{L}]/gu, '');
}

function edgeIndexes(lines: string[]): Set<number> {
  const indexes = lines.map((_, i) => i);
  return new Set([...indexes.slice(0, EDGE_LINES), ...indexes.slice(-EDGE_LINES)]);
}

export function withoutPageFurniture(pages: string[][]): string[][] {
  const pagesWith = new Map<string, number>();
  for (const lines of pages) {
    const keys = new Set([...edgeIndexes(lines)].map((i) => letterKey(lines[i])).filter((key) => key.length >= MIN_KEY_LETTERS));
    for (const key of keys) pagesWith.set(key, (pagesWith.get(key) ?? 0) + 1);
  }
  const enough = Math.max(2, Math.ceil(pages.length * RUNNING_SHARE));
  return pages.map((lines) => {
    const edges = edgeIndexes(lines);
    return lines.filter((line, i) => {
      if (SEPARATOR.test(line)) return false;
      if (!edges.has(i) || pages.length < 2) return true;
      if ((i === 0 || i === lines.length - 1) && PAGE_NUMBER.test(line)) return false;
      return (pagesWith.get(letterKey(line)) ?? 0) < enough;
    });
  });
}

async function extractPdf(buffer: Buffer): Promise<TextSection[]> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer), { isEvalSupported: false, verbosity: 0 });
  try {
    const pages: string[][] = [];
    for (let page = 1; page <= pdf.numPages; page += 1) {
      const { items } = await (await pdf.getPage(page)).getTextContent();
      pages.push(linesFromItems(items.filter((item) => 'str' in item) as PdfTextItem[]));
    }
    return withoutPageFurniture(pages).map((lines, index) => ({ page: index + 1, heading: '', text: lines.join('\n') }));
  } finally {
    await pdf.loadingTask.destroy();
  }
}

function xmlText(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

const WORD_PIECE = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|ptab|br|cr|noBreakHyphen)\b[^>]*\/>/g;
const WORD_MARKS: Record<string, string> = { tab: '\t', ptab: '\t', br: '\n', cr: '\n', noBreakHyphen: '-' };
const PARAGRAPH_PROPERTIES = /<w:pPr>[\s\S]*?<\/w:pPr>/g;
const SLIDE_PIECE = /<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>|<a:br\b/g;

function linesOf(raw: string): string {
  return xmlText(raw).split('\n').map((line) => line.trim()).filter(Boolean).join('\n');
}

export function wordParagraphText(paragraph: string): string {
  const runs = paragraph.replace(PARAGRAPH_PROPERTIES, '');
  return linesOf([...runs.matchAll(WORD_PIECE)].map((m) => m[1] ?? WORD_MARKS[m[2]]).join(''));
}

export function docxSections(documentXml: string): TextSection[] {
  const sections: TextSection[] = [];
  let current: TextSection = { page: null, heading: '', text: '' };
  for (const paragraph of documentXml.split('</w:p>')) {
    const text = wordParagraphText(paragraph);
    if (!text) continue;
    const style = /<w:pStyle w:val="([^"]+)"/.exec(paragraph)?.[1] ?? '';
    if (/^(heading|title)\s*\d*$/i.test(style) || /^\d$/.test(style)) {
      if (current.text) sections.push(current);
      current = { page: null, heading: text.replace(/\s+/g, ' '), text: '' };
    } else {
      current.text += (current.text ? '\n' : '') + text;
    }
  }
  if (current.text || current.heading) sections.push(current);
  return sections;
}

export function slideText(slideXml: string): string {
  return slideXml
    .split('</a:p>')
    .map((p) => linesOf([...p.matchAll(SLIDE_PIECE)].map((m) => m[1] ?? '\n').join('')))
    .filter(Boolean)
    .join('\n');
}

function officeTexts(buffer: Buffer, wanted: (name: string) => boolean): Map<string, string> {
  try {
    return readZipTexts(buffer, wanted);
  } catch (err) {
    if (err instanceof ZipLimitError) throw new ExtractionError('too_large', err.message);
    throw err;
  }
}

const WORD_DOCUMENT = 'word/document.xml';
const SLIDE_FILE = /^ppt\/slides\/slide(\d+)\.xml$/;

function extractDocx(buffer: Buffer): TextSection[] {
  const document = officeTexts(buffer, (name) => name === WORD_DOCUMENT).get(WORD_DOCUMENT);
  if (document === undefined) throw new ExtractionError('unreadable', 'Not a Word document');
  return docxSections(document);
}

function extractPptx(buffer: Buffer): TextSection[] {
  const slides = [...officeTexts(buffer, (name) => SLIDE_FILE.test(name))]
    .sort(([a], [b]) => Number(SLIDE_FILE.exec(a)?.[1]) - Number(SLIDE_FILE.exec(b)?.[1]));
  if (slides.length === 0) throw new ExtractionError('unreadable', 'Not a PowerPoint file');
  const sections: TextSection[] = [];
  for (const [index, [, xml]] of slides.entries()) {
    const text = slideText(xml);
    if (text) sections.push({ page: index + 1, heading: text.split('\n')[0].slice(0, 120), text });
  }
  return sections;
}

const SPARSE_PAGE_CHARS = 50;

export function pagesWithLittleText(sections: TextSection[]): number[] {
  return sections
    .filter((section) => section.page !== null && section.text.replace(/\s/g, '').length < SPARSE_PAGE_CHARS)
    .map((section) => section.page as number);
}

export function withReadPages(sections: TextSection[], read: TextSection[]): TextSection[] {
  const byPage = new Map(read.map((section) => [section.page, section]));
  return sections.map((section) => byPage.get(section.page) ?? section);
}

export async function extractSections(buffer: Buffer, kind: DocumentKind): Promise<TextSection[]> {
  let sections: TextSection[];
  try {
    if (kind === 'pdf') sections = await extractPdf(buffer);
    else if (kind === 'docx') sections = extractDocx(buffer);
    else if (kind === 'pptx') sections = extractPptx(buffer);
    else if (kind === 'text') sections = [{ page: null, heading: '', text: decodeText(buffer) }];
    else throw new ExtractionError('unsupported', `Unsupported kind ${kind}`);
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError('unreadable', err instanceof Error ? err.message : String(err));
  }
  const total = sections.reduce((sum, s) => sum + s.text.replace(/\s/g, '').length, 0);
  if (total < MIN_TEXT_CHARS) {
    throw new ExtractionError('no_text', kind === 'pdf' ? 'The PDF has no text layer (probably scanned)' : 'The file has no text');
  }
  return sections;
}
