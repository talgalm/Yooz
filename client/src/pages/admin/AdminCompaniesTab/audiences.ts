import type { Organization } from '../AdminAiAgentTab/aiAgentApi';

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

export function parentAudience(company: Pick<Organization, 'sites'>, audience: string): string | null {
  const [kind, id] = audience.split(':');
  if (kind !== 'dept') return null;
  const site = company.sites?.find((s) => s.departments.some((d) => d._id === id));
  return site ? `site:${site._id}` : null;
}

export function filesFor<T extends { audience?: string; hiddenIn?: string[] }>(documents: T[], company: Pick<Organization, 'sites'>, audience: string): T[] {
  const parent = parentAudience(company, audience);
  return documents.filter((d) => (d.audience ?? WHOLE_COMPANY) === audience || (parent !== null && d.audience === parent && !(d.hiddenIn ?? []).includes(audience)));
}
