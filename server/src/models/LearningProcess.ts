import { Schema, model, Types } from 'mongoose';
import {
  LEARNING_STATUSES,
  type LearningLanguage,
  type LearningLogEntry,
  type LearningSettings,
  type LearningStatus,
  type Lesson,
  type RetestState,
  type TopicScore,
} from '../services/learning/types';

export interface ILearningProcess {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  activityId: Types.ObjectId;
  reportId: Types.ObjectId;
  employeeId?: Types.ObjectId;
  status: LearningStatus;
  analyzeAfter: Date;
  lockedUntil?: Date;
  language: LearningLanguage;
  settings: LearningSettings;
  firstScore?: number;
  answeredCount?: number;
  topics: TopicScore[];
  documentIds: string[];
  lesson: Lesson | null;
  lessonSentAt?: Date;
  lessonOpenedAt?: Date;
  retest: RetestState;
  approvedAt?: Date;
  approvedByEmail?: string;
  contactNotifiedAt?: Date;
  adminNotifiedAt?: Date;
  cancelledAt?: Date;
  cancelledByEmail?: string;
  closedAt?: Date;
  lastError?: string;
  sendFailures: number;
  costUsd: number;
  log: LearningLogEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const learningProcessSchema = new Schema<ILearningProcess>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true, index: true },
    reportId: { type: Schema.Types.ObjectId, ref: 'Report', required: true, unique: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', index: true },
    status: { type: String, enum: LEARNING_STATUSES, default: 'pending', index: true },
    analyzeAfter: { type: Date, required: true },
    lockedUntil: { type: Date },
    language: { type: String, enum: ['he', 'en'], default: 'he' },
    settings: { type: Schema.Types.Mixed, required: true },
    firstScore: { type: Number },
    answeredCount: { type: Number },
    topics: { type: Schema.Types.Mixed, default: () => [] },
    documentIds: { type: [String], default: [] },
    lesson: { type: Schema.Types.Mixed, default: null },
    lessonSentAt: { type: Date },
    lessonOpenedAt: { type: Date },
    retest: { type: Schema.Types.Mixed, default: () => ({ questions: [] }) },
    approvedAt: { type: Date },
    approvedByEmail: { type: String },
    contactNotifiedAt: { type: Date },
    adminNotifiedAt: { type: Date },
    cancelledAt: { type: Date },
    cancelledByEmail: { type: String },
    closedAt: { type: Date },
    lastError: { type: String },
    sendFailures: { type: Number, default: 0 },
    costUsd: { type: Number, default: 0 },
    log: { type: Schema.Types.Mixed, default: () => [] },
  },
  { timestamps: true, minimize: false },
);

learningProcessSchema.index({ 'retest.activityId': 1 }, { sparse: true });

export const LearningProcess = model<ILearningProcess>('LearningProcess', learningProcessSchema, 'learning_processes');
