export const COMPANIES_URL = '/admin/dashboard?tab=companies';

export type CompanySection = 'activities' | 'schedule' | 'knowledge' | 'files' | 'workers' | 'agent' | 'settings';

export function companyUrl(bank: string, section?: CompanySection): string {
  return `${COMPANIES_URL}&company=${encodeURIComponent(bank)}${section ? `&section=${section}` : ''}`;
}

export function agentRequestUrl(id: string): string {
  return `${COMPANIES_URL}&request=${encodeURIComponent(id)}`;
}
