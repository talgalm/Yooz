import type { WeeklySource } from '../../models/WeeklyActivity';
import type { Language, RequestMode } from '../aiAgent/types';

export interface MaterialDoc {
  _id: string;
  title: string;
  topics: string[];
  createdAt: Date;
  own?: boolean;
  reach?: number;
}

export interface WeakTopic {
  topic: string;
  count: number;
}

export interface PastWeek {
  slot: Date;
  topics: string[];
}

export interface Material {
  source: MaterialSource;
  mode: RequestMode;
  prompt: string;
  documentIds: string[];
  topics: string[];
  materialUpTo?: Date;
}

export const NEW_FILES_PER_WEEK = 3;
export const MAX_BRIEF = 1000;

const BRIEF_LABEL: Record<Language, string> = { he: 'מה שהחברה ביקשה לשים לב אליו', en: 'What the company asked to keep in mind' };

export const withBrief = (prompt: string, brief: string | undefined, language: Language): string => (brief?.trim() ? `${prompt}\n${BRIEF_LABEL[language]}: ${brief.trim()}` : prompt);
const TOPICS_FROM_FILES = 6;
const GAP_TOPICS = 3;
const BANK_TOPICS = 2;
const RECENT_WEEKS = 2;

export type MaterialSource = Exclude<WeeklySource, 'series'>;

const PROMPTS: Record<Language, Record<MaterialSource, (titles: string[], topics: string[]) => string>> = {
  he: {
    topic: (_titles, topics) => `פעילות שבועית לעובדי החברה על: ${topics.join(', ')}`,
    new_files: (titles, topics) => [`פעילות שבועית על החומר החדש שנוסף: ${titles.join(', ')}.`, topics.length ? `נושאים: ${topics.join(', ')}.` : ''].filter(Boolean).join(' '),
    gaps: (_titles, topics) => `העובדים טעו לאחרונה בנושאים האלה וצריך לחזק אותם: ${topics.join(', ')}.`,
    bank: (_titles, topics) => `פעילות שבועית לחזרה על: ${topics.join(', ')}.`,
  },
  en: {
    topic: (_titles, topics) => `A weekly activity for the company's workers about: ${topics.join(', ')}`,
    new_files: (titles, topics) => [`A weekly activity on the newly added material: ${titles.join(', ')}.`, topics.length ? `Topics: ${topics.join(', ')}.` : ''].filter(Boolean).join(' '),
    gaps: (_titles, topics) => `The workers recently got these topics wrong and need to strengthen them: ${topics.join(', ')}.`,
    bank: (_titles, topics) => `A weekly review activity about: ${topics.join(', ')}.`,
  },
};

const SOURCE_LINES: Record<Language, { one: (title: string, others: string[]) => string; many: (titles: string[]) => string; stay: string }> = {
  he: {
    one: (title, others) => `הנושא לקוח מהקובץ "${title}" של החברה${others.length ? `, שעוסק גם ב: ${others.join(', ')}` : ''}.`,
    many: (titles) => `הנושאים לקוחים מהקבצים של החברה: ${titles.map((title) => `"${title}"`).join(', ')}.`,
    stay: 'בונים את הפעילות רק ממה שהקבצים מלמדים על הנושא, בלי להרחיב לנושאים שאינם בהם.',
  },
  en: {
    one: (title, others) => `The topic comes from the company file "${title}"${others.length ? `, which also covers: ${others.join(', ')}` : ''}.`,
    many: (titles) => `The topics come from the company files: ${titles.map((title) => `"${title}"`).join(', ')}.`,
    stay: 'Build the activity only from what the files teach about the topic, without widening it to subjects they do not cover.',
  },
};

export function withSources(prompt: string, topics: string[], docs: MaterialDoc[], language: Language): string {
  const sources = docs.filter((doc) => doc.topics.some((topic) => topics.includes(topic)));
  if (sources.length === 0) return prompt;
  const lines = SOURCE_LINES[language];
  const origin = sources.length === 1 ? lines.one(sources[0].title, sources[0].topics.filter((topic) => !topics.includes(topic))) : lines.many(sources.map((doc) => doc.title));
  return `${prompt.replace(/\.?$/, '.')} ${origin} ${lines.stay}`;
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  return values.map((v) => v.trim()).filter((v) => v && !seen.has(v) && seen.add(v));
}

export const TOPIC_JOIN = ' + ';

export const topicsOf = (topic: string | undefined): string[] => unique((topic ?? '').split(TOPIC_JOIN));

export const TOPIC_MAX = 200;

export const weekTopic = (raw: string): string => unique(topicsOf(raw).map((topic) => topic.slice(0, TOPIC_MAX))).join(TOPIC_JOIN);

type UnitDoc = { _id: unknown; title: string; topics?: string[]; departmentTopics?: { departmentId: unknown; topic: string }[]; createdAt: Date };

