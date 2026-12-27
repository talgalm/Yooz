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

export interface AnswerMismatch {
  item: number;
  problem: string;
}

function mismatchOf(item: CheckItem, answer: unknown): string | null {
  const choices = [...new Set(Array.isArray(answer) ? answer.map(Number) : [])];
  if (choices.length === 1 && choices[0] === item.key) return null;
  if (choices.length === 0 || choices.some((choice) => choice === UNSETTLED || !Number.isInteger(choice))) return 'a worker who read only the lesson cannot tell the answer, so ask only about what the lesson teaches';
  return `a worker who read only the lesson picks ${choices.map((choice) => choiceLabel(item, choice)).join(' and also ')}, while only ${choiceLabel(item, item.key)} is marked right. Make it follow the lesson, with exactly one right answer`;
}

export function answerMismatches(items: CheckItem[], answers: unknown[]): AnswerMismatch[] {
  return items.flatMap((item, i) => {
    const problem = mismatchOf(item, answers[i]);
    return problem ? [{ item: i, problem: `item ${i + 1}: ${problem}` }] : [];
  });
}

function itemLines(items: CheckItem[]): string {
  return items.map((item, i) => {
    const head = `${i + 1}. ${item.text}`;
    return item.options ? [head, ...item.options.map((option, j) => `   ${j + 1}) ${option}`)].join('\n') : `${head}\n   (true or false)`;
  }).join('\n');
}

export async function checkAnswers(kind: RetestKind, content: Record<string, unknown>, sourceTexts: string[], meter: CostMeter): Promise<AnswerMismatch[]> {
  const items = checkItemsOf(kind, content);
  if (items.length === 0) return [];
  const response = await generate({
    model: LEARNING_MODEL,
    contents: [{
      role: 'user',
      parts: [{
        text: [
          'You are a worker who read only the text below. Answer every item from what the text says, not from general knowledge.',
          'For a question, give the numbers of ALL the options that would be right according to the text, including an option that says the same thing in other words.',
          `For a statement, give [${TRUE_CHOICE}] if it is true and [${FALSE_CHOICE}] if it is false. Give [${UNSETTLED}] if the text does not settle it.`,
          '',
          'Text:',
          sourceTexts.join('\n'),
          '',
          'Items:',
          itemLines(items),
        ].join('\n'),
      }],
    }],
    jsonSchema: { type: 'object', properties: { answers: { type: 'array', items: { type: 'array', items: { type: 'integer' } }, minItems: items.length, maxItems: items.length } }, required: ['answers'] },
    temperature: 0,
  }).catch(() => null);
  if (!response) return [];
  meter.add(response.costUsd);
  const answers = parseJson<{ answers?: unknown }>(response.text)?.answers;
  if (!Array.isArray(answers) || answers.length !== items.length) return [];
  return answerMismatches(items, answers);
}
