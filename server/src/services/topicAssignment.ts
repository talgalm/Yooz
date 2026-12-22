import { Types } from 'mongoose';
import { GEMINI_API_KEY } from '../config';
import { KnowledgeDocument, Organization, type IDepartmentTopic, type IOrganization } from '../models';
import { AGENT_MODEL, generate, parseJson } from './aiAgent/gemini';
import { anyLeaseHeld, holdLease, takeExpiredLeases, whileLeased } from './leases';

export interface DepartmentRef {
  id: string;
  name: string;
  site: string;
}

type Placed = { topics: string[]; departmentTopics?: Pick<IDepartmentTopic, 'departmentId' | 'topic'>[] };

export const departmentsOf = (organization: Pick<IOrganization, 'sites'>): DepartmentRef[] =>
  (organization.sites ?? []).flatMap((site) => site.departments.map((department) => ({ id: String(department._id), name: department.name, site: site.name })));

export const departmentIdOf = (audience: string): string | null => (audience.startsWith('dept:') ? audience.slice('dept:'.length) : null);

export function topicsFor(doc: Placed, audience: string): string[] {
  const departmentId = departmentIdOf(audience);
  if (!departmentId) return doc.topics;
  const picked = new Set((doc.departmentTopics ?? []).filter((entry) => String(entry.departmentId) === departmentId).map((entry) => entry.topic));
  return doc.topics.filter((topic) => picked.has(topic));
}

export function bankFilterFor(audience: string): Record<string, unknown> {
  const departmentId = departmentIdOf(audience);
  return departmentId && Types.ObjectId.isValid(departmentId) ? { 'departmentTopics.departmentId': new Types.ObjectId(departmentId) } : {};
}

const PICK_SCHEMA = {
  type: 'object',
  properties: {
    writtenFor: { type: 'array', items: { type: 'string' } },
    departments: {
      type: 'array',
      items: { type: 'object', properties: { key: { type: 'string' }, topics: { type: 'array', items: { type: 'integer' } } }, required: ['key', 'topics'] },
    },
  },
  required: ['writtenFor', 'departments'],
};

const OPENING_CHARS = 1500;
const ASSIGN_TIMEOUT_MS = 240_000;

const PICK_SYSTEM = [
  'You assign training topics to the departments of a company.',
  'Each department gets only the topics its workers need for their own work.',
  'A topic every worker needs, such as general site safety, protective equipment, reporting incidents or emergencies, goes to every department.',
  "A topic that belongs to a different trade or to another department's job does not. When nothing fits a department, give it an empty list.",
  'A department gets a topic only when its own workers do that work. That another department does it, or hands work over to it, is not a reason.',
  'Departments with the same name at different sites do the same work, so they get the same topics.',
  'The opening of the document says what it is about and who it applies to. In writtenFor, list the keys of the departments whose own trade or job is the subject of the document, such as the sales department for a sales handbook; each of them gets every topic of the document.',
  "A document for every worker of the company whatever their job, such as general safety, emergencies and evacuation, first aid, fire, manual handling, information security, privacy, ethics or workers' rights, is written for every department: list them all. A department is not listed only because it works near the subject of the document or hands work over to it.",
  "Mind each department's site: a document for one kind of site is not written for departments at another kind of site.",
  'Visitors, drivers, suppliers or subcontractors the opening mentions are not departments.',
].join(' ');

export function parseOwners(text: string, keys: string[]): Set<string> {
  const parsed = parseJson<{ writtenFor?: unknown }>(text);
  const owners = Array.isArray(parsed?.writtenFor) ? parsed.writtenFor : [];
  return new Set(owners.map((owner) => (typeof owner === 'string' ? owner.trim() : '')).filter((key) => keys.includes(key)));
}

export function parsePicks(text: string, keys: string[], topicCount: number): Map<string, number[]> {
  const parsed = parseJson<{ departments?: { key?: unknown; topics?: unknown }[] }>(text);
  const picks = new Map<string, number[]>();
  for (const entry of parsed?.departments ?? []) {
    const key = typeof entry.key === 'string' ? entry.key.trim() : '';
    if (!keys.includes(key) || !Array.isArray(entry.topics)) continue;
    const numbers = entry.topics.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= topicCount);
    picks.set(key, [...new Set(numbers)]);
  }
  const every = Array.from({ length: topicCount }, (_, index) => index + 1);
  for (const key of parseOwners(text, keys)) picks.set(key, every);
  return picks;
}

