import { GENERAL_BANK } from './aiAgentApi';

export const COMPANIES_URL = '/admin/dashboard?tab=companies';
export const AGENT_URL = '/admin/dashboard?tab=aiAgent';

export type CompanySection = 'activities' | 'schedule' | 'knowledge' | 'files' | 'workers' | 'agent' | 'settings';

export function companyUrl(bank: string, section?: CompanySection): string {
  const base = bank === GENERAL_BANK ? AGENT_URL : `${COMPANIES_URL}&company=${encodeURIComponent(bank)}`;
  return `${base}${section ? `&section=${section}` : ''}`;
}

export function groupUrl(company: string, group: string, section?: CompanySection, department?: string): string {
  return `${companyUrl(company, section)}&group=${encodeURIComponent(group)}${department ? `&dept=${encodeURIComponent(department)}` : ''}`;
}

export function newActivityUrl(organization: string, audience: string): string {
  return `/admin/activities/new?organization=${encodeURIComponent(organization)}&audience=${encodeURIComponent(audience)}`;
}

export function agentRequestUrl(id: string, bank?: string): string {
  return `${bank === GENERAL_BANK ? AGENT_URL : COMPANIES_URL}&request=${encodeURIComponent(id)}`;
}
