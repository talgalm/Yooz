import type { Types } from 'mongoose';
import type { IOrganization, ISite, ISiteContact } from '../models';

export const MAX_SITE_CONTACTS = 10;
const MAX_CONTACT_NAME = 80;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ContactInput = { name?: unknown; email?: unknown };
type SitesHolder = { sites?: (Pick<ISite, '_id' | 'departments'> & { contacts?: ISiteContact[] })[] };
type ContactsHolder = SitesHolder & Pick<IOrganization, 'contactEmail'>;

export function parseSiteContacts(raw: unknown): ISiteContact[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_SITE_CONTACTS) return null;
  const contacts: ISiteContact[] = [];
  for (const input of raw as ContactInput[]) {
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    const name = typeof input?.name === 'string' ? input.name.trim().slice(0, MAX_CONTACT_NAME) : '';
    if (!EMAIL_RE.test(email)) return null;
    if (!contacts.some((contact) => contact.email === email)) contacts.push({ name, email });
  }
  return contacts;
}

export function siteOf<T extends SitesHolder>(organization: T | null | undefined, siteId: Types.ObjectId | string | null | undefined): NonNullable<T['sites']>[number] | null {
  if (!organization || !siteId) return null;
  return (organization.sites ?? []).find((site) => String(site._id) === String(siteId)) ?? null;
}

export function siteContactEmails(organization: SitesHolder | null | undefined, siteId: Types.ObjectId | string | null | undefined): string[] {
  return (siteOf(organization, siteId)?.contacts ?? []).map((contact) => contact.email);
}

export function contactsOfSite(organization: ContactsHolder | null | undefined, siteId: Types.ObjectId | string | null | undefined): string[] {
  const own = siteContactEmails(organization, siteId);
  if (own.length > 0) return own;
  return organization?.contactEmail ? [organization.contactEmail] : [];
}

export function siteIdOfAudience(organization: SitesHolder, audience: string): string | null {
  const [kind, id] = audience.split(':');
  if (kind === 'site') return id ?? null;
  if (kind !== 'dept') return null;
  const site = (organization.sites ?? []).find((s) => s.departments.some((d) => String(d._id) === id));
  return site ? String(site._id) : null;
}
