export const pieceCounts = Array.from({ length: 16 }, (_, i) => i + 1);

export interface JigsawQuestion {
  text: string;
  media?: string;
  enabled?: boolean;
  bankIndex?: number;
  timeLimitSeconds?: number;
  answers: { text: string; isCorrect: boolean }[];
}

export function jigsawGrid(count: number) {
  const pieceCount = pieceCounts.includes(count) ? count : 9;
  const gridRows = Math.round(Math.sqrt(pieceCount));
  return { gridCols: Math.ceil(pieceCount / gridRows), gridRows, pieceCount };
}

export function jigsawLayout(settings: Record<string, unknown>) {
  return jigsawGrid(Number(settings.pieceCount ?? (Number(settings.gridCols) * Number(settings.gridRows))));
}

export function validJigsawQuestion(question: JigsawQuestion): boolean {
  if (typeof question?.text !== 'string' || !Array.isArray(question.answers)) return false;
  const options = question.answers.filter(answer => typeof answer?.text === 'string' && answer.text.trim());
  return !!question.text.trim() && options.length >= 2 && options.length <= 4
    && new Set(options.map(answer => answer.text.trim())).size === options.length
    && options.filter(answer => answer.isCorrect === true).length === 1;
}
