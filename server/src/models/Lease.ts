import { Schema, model } from 'mongoose';

export interface ILease {
  _id: string;
  holder: string;
  expiresAt: Date;
  period?: string;
}

const leaseSchema = new Schema<ILease>(
  {
    _id: { type: String, required: true },
    holder: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    period: { type: String },
  },
  { versionKey: false },
);

export const Lease = model<ILease>('Lease', leaseSchema, 'leases');
