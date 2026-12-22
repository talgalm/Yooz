import { SCORE_GRADED_KINDS, type GradedAnswer, type TopicScore } from './types';

interface RawAnswer {
  questionIndex?: unknown;
  questionText?: unknown;
  isCorrect?: unknown;
}

interface RawItemResult {
  itemId?: unknown;
  questionAnswers?: unknown;
  score?: unknown;
  maxPossibleScore?: unknown;
}

export interface GameForGrading {
  type: string;
  settings: Record<string, unknown>;
}

export interface ScoredItem {
  kind: string;
  topics: (string | undefined)[];
  texts: string[];
}

export function correctItemsOf(kind: string, count: number, score: number, maxScore: number): number {
  if (!Number.isFinite(score) || score <= 0 || count <= 0) return 0;
  if (kind === 'riddle') return count;
  if (!Number.isFinite(maxScore) || maxScore <= 0) return 0;
  return Math.min(count, Math.floor((Math.min(score, maxScore) / maxScore) * count + 1e-9));
}

export function scoredItemAnswers(itemResults: unknown, items: Map<string, ScoredItem>): GradedAnswer[] {
  const results = Array.isArray(itemResults) ? itemResults as RawItemResult[] : [];
  const seenItems = new Set<string>();
  const answers: GradedAnswer[] = [];
  for (const result of results) {
    const itemId = String(result.itemId ?? '');
    const item = items.get(itemId);
    if (!item || !SCORE_GRADED_KINDS.includes(item.kind) || seenItems.has(itemId)) continue;
    if (Array.isArray(result.questionAnswers) && result.questionAnswers.length > 0) continue;
    seenItems.add(itemId);
    const count = Math.max(1, item.topics.length);
    const correct = correctItemsOf(item.kind, count, Number(result.score), Number(result.maxPossibleScore));
    for (let index = 0; index < count; index += 1) {
      const topic = item.topics[index]?.trim();
      answers.push({ gameId: itemId, questionIndex: index, text: item.texts[index] ?? '', isCorrect: index < correct, ...(topic && { topic }) });
    }
  }
  return answers;
}

const QUESTION_LISTS: Record<string, string> = { trivia: 'questions', ballGame: 'questions', trueFalse: 'statements', trashSort: 'items' };

function topicOf(game: GameForGrading | undefined, questionIndex: number): string | undefined {
  const listKey = game ? QUESTION_LISTS[game.type] : undefined;
  if (!game || !listKey) return undefined;
  const questions = Array.isArray(game.settings[listKey]) ? game.settings[listKey] as Record<string, unknown>[] : [];
  const topic = questions[questionIndex]?.topic;
  return typeof topic === 'string' && topic.trim() ? topic.trim() : undefined;
}

export function collectAnswers(itemResults: unknown, games: Map<string, GameForGrading>): GradedAnswer[] {
  const results = Array.isArray(itemResults) ? itemResults as RawItemResult[] : [];
  const seenItems = new Set<string>();
  const answers: GradedAnswer[] = [];
  for (const result of results) {
    const gameId = String(result.itemId ?? '');
    const raw = Array.isArray(result.questionAnswers) ? result.questionAnswers as RawAnswer[] : [];
    if (!gameId || raw.length === 0 || seenItems.has(gameId)) continue;
    seenItems.add(gameId);
    const seenQuestions = new Set<number>();
    raw.forEach((answer, position) => {
      const questionIndex = Number.isInteger(answer.questionIndex) ? Number(answer.questionIndex) : position;
      if (seenQuestions.has(questionIndex)) return;
      seenQuestions.add(questionIndex);
      const topic = topicOf(games.get(gameId), questionIndex);
      answers.push({
        gameId,
        questionIndex,
        text: typeof answer.questionText === 'string' ? answer.questionText.trim() : '',
        isCorrect: answer.isCorrect === true,
        ...(topic && { topic }),
      });
    });
  }
  return answers;
}

export function percentOf(correct: number, total: number): number {
  return total === 0 ? 0 : Math.round((correct * 1000) / total) / 10;
}

export function passes(correct: number, total: number, passMark: number): boolean {
  return total > 0 && correct * 100 >= passMark * total;
}

export function scoreOf(answers: GradedAnswer[]): { correct: number; total: number; percent: number } {
  const correct = answers.filter((a) => a.isCorrect).length;
  return { correct, total: answers.length, percent: percentOf(correct, answers.length) };
}

export function topicScores(answers: GradedAnswer[], passMark: number): TopicScore[] {
  const byTopic = new Map<string, { correct: number; total: number }>();
  for (const answer of answers) {
    const topic = answer.topic?.trim();
    if (!topic) continue;
    const entry = byTopic.get(topic) ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (answer.isCorrect) entry.correct += 1;
    byTopic.set(topic, entry);
  }
  return [...byTopic.entries()].map(([topic, { correct, total }]) => ({
    topic,
    correct,
    total,
    percent: percentOf(correct, total),
    weak: !passes(correct, total, passMark),
  }));
}

export function withTopics(answers: GradedAnswer[], topicByKey: Map<string, string>): GradedAnswer[] {
  return answers.map((a) => (a.topic ? a : { ...a, topic: topicByKey.get(answerKey(a)) }));
}

export function answerKey(answer: Pick<GradedAnswer, 'gameId' | 'questionIndex'>): string {
  return `${answer.gameId}:${answer.questionIndex}`;
}
