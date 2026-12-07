import { Schema, model, Types } from 'mongoose';

export const WEB_SEARCH_LEVELS = ['off', 'gaps', 'allowed'] as const;
export type WebSearchLevel = typeof WEB_SEARCH_LEVELS[number];

export const GENERAL_BANK = 'general';

export interface IWeeklyLearning {
  enabled: boolean;
  passMark: number;
}

export interface IWeeklyPlan {
  enabled: boolean;
  dayOfWeek: number;
  hour: number;
  stationCount: number;
  language: 'he' | 'en';
  notifyWorkers: boolean;
  learning: IWeeklyLearning;
  ownerEmail?: string;
  enabledAt?: Date;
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
  weeklyPlan?: IWeeklyPlan;
  apiKeys: IApiKey[];
  webhookUrl?: string;
  webhookSecret?: string;
  createdByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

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
    weeklyPlan: {
      type: new Schema<IWeeklyPlan>(
        {
          enabled: { type: Boolean, default: false },
          dayOfWeek: { type: Number, min: 0, max: 6, default: 0 },
          hour: { type: Number, min: 0, max: 23, default: 8 },
          stationCount: { type: Number, min: 3, max: 12, default: 5 },
          language: { type: String, enum: ['he', 'en'], default: 'he' },
          notifyWorkers: { type: Boolean, default: true },
          learning: {
            enabled: { type: Boolean, default: true },
            passMark: { type: Number, min: 1, max: 100, default: 60 },
          },
          ownerEmail: { type: String, trim: true, lowercase: true },
          enabledAt: { type: Date },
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
