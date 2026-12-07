export interface TriviaAnswerLike {
  isCorrect: boolean;
}

export function correctAnswerCount(answers: TriviaAnswerLike[]): number {
  return answers.filter((answer) => answer.isCorrect).length;
}

export function triviaQuestionMax(answers: TriviaAnswerLike[], multiChoice: boolean, pointsPerCorrect: number): number {
  const reachable = multiChoice ? correctAnswerCount(answers) : Math.min(1, correctAnswerCount(answers));
  return reachable * pointsPerCorrect;
}

export function toggleCapped(selected: Set<number>, index: number, cap: number): Set<number> {
  const next = new Set(selected);
  if (next.has(index)) {
    next.delete(index);
    return next;
  }
  next.add(index);
  const limit = Math.max(1, cap);
  while (next.size > limit) next.delete(next.values().next().value as number);
  return next;
}
