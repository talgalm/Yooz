import { Types } from 'mongoose';
import type { IEmployee, ISite, ISiteContact } from '../models';

export const WHOLE_COMPANY = '';

type Structure = { sites?: (Pick<ISite, '_id' | 'name' | 'departments'> & { contacts?: ISiteContact[] })[] };
type Placement = Pick<IEmployee, 'siteId' | 'departmentId'>;

export const siteAudience = (siteId: Types.ObjectId | string): string => `site:${siteId}`;
export const departmentAudience = (departmentId: Types.ObjectId | string): string => `dept:${departmentId}`;

export function audienceOf(employee: Placement): string {
  if (employee.departmentId) return departmentAudience(employee.departmentId);
  if (employee.siteId) return siteAudience(employee.siteId);
  return WHOLE_COMPANY;
}

export function audiencesOf(employee: Placement): string[] {
  return [
    ...(employee.departmentId ? [departmentAudience(employee.departmentId)] : []),
    ...(employee.siteId ? [siteAudience(employee.siteId)] : []),
    WHOLE_COMPANY,
  ];
}

export function validAudience(organization: Structure, value: unknown): string | null {
  if (value === undefined || value === null || value === WHOLE_COMPANY) return WHOLE_COMPANY;
  if (typeof value !== 'string') return null;
  const [kind, id] = value.split(':');
  const sites = organization.sites ?? [];
  if (kind === 'site' && sites.some((site) => String(site._id) === id)) return value;
  if (kind === 'dept' && sites.some((site) => site.departments.some((department) => String(department._id) === id))) return value;
  return null;
}

export function placementFor(organization: Structure, siteId: unknown, departmentId: unknown): Placement | null {
  if (!siteId) return departmentId ? null : {};
  const site = (organization.sites ?? []).find((s) => String(s._id) === String(siteId));
  if (!site) return null;
  if (!departmentId) return { siteId: site._id };
  const department = site.departments.find((d) => String(d._id) === String(departmentId));
  return department ? { siteId: site._id, departmentId: department._id } : null;
}

export function placementOfUnit(organization: Structure, unitId: unknown): Placement | null {
  if (typeof unitId !== 'string' || !unitId) return null;
  for (const site of organization.sites ?? []) {
    if (String(site._id) === unitId) return { siteId: site._id };
    const department = site.departments.find((d) => String(d._id) === unitId);
    if (department) return { siteId: site._id, departmentId: department._id };
  }
  return null;
}

export function workersOf(audience: string): Record<string, Types.ObjectId | null> {
  const [kind, id] = audience.split(':');
  if (kind === 'site' && Types.ObjectId.isValid(id)) return { siteId: new Types.ObjectId(id) };
  if (kind === 'dept' && Types.ObjectId.isValid(id)) return { departmentId: new Types.ObjectId(id) };
  return {};
}

export function audienceName(organization: Structure, audience: string): string | null {
  const [kind, id] = audience.split(':');
  for (const site of organization.sites ?? []) {
    if (kind === 'site' && String(site._id) === id) return site.name;
    const department = site.departments.find((d) => String(d._id) === id);
    if (kind === 'dept' && department) return `${site.name} - ${department.name}`;
  }
  return null;
}

export function parentAudience(organization: Structure, audience: string): string | null {
  const [kind, id] = audience.split(':');
  if (kind !== 'dept') return null;
  const site = (organization.sites ?? []).find((s) => s.departments.some((d) => String(d._id) === id));
  return site ? siteAudience(site._id) : null;
}

type PlacedDocument = { audience?: string; hiddenIn?: string[] };

export const documentReaches = (doc: PlacedDocument, audience: string, parent: string | null): boolean =>
  (doc.audience ?? WHOLE_COMPANY) === audience || (parent !== null && doc.audience === parent && !(doc.hiddenIn ?? []).includes(audience));

export function documentsOf(organization: Structure, audience: string): Record<string, unknown> {
  const parent = parentAudience(organization, audience);
  return parent ? { $or: [{ audience }, { audience: parent, hiddenIn: { $ne: audience } }] } : { audience };
}

const MAX_UNITS = 50;
const MAX_UNIT_NAME = 60;

type UnitInput = { _id?: unknown; name?: unknown };
type SiteInput = UnitInput & { departments?: unknown };

const unitName = (value: unknown): string => (typeof value === 'string' ? value.trim().slice(0, MAX_UNIT_NAME) : '');
const keptId = (raw: unknown, known: Set<string>): Types.ObjectId => (typeof raw === 'string' && known.has(raw) ? new Types.ObjectId(raw) : new Types.ObjectId());

export function parseStructure(current: Structure, raw: unknown) {
  if (!Array.isArray(raw) || raw.length > MAX_UNITS) return null;
  const sites = current.sites ?? [];
  const knownSites = new Set(sites.map((site) => String(site._id)));
  const knownDepartments = new Set(sites.flatMap((site) => site.departments.map((d) => String(d._id))));
  const next: Pick<ISite, '_id' | 'name' | 'departments' | 'contacts'>[] = [];
  for (const input of raw as SiteInput[]) {
    const name = unitName(input?.name);
    const departments = Array.isArray(input?.departments) ? (input.departments as UnitInput[]) : [];
    if (!name || departments.length > MAX_UNITS) return null;
    const parsed = departments.map((d) => ({ _id: keptId(d?._id, knownDepartments), name: unitName(d?.name) }));
    if (parsed.some((d) => !d.name)) return null;
    const _id = keptId(input._id, knownSites);
    const contacts = sites.find((site) => String(site._id) === String(_id))?.contacts ?? [];
    next.push({ _id, name, departments: parsed, contacts });
  }
  const ids = [...next.map((s) => String(s._id)), ...next.flatMap((s) => s.departments.map((d) => String(d._id)))];
  if (new Set(ids).size !== ids.length) return null;
  const keptIds = new Set(ids);
  return {
    sites: next,
    removedSites: sites.filter((site) => !keptIds.has(String(site._id))).map((site) => site._id),
    removedDepartments: sites.flatMap((site) => site.departments).filter((d) => !keptIds.has(String(d._id))).map((d) => d._id),
  };
}

export function belongsTo(employee: Placement, audience: string): boolean {
  return audience === WHOLE_COMPANY || audience === audienceOf(employee) || (Boolean(employee.siteId) && audience === siteAudience(employee.siteId!));
}

export function audiencesWithin(organization: Structure, audience: string): string[] {
  const site = (organization.sites ?? []).find((s) => siteAudience(s._id) === audience);
  return site ? [audience, ...site.departments.map((d) => departmentAudience(d._id))] : [audience];
}
