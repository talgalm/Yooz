import { Request } from 'express';
import { Types } from 'mongoose';
import { Activity, Game, Station, Mission, Organization, User } from '../models';

type OwnedDoc = { createdByEmail?: string; managerEmail?: string };
type ModuleView = { module?: { items?: Array<{ type?: string; ref?: unknown }>; missionRef?: unknown } };
export type ModuleRef = { type: string; ref: string };

const REF_LABELS: Record<string, string> = { game: 'Game', station: 'Station', mission: 'Mission' };

export function isCustomerRole(req: Request): boolean {
  return req.admin?.role === 'customer';
}

export function customerOwnerEmail(req: Request): string | null {
  if (!req.admin?.email) return null;
  return req.admin.email.toLowerCase().trim();
}

export function customerMongoFilter(req: Request): Record<string, unknown> {
  if (!isCustomerRole(req)) return {};
  const email = customerOwnerEmail(req);
  if (!email) return { _id: { $exists: false } };
  const managerEmail = new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  return { $or: [{ createdByEmail: email }, { managerEmail }] };
}

export function customerOwnsDoc(req: Request, doc: OwnedDoc | null | undefined): boolean {
  if (!doc) return false;
  if (!isCustomerRole(req)) return true;
  const email = customerOwnerEmail(req);
  if (!email) return false;
  return doc.createdByEmail === email || doc.managerEmail?.toLowerCase() === email;
}

export async function customerOrganizationIds(req: Request): Promise<string[] | null> {
  if (!isCustomerRole(req)) return null;
  const email = customerOwnerEmail(req);
  if (!email) return [];
  const organizations = await Organization.find({ customerEmails: email }, { _id: 1 }).lean();
  return organizations.map((o) => String(o._id));
}

export async function customerActivityFilter(req: Request): Promise<Record<string, unknown>> {
  const scope = customerMongoFilter(req);
  const own = scope.$or;
  if (!Array.isArray(own)) return scope;
  const organizations = (await customerOrganizationIds(req)) ?? [];
  if (organizations.length === 0) return scope;
  return { $or: [...own, { organizationId: { $in: organizations.map((id) => new Types.ObjectId(id)) } }] };
}

export async function customerCanOpenActivity(
  req: Request,
  activity: { createdByEmail?: string; managerEmail?: string; organizationId?: unknown } | null | undefined,
): Promise<boolean> {
  if (!activity) return false;
  if (customerOwnsDoc(req, activity)) return true;
  if (!activity.organizationId) return false;
  const organizations = await customerOrganizationIds(req);
  return organizations?.includes(String(activity.organizationId)) ?? false;
}

export async function companyColleagueEmails(req: Request): Promise<string[]> {
  const email = customerOwnerEmail(req);
  if (!isCustomerRole(req) || !email) return [];
  const organizations = await Organization.find({ customerEmails: email }, { customerEmails: 1 }).lean();
  const listed = [...new Set(organizations.flatMap((o) => o.customerEmails ?? []).map((e) => e.toLowerCase().trim()))];
  if (listed.length === 0) return [];
  const customers = await User.find({ email: { $in: listed }, role: 'customer' }, { email: 1 }).lean();
  return customers.map((u) => u.email.toLowerCase());
}

export function madeByColleague(item: OwnedDoc, colleagues: string[]): boolean {
  const creator = item.createdByEmail?.toLowerCase().trim();
  return Boolean(creator) && colleagues.includes(creator as string);
}

async function customerMayEdit(req: Request, item: OwnedDoc | null | undefined, colleagues: () => Promise<string[]>): Promise<boolean> {
  if (!item) return false;
  if (customerOwnsDoc(req, item)) return true;
  return madeByColleague(item, await colleagues());
}

export async function customerCanEditItem(req: Request, item: OwnedDoc | null | undefined): Promise<boolean> {
  return customerMayEdit(req, item, () => companyColleagueEmails(req));
}

export async function customerCanOpenItem(
  req: Request,
  item: { _id: Types.ObjectId; createdByEmail?: string; managerEmail?: string } | null | undefined,
): Promise<boolean> {
  if (!item) return false;
  if (await customerCanEditItem(req, item)) return true;
  const organizations = await customerOrganizationIds(req);
  if (!organizations?.length) return false;
  const used = await Activity.exists({
    organizationId: { $in: organizations.map((id) => new Types.ObjectId(id)) },
    $or: [{ 'module.items.ref': item._id }, { 'module.missionRef': item._id }],
  });
  return Boolean(used);
}

export async function customerCompanyFor(req: Request, organizationId: unknown): Promise<string | null> {
  if (!isCustomerRole(req) || typeof organizationId !== 'string') return null;
  return (await customerOrganizationIds(req))?.includes(organizationId) ? organizationId : null;
}

export function customerTakesManagerSeat(req: Request, existing: OwnedDoc, managerEmail: unknown): boolean {
  if (!isCustomerRole(req)) return false;
  const email = customerOwnerEmail(req);
  if (!email || typeof managerEmail !== 'string' || managerEmail.trim().toLowerCase() !== email) return false;
  return existing.createdByEmail !== email && existing.managerEmail?.trim().toLowerCase() !== email;
}

export function createdByEmailForNewResource(req: Request): string {
  return customerOwnerEmail(req) || 'unknown';
}

const refKey = (type: unknown, ref: unknown) => `${String(type ?? '')}:${String(ref)}`;

export function newModuleRefs(moduleConfig: unknown, activity?: ModuleView | null): ModuleRef[] {
  if (!moduleConfig || typeof moduleConfig !== 'object') return [];
  const mod = moduleConfig as { missionRef?: unknown; items?: unknown };
  const existing = new Set<string>();
  for (const item of activity?.module?.items || []) {
    if (item?.ref) existing.add(refKey(item.type, item.ref));
  }
  if (activity?.module?.missionRef) existing.add(refKey('mission', activity.module.missionRef));

  const requested: ModuleRef[] = [];
  for (const item of Array.isArray(mod.items) ? mod.items : []) {
    const candidate = item as { type?: unknown; ref?: unknown } | null;
    if (!candidate?.ref) continue;
    requested.push({ type: String(candidate.type ?? ''), ref: String(candidate.ref) });
  }
  if (mod.missionRef) requested.push({ type: 'mission', ref: String(mod.missionRef) });

  const seen = new Set<string>();
  return requested.filter(({ type, ref }) => {
    const key = refKey(type, ref);
    if (existing.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function moduleItemOwner(type: string, ref: string): Promise<OwnedDoc | null> {
  if (!Types.ObjectId.isValid(ref)) return null;
  const owner = { createdByEmail: 1 };
  if (type === 'game') return Game.findById(ref, owner).lean();
  if (type === 'station') return Station.findById(ref, owner).lean();
  if (type === 'mission') return Mission.findById(ref, owner).lean();
  return null;
}

export async function assertModuleOwnedByCustomer(
  req: Request,
  moduleConfig: unknown,
  activity?: ModuleView | null,
): Promise<string | null> {
  if (!isCustomerRole(req)) return null;
  if (!customerOwnerEmail(req)) return 'Unauthorized';

  let colleagues: Promise<string[]> | null = null;
  const loadColleagues = () => (colleagues ??= companyColleagueEmails(req));
  for (const { type, ref } of newModuleRefs(moduleConfig, activity)) {
    const item = await moduleItemOwner(type, ref);
    if (!(await customerMayEdit(req, item, loadColleagues))) {
      return `${REF_LABELS[type] ?? 'Module'} reference not found or access denied`;
    }
  }
  return null;
}
