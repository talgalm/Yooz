import { jigsawLayout, validJigsawQuestion } from './shared/jigsawRules';

export function participantPuzzleSettings(type: string, settings: Record<string, unknown>) {
  if (type !== 'puzzle' || settings.puzzleVariant !== 'jigsaw') return settings;
  const bank = Array.isArray(settings.questions) ? settings.questions : [];
  const { pieceCount } = jigsawLayout(settings);
  const questions = settings.mode === 'puzzle' ? [] : bank
    .flatMap((question, bankIndex) =>
      question?.enabled !== false && validJigsawQuestion(question) ? [{ ...question, bankIndex }] : [])
    .slice(0, pieceCount);
  return { ...settings, questions };
}
