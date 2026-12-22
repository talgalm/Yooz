import { Schema, model, Types } from 'mongoose';
import {
  LEARNING_STATUSES,
  type LearningLanguage,
  type LearningLogEntry,
  type LearningSettings,
  type LearningStatus,
  type ExternalAnswer,
  type Lesson,
  type ProcessKind,
  type RetestState,
  type RoundRecord,
  type TopicScore,
} from '../services/learning/types';

export interface ILearningProcess {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  activityId: Types.ObjectId;
  reportId?: Types.ObjectId;
  employeeId?: Types.ObjectId;
  kind: ProcessKind;
  round: number;
  rounds: RoundRecord[];
  refreshOf?: Types.ObjectId;
  externalId?: string;
  external?: { answers: ExternalAnswer[]; completedAt: Date } | null;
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
  lessonReadAt?: Date;
  retest: RetestState;
  packageId?: Types.ObjectId;
  approvedAt?: Date;
  approvedByEmail?: string;
  contactNotifiedAt?: Date;
  contactSkippedAt?: Date;
  adminNotifiedAt?: Date;
  cancelledAt?: Date;
  cancelledByEmail?: string;
  closedAt?: Date;
  lastError?: string;
  sendFailures: number;
  sendRetryAt?: Date;
  aiFailures?: number;
  costCapWaivedAt?: Date;
  costUsd: number;
  log: LearningLogEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const learningProcessSchema = new Schema<ILearningProcess>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true, index: true },
    reportId: { type: Schema.Types.ObjectId, ref: 'Report' },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', index: true },
    kind: { type: String, enum: ['remedial', 'refresh'], default: 'remedial' },
    round: { type: Number, default: 1 },
    rounds: { type: Schema.Types.Mixed, default: () => [] },
    refreshOf: { type: Schema.Types.ObjectId, ref: 'LearningProcess' },
    externalId: { type: String },
    external: { type: Schema.Types.Mixed, default: null },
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
    lessonReadAt: { type: Date },
    retest: { type: Schema.Types.Mixed, default: () => ({ questions: [] }) },
    packageId: { type: Schema.Types.ObjectId, ref: 'LearningPackage' },
    approvedAt: { type: Date },
    approvedByEmail: { type: String },
    contactNotifiedAt: { type: Date },
    contactSkippedAt: { type: Date },
    adminNotifiedAt: { type: Date },
    cancelledAt: { type: Date },
    cancelledByEmail: { type: String },
    closedAt: { type: Date },
    lastError: { type: String },
    sendFailures: { type: Number, default: 0 },
    sendRetryAt: { type: Date },
    aiFailures: { type: Number, default: 0 },
    costCapWaivedAt: { type: Date },
    costUsd: { type: Number, default: 0 },
    log: { type: Schema.Types.Mixed, default: () => [] },
  },
  { timestamps: true, minimize: false },
);

learningProcessSchema.index({ 'retest.activityId': 1 }, { sparse: true });
learningProcessSchema.index({ reportId: 1 }, { unique: true, partialFilterExpression: { reportId: { $type: 'objectId' } } });
learningProcessSchema.index({ refreshOf: 1 }, { unique: true, partialFilterExpression: { refreshOf: { $type: 'objectId' } } });
learningProcessSchema.index({ organizationId: 1, externalId: 1 }, { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } });
learningProcessSchema.index({ activityId: 1, employeeId: 1, createdAt: -1 });
learningProcessSchema.index({ organizationId: 1, updatedAt: -1 });

export const LearningProcess = model<ILearningProcess>('LearningProcess', learningProcessSchema, 'learning_processes');
