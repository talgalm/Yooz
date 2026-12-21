import { getDocumentProxy } from 'unpdf';
import { GEMINI_MODEL } from '../../config';
import { ExtractionError, withoutPageFurniture, type TextSection } from './extraction';
import { deleteFile, generate, IncompleteAnswer, parseJson, uploadFile, type GeminiPart } from './gemini';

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

export interface Transcript {
  sections: TextSection[];
  costUsd: number;
  unreadPages: number[];
}

export function pageGroups(pages: number[], size = PAGES_PER_CALL): number[][] {
  const groups: number[][] = [];
  for (let from = 0; from < pages.length; from += size) groups.push(pages.slice(from, from + size));
  return groups;
}

export function allPages(pageCount: number): number[] {
  return Array.from({ length: pageCount }, (_, index) => index + 1);
}

export function pagesAsked(pages: number[]): string {
  const contiguous = pages.every((page, index) => index === 0 || page === pages[index - 1] + 1);
  return contiguous && pages.length > 1 ? `pages ${pages[0]} to ${pages[pages.length - 1]}` : `page${pages.length > 1 ? 's' : ''} ${pages.join(', ')}`;
}

export function sectionsFromTranscript(text: string, pages: number[]): TextSection[] {
  const parsed = parseJson<{ pages?: { page?: unknown; text?: unknown }[] }>(text);
  const asked = new Set(pages);
  const seen = new Set<number>();
  const sections: TextSection[] = [];
  for (const entry of Array.isArray(parsed?.pages) ? parsed.pages : []) {
    const page = Number(entry.page);
    const pageText = typeof entry.text === 'string' ? entry.text.trim() : '';
    if (!Number.isInteger(page) || !asked.has(page) || !pageText || seen.has(page)) continue;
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

async function transcribeGroup(file: GeminiPart, pages: number[], pageCount: number): Promise<{ sections: TextSection[]; costUsd: number }> {
  try {
    const result = await generate({
      model: GEMINI_MODEL,
      system: TRANSCRIBE_SYSTEM,
      contents: [{ role: 'user', parts: [file, { text: `Copy the text of ${pagesAsked(pages)} of ${pageCount}.` }] }],
      jsonSchema: TRANSCRIBE_SCHEMA,
      temperature: 0,
      maxOutputTokens: 40_000,
      timeoutMs: 180_000,
    });
    return { sections: sectionsFromTranscript(result.text, pages), costUsd: result.costUsd };
  } catch (err) {
    if (!(err instanceof IncompleteAnswer) || err.finishReason !== 'MAX_TOKENS' || pages.length < 2) throw err;
    const half = Math.ceil(pages.length / 2);
    const parts = await Promise.all([transcribeGroup(file, pages.slice(0, half), pageCount), transcribeGroup(file, pages.slice(half), pageCount)]);
    return { sections: parts.flatMap((part) => part.sections), costUsd: err.costUsd + parts.reduce((sum, part) => sum + part.costUsd, 0) };
  }
}

export async function transcribePdf(buffer: Buffer, onlyPages?: number[]): Promise<Transcript> {
  const partial = onlyPages !== undefined;
  if (buffer.length > TRANSCRIBE_MAX_BYTES) {
    if (partial) return { sections: [], costUsd: 0, unreadPages: onlyPages };
    throw new ExtractionError('no_text', 'The PDF has no text layer and is too large to read from its pages');
  }
  const pageCount = await pageCountOf(buffer);
  if (!partial && pageCount > TRANSCRIBE_MAX_PAGES) throw new ExtractionError('no_text', `The PDF has no text layer and more than ${TRANSCRIBE_MAX_PAGES} pages`);
  const wanted = (onlyPages ?? allPages(pageCount)).filter((page) => page >= 1 && page <= pageCount);
  const read = wanted.slice(0, TRANSCRIBE_MAX_PAGES);
  const unreadPages = wanted.slice(TRANSCRIBE_MAX_PAGES);
  if (read.length === 0) return { sections: [], costUsd: 0, unreadPages };
  const uploaded = await uploadFile(buffer, 'application/pdf', 'knowledge.pdf');
  const file: GeminiPart = { fileData: { mimeType: uploaded.mimeType, fileUri: uploaded.uri } };
  const groups = pageGroups(read);
  const results = await Promise.allSettled(groups.map((group) => transcribeGroup(file, group, pageCount))).finally(() => deleteFile(uploaded.name));
  const failed = results.flatMap((result, index) => (result.status === 'rejected' ? [{ pages: groups[index], reason: result.reason as unknown }] : []));
  if (failed.length === results.length) throw failed[0].reason;
  const done = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const lostUsd = failed.reduce((sum, item) => sum + (item.reason instanceof IncompleteAnswer ? item.reason.costUsd : 0), 0);
  const transcribed = done.flatMap((result) => result.sections).sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
  const cleaned = withoutPageFurniture(transcribed.map((section) => section.text.split('\n')));
  const sections = transcribed.map((section, index) => ({ ...section, text: cleaned[index].join('\n').trim() })).filter((section) => section.text);
  if (!partial && sections.reduce((sum, section) => sum + section.text.replace(/\s/g, '').length, 0) < MIN_TEXT_CHARS) {
    throw new ExtractionError('no_text', 'No text was found on the PDF pages');
  }
  return {
    sections,
    costUsd: done.reduce((sum, result) => sum + result.costUsd, 0) + lostUsd,
    unreadPages: [...unreadPages, ...failed.flatMap((item) => item.pages)].sort((a, b) => a - b),
  };
}
