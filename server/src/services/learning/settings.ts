import { Types } from 'mongoose';
import { LEARNING_CHANNELS, MAX_RETEST_HOURS, MAX_ROUNDS, MAX_TOPIC_MEDIA, RETEST_FORMATS, RETEST_KINDS, type DeliveryChannel, type LearningChannel, type LearningSettings, type RetestFormat, type RetestKind, type TopicMedia } from './types';

export const DEFAULT_LEARNING_SETTINGS: LearningSettings = {
  enabled: false,
  passMark: 60,
  retestQuestions: 5,
  daysUntilRetest: 2,
  hoursUntilRetest: 0,
  daysToComplete: 3,
  reminderHoursBefore: 24,
  sendHour: 9,
  channel: 'email',
  lessonMaxWords: 150,
  requireApproval: false,
  webSearch: false,
  contactEmail: '',
  documentIds: [],
  retestFormat: 'mixed',
  rounds: 1,
  lessonMedia: true,
  topicMedia: [],
  refresh: { enabled: false, afterDays: 60, questions: 5 },
};

export type WholeRange = readonly [min: number, max: number];

export const LEARNING_LIMITS = {
  passMark: [1, 100],
  retestQuestions: [3, 8],
  daysUntilRetest: [0, 14],
  daysToComplete: [1, 14],
  reminderHoursBefore: [0, 72],
  sendHour: [0, 23],
  lessonMaxWords: [60, 400],
  rounds: [1, MAX_ROUNDS],
} as const satisfies Record<string, WholeRange>;

export const REFRESH_LIMITS = { afterDays: [7, 365], questions: [3, 8] } as const satisfies Record<string, WholeRange>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MEDIA_URL = /^https?:\/\/[^\s]+$/i;

export function sanitizeTopicMedia(raw: unknown): TopicMedia[] {
  if (!Array.isArray(raw)) return [];
  const items: TopicMedia[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const topic = typeof item.topic === 'string' ? item.topic.trim().slice(0, 80) : '';
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!topic || url.length > 1000 || !MEDIA_URL.test(url)) continue;
    items.push({ topic, url, kind: item.kind === 'video' ? 'video' : 'image', caption: typeof item.caption === 'string' ? item.caption.trim().slice(0, 140) : '' });
    if (items.length >= MAX_TOPIC_MEDIA) break;
  }
  return items;
}

function intIn(raw: unknown, [min, max]: WholeRange, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

export function inWholeMinutes(raw: unknown, max: number): number | null {
  const hours = Number(raw);
  return Number.isFinite(hours) ? Math.min(max, Math.max(0, Math.round(hours * 60) / 60)) : null;
}

export function sanitizeLearningSettings(raw: unknown): LearningSettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_LEARNING_SETTINGS;
  const contactEmail = typeof input.contactEmail === 'string' ? input.contactEmail.trim().toLowerCase() : '';
  const refresh = (input.refresh && typeof input.refresh === 'object' ? input.refresh : {}) as Record<string, unknown>;
  return {
    enabled: input.enabled === true,
    passMark: intIn(input.passMark, LEARNING_LIMITS.passMark, d.passMark),
    retestQuestions: intIn(input.retestQuestions, LEARNING_LIMITS.retestQuestions, d.retestQuestions),
    daysUntilRetest: intIn(input.daysUntilRetest, LEARNING_LIMITS.daysUntilRetest, d.daysUntilRetest),
    hoursUntilRetest: inWholeMinutes(input.hoursUntilRetest, MAX_RETEST_HOURS) ?? d.hoursUntilRetest,
    daysToComplete: intIn(input.daysToComplete, LEARNING_LIMITS.daysToComplete, d.daysToComplete),
    reminderHoursBefore: intIn(input.reminderHoursBefore, LEARNING_LIMITS.reminderHoursBefore, d.reminderHoursBefore),
    sendHour: intIn(input.sendHour, LEARNING_LIMITS.sendHour, d.sendHour),
    channel: (LEARNING_CHANNELS as readonly string[]).includes(String(input.channel)) ? input.channel as LearningChannel : d.channel,
    lessonMaxWords: intIn(input.lessonMaxWords, LEARNING_LIMITS.lessonMaxWords, d.lessonMaxWords),
    requireApproval: input.requireApproval === true,
    webSearch: input.webSearch === true,
    contactEmail: EMAIL.test(contactEmail) ? contactEmail : '',
    documentIds: Array.isArray(input.documentIds)
      ? [...new Set(input.documentIds.map(String).filter((id) => Types.ObjectId.isValid(id)))].slice(0, 50)
      : [],
    retestFormat: (RETEST_FORMATS as readonly string[]).includes(String(input.retestFormat)) ? input.retestFormat as RetestFormat : d.retestFormat,
    rounds: intIn(input.rounds, LEARNING_LIMITS.rounds, d.rounds),
    lessonMedia: input.lessonMedia !== false,
    topicMedia: sanitizeTopicMedia(input.topicMedia),
    refresh: {
      enabled: refresh.enabled === true,
      afterDays: intIn(refresh.afterDays, REFRESH_LIMITS.afterDays, d.refresh.afterDays),
      questions: intIn(refresh.questions, REFRESH_LIMITS.questions, d.refresh.questions),
    },
  };
}

export type LearningBlocker = 'group_activity' | 'no_contact_field' | 'no_organization';

export function learningBlockers(activity: { connectionType?: string; loginFields?: string[]; organizationId?: unknown }): LearningBlocker[] {
  const blockers: LearningBlocker[] = [];
  if (activity.connectionType === 'group') blockers.push('group_activity');
  const fields = activity.loginFields ?? [];
  const workerLogin = Boolean(activity.organizationId) && activity.connectionType !== 'group';
  if (!workerLogin && !fields.includes('email') && !fields.includes('phoneNumber')) blockers.push('no_contact_field');
  if (!activity.organizationId) blockers.push('no_organization');
  return blockers;
}

export function channelsFor(channel: LearningChannel, contact: { email?: string; phone?: string }): DeliveryChannel[] {
  const wanted: DeliveryChannel[] = channel === 'both' ? ['email', 'sms'] : [channel];
  const possible = wanted.filter((c) => (c === 'email' ? Boolean(contact.email) : Boolean(contact.phone)));
  if (possible.length > 0) return possible;
  if (contact.email) return ['email'];
  if (contact.phone) return [channel === 'whatsapp' ? 'whatsapp' : 'sms'];
  return [];
}

export function learningChannelsOf(channel: LearningChannel, worker: { email?: string; phone?: string }, testOpens: boolean): DeliveryChannel[] {
  const channels = channelsFor(channel, { email: worker.email, phone: worker.phone });
  return testOpens ? channels : channels.filter((each) => each !== 'sms');
}

export function retestStationCount(originalStations: number, weakTopics: number, allTopics: number): number {
  const most = Math.max(1, originalStations);
  if (weakTopics <= 0 || allTopics <= 0) return 1;
  return Math.min(most, Math.ceil((most * Math.min(weakTopics, allTopics)) / allTopics));
}

export function retestKinds(format: RetestFormat, stations: number): RetestKind[] {
  const cycle: readonly RetestKind[] = format === 'mixed' ? RETEST_KINDS : [format];
  return Array.from({ length: Math.max(1, stations) }, (_, index) => cycle[index % cycle.length]);
}
