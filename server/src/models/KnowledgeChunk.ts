import { Schema, model, Types } from 'mongoose';

export const KNOWLEDGE_VECTOR_INDEX = 'knowledge_chunks_vector';

export interface IKnowledgeChunk {
  _id: Types.ObjectId;
  bankKey: string;
  documentId: Types.ObjectId;
  index: number;
  text: string;
  page: number | null;
  heading: string;
  embedding: number[];
}

const knowledgeChunkSchema = new Schema<IKnowledgeChunk>({
  bankKey: { type: String, required: true },
  documentId: { type: Schema.Types.ObjectId, ref: 'KnowledgeDocument', required: true },
  index: { type: Number, required: true },
  text: { type: String, required: true },
  page: { type: Number, default: null },
  heading: { type: String, default: '' },
  embedding: { type: [Number], default: [] },
});

knowledgeChunkSchema.index({ bankKey: 1, documentId: 1, index: 1 });

export const KnowledgeChunk = model<IKnowledgeChunk>('KnowledgeChunk', knowledgeChunkSchema, 'knowledge_chunks');