export function unitMaterialDoc(doc: UnitDoc, unitDepartments: string[] | null, companyDepartments: number): MaterialDoc {
  const topics = doc.topics ?? [];
  const base = { _id: String(doc._id), title: doc.title, createdAt: new Date(doc.createdAt) };
  if (!unitDepartments) return { ...base, topics };
  const entries = doc.departmentTopics ?? [];
  const held = new Set(entries.filter((entry) => unitDepartments.includes(String(entry.departmentId))).map((entry) => entry.topic));
  const unitTopics = topics.filter((topic) => held.has(topic));
  const reach = new Set(entries.map((entry) => String(entry.departmentId))).size;
  return { ...base, topics: unitTopics, own: unitTopics.length * 2 > topics.length && reach < companyDepartments, reach };
}

export function topicsInTurn(lists: string[][], limit: number): string[] {
  const queues = lists.map(unique);
  const picked = new Set<string>();
  while (picked.size < limit && queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      while (queue.length > 0 && picked.has(queue[0])) queue.shift();
      const next = queue.shift();
      if (next !== undefined && picked.size < limit) picked.add(next);
    }
  }
  return [...picked];
}

function recentTopics(past: PastWeek[]): Set<string> {
  return new Set([...past].sort((a, b) => b.slot.getTime() - a.slot.getTime()).slice(0, RECENT_WEEKS).flatMap((week) => week.topics));
}

function lastUsed(past: PastWeek[]): Map<string, number> {
  const used = new Map<string, number>();
  for (const week of past) for (const topic of week.topics) used.set(topic, Math.max(used.get(topic) ?? 0, week.slot.getTime()));
  return used;
}

export function chooseMaterial(input: { topic?: string; language: Language; docs: MaterialDoc[]; since: Date | null; weak: WeakTopic[]; past: PastWeek[] }): Material | null {
  const prompts = PROMPTS[input.language];
  const chosen = topicsOf(input.topic);
  if (chosen.length > 0) return { source: 'topic', mode: 'topic', prompt: withSources(prompts.topic([], chosen), chosen, input.docs, input.language), documentIds: [], topics: chosen };

  const fresh = input.docs
    .filter((doc) => !input.since || doc.createdAt > input.since)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, NEW_FILES_PER_WEEK);
  if (fresh.length > 0) {
    const topics = topicsInTurn(fresh.map((doc) => doc.topics), TOPICS_FROM_FILES);
    return {
      source: 'new_files',
      mode: 'topic',
      prompt: prompts.new_files(fresh.map((doc) => doc.title), topics),
      documentIds: fresh.map((doc) => doc._id),
      topics,
      materialUpTo: fresh[fresh.length - 1].createdAt,
    };
  }

  const recent = recentTopics(input.past);
  const gaps = [...input.weak].filter((w) => !recent.has(w.topic)).sort((a, b) => b.count - a.count).slice(0, GAP_TOPICS).map((w) => w.topic);
  if (gaps.length > 0) return { source: 'gaps', mode: 'gaps', prompt: prompts.gaps([], gaps), documentIds: [], topics: gaps };

  const fromFiles = unique(input.docs.flatMap((doc) => (doc.topics.length > 0 ? doc.topics : [doc.title])));
  const used = lastUsed(input.past);
  const rotation = fromFiles
    .map((name, index) => ({ name, index, at: used.get(name) ?? 0 }))
    .sort((a, b) => a.at - b.at || a.index - b.index)
    .slice(0, BANK_TOPICS)
    .map((entry) => entry.name);
  if (rotation.length > 0) return { source: 'bank', mode: 'topic', prompt: withSources(prompts.bank([], rotation), rotation, input.docs, input.language), documentIds: [], topics: rotation };
  return null;
}

export interface PlannedTopic {
  topic: string;
  source: string;
}

export function topicsToPlan(docs: MaterialDoc[], covered: string[], limit: number): PlannedTopic[] {
  const skip = new Set(covered.map((topic) => topic.trim()));
  const oldestFirst = [...docs].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const spread = oldestFirst.flatMap((doc) => {
    const topics = unique(doc.topics.length > 0 ? doc.topics : [doc.title]).filter((topic) => !skip.has(topic));
    const lead = doc.own ? 0 : 0.5;
    return topics.map((topic, index) => ({ topic, source: doc.title, at: (index + lead) / topics.length, own: doc.own ? 0 : 1, reach: doc.reach ?? 0, fileSize: topics.length }));
  });
  spread.sort((a, b) => a.at - b.at || a.own - b.own || a.reach - b.reach || b.fileSize - a.fileSize);
  const picked = new Map<string, string>();
  for (const entry of spread) if (picked.size < limit && !picked.has(entry.topic)) picked.set(entry.topic, entry.source);
  return [...picked].map(([topic, source]) => ({ topic, source }));
}
