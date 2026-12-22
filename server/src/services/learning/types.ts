import type { Lang } from '../../utils/languages';
export const LEARNING_RETEST_TAG = 'learning-retest';
export const LATE_RESULT_WINDOW_MS = 10 * 60_000;
export const ANSWER_GAME_TYPES = ['trivia', 'trueFalse', 'ballGame', 'trashSort'];
export const SCORE_GRADED_KINDS = ['order', 'riddle'];

export const LEARNING_CHANNELS = ['email', 'sms', 'both', 'whatsapp'] as const;
export type LearningChannel = typeof LEARNING_CHANNELS[number];
export type DeliveryChannel = 'email' | 'sms' | 'whatsapp';

export const RETEST_FORMATS = ['trivia', 'trueFalse', 'mixed'] as const;
export type RetestFormat = typeof RETEST_FORMATS[number];

export const RETEST_KINDS = ['trivia', 'trueFalse', 'ballGame', 'order', 'riddle'] as const;
export type RetestKind = typeof RETEST_KINDS[number];

export const MAX_ROUNDS = 3;
export const MAX_TOPIC_MEDIA = 12;
export const MAX_LESSON_MEDIA = 4;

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

export type ProcessKind = 'remedial' | 'refresh';

export const MAX_RETEST_HOURS = 336;

export interface LearningSettings {
  enabled: boolean;
  passMark: number;
  retestQuestions: number;
  daysUntilRetest: number;
  hoursUntilRetest: number;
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

export const COMPANY_LEARNING_KEYS = ['channel', 'rounds', 'requireApproval', 'refresh', 'retestQuestions', 'daysToComplete', 'reminderHoursBefore', 'sendHour', 'lessonMaxWords', 'webSearch', 'retestFormat', 'lessonMedia'] as const;
export type CompanyLearningKey = typeof COMPANY_LEARNING_KEYS[number];
export type CompanyLearningExtras = Partial<Pick<LearningSettings, CompanyLearningKey>>;

export const LEARNING_STATUSES = [
  'pending',
  'analyzing',
  'passed_first',
  'awaiting_approval',
  'scheduled',
  'lesson_sent',
  'retest_sent',
  'passed',
  'failed_again',
  'no_response',
  'error',
  'cancelled',
] as const;
export type LearningStatus = typeof LEARNING_STATUSES[number];

export const OPEN_STATUSES: LearningStatus[] = ['pending', 'analyzing', 'awaiting_approval', 'scheduled', 'lesson_sent', 'retest_sent'];
export const NEEDS_ATTENTION_STATUSES: LearningStatus[] = ['awaiting_approval', 'failed_again', 'no_response', 'error'];
export const IN_PROCESS_STATUSES: LearningStatus[] = ['awaiting_approval', 'scheduled', 'lesson_sent', 'retest_sent', 'passed', 'failed_again', 'no_response', 'error', 'cancelled'];

export type LearningLanguage = Lang;

export interface GradedAnswer {
  gameId: string;
  questionIndex: number;
  text: string;
  isCorrect: boolean;
  topic?: string;
}

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
  percent: number;
  weak: boolean;
}

export interface LessonSource {
  documentId?: string;
  title: string;
}

export interface Lesson {
  title: string;
  text: string;
  keyPoints: string[];
  sources: LessonSource[];
  media?: LessonMedia[];
}

export interface RetestQuestion {
  text: string;
  answers: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
}

export interface RetestStatement {
  text: string;
  isTrue: boolean;
  topic: string;
}

export interface RetestStation {
  kind: RetestKind;
  title: string;
  content: Record<string, unknown>;
}

export interface RetestState {
  activityId?: string;
  activityCode?: string;
  gameId?: string;
  gameIds?: string[];
  stationIds?: string[];
  questions: RetestQuestion[];
  statements?: RetestStatement[];
  stations?: RetestStation[];
  scheduledAt?: Date;
  sentAt?: Date;
  dueAt?: Date;
  startedAt?: Date;
  reminderSentAt?: Date;
  reportId?: string;
  evaluateAfter?: Date;
  score?: number;
  topics?: TopicScore[];
  finishedAt?: Date;
}

export interface RoundRecord {
  round: number;
  topics: TopicScore[];
  lessonTitle?: string;
  lessonText?: string;
  lessonSentAt?: Date;
  lessonOpenedAt?: Date;
  lessonReadAt?: Date;
  retest: { score?: number; topics?: TopicScore[]; sentAt?: Date; dueAt?: Date; finishedAt?: Date; activityId?: string; gameIds?: string[]; stationIds?: string[]; itemCount?: number; itemTexts?: string[] };
  packageId?: string;
  outcome: 'failed' | 'no_response';
  closedAt: Date;
}

export interface ExternalAnswer {
  text: string;
  isCorrect: boolean;
  topic?: string;
  correctAnswer?: string;
}

export interface LearningLogEntry {
  at: Date;
  step: string;
  message: string;
}
