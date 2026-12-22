import { Schema, model, Types } from 'mongoose';
import type { LearningLanguage, Lesson, ProcessKind, RetestStation } from '../services/learning/types';

export interface ILearningPackage {
  _id: Types.ObjectId;
  activityId: Types.ObjectId;
  language: LearningLanguage;
  kind: ProcessKind;
  round: number;
  afterPackageId: Types.ObjectId | null;
  settingsKey: string;
  topics: string[];
  topicKeys: string[];
  lesson: Lesson | null;
  stations: RetestStation[];
  documentIds: string[];
  costUsd: number;
  uses: number;
  createdAt: Date;
  updatedAt: Date;
}

const learningPackageSchema = new Schema<ILearningPackage>(
  {
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
    language: { type: String, enum: ['he', 'en'], required: true },
    kind: { type: String, enum: ['remedial', 'refresh'], required: true },
    round: { type: Number, required: true },
    afterPackageId: { type: Schema.Types.ObjectId, ref: 'LearningPackage', default: null },
    settingsKey: { type: String, required: true },
    topics: { type: [String], default: [] },
    topicKeys: { type: [String], default: [] },
    lesson: { type: Schema.Types.Mixed, default: null },
    stations: { type: Schema.Types.Mixed, default: () => [] },
    documentIds: { type: [String], default: [] },
    costUsd: { type: Number, default: 0 },
    uses: { type: Number, default: 1 },
  },
  { timestamps: true, minimize: false },
);

learningPackageSchema.index({ activityId: 1, language: 1, kind: 1, round: 1, afterPackageId: 1, settingsKey: 1, createdAt: -1 });

export const LearningPackage = model<ILearningPackage>('LearningPackage', learningPackageSchema, 'learning_packages');
