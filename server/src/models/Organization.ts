import { Schema, model, Types } from 'mongoose';
import { LESSON_STYLES, type LessonStyle } from '../services/characterLesson/types';
import type { CompanyLearningExtras } from '../services/learning/types';
import { LANGUAGE_CODES, type Lang } from '../utils/languages';

export const WEB_SEARCH_LEVELS = ['off', 'gaps', 'allowed'] as const;
export type WebSearchLevel = typeof WEB_SEARCH_LEVELS[number];

export const GENERAL_BANK = 'general';

export const WORKER_LOGINS = ['email', 'phone'] as const;
export type WorkerLogin = typeof WORKER_LOGINS[number];

export interface IDepartment {
  _id: Types.ObjectId;
  name: string;
}

export interface ISiteContact {
  name: string;
  email: string;
}

export interface ISite {
  _id: Types.ObjectId;
  name: string;
  departments: IDepartment[];
  contacts?: ISiteContact[];
}

export interface IWeeklyLearning extends CompanyLearningExtras {
  enabled: boolean;
  passMark: number;
  daysUntilRetest: number;
  hoursUntilRetest?: number;
}

export interface IWeeklyDeadline {
  daysToComplete: number;
  reminderHoursBefore: number;
  reportMissed: boolean;
}

export interface IWeeklyPlan {
  enabled: boolean;
  daysOfWeek: number[];
  dayOfWeek?: number;
  hour: number;
  stationCount: number;
  language: 'he' | 'en';
  languages?: string[];
  notifyWorkers: boolean;
  learning: IWeeklyLearning;
  deadline?: IWeeklyDeadline | null;
  openingLesson?: LessonStyle | null;
  brief?: string;
  weeks?: number | null;
  ownerEmail?: string;
  enabledAt?: Date;
}

export interface ICompanyReport {
  enabled: boolean;
  recipients: string[];
  frequency: 'daily' | 'weekly' | 'interval';
  dayOfWeek?: number;
  intervalDays?: number;
  scheduleHour: number;
  lastSentAt?: Date;
}

export interface IApiKey {
  _id: Types.ObjectId;
  name: string;
  prefix: string;
  hash: string;
  createdAt: Date;
  createdByEmail?: string;
  lastUsedAt?: Date;
}

export const EMAIL_LANGUAGES = LANGUAGE_CODES;
export type EmailLanguage = Lang;

