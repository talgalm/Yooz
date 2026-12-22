import { generate, LEARNING_MODEL, parseJson } from '../aiAgent/gemini';
import type { CostMeter } from './content';
import type { RetestKind } from './types';

export interface CheckItem {
  text: string;
  options: string[] | null;
  key: number;
}

const UNSETTLED = 0;
const TRUE_CHOICE = 1;
const FALSE_CHOICE = 2;

function itemsAt(content: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const items = content[key];
  return Array.isArray(items) ? items.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
}

function rotated(answers: string[], shift: number): { options: string[]; key: number } {
  const by = shift % answers.length;
  return { options: [...answers.slice(by), ...answers.slice(0, by)], key: ((answers.length - by) % answers.length) + 1 };
}

export function checkItemsOf(kind: RetestKind, content: Record<string, unknown>): CheckItem[] {
  if (kind === 'trivia') {
    return itemsAt(content, 'questions').map((q) => ({ text: String(q.text ?? ''), options: Array.isArray(q.answers) ? q.answers.map(String) : [], key: Number(q.correctIndex) + 1 }));
  }
  if (kind === 'ballGame') {
    return itemsAt(content, 'questions').map((q, i) => ({ text: String(q.text ?? ''), ...rotated([String(q.correct ?? ''), ...(Array.isArray(q.wrong) ? q.wrong.map(String) : [])], i) }));
  }
  if (kind === 'trueFalse') {
    return itemsAt(content, 'statements').map((s) => ({ text: String(s.text ?? ''), options: null, key: s.isTrue === true ? TRUE_CHOICE : FALSE_CHOICE }));
  }
  return [];
}

function choiceLabel(item: CheckItem, choice: number): string {
  if (!item.options) return choice === TRUE_CHOICE ? 'true' : 'false';
  return `answer ${choice} ("${item.options[choice - 1] ?? ''}")`;
}

export function answerMismatches(items: CheckItem[], answers: unknown[]): string[] {
  return items.flatMap((item, i) => {
    const choice = Number(answers[i]);
    if (choice === item.key) return [];
    if (choice === UNSETTLED || !Number.isInteger(choice)) return [`item ${i + 1}: a worker who read only the lesson cannot tell the answer, so ask only about what the lesson teaches`];
    return [`item ${i + 1}: a worker who read only the lesson picks ${choiceLabel(item, choice)}, not ${choiceLabel(item, item.key)}. Make it follow the lesson, with exactly one right answer`];
  });
}

function itemLines(items: CheckItem[]): string {
  return items.map((item, i) => {
    const head = `${i + 1}. ${item.text}`;
    return item.options ? [head, ...item.options.map((option, j) => `   ${j + 1}) ${option}`)].join('\n') : `${head}\n   (true or false)`;
  }).join('\n');
}

export async function answerCheckProblems(kind: RetestKind, content: Record<string, unknown>, sourceTexts: string[], meter: CostMeter): Promise<string[]> {
  const items = checkItemsOf(kind, content);
  if (items.length === 0) return [];
  const response = await generate({
    model: LEARNING_MODEL,
    contents: [{
      role: 'user',
      parts: [{
        text: [
          'You are a worker who read only the text below. Answer every item from what the text says, not from general knowledge.',
          `For a question, give the number of the right answer. For a statement, give ${TRUE_CHOICE} if it is true and ${FALSE_CHOICE} if it is false. Give ${UNSETTLED} if the text does not settle it.`,
          '',
          'Text:',
          sourceTexts.join('\n'),
          '',
          'Items:',
          itemLines(items),
        ].join('\n'),
      }],
    }],
    jsonSchema: { type: 'object', properties: { answers: { type: 'array', items: { type: 'integer' }, minItems: items.length, maxItems: items.length } }, required: ['answers'] },
    temperature: 0,
  }).catch(() => null);
  if (!response) return [];
  meter.add(response.costUsd);
  const answers = parseJson<{ answers?: unknown }>(response.text)?.answers;
  if (!Array.isArray(answers) || answers.length !== items.length) return [];
  return answerMismatches(items, answers);
}
