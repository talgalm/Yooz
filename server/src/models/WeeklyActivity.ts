import { Schema, model, Types } from 'mongoose';

export const WEEKLY_STATUSES = ['planned', 'skipped', 'building', 'published', 'failed'] as const;
export type WeeklyStatus = typeof WEEKLY_STATUSES[number];

export const WEEKLY_SOURCES = ['topic', 'new_files', 'gaps', 'bank', 'series'] as const;
export type WeeklySource = typeof WEEKLY_SOURCES[number];

export interface IWeeklyActivity {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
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
  error?: string;
  notified: number;
  startedAt?: Date;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const weeklyActivitySchema = new Schema<IWeeklyActivity>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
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
    error: { type: String },
    notified: { type: Number, default: 0 },
    startedAt: { type: Date },
    publishedAt: { type: Date },
  },
  { timestamps: true },
);

weeklyActivitySchema.index({ organizationId: 1, slot: 1 }, { unique: true });

export const WeeklyActivity = model<IWeeklyActivity>('WeeklyActivity', weeklyActivitySchema, 'weekly_activities');
