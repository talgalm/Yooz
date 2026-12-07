export interface AnswerTally {
  correct: number;
  answered: number;
}

export interface TestResult extends AnswerTally {
  grade: number;
}

interface AnswerLike {
  questionIndex?: unknown;
  isCorrect?: unknown;
}

export function tallyAnswers(answers: unknown): AnswerTally | undefined {
  if (!Array.isArray(answers) || answers.length === 0) return undefined;
  const seen = new Set<number>();
  let correct = 0;
  answers.forEach((raw, position) => {
    const answer = (raw ?? {}) as AnswerLike;
    const index = Number.isInteger(answer.questionIndex) ? Number(answer.questionIndex) : position;
    if (seen.has(index)) return;
    seen.add(index);
    if (answer.isCorrect === true) correct += 1;
  });
  return { correct, answered: seen.size };
}

export function testResultOf(tallies: (AnswerTally | undefined)[]): TestResult | null {
  let correct = 0;
  let answered = 0;
  for (const tally of tallies) {
    if (!tally) continue;
    correct += tally.correct;
    answered += tally.answered;
  }
  if (answered === 0) return null;
  return { correct, answered, grade: Math.floor((correct * 100) / answered) };
}
