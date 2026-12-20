export const investigationScenes = ['dock', 'maps', 'cells', 'archive'] as const;
export type InvestigationRound = {
  location: string;
  scene: typeof investigationScenes[number];
  imageUrl: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
};

export function validInvestigationRound(value: unknown): value is InvestigationRound {
  if (!value || typeof value !== 'object') return false;
  const row = value as InvestigationRound;
  if (typeof row.question !== 'string' || !row.question.trim()
      || !Array.isArray(row.options) || ![2, 3].includes(row.options.length)
      || !row.options.every(option => typeof option === 'string' && option.trim())
      || !Number.isInteger(row.correct) || row.correct < 0 || row.correct >= row.options.length) return false;
  return new Set(row.options.map(option => option.trim())).size === row.options.length
    && investigationScenes.includes(row.scene)
    && [row.location, row.imageUrl, row.explanation].every(field => typeof field === 'string');
}

export function validInvestigation(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object') return false;
  const { rounds, points } = settings as { rounds?: unknown; points?: unknown };
  return Array.isArray(rounds) && rounds.length > 0 && rounds.every(validInvestigationRound)
    && typeof points === 'number' && Number.isInteger(points) && points >= 0 && points <= 1000;
}
