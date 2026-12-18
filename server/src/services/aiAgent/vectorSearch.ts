import { Types } from 'mongoose';
import { KnowledgeChunk, KNOWLEDGE_VECTOR_INDEX } from '../../models';
import { embed, EMBEDDING_DIMENSIONS } from './gemini';

export interface ScoredChunk {
  id: string;
  documentId: string;
  index: number;
  text: string;
  page: number | null;
  heading: string;
  score: number;
}

interface ChunkRow {
  _id: Types.ObjectId;
  documentId: Types.ObjectId;
  index: number;
  text: string;
  page: number | null;
  heading: string;
  embedding?: number[];
  score?: number;
}

const INDEX_RECHECK_MS = 10 * 60_000;
const FALLBACK_BATCH = 500;

let indexReady = false;
let indexCheckedAt = 0;

export function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA === 0 || normB === 0 ? 0 : dot / Math.sqrt(normA * normB);
}

export function similarityScore(a: number[], b: number[]): number {
  return (1 + cosine(a, b)) / 2;
}

export function keepTop<T extends { score: number }>(top: T[], item: T, limit: number): void {
  if (limit <= 0 || (top.length >= limit && item.score <= top[top.length - 1].score)) return;
  const at = top.findIndex((kept) => item.score > kept.score);
  top.splice(at < 0 ? top.length : at, 0, item);
  if (top.length > limit) top.pop();
}

export function topBySimilarity<T extends { embedding?: number[] }>(query: number[], items: Iterable<T>, limit: number): (T & { score: number })[] {
  const top: (T & { score: number })[] = [];
  for (const item of items) keepTop(top, { ...item, score: similarityScore(query, item.embedding ?? []) }, limit);
  return top;
}

function toScored(row: ChunkRow): ScoredChunk {
  return {
    id: String(row._id),
    documentId: String(row.documentId),
    index: row.index,
    text: row.text,
    page: row.page ?? null,
    heading: row.heading ?? '',
    score: row.score ?? 0,
  };
}

export async function ensureVectorIndex(): Promise<boolean> {
  indexCheckedAt = Date.now();
  try {
    await KnowledgeChunk.createCollection().catch(() => undefined);
    const existing = await KnowledgeChunk.collection.listSearchIndexes(KNOWLEDGE_VECTOR_INDEX).toArray();
    if (existing.length === 0) {
      await KnowledgeChunk.collection.createSearchIndex({
        name: KNOWLEDGE_VECTOR_INDEX,
        type: 'vectorSearch',
        definition: {
          fields: [
            { type: 'vector', path: 'embedding', numDimensions: EMBEDDING_DIMENSIONS, similarity: 'cosine' },
            { type: 'filter', path: 'bankKey' },
            { type: 'filter', path: 'documentId' },
          ],
        },
      });
      indexReady = false;
    } else {
      indexReady = (existing[0] as { queryable?: boolean }).queryable === true;
    }
  } catch {
    indexReady = false;
  }
  return indexReady;
}

export function vectorIndexReady(): boolean {
  return indexReady;
}

async function atlasSearch(bankKey: string, documentIds: Types.ObjectId[] | null, vector: number[], limit: number): Promise<ScoredChunk[] | null> {
  if (Date.now() - indexCheckedAt > INDEX_RECHECK_MS) await ensureVectorIndex();
  if (!indexReady) return null;
  try {
    const filter: Record<string, unknown> = { bankKey: { $eq: bankKey } };
    if (documentIds) filter.documentId = { $in: documentIds };
    const rows = await KnowledgeChunk.aggregate<ChunkRow>([
      { $vectorSearch: { index: KNOWLEDGE_VECTOR_INDEX, path: 'embedding', queryVector: vector, numCandidates: Math.max(100, limit * 20), limit, filter } },
      { $project: { embedding: 0, score: { $meta: 'vectorSearchScore' } } },
    ]);
    return rows.map(toScored);
  } catch {
    indexReady = false;
    return null;
  }
}

export async function searchChunks(options: { bankKey: string; documentIds: string[]; query: string; limit: number }): Promise<{ chunks: ScoredChunk[]; costUsd: number }> {
  const { vectors, costUsd } = await embed([options.query], 'RETRIEVAL_QUERY');
  const vector = vectors[0];
  const documentIds = options.documentIds.length > 0 ? options.documentIds.map((id) => new Types.ObjectId(id)) : null;
  const fromAtlas = await atlasSearch(options.bankKey, documentIds, vector, options.limit);
  if (fromAtlas) return { chunks: fromAtlas, costUsd };
  const top: ScoredChunk[] = [];
  const rows = KnowledgeChunk.find({ bankKey: options.bankKey, ...(documentIds && { documentId: { $in: documentIds } }) })
    .lean<ChunkRow[]>()
    .cursor({ batchSize: FALLBACK_BATCH });
  for await (const row of rows as AsyncIterable<ChunkRow>) {
    keepTop(top, toScored({ ...row, score: similarityScore(vector, row.embedding ?? []) }), options.limit);
  }
  return { chunks: top, costUsd };
}
