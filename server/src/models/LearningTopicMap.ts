import { Schema, model, Types } from 'mongoose';
import type { LearningLanguage } from '../services/learning/types';

export interface ITopicMapEntry {
  key: string;
  text: string;
  topic: string;
}

export interface ILearningTopicMap {
  _id: Types.ObjectId;
  activityId: Types.ObjectId;
  language: LearningLanguage;
  entries: ITopicMapEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const learningTopicMapSchema = new Schema<ILearningTopicMap>(
  {
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
    language: { type: String, enum: ['he', 'en'], required: true },
    entries: { type: Schema.Types.Mixed, default: () => [] },
  },
  { timestamps: true, minimize: false },
);

learningTopicMapSchema.index({ activityId: 1, language: 1 }, { unique: true });

export const LearningTopicMap = model<ILearningTopicMap>('LearningTopicMap', learningTopicMapSchema, 'learning_topic_maps');
