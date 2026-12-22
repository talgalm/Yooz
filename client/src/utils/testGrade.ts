export interface AnswerTally {
  correct: number;
  answered: number;
}

export interface TestResult extends AnswerTally {
  grade: number;
}

export type AfterFail = 'lesson' | 'new_lesson' | 'none';

export interface TestFollowUp {
  passMark: number;
  next: AfterFail;
}

export function failedNextStep(result: TestResult | null | undefined, followUp: TestFollowUp | undefined): AfterFail | null {
  if (!result || !followUp || result.answered === 0) return null;
  return result.correct * 100 < followUp.passMark * result.answered ? followUp.next : null;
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

interface RecordedItem {
  itemName?: string;
  questionAnswers?: unknown;
}

export function talliesByScoreRow(rows: { gameName: string }[], items: RecordedItem[]): (AnswerTally | undefined)[] {
  const unclaimed = items.flatMap((item) => {
    const tally = tallyAnswers(item.questionAnswers);
    return tally ? [{ name: item.itemName, tally }] : [];
  });
  return rows.map((row) => {
    const at = unclaimed.findIndex((entry) => entry.name === row.gameName);
    return at < 0 ? undefined : unclaimed.splice(at, 1)[0].tally;
  });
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
  const storedPercent = Math.round((correct * 1000) / answered) / 10;
  return { correct, answered, grade: Math.floor(storedPercent) };
}