async function pickTopics(doc: { title: string; topics: string[]; text?: string }, departments: DepartmentRef[]): Promise<Map<string, string[]>> {
  const { title, topics } = doc;
  const keys = departments.map((_, index) => `D${index + 1}`);
  const opening = (doc.text ?? '').slice(0, OPENING_CHARS).trim();
  const prompt = [
    `Document: ${title}`,
    ...(opening ? ['Opening of the document:', opening] : []),
    'Topics:',
    ...topics.map((topic, index) => `${index + 1}. ${topic}`),
    'Departments:',
    ...departments.map((department, index) => `${keys[index]}: ${department.site} - ${department.name}`),
    'List the keys the document is written for, then for each department key the numbers of its topics.',
  ].join('\n');
  const result = await generate({ system: PICK_SYSTEM, model: AGENT_MODEL, contents: [{ role: 'user', parts: [{ text: prompt }] }], jsonSchema: PICK_SCHEMA, temperature: 0.1, timeoutMs: ASSIGN_TIMEOUT_MS });
  const owners = parseOwners(result.text, keys);
  return new Map(departments.map((department, index) => [department.id, owners.has(keys[index]) ? topics : []]));
}

const RESCUE_SCHEMA = {
  type: 'object',
  properties: {
    departments: PICK_SCHEMA.properties.departments,
  },
  required: ['departments'],
};

const RESCUE_SYSTEM = [
  'These departments of a company have no training topics yet, and each of them must get some.',
  'From the company topics, give each department the ones closest to its work: at least one, usually three to six.',
  'When nothing is specific to its trade, give it the topics every worker needs, such as safety, protective equipment or emergencies.',
].join(' ');

type NewEntry = { departmentId: Types.ObjectId; topic: string; by: 'ai' };

export interface PoolTopic {
  documentId: string;
  topic: string;
  departments: number;
}

export function sharedTopics(pool: PoolTopic[]): PoolTopic[] {
  const most = Math.max(0, ...pool.map((entry) => entry.departments));
  return most === 0 ? pool : pool.filter((entry) => entry.departments === most);
}

async function rescuePicks(pool: PoolTopic[], departments: DepartmentRef[]): Promise<Map<string, PoolTopic[]>> {
  const keys = departments.map((_, index) => `D${index + 1}`);
  const prompt = [
    'Topics:',
    ...pool.map((entry, index) => `${index + 1}. ${entry.topic}`),
    'Departments:',
    ...departments.map((department, index) => `${keys[index]}: ${department.site} - ${department.name}`),
    'For each department key, list the numbers of its topics.',
  ].join('\n');
  const picks = await generate({ system: RESCUE_SYSTEM, model: AGENT_MODEL, contents: [{ role: 'user', parts: [{ text: prompt }] }], jsonSchema: RESCUE_SCHEMA, temperature: 0.1, timeoutMs: ASSIGN_TIMEOUT_MS }).then(
    (result) => parsePicks(result.text, keys, pool.length),
    (err) => {
      console.error('[topics] picking topics for a department left without any failed', err);
      return new Map<string, number[]>();
    },
  );
  const fallback = sharedTopics(pool);
  return new Map(departments.map((department, index) => {
    const numbers = picks.get(keys[index]) ?? [];
    return [department.id, numbers.length > 0 ? numbers.map((n) => pool[n - 1]) : fallback];
  }));
}

async function assignMissing(organizationId: string): Promise<number> {
  if (!GEMINI_API_KEY || !Types.ObjectId.isValid(organizationId)) return 0;
  const organization = await Organization.findById(organizationId, { sites: 1 }).lean();
  const departments = organization ? departmentsOf(organization) : [];
  if (departments.length === 0) return 0;
  if (await KnowledgeDocument.exists({ bankKey: organizationId, status: 'processing' })) return 0;
  const docs = await KnowledgeDocument.find({ bankKey: organizationId, status: 'ready', 'topics.0': { $exists: true } }, { title: 1, topics: 1, assignedDepartments: 1, departmentTopics: 1, text: 1 }).lean();
  const updates = new Map<string, { entries: NewEntry[]; reached: DepartmentRef[] }>();
  const entryOf = (departmentId: string, topic: string): NewEntry => ({ departmentId: new Types.ObjectId(departmentId), topic, by: 'ai' });
  let failed = 0;
  const work = docs
    .map((doc) => ({ doc, missing: departments.filter((department) => !(doc.assignedDepartments ?? []).map(String).includes(department.id)) }))
    .filter((item) => item.missing.length > 0);
  const results = await Promise.all(work.map(({ doc, missing }) => pickTopics(doc, missing).catch((err) => {
    console.error('[topics] picking topics of a file failed', String(doc._id), err);
    return null;
  })));
  work.forEach(({ doc, missing }, index) => {
    const picks = results[index];
    if (!picks) {
      failed += 1;
      return;
    }
    updates.set(String(doc._id), { reached: missing, entries: missing.flatMap((department) => (picks.get(department.id) ?? []).map((topic) => entryOf(department.id, topic))) });
  });
  const entriesOf = (doc: (typeof docs)[number]) => [...(doc.departmentTopics ?? []), ...(updates.get(String(doc._id))?.entries ?? [])];
  const holding = new Set(docs.flatMap((doc) => entriesOf(doc).map((entry) => String(entry.departmentId))));
  const reached = new Map([...updates.values()].flatMap((update) => update.reached.map((department) => [department.id, department] as const)));
  const known = new Set(docs.flatMap((doc) => (doc.assignedDepartments ?? []).map(String)));
  const empty = [...reached.values()].filter((department) => !holding.has(department.id) && !known.has(department.id));
  if (empty.length > 0 && failed === 0) {
    const pool = docs.flatMap((doc) => doc.topics.map((topic) => ({ documentId: String(doc._id), topic, departments: new Set(entriesOf(doc).filter((entry) => entry.topic === topic).map((entry) => String(entry.departmentId))).size })));
    for (const [departmentId, picked] of await rescuePicks(pool, empty)) {
      for (const { documentId, topic } of picked) {
        const update = updates.get(documentId) ?? { entries: [], reached: [] };
        update.entries.push(entryOf(departmentId, topic));
        updates.set(documentId, update);
      }
    }
  }
  for (const [documentId, update] of updates) {
    await KnowledgeDocument.updateOne(
      { _id: documentId },
      { $push: { departmentTopics: { $each: update.entries } }, $addToSet: { assignedDepartments: { $each: update.reached.map((department) => new Types.ObjectId(department.id)) } } },
    );
  }
  return failed;
}

