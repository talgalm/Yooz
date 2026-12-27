import { Types } from 'mongoose';
import { KnowledgeChunk, KnowledgeDocument } from '../../models';
import { keepLeased, leaseEnd, leaseExpired } from '../leases';
import { chunkSections, wordCount } from './chunking';
import { ExtractionError, extractSections, pagesWithLittleText, type DocumentKind, type ExtractionFailure, type TextSection } from './extraction';
import { embed, generate, IncompleteAnswer, LOW_THINKING, parseJson, RESEARCH_MODEL, type GenerateOptions } from './gemini';
import { htmlTitle, isHeadingsAndLinks, readPage, readPublicSite } from './siteReader';
import { decodeText } from './textDecoding';

export type IngestFailure = ExtractionFailure | 'site_unavailable' | 'ai_failed' | 'interrupted';

export interface IngestSource {
  buffer?: Buffer;
  url?: string;
  text?: string;
}

export const MAX_BANK_FILE_BYTES = 50 * 1024 * 1024;
const MAX_SITE_BYTES = 3 * 1024 * 1024;
const MAX_SITE_CHARS = 200_000;
const MIN_TEXT_CHARS = 40;
const TOPIC_PART_CHARS = 80_000;
const MAX_TOPIC_PARTS = 12;
const PART_TOPICS = 8;
const MERGED_TOPICS = 12;
export const WHOLE_BANK_WORD_LIMIT = 12_000;

const topicsSchema = (max: number) => ({
  type: 'object',
  properties: { topics: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: max } },
  required: ['topics'],
});

const TOPICS_SYSTEM = 'You read training and visitor material and list its main teachable topics. Answer in the language of the material. Each topic is 2-5 words.';
const PART_TOPICS_SYSTEM = [
  TOPICS_SYSTEM,
  'The list follows the document and covers each of its main sections once.',
  'A topic names one specific subject from the document that a worker can be taught, never the document as a whole, and two topics never overlap.',
  'Skip purpose, scope, definitions and approvals.',
].join(' ');
const MERGE_SYSTEM = [
  'You get the topics found in each part of one long training document and merge them into the main teachable topics of the whole document.',
  'Together the topics cover the whole document, from its first part to its last. Topics that mean the same thing become one.',
  'Keep the language of the topics. Each topic is 2-5 words.',
  'The document may join several procedures: every procedure gets a topic, and a subject that appears in the list is never dropped because another one has more topics.',
  `Use all ${MERGED_TOPICS} places when there are ${MERGED_TOPICS} different subjects.`,
].join(' ');

type TopicReader = Pick<GenerateOptions, 'system' | 'model' | 'thinkingLevel'>;

const FILE_READER: TopicReader = { system: TOPICS_SYSTEM, ...LOW_THINKING };
const PART_READER: TopicReader = { system: PART_TOPICS_SYSTEM, model: RESEARCH_MODEL };

interface ReadDocument {
  sections: TextSection[];
  title?: string;
  costUsd: number;
  notes: string[];
}

export function pageList(pages: number[]): string {
  const runs: [number, number][] = [];
  for (const page of [...pages].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && page === last[1] + 1) last[1] = page;
    else if (!last || page !== last[1]) runs.push([page, page]);
  }
  return runs.map(([from, to]) => (from === to ? String(from) : `${from}-${to}`)).join(',');
}

const unreadNotes = (pages: number[]): string[] => (pages.length > 0 ? [`unread_pages:${pageList(pages)}`] : []);

function letters(text: string): number {
  return text.replace(/\s/g, '').length;
}

async function readSite(url: string): Promise<ReadDocument> {
  let response;
  try {
    response = await readPublicSite(url, MAX_SITE_BYTES);
  } catch {
    throw new Error('site_unavailable');
  }
  if (!/text\/(html|plain)/i.test(response.contentType)) throw new ExtractionError('unsupported', response.contentType);
  const plain = /text\/plain/i.test(response.contentType);
  const raw = decodeText(response.body, { contentType: response.contentType, html: !plain });
  const page = plain ? null : readPage(raw, MAX_SITE_CHARS);
  const text = page ? page.text : raw.slice(0, MAX_SITE_CHARS);
  if (letters(text) < MIN_TEXT_CHARS) throw new ExtractionError('no_text', 'The page has no readable text');
  if (page && isHeadingsAndLinks(page)) throw new ExtractionError('no_content', 'The page has only headings and links');
  return { sections: [{ page: null, heading: '', text }], title: page ? htmlTitle(raw) : undefined, costUsd: 0, notes: [] };
}

