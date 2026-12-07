import { Schema, model, Types } from 'mongoose';

export const KNOWLEDGE_SOURCES = ['test', 'retest', 'refresh', 'weekly', 'activity', 'external'] as const;
export type KnowledgeSource = typeof KNOWLEDGE_SOURCES[number];

export interface IKnowledgeRecord {
  _id: Types.ObjectId;
  key: string;
  organizationId: Types.ObjectId;
  employeeId: Types.ObjectId;
  activityId?: Types.ObjectId;
  processId?: Types.ObjectId;
  source: KnowledgeSource;
  topic: string;
  correct: number;
  total: number;
  percent: number;
  at: Date;
  createdAt: Date;
  updatedAt: Date;
}

const knowledgeRecordSchema = new Schema<IKnowledgeRecord>(
  {
    key: { type: String, required: true, unique: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity' },
    processId: { type: Schema.Types.ObjectId, ref: 'LearningProcess' },
    source: { type: String, enum: KNOWLEDGE_SOURCES, required: true },
    topic: { type: String, required: true, trim: true },
    correct: { type: Number, required: true },
    total: { type: Number, required: true },
    percent: { type: Number, required: true },
    at: { type: Date, required: true },
  },
  { timestamps: true },
);

knowledgeRecordSchema.index({ organizationId: 1, employeeId: 1, at: 1 });
knowledgeRecordSchema.index({ organizationId: 1, topic: 1 });

export const KnowledgeRecord = model<IKnowledgeRecord>('KnowledgeRecord', knowledgeRecordSchema, 'knowledge_records');
