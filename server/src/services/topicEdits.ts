import { Types } from 'mongoose';
import { KnowledgeDocument, type IDepartmentTopic } from '../models';

export interface TopicChoice {
  documentId: string;
  topic: string;
}

export interface TopicChanges {
  add: TopicChoice[];
  remove: TopicChoice[];
}

type Entry = Pick<IDepartmentTopic, 'departmentId' | 'topic' | 'by'>;
type SiteDocument = { topics: string[]; departmentTopics?: Entry[]; parkedTopics?: Entry[] };

const MAX_CHOICES = 500;
const GUARDED_ATTEMPTS = 3;

export function parseTopicChoices(raw: unknown): TopicChoice[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_CHOICES) return null;
  return raw.flatMap((entry: unknown) => {
    const { documentId, topic } = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    return typeof documentId === 'string' && Types.ObjectId.isValid(documentId) && typeof topic === 'string' && topic.trim() ? [{ documentId, topic: topic.trim() }] : [];
  });
}

export function parseTopicChanges(body: unknown): TopicChanges | null {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (input.add === undefined && input.remove === undefined) return null;
  const add = parseTopicChoices(input.add ?? []);
  const remove = parseTopicChoices(input.remove ?? []);
  return add && remove && add.length + remove.length <= MAX_CHOICES ? { add, remove } : null;
}

function byDocument(choices: TopicChoice[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const { documentId, topic } of choices) grouped.set(documentId, [...(grouped.get(documentId) ?? []), topic]);
  return grouped;
}

export async function changeDepartmentTopics(organizationId: string, departmentId: string, changes: TopicChanges): Promise<string[]> {
  const department = new Types.ObjectId(departmentId);
  for (const [documentId, topics] of byDocument(changes.remove)) {
    await KnowledgeDocument.updateOne({ _id: documentId, bankKey: organizationId }, { $pull: { departmentTopics: { departmentId: department, topic: { $in: topics } } } });
  }
  for (const { documentId, topic } of changes.add) {
    await KnowledgeDocument.updateOne(
      { _id: documentId, bankKey: organizationId, topics: topic, $nor: [{ departmentTopics: { $elemMatch: { departmentId: department, topic } } }] },
      { $push: { departmentTopics: { departmentId: department, topic, by: 'manual' } } },
    );
  }
  return [...new Set([...changes.add, ...changes.remove].map((choice) => choice.documentId))];
}

const entryKey = (entry: Entry): string => `${String(entry.departmentId)}|${entry.topic}`;

export function siteUse(doc: SiteDocument, departmentIds: string[], inUse: boolean): { departmentTopics: Entry[]; parkedTopics: Entry[] } | null {
  const inSite = (entry: Entry) => departmentIds.includes(String(entry.departmentId));
  const active = doc.departmentTopics ?? [];
  const parked = doc.parkedTopics ?? [];
  if (!inUse) {
    const moving = active.filter(inSite);
    if (moving.length === 0) return null;
    const kept = new Set(parked.map(entryKey));
    return { departmentTopics: active.filter((entry) => !inSite(entry)), parkedTopics: [...parked, ...moving.filter((entry) => !kept.has(entryKey(entry)))] };
  }
  const restoring = parked.filter(inSite);
  if (restoring.length === 0) return null;
  const present = new Set(active.map(entryKey));
  const back = restoring.filter((entry) => doc.topics.includes(entry.topic) && !present.has(entryKey(entry)));
  return { departmentTopics: [...active, ...back], parkedTopics: parked.filter((entry) => !inSite(entry)) };
}

export async function setSiteDocumentUse(organizationId: string, departmentIds: string[], documentId: string, inUse: boolean): Promise<'ok' | 'not_found' | 'conflict'> {
  for (let attempt = 0; attempt < GUARDED_ATTEMPTS; attempt += 1) {
    const doc = await KnowledgeDocument.findOne({ _id: documentId, bankKey: organizationId }, { topics: 1, departmentTopics: 1, parkedTopics: 1, updatedAt: 1 }).lean();
    if (!doc) return 'not_found';
    const next = siteUse(doc, departmentIds, inUse);
    if (!next) return 'ok';
    const result = await KnowledgeDocument.updateOne({ _id: doc._id, updatedAt: doc.updatedAt }, { $set: next });
    if (result.matchedCount > 0) return 'ok';
  }
  return 'conflict';
}

export const changedDocuments = (organizationId: string, documentIds: string[]) =>
  KnowledgeDocument.find({ _id: { $in: documentIds }, bankKey: organizationId }).lean();
