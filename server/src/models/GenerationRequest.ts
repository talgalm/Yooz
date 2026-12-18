import { Schema, model, Types } from 'mongoose';
import {
  REQUEST_MODES,
  REQUEST_STATUSES,
  type DraftActivity,
  type Evidence,
  type GenerationPlan,
  type LogEntry,
  type Progress,
  type RequestAnalysis,
  type RequestMode,
  type RequestSettings,
  type RequestStatus,
  type TopicCoverage,
} from '../services/aiAgent/types';

export interface IGenerationRequest {
  _id: Types.ObjectId;
  requestedByEmail: string;
  bankKey: string;
  organizationId: Types.ObjectId | null;
  mode: RequestMode;
  prompt: string;
  settings: RequestSettings;
  status: RequestStatus;
  progress: Progress;
  topics: string[];
  analysis: RequestAnalysis | null;
  evidence: Evidence[];
  coverage: TopicCoverage[];
  plan: GenerationPlan | null;
  drafts: DraftActivity[];
  log: LogEntry[];
  actions: number;
  costUsd: number;
  activityIds: Types.ObjectId[];
  saving: boolean;
  stopReason?: string;
  error?: string;
  startedAt?: Date;
  finishedAt?: Date;
  leaseUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const generationRequestSchema = new Schema<IGenerationRequest>(
  {
    requestedByEmail: { type: String, required: true, lowercase: true, trim: true },
    bankKey: { type: String, required: true, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
    mode: { type: String, enum: REQUEST_MODES, required: true },
    prompt: { type: String, required: true },
    settings: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: REQUEST_STATUSES, default: 'pending', index: true },
    progress: { type: Schema.Types.Mixed, default: () => ({ step: 'pending' }) },
    topics: { type: [String], default: [] },
    analysis: { type: Schema.Types.Mixed, default: null },
    evidence: { type: Schema.Types.Mixed, default: () => [] },
    coverage: { type: Schema.Types.Mixed, default: () => [] },
    plan: { type: Schema.Types.Mixed, default: null },
    drafts: { type: Schema.Types.Mixed, default: () => [] },
    log: { type: Schema.Types.Mixed, default: () => [] },
    actions: { type: Number, default: 0 },
    costUsd: { type: Number, default: 0 },
    activityIds: [{ type: Schema.Types.ObjectId, ref: 'Activity' }],
    saving: { type: Boolean, default: false },
    stopReason: { type: String },
    error: { type: String },
    startedAt: { type: Date },
    finishedAt: { type: Date },
    leaseUntil: { type: Date },
  },
  { timestamps: true, minimize: false },
);

export const GenerationRequest = model<IGenerationRequest>('GenerationRequest', generationRequestSchema, 'generation_requests');
