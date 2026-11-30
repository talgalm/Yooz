import JSZip from 'jszip';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';

export type DocumentKind = 'pdf' | 'docx' | 'pptx' | 'text' | 'url';

export interface TextSection {
  page: number | null;
  heading: string;
  text: string;
}

export interface PositionedText {
  str: string;
  x: number;
}

export class ExtractionError extends Error {
  constructor(readonly reason: 'no_text' | 'unsupported' | 'unreadable', message: string) {
    super(message);
  }
}

const HEBREW = /[֐-׿]/;
const LATIN_OR_DIGIT = /[A-Za-z0-9]/;
const MIRRORED: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' };
const LINE_TOLERANCE = 2;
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

export function orderLine(items: PositionedText[]): string {
  const visual = [...items].sort((a, b) => a.x - b.x);
  const hebrew = visual.filter((i) => HEBREW.test(i.str)).length;
  const latin = visual.filter((i) => isLtrToken(i.str)).length;
  if (hebrew === 0 || latin > hebrew) return tidySpacing(visual.map((i) => i.str).join(' '));
  const logical: PositionedText[] = [];
  let ltrRun: PositionedText[] = [];
  const flushRun = () => {
    logical.push(...ltrRun.reverse());
    ltrRun = [];
  };
  for (const item of visual.reverse()) {
    if (isLtrToken(item.str)) {
      ltrRun.push(item);
    } else {
      flushRun();
      logical.push(HEBREW.test(item.str) ? item : { ...item, str: mirror(item.str) });
    }
  }
  flushRun();
  return tidySpacing(logical.map((i) => i.str).join(' '));
}

interface PdfTextItem {
  str: string;
  transform: number[];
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
    row.items.push({ str, x: item.transform[4] });
  }
  return rows.sort((a, b) => b.y - a.y).map((row) => orderLine(row.items)).filter(Boolean);
}

async function extractPdf(buffer: Buffer): Promise<TextSection[]> {
  const pages: string[] = [];
  await pdfParse(buffer, {
    pagerender: async (page) => {
      const content = await page.getTextContent();
      const text = linesFromItems(content.items as PdfTextItem[]).join('\n');
      pages.push(text);
      return text;
    },
  });
  return pages.map((text, index) => ({ page: index + 1, heading: '', text }));
}

function xmlText(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function docxSections(documentXml: string): TextSection[] {
  const sections: TextSection[] = [];
  let current: TextSection = { page: null, heading: '', text: '' };
  for (const paragraph of documentXml.split('</w:p>')) {
    const text = xmlText([...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')).trim();
    if (!text) continue;
    const style = /<w:pStyle w:val="([^"]+)"/.exec(paragraph)?.[1] ?? '';
    if (/^(heading|title)\s*\d*$/i.test(style) || /^\d$/.test(style)) {
      if (current.text) sections.push(current);
      current = { page: null, heading: text, text: '' };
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
    .map((p) => xmlText([...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('')).trim())
    .filter(Boolean)
    .join('\n');
}

async function extractDocx(buffer: Buffer): Promise<TextSection[]> {
  const zip = await JSZip.loadAsync(buffer);
  const document = zip.file('word/document.xml');
  if (!document) throw new ExtractionError('unreadable', 'Not a Word document');
  return docxSections(await document.async('string'));
}

async function extractPptx(buffer: Buffer): Promise<TextSection[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]));
  if (slides.length === 0) throw new ExtractionError('unreadable', 'Not a PowerPoint file');
  const sections: TextSection[] = [];
  for (const [index, name] of slides.entries()) {
    const text = slideText(await zip.file(name)!.async('string'));
    if (text) sections.push({ page: index + 1, heading: text.split('\n')[0].slice(0, 120), text });
  }
  return sections;
}

export async function extractSections(buffer: Buffer, kind: DocumentKind): Promise<TextSection[]> {
  let sections: TextSection[];
  try {
    if (kind === 'pdf') sections = await extractPdf(buffer);
    else if (kind === 'docx') sections = await extractDocx(buffer);
    else if (kind === 'pptx') sections = await extractPptx(buffer);
    else if (kind === 'text') sections = [{ page: null, heading: '', text: buffer.toString('utf8') }];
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
