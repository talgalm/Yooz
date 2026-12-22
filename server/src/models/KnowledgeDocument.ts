import { Schema, model, Types } from 'mongoose';

export const DOCUMENT_KINDS = ['pdf', 'docx', 'pptx', 'text', 'url'] as const;
export type KnowledgeDocumentKind = typeof DOCUMENT_KINDS[number];
export type KnowledgeDocumentStatus = 'processing' | 'ready' | 'failed';
export type TopicPick = 'ai' | 'manual';

export interface IDepartmentTopic {
  departmentId: Types.ObjectId;
  topic: string;
  by: TopicPick;
}

export interface IKnowledgeDocument {
  _id: Types.ObjectId;
  bankKey: string;
  organizationId: Types.ObjectId | null;
  audience: string;
  hiddenIn: string[];
  title: string;
  kind: KnowledgeDocumentKind;
  fileName?: string;
  fileUrl?: string;
  sourceUrl?: string;
  text: string;
  wordCount: number;
  chunkCount: number;
  topics: string[];
  departmentTopics: IDepartmentTopic[];
  parkedTopics?: IDepartmentTopic[];
  assignedDepartments: Types.ObjectId[];
  tags: string[];
  status: KnowledgeDocumentStatus;
  error?: string;
  readNotes?: string[];
  leaseUntil?: Date;
  costUsd: number;
  uploadedByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

const knowledgeDocumentSchema = new Schema<IKnowledgeDocument>(
  {
    bankKey: { type: String, required: true, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
    audience: { type: String, default: '' },
    hiddenIn: { type: [String], default: [] },
    title: { type: String, required: true, trim: true },
    kind: { type: String, enum: DOCUMENT_KINDS, required: true },
    fileName: { type: String },
    fileUrl: { type: String },
    sourceUrl: { type: String },
    text: { type: String, default: '', select: false },
    wordCount: { type: Number, default: 0 },
    chunkCount: { type: Number, default: 0 },
    topics: { type: [String], default: [] },
    departmentTopics: {
      type: [new Schema<IDepartmentTopic>({ departmentId: { type: Schema.Types.ObjectId, required: true }, topic: { type: String, required: true }, by: { type: String, enum: ['ai', 'manual'], required: true } }, { _id: false })],
      default: [],
    },
    parkedTopics: {
      type: [new Schema<IDepartmentTopic>({ departmentId: { type: Schema.Types.ObjectId, required: true }, topic: { type: String, required: true }, by: { type: String, enum: ['ai', 'manual'], required: true } }, { _id: false })],
      default: undefined,
    },
    assignedDepartments: { type: [Schema.Types.ObjectId], default: [] },
    tags: { type: [String], default: [] },
    status: { type: String, enum: ['processing', 'ready', 'failed'], default: 'processing' },
    error: { type: String },
    readNotes: { type: [String], default: undefined },
    leaseUntil: { type: Date },
    costUsd: { type: Number, default: 0 },
    uploadedByEmail: { type: String, trim: true, lowercase: true },
  },
  { timestamps: true },
);

export const KnowledgeDocument = model<IKnowledgeDocument>('KnowledgeDocument', knowledgeDocumentSchema, 'knowledge_documents');
