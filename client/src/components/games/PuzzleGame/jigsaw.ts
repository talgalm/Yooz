import type { GameResult, QuestionAnswerRecord } from '../types';
import { puzzleMaxScore, puzzleRules, puzzleScore, type PuzzleScoringSettings } from './puzzleScoring';

export const jigsawRoot = '/assets/games/jigsaw';
export const harborImage = jigsawRoot + '/harbor.webp';
export const illustrationPrefix = jigsawRoot + '/clues.webp#';
export const pieceCounts = [6, 9, 12] as const;

export interface JigsawQuestion {
  text: string;
  media?: string;
  enabled?: boolean;
  bankIndex?: number;
  timeLimitSeconds?: number;
  answers: { text: string; isCorrect: boolean }[];
}

export function jigsawGrid(count: number) {
  const pieceCount = pieceCounts.find(size => size === count) ?? 9;
  const gridRows = pieceCount === 6 ? 2 : 3;
  return { gridCols: pieceCount / gridRows, gridRows, pieceCount };
}

export function illustrationNumber(media?: string): number {
  if (typeof media !== 'string' || !media.startsWith(illustrationPrefix)) return 0;
  const number = Number(media.slice(illustrationPrefix.length));
  return Number.isInteger(number) && number >= 1 && number <= 12 ? number : 0;
}

export function validJigsawQuestion(question: JigsawQuestion): boolean {
  if (typeof question?.text !== 'string' || !Array.isArray(question.answers)) return false;
  const options = question.answers.filter(answer => typeof answer?.text === 'string' && answer.text.trim());
  return !!question.text.trim() && options.length >= 2 && options.length <= 4
    && new Set(options.map(answer => answer.text.trim())).size === options.length
    && options.filter(answer => answer.isCorrect === true).length === 1;
}

export function jigsawConfig(name: string, settings: Record<string, unknown>) {
  const text = (key: string) => typeof settings[key] === 'string' ? settings[key].trim() : '';
  const grid = jigsawGrid(Number(settings.gridCols) * Number(settings.gridRows));
  const rules = puzzleRules(settings.scoring as PuzzleScoringSettings);
  const bank: JigsawQuestion[] = Array.isArray(settings.questions) ? settings.questions : [];
  const mode = settings.mode === 'puzzle' ? 'puzzle' : 'trivia';
  const questions = mode === 'puzzle' ? [] : bank
    .map((q, index) => ({ ...q, index: q?.bankIndex ?? index }))
    .filter(q => q.enabled !== false && validJigsawQuestion(q))
    .slice(0, grid.pieceCount)
    .map(q => {
      const illustration = illustrationNumber(q.media);
      const answers = q.answers.filter(answer => typeof answer?.text === 'string' && answer.text.trim());
      return {
        index: q.index,
        prompt: q.text,
        options: answers.map(answer => answer.text.trim()),
        correct: answers.findIndex(answer => answer.isCorrect === true),
        timeLimitSeconds: Math.max(0, q.timeLimitSeconds ?? 10),
        illustration,
        media: illustration ? undefined : q.media,
      };
    });
  return {
    ...grid,
    name,
    mode,
    image: text('puzzleImage') || harborImage,
    instructions: text('instructions'),
    startButtonText: text('startButtonText'),
    endTitle: text('endTitle'),
    endButtonText: text('endButtonText'),
    scoring: { basePoints: rules.basePoints, speedBonusMax: rules.speedBonusMax, timeLimitSeconds: rules.timeTargetSeconds },
    retryGap: typeof settings.retryGap === 'number' ? settings.retryGap : 0,
    shuffleAnswers: settings.shuffleAnswers !== false,
    questions,
  };
}

type Config = ReturnType<typeof jigsawConfig>;

export function jigsawResult(config: Config, data: unknown): GameResult | null {
  if (!data || typeof data !== 'object') return null;
  const { durationMs, attempts } = data as { durationMs: number; attempts: unknown[] };
  if (!Number.isSafeInteger(durationMs) || durationMs < 0 || !Array.isArray(attempts)) return null;
  const rules = puzzleRules(config.scoring);
  let earned = 0;
  const base = () => Math.round(rules.basePoints * earned / config.pieceCount);
  const questionAnswers: QuestionAnswerRecord[] = [];
  for (const attempt of attempts) {
    if (!attempt || typeof attempt !== 'object' || earned === config.pieceCount) return null;
    const { index, answer, timeSpentMs } = attempt as { index: number; answer: number | null; timeSpentMs: number };
    const q = config.questions.find(item => item.index === index);
    if (!q || !Number.isSafeInteger(timeSpentMs) || timeSpentMs < 0) return null;
    if (answer !== null && (!Number.isInteger(answer) || answer < 0 || answer >= q.options.length)) return null;
    const isCorrect = answer === q.correct;
    const previous = base();
    if (isCorrect) earned++;
    questionAnswers.push({
      questionIndex: q.index, questionText: q.prompt, selectedAnswers: answer === null ? [] : [answer],
      correctAnswers: [q.correct], isCorrect, timeSpentMs, pointsEarned: base() - previous,
    });
  }
  if (config.mode === 'trivia' && earned !== config.pieceCount) return null;
  return {
    score: puzzleScore(rules, Math.floor(durationMs / 1000)),
    maxPossibleScore: puzzleMaxScore(rules),
    durationMs, hintUsed: false,
    ...(questionAnswers.length ? { questionAnswers, attempts: questionAnswers.length } : {}),
  };
}
