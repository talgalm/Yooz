export const AGENT_TAB_URL = '/admin/dashboard?tab=aiAgent';

export function agentHomeUrl(bank: string): string {
  return `${AGENT_TAB_URL}&bank=${encodeURIComponent(bank)}`;
}

export function agentRequestUrl(id: string): string {
  return `${AGENT_TAB_URL}&request=${encodeURIComponent(id)}`;
}
