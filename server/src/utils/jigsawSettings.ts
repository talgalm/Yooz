export function participantPuzzleSettings(type: string, settings: Record<string, unknown>) {
  if (type !== 'puzzle' || settings.puzzleVariant !== 'jigsaw') return settings;
  const bank = Array.isArray(settings.questions) ? settings.questions : [];
  const count = Number(settings.gridCols) * Number(settings.gridRows);
  const questions = settings.mode === 'puzzle' ? [] : bank
    .flatMap((question, bankIndex) =>
      question && question.enabled !== false ? [{ ...question, bankIndex }] : [])
    .slice(0, [6, 9, 12].includes(count) ? count : 9);
  return { ...settings, questions };
}