const ATTEMPTS = 3;
const RETRY_MS = 60_000;
const HOLD_PREFIX = 'topics-hold:';
let queue: Promise<unknown> = Promise.resolve();

const holdsOf = (organizationId: string) => `${HOLD_PREFIX}${organizationId}:`;

export const organizationOfHold = (lease: string): string => lease.slice(HOLD_PREFIX.length).split(':')[0];

export function holdTopicAssignment(organizationId: string): () => void {
  const release = holdLease(holdsOf(organizationId));
  return () => void release();
}

export function isAssigningTopics(organizationId: string): Promise<boolean> {
  return anyLeaseHeld(holdsOf(organizationId));
}

export function queueTopicAssignment(organizationId: string, attempt = 1): Promise<void> {
  const release = holdTopicAssignment(organizationId);
  const run = queue
    .then(() => whileLeased(`topics:${organizationId}`, () => assignMissing(organizationId)))
    .then(
      (failed) => {
        if (failed === 0 || attempt >= ATTEMPTS) return;
        const waiting = holdTopicAssignment(organizationId);
        setTimeout(() => {
          void queueTopicAssignment(organizationId, attempt + 1);
          waiting();
        }, RETRY_MS).unref();
      },
      (err) => console.error('[topics] assigning topics to departments failed', organizationId, err),
    )
    .finally(release);
  queue = run;
  return run;
}

export async function queueAllTopicAssignments(): Promise<void> {
  const organizations = await Organization.find({ 'sites.departments.0': { $exists: true } }, { _id: 1 }).lean();
  for (const organization of organizations) void queueTopicAssignment(String(organization._id));
}

export async function recoverTopicAssignments(now = new Date()): Promise<string[]> {
  const organizations = [...new Set((await takeExpiredLeases(HOLD_PREFIX, now)).map(organizationOfHold))].filter((id) => Types.ObjectId.isValid(id));
  for (const organizationId of organizations) void queueTopicAssignment(organizationId);
  return organizations;
}

export interface TopicChoice {
  documentId: string;
  topic: string;
}

export async function setDepartmentTopics(organizationId: string, departmentId: string, choices: TopicChoice[]): Promise<void> {
  const department = new Types.ObjectId(departmentId);
  const wanted = new Map<string, Set<string>>();
  for (const choice of choices) wanted.set(choice.documentId, (wanted.get(choice.documentId) ?? new Set()).add(choice.topic));
  const docs = await KnowledgeDocument.find({ bankKey: organizationId }, { topics: 1, departmentTopics: 1 }).lean();
  for (const doc of docs) {
    const entries = doc.departmentTopics ?? [];
    const mine = entries.filter((entry) => entry.departmentId.equals(department));
    const others = entries.filter((entry) => !entry.departmentId.equals(department));
    const byAi = new Set(mine.filter((entry) => entry.by === 'ai').map((entry) => entry.topic));
    const chosen = doc.topics.filter((topic) => wanted.get(String(doc._id))?.has(topic));
    if (chosen.length === mine.length && chosen.every((topic) => mine.some((entry) => entry.topic === topic))) continue;
    const next = [...others, ...chosen.map((topic) => ({ departmentId: department, topic, by: byAi.has(topic) ? 'ai' as const : 'manual' as const }))];
    await KnowledgeDocument.updateOne({ _id: doc._id }, { $set: { departmentTopics: next } });
  }
  await KnowledgeDocument.updateMany({ bankKey: organizationId, status: 'ready', 'topics.0': { $exists: true } }, { $addToSet: { assignedDepartments: department } });
}
