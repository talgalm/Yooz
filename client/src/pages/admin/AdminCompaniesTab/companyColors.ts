export const COMPANY_COLORS = ['#1e3a5f', '#1d6646', '#7a2e5a', '#8a3f10', '#0e5867', '#962a2a', '#45511a', '#2e3440'] as const;

const COLOURFUL = COMPANY_COLORS.filter((color) => color !== '#2e3440');

export const COVER_SUBTEXT_ALPHA = 0.8;

export const YOOZ_COVER = 'linear-gradient(135deg, #6c5ce7 0%, #8b2fc9 100%)';

function hashOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

export function companyColor(company: { _id: string; color?: string }): string {
  return company.color || COLOURFUL[hashOf(company._id) % COLOURFUL.length];
}

export function nextCompanyColor(companies: { _id: string; color?: string }[]): string {
  const taken = new Set(companies.map(companyColor));
  return COLOURFUL.find((color) => !taken.has(color)) ?? COLOURFUL[companies.length % COLOURFUL.length];
}

export function initialOf(name: string): string {
  return [...name.trim()][0] ?? '?';
}
