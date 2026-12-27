type Fields = Record<string, unknown>;

export interface AnswerKeyGame {
  type: string;
  settings?: Record<string, unknown> | null;
}

interface ModuleItemRef {
  type?: unknown;
  ref?: unknown;
}

type Verdict = (settings: Fields, answer: Fields) => boolean;

const isFields = (value: unknown): value is Fields => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function indicesOf(value: unknown): number[] | null {
  return Array.isArray(value) && value.every((n) => Number.isInteger(n)) ? value as number[] : null;
}

function sameSet(a: number[], b: number[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((n) => right.has(n));
}

function entryAt(list: unknown, index: unknown): Fields | null {
  if (!Array.isArray(list) || !Number.isInteger(index)) return null;
  const entry = list[index as number];
  return isFields(entry) ? entry : null;
}

function withinRange(picked: number[], size: number): boolean {
  return picked.every((n) => n >= 0 && n < size);
}

const trueFalseVerdict: Verdict = (settings, answer) => {
  const statement = entryAt(settings.statements, answer.questionIndex);
  if (!statement || typeof statement.isTrue !== 'boolean') return false;
  const picked = indicesOf(answer.selectedAnswers);
  return picked !== null && picked.length === 1 && picked[0] === (statement.isTrue ? 1 : 0);
};

const trashSortVerdict: Verdict = (settings, answer) => {
  const item = entryAt(settings.items, answer.questionIndex);
  const picked = indicesOf(answer.selectedAnswers);
  if (!item || picked === null || picked.length !== 1) return false;
  const bin = entryAt(settings.bins, picked[0]);
  return bin !== null && bin.id !== undefined && bin.id === item.correctBinId;
};

const triviaVerdict: Verdict = (settings, answer) => {
  const question = entryAt(settings.questions, answer.questionIndex);
  if (!question) return false;
  const options = Array.isArray(question.answers) ? question.answers : [];
  const correct = options.flatMap((option, index) => (isFields(option) && option.isCorrect ? [index] : []));
  const authored = indicesOf(answer.selectedInAuthoredOrder);
  if (authored) return withinRange(authored, options.length) && sameSet(authored, correct);
  const picked = indicesOf(answer.selectedAnswers);
  if (picked === null || !withinRange(picked, options.length)) return false;
  if (settings.shuffleAnswers === false) return sameSet(picked, correct);
  const claimed = indicesOf(answer.correctAnswers);
  return answer.isCorrect === true && claimed !== null && claimed.length === correct.length && sameSet(picked, claimed);
};

const jigsawVerdict: Verdict = (settings, answer) => {
  const question = entryAt(settings.questions, answer.questionIndex);
  const picked = indicesOf(answer.selectedAnswers);
  if (!question || picked === null || picked.length !== 1) return false;
  const options = (Array.isArray(question.answers) ? question.answers : [])
    .filter((option): option is Fields => isFields(option) && typeof option.text === 'string' && option.text.trim() !== '');
  return picked[0] === options.findIndex((option) => option.isCorrect === true);
};

function verdictFor(game: AnswerKeyGame): Verdict | null {
  if (game.type === 'trueFalse') return trueFalseVerdict;
  if (game.type === 'trashSort') return trashSortVerdict;
  if (game.type === 'trivia') return triviaVerdict;
  if (game.type === 'puzzle' && game.settings?.puzzleVariant === 'jigsaw') return jigsawVerdict;
  return null;
}

export function gradesOnServer(activity: { organizationId?: unknown; learning?: { enabled?: boolean } | null; learningRetestOf?: unknown } | null | undefined): boolean {
  return Boolean(activity && (activity.organizationId || activity.learning?.enabled || activity.learningRetestOf));
}

export function isModuleGame(items: ModuleItemRef[] | undefined, itemId: unknown): boolean {
  if (itemId === undefined || itemId === null || itemId === '') return false;
  return (items ?? []).some((item) => item.type === 'game' && String(item.ref) === String(itemId));
}

interface Credit {
  score?: unknown;
  maxPossibleScore?: unknown;
  questionAnswers?: unknown;
}

export function claimsCredit({ score, maxPossibleScore, questionAnswers }: Credit): boolean {
  return Boolean(score) || Boolean(maxPossibleScore) || (Array.isArray(questionAnswers) && questionAnswers.length > 0);
}

export function withoutCredit<T extends Credit>({ questionAnswers: _answers, ...result }: T): Omit<T, 'questionAnswers'> & { score: number; maxPossibleScore: number } {
  return { ...result, score: 0, maxPossibleScore: 0 };
}

export function regradedAnswers(game: AnswerKeyGame | null, answers: unknown[]): unknown[] {
  if (!game) return answers.map((raw) => (isFields(raw) ? { ...raw, isCorrect: false } : raw));
  const verdict = verdictFor(game);
  if (!verdict) return answers;
  const settings = game.settings ?? {};
  return answers.map((raw) => (isFields(raw) ? { ...raw, isCorrect: verdict(settings, raw) } : raw));
}