export interface IOrganization {
  _id: Types.ObjectId;
  name: string;
  contactEmail?: string;
  customerEmails: string[];
  webSearchDefault: WebSearchLevel;
  inviteToken?: string;
  logoUrl?: string;
  color?: string;
  industry?: string;
  activityTheme?: string;
  weeklyPlan?: IWeeklyPlan;
  weeklyPlans?: (IWeeklyPlan & { audience: string })[];
  learning?: IWeeklyLearning;
  weeklyDeadline?: IWeeklyDeadline;
  sites: ISite[];
  workerLogin: WorkerLogin;
  emailLanguage?: EmailLanguage;
  workerLanguage?: EmailLanguage;
  workerReport?: ICompanyReport;
  apiKeys: IApiKey[];
  webhookUrl?: string;
  webhookSecret?: string;
  createdByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

const learningFields = {
  enabled: { type: Boolean, default: true },
  passMark: { type: Number, min: 1, max: 100, default: 60 },
  daysUntilRetest: { type: Number, min: 0, max: 14, default: 2 },
  hoursUntilRetest: { type: Number, min: 0, max: 336, default: 0 },
  channel: { type: String },
  rounds: { type: Number },
  requireApproval: { type: Boolean },
  refresh: { type: Schema.Types.Mixed },
  retestQuestions: { type: Number },
  daysToComplete: { type: Number },
  reminderHoursBefore: { type: Number },
  sendHour: { type: Number },
  lessonMaxWords: { type: Number },
  webSearch: { type: Boolean },
  retestFormat: { type: String },
  lessonMedia: { type: Boolean },
};

const weeklyDeadlineSchema = new Schema<IWeeklyDeadline>(
  {
    daysToComplete: { type: Number, min: 0, max: 14, default: 6 },
    reminderHoursBefore: { type: Number, min: 0, max: 72, default: 24 },
    reportMissed: { type: Boolean, default: true },
  },
  { _id: false },
);

const weeklyPlanFields = {
  enabled: { type: Boolean, default: false },
  daysOfWeek: { type: [Number], default: undefined },
  dayOfWeek: { type: Number, min: 0, max: 6 },
  hour: { type: Number, min: 0, max: 23, default: 8 },
  stationCount: { type: Number, min: 1, max: 12, default: 3 },
  language: { type: String, enum: ['he', 'en'], default: 'he' as const },
  languages: { type: [String], default: undefined },
  notifyWorkers: { type: Boolean, default: true },
  learning: learningFields,
  deadline: { type: weeklyDeadlineSchema, default: undefined },
  openingLesson: { type: String, enum: [...LESSON_STYLES, null], default: null },
  brief: { type: String, trim: true, default: '' },
  weeks: { type: Number, min: 1, max: 26, default: null },
  ownerEmail: { type: String, trim: true, lowercase: true },
  enabledAt: { type: Date },
};

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true },
    customerEmails: { type: [String], default: [] },
    webSearchDefault: { type: String, enum: WEB_SEARCH_LEVELS, default: 'off' },
    inviteToken: { type: String },
    logoUrl: { type: String, trim: true },
    color: { type: String, trim: true, lowercase: true },
    industry: { type: String, trim: true },
    activityTheme: { type: String, trim: true },
    weeklyPlan: { type: new Schema<IWeeklyPlan>(weeklyPlanFields, { _id: false }), default: undefined },
    weeklyPlans: { type: [new Schema<IWeeklyPlan & { audience: string }>({ audience: { type: String, required: true }, ...weeklyPlanFields }, { _id: false })], default: [] },
    learning: { type: new Schema<IWeeklyLearning>(learningFields, { _id: false }), default: undefined },
    weeklyDeadline: { type: weeklyDeadlineSchema, default: undefined },
    sites: {
      type: [new Schema<ISite>({
        name: { type: String, required: true, trim: true },
        departments: { type: [new Schema<IDepartment>({ name: { type: String, required: true, trim: true } })], default: [] },
        contacts: { type: [new Schema<ISiteContact>({ name: { type: String, trim: true, default: '' }, email: { type: String, required: true, trim: true, lowercase: true } }, { _id: false })], default: [] },
      })],
      default: [],
    },
    workerLogin: { type: String, enum: WORKER_LOGINS, default: 'email' },
    emailLanguage: { type: String, enum: EMAIL_LANGUAGES },
    workerLanguage: { type: String, enum: EMAIL_LANGUAGES },
    workerReport: {
      type: new Schema<ICompanyReport>(
        {
          enabled: { type: Boolean, default: false },
          recipients: { type: [String], default: [] },
          frequency: { type: String, enum: ['daily', 'weekly', 'interval'], default: 'weekly' },
          dayOfWeek: { type: Number, min: 0, max: 6 },
          intervalDays: { type: Number, min: 2, max: 14 },
          scheduleHour: { type: Number, min: 0, max: 23, default: 8 },
          lastSentAt: { type: Date },
        },
        { _id: false },
      ),
      default: undefined,
    },
    apiKeys: {
      type: [new Schema<IApiKey>(
        {
          name: { type: String, required: true, trim: true },
          prefix: { type: String, required: true },
          hash: { type: String, required: true, select: false },
          createdAt: { type: Date, default: Date.now },
          createdByEmail: { type: String, trim: true, lowercase: true },
          lastUsedAt: { type: Date },
        },
      )],
      default: [],
    },
    webhookUrl: { type: String, trim: true },
    webhookSecret: { type: String, select: false },
    createdByEmail: { type: String, trim: true, lowercase: true },
  },
  { timestamps: true },
);

organizationSchema.index({ inviteToken: 1 }, { unique: true, partialFilterExpression: { inviteToken: { $type: 'string' } } });
organizationSchema.index({ 'apiKeys.prefix': 1 }, { unique: true, partialFilterExpression: { 'apiKeys.prefix': { $type: 'string' } } });

export function bankKeyOf(organizationId: Types.ObjectId | string | null | undefined): string {
  return organizationId ? String(organizationId) : GENERAL_BANK;
}

export function defaultWebSearchFor(organization: Pick<IOrganization, 'webSearchDefault'> | null): WebSearchLevel {
  return organization ? organization.webSearchDefault : 'gaps';
}

export const Organization = model<IOrganization>('Organization', organizationSchema, 'organizations');
