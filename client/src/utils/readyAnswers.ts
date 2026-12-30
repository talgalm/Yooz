export type AnswerMode = 'ai' | 'ready';

export interface ReadyAnswer {
  question: string;
  answer: string;
  audioUrl?: string;
}

export interface CharacterAnswers {
  answerMode: AnswerMode;
  readyAnswers: ReadyAnswer[];
}

export const NEW_READY_ANSWER: ReadyAnswer = { question: '', answer: '' };

const WRITTEN_QUESTION = /[^?!.:•\n]+\?/g;
const SHORTEST_TELLING_WORD = 3;

const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

function withRecording(answer: ReadyAnswer, audioUrl: string): ReadyAnswer {
  return audioUrl ? { ...answer, audioUrl } : answer;
}

export function isComplete({ question, answer }: ReadyAnswer): boolean {
  return !!question.trim() && !!answer.trim();
}

export function characterAnswersFrom(settings: Record<string, unknown> | undefined): CharacterAnswers {
  const { answerMode, readyAnswers } = settings ?? {};
  return {
    answerMode: answerMode === 'ready' ? 'ready' : 'ai',
    readyAnswers: Array.isArray(readyAnswers)
      ? readyAnswers.map((item) => withRecording({ question: textOf(item?.question), answer: textOf(item?.answer) }, textOf(item?.audioUrl)))
      : [],
  };
}

export function characterAnswersToSave({ answerMode, readyAnswers }: CharacterAnswers): CharacterAnswers {
  return {
    answerMode,
    readyAnswers: readyAnswers
      .map(({ question, answer, audioUrl }) => withRecording({ question: question.trim(), answer: answer.trim() }, textOf(audioUrl).trim()))
      .filter(({ question, answer, audioUrl }) => question || answer || audioUrl),
  };
}

export function questionsToPick(settings: Record<string, unknown> | undefined): string[] {
  const { answerMode, readyAnswers } = characterAnswersFrom(settings);
  if (answerMode !== 'ready') return [];
  return [...new Set(readyAnswers.filter(isComplete).map(({ question }) => question))];
}

function tellingWords(text: string): string[] {
  return (text.match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length >= SHORTEST_TELLING_WORD || /\d/.test(word));
}

function sharedWords(a: string, b: string): number {
  const words = new Set(tellingWords(b));
  return tellingWords(a).filter((word) => words.has(word)).length;
}

function questionFromTrigger(trigger: string): string {
  const fullest = trigger.split('/').map((part) => part.trim()).reduce((a, b) => (b.length > a.length ? b : a));
  return fullest.endsWith('?') ? fullest : `${fullest}?`;
}

export function readyAnswersFromGates(gates: { trigger: string; reveal: string }[], description: string): ReadyAnswer[] {
  const filled = gates.filter(({ trigger, reveal }) => trigger.trim() && reveal.trim());
  const written = new Map<number, string>();
  for (const [question] of description.matchAll(WRITTEN_QUESTION)) {
    const shared = filled.map(({ trigger }, i) => (written.has(i) ? 0 : sharedWords(question, trigger)));
    const most = Math.max(0, ...shared);
    if (most > 0) written.set(shared.indexOf(most), question.trim());
  }
  return filled.map(({ trigger, reveal }, i) => ({ question: written.get(i) ?? questionFromTrigger(trigger), answer: reveal.trim() }));
}