async function readPdf(buffer: Buffer): Promise<ReadDocument> {
  const sections = await extractSections(buffer, 'pdf');
  return { sections, costUsd: 0, notes: unreadNotes(pagesWithLittleText(sections)) };
}

async function readDocument(kind: DocumentKind, source: IngestSource): Promise<ReadDocument> {
  if (kind === 'url') {
    if (!source.url) throw new ExtractionError('unsupported', 'Missing URL');
    return readSite(source.url);
  }
  if (source.text !== undefined) {
    if (letters(source.text) < MIN_TEXT_CHARS) throw new ExtractionError('no_text', 'The text is too short');
    return { sections: [{ page: null, heading: '', text: source.text }], costUsd: 0, notes: [] };
  }
  if (!source.buffer) throw new ExtractionError('unsupported', 'Missing file');
  if (source.buffer.length > MAX_BANK_FILE_BYTES) throw new ExtractionError('too_large', `The file is larger than ${MAX_BANK_FILE_BYTES} bytes`);
  if (kind === 'pdf') return readPdf(source.buffer);
  return { sections: await extractSections(source.buffer, kind), costUsd: 0, notes: [] };
}

export function textParts(text: string, size = TOPIC_PART_CHARS): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > size) {
    const lineEnd = rest.lastIndexOf('\n', size);
    const cut = lineEnd > size / 2 ? lineEnd : size;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest.trim()) parts.push(rest);
  return parts;
}

export function spread<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  if (count <= 1) return items.slice(0, count);
  return Array.from({ length: count }, (_, i) => items[Math.round((i * (items.length - 1)) / (count - 1))]);
}

