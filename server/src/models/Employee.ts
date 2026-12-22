import { Schema, model, Types } from 'mongoose';

export interface IEmployee {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  name: string;
  email?: string;
  phone?: string;
  siteId?: Types.ObjectId;
  departmentId?: Types.ObjectId;
  importedAt?: Date;
  language: 'he' | 'en';
  accessToken: string;
  accessTokenExpiresAt?: Date;
  linkSentAt?: Date;
  username?: string;
  passwordHash?: string;
  registeredAt?: Date;
  lastLoginAt?: Date;
  resetTokenHash?: string;
  resetExpiresAt?: Date;
  resetSentAt?: Date;
  disabledAt?: Date;
  tokenVersion?: number;
  claimCodeHash?: string;
  claimExpiresAt?: Date;
  claimAttempts?: number;
  claimSentAt?: Date;
  newTestSmsWeek?: string;
  createdAt: Date;
  updatedAt: Date;
}

const employeeSchema = new Schema<IEmployee>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    siteId: { type: Schema.Types.ObjectId },
    departmentId: { type: Schema.Types.ObjectId },
    importedAt: { type: Date },
    language: { type: String, enum: ['he', 'en'], default: 'he' },
    accessToken: { type: String, required: true, unique: true },
    accessTokenExpiresAt: { type: Date },
    linkSentAt: { type: Date },
    username: { type: String, lowercase: true, trim: true },
    passwordHash: { type: String },
    registeredAt: { type: Date },
    lastLoginAt: { type: Date },
    resetTokenHash: { type: String },
    resetExpiresAt: { type: Date },
    resetSentAt: { type: Date },
    disabledAt: { type: Date },
    tokenVersion: { type: Number, default: 0 },
    claimCodeHash: { type: String },
    claimExpiresAt: { type: Date },
    claimAttempts: { type: Number },
    claimSentAt: { type: Date },
    newTestSmsWeek: { type: String },
  },
  { timestamps: true },
);

employeeSchema.index({ organizationId: 1, email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
employeeSchema.index({ organizationId: 1, phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
employeeSchema.index({ email: 1 }, { partialFilterExpression: { email: { $type: 'string' } } });
employeeSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });
employeeSchema.index({ resetTokenHash: 1 }, { partialFilterExpression: { resetTokenHash: { $type: 'string' } } });

export const Employee = model<IEmployee>('Employee', employeeSchema, 'employees');
