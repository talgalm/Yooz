import { Schema, model, Types } from 'mongoose';

export interface IEmployee {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  name: string;
  email?: string;
  phone?: string;
  language: 'he' | 'en';
  accessToken: string;
  createdAt: Date;
  updatedAt: Date;
}

const employeeSchema = new Schema<IEmployee>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    language: { type: String, enum: ['he', 'en'], default: 'he' },
    accessToken: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

employeeSchema.index({ organizationId: 1, email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
employeeSchema.index({ organizationId: 1, phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });

export const Employee = model<IEmployee>('Employee', employeeSchema, 'employees');
