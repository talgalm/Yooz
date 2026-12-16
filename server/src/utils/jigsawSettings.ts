function validQuestion(question: { text?: unknown; answers?: unknown } | null) {
  if (typeof question?.text !== 'string' || !Array.isArray(question.answers)) return false;
  const options = question.answers.filter(answer => typeof answer?.text === 'string' && answer.text.trim());
  return !!question.text.trim() && options.length >= 2 && options.length <= 4
    && new Set(options.map(answer => answer.text.trim())).size === options.length
    && options.filter(answer => answer.isCorrect === true).length === 1;
}

export function participantPuzzleSettings(type: string, settings: Record<string, unknown>) {
  if (type !== 'puzzle' || settings.puzzleVariant !== 'jigsaw') return settings;
  const bank = Array.isArray(settings.questions) ? settings.questions : [];
  const count = Number(settings.gridCols) * Number(settings.gridRows);
  const questions = settings.mode === 'puzzle' ? [] : bank
    .flatMap((question, bankIndex) =>
      question?.enabled !== false && validQuestion(question) ? [{ ...question, bankIndex }] : [])
    .slice(0, [6, 9, 12].includes(count) ? count : 9);
  return { ...settings, questions };
}
