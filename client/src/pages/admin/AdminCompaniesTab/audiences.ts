import type { DepartmentTopic, Organization } from '../AdminAiAgentTab/aiAgentApi';

export const WHOLE_COMPANY = '';

export interface AudienceOption {
  value: string;
  label: string;
}

export interface AudienceGroup {
  site: string;
  options: AudienceOption[];
}

export interface AudienceLabels {
  whole: string;
}

export const hasStructure = (company: Pick<Organization, 'sites'>): boolean => (company.sites?.length ?? 0) > 0;

export function audienceGroups(company: Pick<Organization, 'sites'>): AudienceGroup[] {
  return (company.sites ?? []).map((site) => ({
    site: site.name,
    options: [
      { value: `site:${site._id}`, label: site.name },
      ...site.departments.map((department) => ({ value: `dept:${department._id}`, label: `${site.name} - ${department.name}` })),
    ],
  }));
}

export function audienceLabel(company: Pick<Organization, 'sites'>, audience: string | undefined, labels: AudienceLabels): string {
  const option = audienceGroups(company).flatMap((group) => group.options).find((o) => o.value === (audience ?? WHOLE_COMPANY));
  return option?.label ?? labels.whole;
}

export function placementLabel(company: Pick<Organization, 'sites'>, siteId: string | null, departmentId: string | null): string | null {
  const site = company.sites?.find((s) => s._id === siteId);
  if (!site) return null;
  const department = site.departments.find((d) => d._id === departmentId);
  return department ? `${site.name} - ${department.name}` : site.name;
}

export function placeOf(company: Pick<Organization, 'sites'>, audience: string): string | null {
  const [kind, id] = audience.split(':');
  for (const site of company.sites ?? []) {
    if (kind === 'site' && site._id === id) return site.name;
    const department = site.departments.find((d) => d._id === id);
    if (kind === 'dept' && department) return `${department.name} · ${site.name}`;
  }
  return null;
}

export function parentAudience(company: Pick<Organization, 'sites'>, audience: string): string | null {
  const [kind, id] = audience.split(':');
  if (kind !== 'dept') return null;
  const site = company.sites?.find((s) => s.departments.some((d) => d._id === id));
  return site ? `site:${site._id}` : null;
}

export function reportRecipients(company: Pick<Organization, 'sites' | 'contactEmail'>, audience: string): string[] | null {
  if (audience === WHOLE_COMPANY) return null;
  const [kind, id] = audience.split(':');
  const site = (company.sites ?? []).find((s) => (kind === 'site' ? s._id === id : s.departments.some((d) => d._id === id)));
  const own = (site?.contacts ?? []).map((contact) => contact.email);
  if (own.length > 0) return own;
  return company.contactEmail ? [company.contactEmail] : [];
}

export function audiencesWithin(company: Pick<Organization, 'sites'>, audience: string): string[] {
  const site = company.sites?.find((s) => `site:${s._id}` === audience);
  return site ? [audience, ...site.departments.map((d) => `dept:${d._id}`)] : [audience];
}

export function departmentIdsOf(company: Pick<Organization, 'sites'>, audience: string): string[] | null {
  const [kind, id] = audience.split(':');
  if (kind === 'dept') return [id];
  if (kind === 'site') return company.sites?.find((s) => s._id === id)?.departments.map((d) => d._id) ?? [];
  return null;
}

type Placed = { status?: string; topics: string[]; departmentTopics?: DepartmentTopic[]; assignedDepartments?: string[] };

export function filesFor<T extends Placed>(documents: T[], company: Pick<Organization, 'sites'>, audience: string): T[] {
  const ids = departmentIdsOf(company, audience);
  if (!ids) return documents;
  return documents.flatMap((doc) => {
    const picked = new Set((doc.departmentTopics ?? []).filter((entry) => ids.includes(entry.departmentId)).map((entry) => entry.topic));
    const topics = doc.topics.filter((topic) => picked.has(topic));
    return topics.length > 0 ? [{ ...doc, topics }] : [];
  });
}

export function assigningTopics(documents: Placed[], departmentIds: string[]): boolean {
  return documents.some((doc) => doc.status === 'ready' && doc.topics.length > 0 && departmentIds.some((id) => !(doc.assignedDepartments ?? []).includes(id)));
}
