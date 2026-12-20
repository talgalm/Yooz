import { embeddedTheme, embeddedDesignToSave } from './embeddedGameDesign';
import { parseGameDesign } from './gameDesign';
import { clampToRange } from './arStation';
import sample from './investigationSample.json';
import { investigationScenes, validInvestigationRound, type InvestigationRound } from '../../../server/src/utils/shared/investigationRules';
import type { GameResult, QuestionAnswerRecord } from '../components/games/types';

export { investigationScenes, validInvestigationRound, type InvestigationRound };
export const investigationPoints = { min: 0, max: 1000, fallback: 50 };
export const newRound = (): InvestigationRound => ({
  location: '', scene: 'dock', imageUrl: '', question: '', options: ['', ''], correct: 0, explanation: '',
});

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

function parseRound(raw: Partial<InvestigationRound> | null): InvestigationRound {
  const round = raw || {};
  return {
    scene: investigationScenes.find(scene => scene === round.scene) ?? 'dock',
    imageUrl: text(round.imageUrl),
    location: text(round.location),
    question: text(round.question),
    options: Array.isArray(round.options) ? round.options.map(text) : ['', ''],
    correct: round.correct ?? -1,
    explanation: text(round.explanation),
  };
}

export function investigationSettings(raw: Record<string, unknown> = {}, legacy = false) {
  const data = legacy && !Array.isArray(raw.rounds)
    ? { ...sample, ...Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== '')) }
    : raw;
  const investigationTheme = embeddedTheme(raw.investigationTheme, legacy || Array.isArray(raw.rounds) ? 'case47' : 'activity');
  return {
    investigationTheme,
    design: parseGameDesign(raw.design),
    title: text(data.title), instructions: text(data.instructions), introLabel: text(data.introLabel),
    startLabel: text(data.startLabel), continueLabel: text(data.continueLabel),
    finishTitle: text(data.finishTitle), finishText: text(data.finishText),
    packageUrl: text(data.packageUrl), finishImageUrl: text(data.finishImageUrl),
    points: clampToRange(data.points, investigationPoints),
    rounds: Array.isArray(data.rounds) ? data.rounds.map(parseRound) : [newRound()],
  };
}

export type InvestigationSettings = ReturnType<typeof investigationSettings>;
export function investigationForPlayer(raw?: Record<string, unknown>, legacy = false) {
  const value = investigationSettings(raw, legacy);
  if (value.investigationTheme === 'case47') return value;
  return {
    ...value,
    packageUrl: value.packageUrl === sample.packageUrl ? '' : value.packageUrl,
    finishImageUrl: value.finishImageUrl === sample.finishImageUrl ? '' : value.finishImageUrl,
  };
}

export function investigationToSave(value: InvestigationSettings) {
  return {
    ...investigationSettings(value),
    design: embeddedDesignToSave(value.investigationTheme, value.design),
  };
}

export const sampleInvestigation = () => investigationSettings(sample);

export function investigationResult(settings: InvestigationSettings, durationMs: number, attempts: unknown): GameResult | null {
  if (!Number.isSafeInteger(durationMs) || durationMs < 0 || !Array.isArray(attempts)) return null;
  let index = 0;
  const questionAnswers: QuestionAnswerRecord[] = [];
  for (const attempt of attempts) {
    const round = settings.rounds[index];
    if (!round || !attempt || attempt.index !== index || !Number.isInteger(attempt.answer)
        || attempt.answer < 0 || attempt.answer >= round.options.length
        || !Number.isSafeInteger(attempt.timeSpentMs) || attempt.timeSpentMs < 0) return null;
    const isCorrect = round.correct === attempt.answer;
    questionAnswers.push({
      questionIndex: index, questionText: round.question, correctAnswers: [round.correct],
      selectedAnswers: [attempt.answer], isCorrect, timeSpentMs: attempt.timeSpentMs,
      pointsEarned: isCorrect && index === settings.rounds.length - 1 ? settings.points : 0,
    });
    if (isCorrect) index++;
  }
  if (!index || index !== settings.rounds.length) return null;
  return {
    score: settings.points, maxPossibleScore: settings.points, durationMs,
    hintUsed: false, attempts: attempts.length, questionAnswers,
  };
}
