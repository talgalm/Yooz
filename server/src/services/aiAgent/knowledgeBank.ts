import { Types } from 'mongoose';
import { KnowledgeChunk, KnowledgeDocument } from '../../models';
import { chunkSections, wordCount } from './chunking';
import { ExtractionError, extractSections, type DocumentKind, type TextSection } from './extraction';
import { embed, generate, parseJson } from './gemini';
import { transcribePdf } from './pdfTranscription';
import { htmlTitle, htmlToText, readPublicSite } from './siteReader';

export type IngestFailure = 'no_text' | 'unsupported' | 'unreadable' | 'site_unavailable' | 'ai_failed' | 'interrupted';

export interface IngestSource {
  buffer?: Buffer;
  url?: string;
  text?: string;
}

const MAX_SITE_BYTES = 3 * 1024 * 1024;
const MAX_SITE_CHARS = 200_000;
const TOPIC_SAMPLE_CHARS = 80_000;
export const WHOLE_BANK_WORD_LIMIT = 12_000;

const TOPICS_SCHEMA = {
  type: 'object',
  properties: { topics: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 8 } },
  required: ['topics'],
};

async function sectionsFor(kind: DocumentKind, source: IngestSource): Promise<{ sections: TextSection[]; title?: string; costUsd?: number }> {
  if (kind === 'url') {
    if (!source.url) throw new ExtractionError('unsupported', 'Missing URL');
    let response;
    try {
      response = await readPublicSite(source.url, MAX_SITE_BYTES);
    } catch {
      throw new Error('site_unavailable');
    }
    if (!/text\/(html|plain)/i.test(response.contentType)) throw new ExtractionError('unsupported', response.contentType);
    const html = response.body.toString('utf8');
    const text = /text\/plain/i.test(response.contentType) ? html.slice(0, MAX_SITE_CHARS) : htmlToText(html, MAX_SITE_CHARS);
    if (text.replace(/\s/g, '').length < 40) throw new ExtractionError('no_text', 'The page has no readable text');
    return { sections: [{ page: null, heading: '', text }], title: htmlTitle(html) };
  }
  if (source.text !== undefined) {
    if (source.text.replace(/\s/g, '').length < 40) throw new ExtractionError('no_text', 'The text is too short');
    return { sections: [{ page: null, heading: '', text: source.text }] };
  }
  if (!source.buffer) throw new ExtractionError('unsupported', 'Missing file');
  try {
    return { sections: await extractSections(source.buffer, kind) };
  } catch (err) {
    if (kind !== 'pdf' || !(err instanceof ExtractionError) || err.reason !== 'no_text') throw err;
    return transcribePdf(source.buffer);
  }
}

export async function suggestTopics(title: string, text: string): Promise<{ topics: string[]; costUsd: number }> {
  const result = await generate({
    system: 'You read training and visitor material and list its main teachable topics. Answer in the language of the material. Each topic is 2-5 words.',
    contents: [{ role: 'user', parts: [{ text: `Document: ${title}\n\n${text.slice(0, TOPIC_SAMPLE_CHARS)}\n\nList 3-8 main topics.` }] }],
    jsonSchema: TOPICS_SCHEMA,
    temperature: 0.2,
  });
  const parsed = parseJson<{ topics?: string[] }>(result.text);
  const topics = (parsed?.topics ?? []).map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
  return { topics, costUsd: result.costUsd };
}

function failureOf(err: unknown): IngestFailure {
  if (err instanceof ExtractionError) return err.reason;
  if (err instanceof Error && err.message === 'site_unavailable') return 'site_unavailable';
  return 'ai_failed';
}

export async function ingestDocument(documentId: string, source: IngestSource): Promise<void> {
  const doc = await KnowledgeDocument.findById(documentId);
  if (!doc) return;
  try {
    const { sections, title, costUsd: readCost = 0 } = await sectionsFor(doc.kind, source);
    const chunks = chunkSections(sections);
    const { vectors, costUsd: embedCost } = await embed(chunks.map((c) => (c.heading ? `${c.heading}\n${c.text}` : c.text)), 'RETRIEVAL_DOCUMENT');
    const fullText = sections.map((s) => (s.heading ? `${s.heading}\n${s.text}` : s.text)).join('\n\n');
    const { topics, costUsd: topicCost } = await suggestTopics(doc.title, fullText);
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
    doc.costUsd = readCost + embedCost + topicCost;
    await doc.save();
  } catch (err) {
    console.error('[knowledgeBank] ingest failed', documentId, err);
    await KnowledgeChunk.deleteMany({ documentId: doc._id });
    doc.status = 'failed';
    doc.error = failureOf(err);
    await doc.save();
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

export async function recoverInterruptedIngests(): Promise<number> {
  const result = await KnowledgeDocument.updateMany({ status: 'processing' }, { $set: { status: 'failed', error: 'interrupted' } });
  return result.modifiedCount;
}
