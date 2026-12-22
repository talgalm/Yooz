import { Schema, model, Types } from 'mongoose';

export const WEEKLY_STATUSES = ['planned', 'skipped', 'building', 'published', 'failed'] as const;
export type WeeklyStatus = typeof WEEKLY_STATUSES[number];

export const WEEKLY_SOURCES = ['topic', 'new_files', 'gaps', 'bank', 'series'] as const;
export type WeeklySource = typeof WEEKLY_SOURCES[number];

export const PREPARE_STATUSES = ['queued', 'building', 'ready', 'failed'] as const;
export type PrepareStatus = typeof PREPARE_STATUSES[number];

export interface IWeeklyPrepare {
  status: PrepareStatus;
  error?: string;
  startedAt?: Date;
  leaseUntil?: Date;
}

export interface IWeeklyActivity {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  audience: string;
  slot: Date;
  publishAt?: Date;
  extra: boolean;
  topic?: string;
  status: WeeklyStatus;
  source?: WeeklySource;
  documentIds: Types.ObjectId[];
  topics: string[];
  materialUpTo?: Date;
  requestId?: Types.ObjectId;
  activityId?: Types.ObjectId;
  prepare?: IWeeklyPrepare;
  error?: string;
  attempts: number;
  retryAt?: Date;
  alertedAt?: Date;
  notified: number;
  notifyAt?: Date;
  startedAt?: Date;
  leaseUntil?: Date;
  publishedAt?: Date;
  dueAt?: Date;
  remindAt?: Date;
  reportMissed?: boolean;
  reminderSentAt?: Date;
  reminded?: number;
  closedAt?: Date;
  missed?: number;
  reportedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const weeklyActivitySchema = new Schema<IWeeklyActivity>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    audience: { type: String, default: '' },
    slot: { type: Date, required: true },
    publishAt: { type: Date },
    extra: { type: Boolean, default: false },
    topic: { type: String, trim: true },
    status: { type: String, enum: WEEKLY_STATUSES, default: 'planned', index: true },
    source: { type: String, enum: WEEKLY_SOURCES },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'KnowledgeDocument' }],
    topics: { type: [String], default: [] },
    materialUpTo: { type: Date },
    requestId: { type: Schema.Types.ObjectId, ref: 'GenerationRequest' },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity' },
    prepare: {
      type: new Schema<IWeeklyPrepare>(
        {
          status: { type: String, enum: PREPARE_STATUSES, required: true },
          error: { type: String },
          startedAt: { type: Date },
          leaseUntil: { type: Date },
        },
        { _id: false },
      ),
      default: undefined,
    },
    error: { type: String },
    attempts: { type: Number, default: 0 },
    retryAt: { type: Date },
    alertedAt: { type: Date },
    notified: { type: Number, default: 0 },
    notifyAt: { type: Date },
    startedAt: { type: Date },
    leaseUntil: { type: Date },
    publishedAt: { type: Date },
    dueAt: { type: Date },
    remindAt: { type: Date },
    reportMissed: { type: Boolean },
    reminderSentAt: { type: Date },
    reminded: { type: Number },
    closedAt: { type: Date },
    missed: { type: Number },
    reportedAt: { type: Date },
  },
  { timestamps: true },
);

weeklyActivitySchema.index({ organizationId: 1, audience: 1, slot: 1 }, { unique: true });
weeklyActivitySchema.index({ dueAt: 1 }, { partialFilterExpression: { dueAt: { $type: 'date' } } });

export const WeeklyActivity = model<IWeeklyActivity>('WeeklyActivity', weeklyActivitySchema, 'weekly_activities');