export function uniqueTopics(topics: string[]): string[] {
  const seen = new Set<string>();
  return topics.filter((topic) => {
    const key = topic.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function topicList(text: string, max: number): string[] {
  const parsed = parseJson<{ topics?: unknown }>(text);
  return uniqueTopics((Array.isArray(parsed?.topics) ? parsed.topics : []).map((topic) => String(topic).trim())).slice(0, max);
}

async function topicsOfText(reader: TopicReader, title: string, text: string): Promise<{ topics: string[]; costUsd: number }> {
  const result = await generate({
    ...reader,
    contents: [{ role: 'user', parts: [{ text: `Document: ${title}\n\n${text}\n\nList 3-${PART_TOPICS} main topics.` }] }],
    jsonSchema: topicsSchema(PART_TOPICS),
    temperature: 0.2,
  });
  return { topics: topicList(result.text, PART_TOPICS), costUsd: result.costUsd };
}

export interface SuggestedTopics {
  topics: string[];
  costUsd: number;
  notes: string[];
}

function withoutTopics(err: unknown): SuggestedTopics {
  if (!(err instanceof IncompleteAnswer)) throw err;
  return { topics: [], costUsd: err.costUsd, notes: [`topics_failed:${err.finishReason}`] };
}

export async function suggestTopics(title: string, text: string): Promise<SuggestedTopics> {
  const parts = textParts(text);
  if (parts.length <= 1) return topicsOfText(FILE_READER, title, text).then((found) => ({ ...found, notes: [] }), withoutTopics);
  const picked = spread(parts.map((_, index) => index), MAX_TOPIC_PARTS);
  const results = await Promise.allSettled(picked.map((index) => topicsOfText(PART_READER, `${title} (part ${index + 1} of ${parts.length})`, parts[index])));
  const done = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (done.length === 0 && failure) return withoutTopics(failure.reason);
  const notes = [
    ...(picked.length < parts.length ? [`topics_sampled:${picked.length}/${parts.length}`] : []),
    ...(failure ? [`topics_parts_failed:${results.length - done.length}/${results.length}`] : []),
  ];
  const found = uniqueTopics(done.flatMap((result) => result.topics));
  const partsCost = done.reduce((sum, result) => sum + result.costUsd, 0);
  try {
    const merged = await generate({
      system: MERGE_SYSTEM,
      ...LOW_THINKING,
      contents: [{ role: 'user', parts: [{ text: `Document: ${title}\nTopics found in its ${parts.length} parts, in order:\n${found.map((topic) => `- ${topic}`).join('\n')}\n\nList 3-${MERGED_TOPICS} main topics.` }] }],
      jsonSchema: topicsSchema(MERGED_TOPICS),
      temperature: 0.2,
    });
    const topics = topicList(merged.text, MERGED_TOPICS);
    if (topics.length > 0) return { topics, costUsd: partsCost + merged.costUsd, notes };
  } catch (err) {
    console.error('[knowledgeBank] merging the topics of a long document failed, keeping a spread of them', err);
  }
  return { topics: spread(found, MERGED_TOPICS), costUsd: partsCost, notes: [...notes, 'topics_not_merged'] };
}

function failureOf(err: unknown): IngestFailure {
  if (err instanceof ExtractionError) return err.reason;
  if (err instanceof Error && err.message === 'site_unavailable') return 'site_unavailable';
  return 'ai_failed';
}

export async function ingestDocument(documentId: string, source: IngestSource): Promise<void> {
  const doc = await KnowledgeDocument.findById(documentId);
  if (!doc) return;
  const lease = (until: Date) => KnowledgeDocument.updateOne({ _id: doc._id, status: 'processing' }, { $set: { leaseUntil: until } });
  const stopLease = keepLeased(lease);
  try {
    await lease(leaseEnd());
    const { sections, title, costUsd: readCost, notes: readNotes } = await readDocument(doc.kind, source);
    const chunks = chunkSections(sections);
    const { vectors, costUsd: embedCost } = await embed(chunks.map((c) => (c.heading ? `${c.heading}\n${c.text}` : c.text)), 'RETRIEVAL_DOCUMENT');
    const fullText = sections.map((s) => (s.heading ? `${s.heading}\n${s.text}` : s.text)).join('\n\n');
    const { topics, costUsd: topicCost, notes: topicNotes } = await suggestTopics(doc.title, fullText);
    await KnowledgeChunk.deleteMany({ documentId: doc._id });
    await KnowledgeChunk.insertMany(chunks.map((chunk, i) => ({
      bankKey: doc.bankKey,
      documentId: doc._id,
      index: chunk.index,
      text: chunk.text,
      page: chunk.page,
      heading: chunk.heading,
      embedding: vectors[i],
    })));
    if (title && doc.kind === 'url' && doc.title === doc.sourceUrl) doc.title = title;
    doc.text = fullText;
    doc.wordCount = wordCount(fullText);
    doc.chunkCount = chunks.length;
    doc.topics = topics;
    doc.status = 'ready';
    doc.error = undefined;
    doc.readNotes = [...readNotes, ...topicNotes];
    doc.costUsd = readCost + embedCost + topicCost;
    await doc.save();
  } catch (err) {
    console.error('[knowledgeBank] ingest failed', documentId, err);
    await KnowledgeChunk.deleteMany({ documentId: doc._id });
    doc.status = 'failed';
    doc.error = failureOf(err);
    await doc.save();
  } finally {
    stopLease();
  }
}

export async function deleteDocument(documentId: string): Promise<void> {
  const id = new Types.ObjectId(documentId);
  await KnowledgeChunk.deleteMany({ documentId: id });
  await KnowledgeDocument.deleteOne({ _id: id });
}

export async function readyDocuments(bankKey: string, documentIds: string[]) {
  const filter: Record<string, unknown> = { bankKey, status: 'ready' };
  if (documentIds.length > 0) filter._id = { $in: documentIds.map((id) => new Types.ObjectId(id)) };
  return KnowledgeDocument.find(filter, { title: 1, wordCount: 1, chunkCount: 1, topics: 1 }).lean();
}

export async function recoverInterruptedIngests(now = new Date()): Promise<string[]> {
  const processing = await KnowledgeDocument.find({ status: 'processing' }, { bankKey: 1, leaseUntil: 1, updatedAt: 1 }).lean();
  const banks = new Set<string>();
  for (const doc of processing.filter((row) => leaseExpired(row, now))) {
    const failed = await KnowledgeDocument.updateOne({ _id: doc._id, status: 'processing', leaseUntil: doc.leaseUntil ?? null }, { $set: { status: 'failed', error: 'interrupted' } });
    if (failed.modifiedCount > 0) banks.add(doc.bankKey);
  }
  return [...banks];
}
