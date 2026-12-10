export type LearningChannel = 'email' | 'sms' | 'both';

export interface LearningSettings {
  enabled: boolean;
  passMark: number;
  retestQuestions: number;
  daysUntilRetest: number;
  daysToComplete: number;
  reminderHoursBefore: number;
  sendHour: number;
  channel: LearningChannel;
  lessonMaxWords: number;
  requireApproval: boolean;
  webSearch: boolean;
  contactEmail: string;
  documentIds: string[];
}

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

export type LearningBlocker = 'group_activity' | 'no_contact_field' | 'no_organization';

export function learningBlockers(input: { connectionType: string; loginFields: Iterable<string>; organizationId: string | null }): LearningBlocker[] {
  const fields = new Set(input.loginFields);
  const blockers: LearningBlocker[] = [];
  if (input.connectionType === 'group') blockers.push('group_activity');
  if (!fields.has('email') && !fields.has('phoneNumber')) blockers.push('no_contact_field');
  if (!input.organizationId) blockers.push('no_organization');
  return blockers;
}

export function learningSettingsFrom(raw: unknown): LearningSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LEARNING_SETTINGS };
  return { ...DEFAULT_LEARNING_SETTINGS, ...(raw as Partial<LearningSettings>) };
}

export type LearningStatus =
  | 'pending'
  | 'analyzing'
  | 'passed_first'
  | 'awaiting_approval'
  | 'scheduled'
  | 'lesson_sent'
  | 'retest_sent'
  | 'passed'
  | 'failed_again'
  | 'no_response'
  | 'error'
  | 'cancelled';

export const CLOSABLE_STATUSES: LearningStatus[] = ['pending', 'analyzing', 'awaiting_approval', 'scheduled', 'lesson_sent', 'retest_sent', 'error'];
