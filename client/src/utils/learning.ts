export type LearningChannel = 'email' | 'sms' | 'both' | 'whatsapp';
export type RetestFormat = 'trivia' | 'trueFalse' | 'mixed';
export type MediaKind = 'image' | 'video';

export interface TopicMedia {
  topic: string;
  kind: MediaKind;
  url: string;
  caption: string;
}

export interface LessonMedia {
  kind: MediaKind;
  url: string;
  caption?: string;
  topic?: string;
}

export interface RefreshSettings {
  enabled: boolean;
  afterDays: number;
  questions: number;
}

export const MAX_TOPIC_MEDIA = 12;
export const MAX_LESSON_MEDIA = 4;

export interface LearningSettings {
  enabled: boolean;
  passMark: number;
  retestQuestions: number;
  daysUntilRetest: number;
  hoursUntilRetest?: number;
  daysToComplete: number;
  reminderHoursBefore: number;
  sendHour: number;
  channel: LearningChannel;
  lessonMaxWords: number;
  requireApproval: boolean;
  webSearch: boolean;
  contactEmail: string;
  documentIds: string[];
  retestFormat: RetestFormat;
  rounds: number;
  lessonMedia: boolean;
  topicMedia: TopicMedia[];
  refresh: RefreshSettings;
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
  retestFormat: 'trivia',
  rounds: 1,
  lessonMedia: true,
  topicMedia: [],
  refresh: { enabled: false, afterDays: 60, questions: 5 },
};

export type LearningBlocker = 'group_activity' | 'no_contact_field' | 'no_organization';

export function learningBlockers(input: { connectionType: string; loginFields: Iterable<string>; organizationId: string | null }): LearningBlocker[] {
  const fields = new Set(input.loginFields);
  const blockers: LearningBlocker[] = [];
  if (input.connectionType === 'group') blockers.push('group_activity');
  const workerLogin = Boolean(input.organizationId) && input.connectionType !== 'group';
  if (!workerLogin && !fields.has('email') && !fields.has('phoneNumber')) blockers.push('no_contact_field');
  if (!input.organizationId) blockers.push('no_organization');
  return blockers;
}

export function learningSettingsFrom(raw: unknown): LearningSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LEARNING_SETTINGS, refresh: { ...DEFAULT_LEARNING_SETTINGS.refresh } };
  const value = raw as Partial<LearningSettings>;
  return { ...DEFAULT_LEARNING_SETTINGS, ...value, refresh: { ...DEFAULT_LEARNING_SETTINGS.refresh, ...(value.refresh ?? {}) }, topicMedia: value.topicMedia ?? [] };
}

const VIDEO_URL = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;
const YOUTUBE = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i;

export function mediaKindOfUrl(url: string, fileType?: string): MediaKind {
  if (fileType?.startsWith('video/')) return 'video';
  if (fileType?.startsWith('image/')) return 'image';
  return VIDEO_URL.test(url) || YOUTUBE.test(url) ? 'video' : 'image';
}

export function youtubeEmbedOf(url: string): string | null {
  const id = YOUTUBE.exec(url)?.[5];
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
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
