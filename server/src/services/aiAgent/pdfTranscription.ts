import { getDocumentProxy } from 'unpdf';
import { GEMINI_MODEL } from '../../config';
import { ExtractionError, withoutPageFurniture, type TextSection } from './extraction';
import { deleteFile, generate, parseJson, uploadFile } from './gemini';

export const TRANSCRIBE_MAX_BYTES = 50 * 1024 * 1024;
export const TRANSCRIBE_MAX_PAGES = 120;
const PAGES_PER_CALL = 10;
const MIN_TEXT_CHARS = 40;

const TRANSCRIBE_SYSTEM = [
  'You copy the text of a PDF document page by page.',
  'Pages are counted from the first page of the file, starting at 1.',
  'Write every word exactly as it appears, in its own language, in reading order. Do not translate, summarise, correct or add anything.',
  'Keep each heading, list item and table row on its own line.',
  'Leave out what a printer or browser adds around the page, such as dates, file paths, web addresses and page numbers in the margins.',
].join(' ');

const TRANSCRIBE_SCHEMA = {
  type: 'object',
  properties: {
    pages: { type: 'array', items: { type: 'object', properties: { page: { type: 'integer' }, text: { type: 'string' } }, required: ['page', 'text'] } },
  },
  required: ['pages'],
};

export function pageRanges(pageCount: number, size = PAGES_PER_CALL): [number, number][] {
  const ranges: [number, number][] = [];
  for (let from = 1; from <= pageCount; from += size) ranges.push([from, Math.min(pageCount, from + size - 1)]);
  return ranges;
}

export function sectionsFromTranscript(text: string, from: number, to: number): TextSection[] {
  const parsed = parseJson<{ pages?: { page?: unknown; text?: unknown }[] }>(text);
  const seen = new Set<number>();
  const sections: TextSection[] = [];
  for (const entry of Array.isArray(parsed?.pages) ? parsed.pages : []) {
    const page = Number(entry.page);
    const pageText = typeof entry.text === 'string' ? entry.text.trim() : '';
    if (!Number.isInteger(page) || page < from || page > to || !pageText || seen.has(page)) continue;
    seen.add(page);
    sections.push({ page, heading: '', text: pageText });
  }
  return sections;
}

async function pageCountOf(buffer: Buffer): Promise<number> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer), { isEvalSupported: false, verbosity: 0 });
  try {
    return pdf.numPages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export async function transcribePdf(buffer: Buffer): Promise<{ sections: TextSection[]; costUsd: number }> {
  if (buffer.length > TRANSCRIBE_MAX_BYTES) throw new ExtractionError('no_text', 'The PDF has no text layer and is too large to read from its pages');
  const pageCount = await pageCountOf(buffer);
  if (pageCount > TRANSCRIBE_MAX_PAGES) throw new ExtractionError('no_text', `The PDF has no text layer and more than ${TRANSCRIBE_MAX_PAGES} pages`);
  const uploaded = await uploadFile(buffer, 'application/pdf', 'knowledge.pdf');
  const file = { fileData: { mimeType: uploaded.mimeType, fileUri: uploaded.uri } };
  const results = await Promise.all(pageRanges(pageCount).map(async ([from, to]) => {
    const result = await generate({
      model: GEMINI_MODEL,
      system: TRANSCRIBE_SYSTEM,
      contents: [{ role: 'user', parts: [file, { text: `Copy the text of pages ${from} to ${to} of ${pageCount}.` }] }],
      jsonSchema: TRANSCRIBE_SCHEMA,
      temperature: 0,
      maxOutputTokens: 40_000,
      timeoutMs: 180_000,
    });
    return { sections: sectionsFromTranscript(result.text, from, to), costUsd: result.costUsd };
  })).finally(() => deleteFile(uploaded.name));
  const read = results.flatMap((result) => result.sections).sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
  const cleaned = withoutPageFurniture(read.map((section) => section.text.split('\n')));
  const sections = read.map((section, index) => ({ ...section, text: cleaned[index].join('\n').trim() })).filter((section) => section.text);
  if (sections.reduce((sum, section) => sum + section.text.replace(/\s/g, '').length, 0) < MIN_TEXT_CHARS) {
    throw new ExtractionError('no_text', 'No text was found on the PDF pages');
  }
  return { sections, costUsd: results.reduce((sum, result) => sum + result.costUsd, 0) };
}
