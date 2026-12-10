import { Schema, model, Types } from 'mongoose';

export const WEB_SEARCH_LEVELS = ['off', 'gaps', 'allowed'] as const;
export type WebSearchLevel = typeof WEB_SEARCH_LEVELS[number];

export const GENERAL_BANK = 'general';

export interface IOrganization {
  _id: Types.ObjectId;
  name: string;
  contactEmail?: string;
  customerEmails: string[];
  webSearchDefault: WebSearchLevel;
  createdByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true },
    customerEmails: { type: [String], default: [] },
    webSearchDefault: { type: String, enum: WEB_SEARCH_LEVELS, default: 'off' },
    createdByEmail: { type: String, trim: true, lowercase: true },
  },
  { timestamps: true },
);

export function bankKeyOf(organizationId: Types.ObjectId | string | null | undefined): string {
  return organizationId ? String(organizationId) : GENERAL_BANK;
}

export function defaultWebSearchFor(organization: Pick<IOrganization, 'webSearchDefault'> | null): WebSearchLevel {
  return organization ? organization.webSearchDefault : 'gaps';
}

export const Organization = model<IOrganization>('Organization', organizationSchema, 'organizations');
