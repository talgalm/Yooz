import { Types } from 'mongoose';
import { LEARNING_CHANNELS, type LearningChannel, type LearningSettings } from './types';

export const DEFAULT_LEARNING_SETTINGS: LearningSettings = {
  enabled: false,
  passMark: 60,
  retestQuestions: 5,
  daysUntilRetest: 2,
  daysToComplete: 3,
  reminderHoursBefore: 24,
  sendHour: 9,
  channel: 'email',
  lessonMaxWords: 150,
  requireApproval: false,
  webSearch: false,
  contactEmail: '',
  documentIds: [],
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function intIn(raw: unknown, min: number, max: number, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

export function sanitizeLearningSettings(raw: unknown): LearningSettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_LEARNING_SETTINGS;
  const contactEmail = typeof input.contactEmail === 'string' ? input.contactEmail.trim().toLowerCase() : '';
  return {
    enabled: input.enabled === true,
    passMark: intIn(input.passMark, 1, 100, d.passMark),
    retestQuestions: intIn(input.retestQuestions, 3, 8, d.retestQuestions),
    daysUntilRetest: intIn(input.daysUntilRetest, 1, 14, d.daysUntilRetest),
    daysToComplete: intIn(input.daysToComplete, 1, 14, d.daysToComplete),
    reminderHoursBefore: intIn(input.reminderHoursBefore, 0, 72, d.reminderHoursBefore),
    sendHour: intIn(input.sendHour, 0, 23, d.sendHour),
    channel: (LEARNING_CHANNELS as readonly string[]).includes(String(input.channel)) ? input.channel as LearningChannel : d.channel,
    lessonMaxWords: intIn(input.lessonMaxWords, 60, 400, d.lessonMaxWords),
    requireApproval: input.requireApproval === true,
    webSearch: input.webSearch === true,
    contactEmail: EMAIL.test(contactEmail) ? contactEmail : '',
    documentIds: Array.isArray(input.documentIds)
      ? [...new Set(input.documentIds.map(String).filter((id) => Types.ObjectId.isValid(id)))].slice(0, 50)
      : [],
  };
}

export type LearningBlocker = 'group_activity' | 'no_contact_field' | 'no_organization';

export function learningBlockers(activity: { connectionType?: string; loginFields?: string[]; organizationId?: unknown }): LearningBlocker[] {
  const blockers: LearningBlocker[] = [];
  if (activity.connectionType === 'group') blockers.push('group_activity');
  const fields = activity.loginFields ?? [];
  if (!fields.includes('email') && !fields.includes('phoneNumber')) blockers.push('no_contact_field');
  if (!activity.organizationId) blockers.push('no_organization');
  return blockers;
}

export function channelsFor(channel: LearningChannel, contact: { email?: string; phone?: string }): ('email' | 'sms')[] {
  const wanted: ('email' | 'sms')[] = channel === 'both' ? ['email', 'sms'] : [channel];
  const possible = wanted.filter((c) => (c === 'email' ? Boolean(contact.email) : Boolean(contact.phone)));
  if (possible.length > 0) return possible;
  if (contact.email) return ['email'];
  if (contact.phone) return ['sms'];
  return [];
}
