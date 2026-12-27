import { languageOf } from '../../utils/languages';
import { evidenceFull } from '../aiAgent/agentPrompts';
import type { Evidence, Language } from '../aiAgent/types';
import { LESSON_RULES } from '../learning/content';
import { INDEX, TEXT, TEXTS } from '../learning/packageReview';
import { ANSWER_COUNT, LESSON_LIMITS, POINT_COUNT } from './lessonProblems';
import type { TestPoint } from './testPoints';
import type { LessonCharacter, WrittenLesson } from './types';

export interface LessonInput {
  activityTitle: string;
  topics: string[];
  language: Language;
  passages: Evidence[];
  test: TestPoint[];
  person: string;
}

const SPOKEN_RULES: Record<Language, string> = {
  he: 'Write plain spoken work Hebrew, the way a good foreman explains on site: short sentences, simple words, nothing formal or legal (never "לעולם אל", "יש לוודא", "על העובד"). Speak to the workers in plural all the way through (בודקים, עולים, מדווחים), never to one person, and do not start sentence after sentence with "אתם". This is the tone, from a lesson on another subject: "לפני שמפעילים את המסור, בודקים שהמגן במקום. המגן רופף? לא מתחילים, וקוראים לאחראי."',
  en: 'Write plain spoken English, the way a good foreman explains on site: short sentences, simple words, nothing formal or legal. Speak to the workers as "you" all the way through, never about "the worker". This is the tone, from a lesson on another subject: "Before you start the saw, check that the guard is on. Is it loose? Do not start, and call the person in charge."',
};

const objectOf = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties) });
const listOf = (items: Record<string, unknown>, count: number) => ({ type: 'array', items, minItems: count, maxItems: count });

export const LESSON_SCHEMA = objectOf({
  character: objectOf({ name: TEXT, role: TEXT, look: TEXT }),
  title: TEXT,
  intro: TEXT,
  points: listOf(objectOf({ proof: TEXT, title: TEXT, text: TEXT }), POINT_COUNT.written),
  question: objectOf({ text: TEXT, correct: TEXT, wrong: listOf(TEXT, ANSWER_COUNT - 1), explanation: TEXT }),
  takeaway: TEXT,
});

function sourceLines({ topics, activityTitle, passages, test }: LessonInput): string[] {
  return [
    'WHAT THE TEST ASKS (do not repeat):',
    ...test.map(({ text }) => `- ${text}`),
    '',
    `TOPICS: ${topics.join(' | ') || activityTitle}`,
    '',
    'PASSAGES:',
    passages.map(evidenceFull).join('\n\n'),
  ];
}

export function writePrompt(input: LessonInput, problems: string[] = []): string {
  const language = languageOf(input.language).name;
  const limit = LESSON_LIMITS;
  return [
    `Write a very short lesson in ${language} that workers get right before the workplace test "${input.activityTitle}". An illustrated character explains it to them on a phone screen.`,
    'Teach the rules behind what the test asks (listed below), so that whoever listened can work out the answers.',
    SPOKEN_RULES[input.language],
    ...LESSON_RULES,
    'Use only facts from the passages below: no number, rule, step or term that they do not give. Do not mention the test, the passages or the company documents.',
    'Never repeat a test question or its answer in the same words.',
    'Plain text, no markdown, no emoji, plain hyphens only.',
    '',
    'Return:',
    `- character: who explains. ${input.person}, with a job that fits the topic. name: a common first name only, never a known person, up to ${limit.name} characters. role: the job title in 1-3 words, in the grammatical gender of the character, up to ${limit.role} characters. look: in English, 15-30 words for the illustrator, only what is seen from the chest up: sex, age, hair, and the clothes and gear of this job. No name, no place, nothing held in the hands, no words or logos on the clothes.`,
    `- title: the subject in 1-4 words, up to ${limit.title} characters.`,
    `- intro: one sentence, up to ${limit.intro} characters: the character says hello, their own name, and the two or three things we will go over, by name (never just "important rules").`,
    `- points: exactly ${POINT_COUNT.written}, in the order things happen at work. proof: the one sentence from the passages the point stands on, copied word for word. title: 1-4 words, up to ${limit.pointTitle} characters. text: 2-3 short sentences, up to ${limit.pointText} characters: what the workers see or do at that moment, what is right to do, and the reason or the exception when the passages give one.`,
    `- question: one easy check, up to ${limit.question} characters: a short moment at work and what is right to do in it (never what is forbidden). Whoever read the points knows the answer from them, and the moment is not one that a test question below describes. correct: the right answer. wrong: ${ANSWER_COUNT - 1} answers that sound possible and are clearly wrong by the points. Every answer is up to ${limit.answer} characters, all of the same kind and about the same length. explanation: 1-2 short sentences on why the right answer is right, up to ${limit.explanation} characters.`,
    `- takeaway: one sentence to remember, up to ${limit.takeaway} characters. Not a repeat of a point.`,
    ...(problems.length > 0 ? ['', `Your previous attempt failed these checks, fix them: ${problems.join('; ')}`] : []),
    '',
    ...sourceLines(input),
  ].join('\n');
}

export const TEXT_PARTS = ['role', 'title', 'intro', 'takeaway'] as const;
export const LESSON_PARTS = [...TEXT_PARTS, 'point', 'question'] as const;

export const CHECK_SCHEMA = objectOf({
  fixes: {
    type: 'array',
    items: {
      type: 'object',
      properties: { part: { type: 'string', enum: [...LESSON_PARTS] }, index: INDEX, problem: TEXT, title: TEXT, text: TEXT, answers: TEXTS, correctIndex: INDEX, explanation: TEXT },
      required: ['part', 'problem'],
    },
  },
});

function lessonLines({ character, title, intro, points, question, takeaway }: WrittenLesson): string[] {
  return [
    `CHARACTER: ${character.name} (${character.look})`,
    `role: ${character.role}`,
    `title: ${title}`,
    `intro: ${intro}`,
    ...points.map((point, i) => `point ${i + 1}: ${JSON.stringify(point)}`),
    `question: ${JSON.stringify({ text: question.text, answers: question.answers, correctIndex: question.correct, explanation: question.explanation })}`,
    `takeaway: ${takeaway}`,
  ];
}

export function checkPrompt(input: LessonInput, lesson: WrittenLesson): string {
  const language = languageOf(input.language).name;
  const limit = LESSON_LIMITS;
  return [
    `You are the senior editor of workplace training in ${language}. A cheaper model wrote the short lesson below, which an illustrated character explains to workers. Check it against the passages and fix only what is wrong.`,
    'A problem is: a fact, number, rule or reason that the passages contradict or do not give; a rule that lost its condition or exception; a question whose marked answer is not right, or with another answer that is also right; a question that the points do not answer, or that is the same as a test question below (write another one that the points answer: a short moment at work and what is right to do in it); an explanation that does not fit the right answer; a sentence that speaks to one person instead of to the workers together; a role or a verb that does not fit the sex of the character; a spelling, grammar or gender agreement mistake; a garbled word, or a phrase nobody would say at work.',
    `Return each corrected part once: its part name, index (counted from 1, for a point only), problem (one short sentence) and its full corrected fields. A point has title and text. The question has text, answers (the same number, the right one in the same place), correctIndex (counted from 0) and explanation. Every other part has text. Change as little as needed, and leave correct parts out of the list.`,
    SPOKEN_RULES[input.language],
    `Limits in characters: role ${limit.role}, title ${limit.title}, intro ${limit.intro}, point title ${limit.pointTitle}, point text ${limit.pointText}, question ${limit.question}, answer ${limit.answer}, explanation ${limit.explanation}, takeaway ${limit.takeaway}.`,
    'The points are there to teach what the test asks, so that is never a problem in a point.',
    'Plain hyphens only. Do not mention the passages or the test in the text.',
    '',
    ...sourceLines(input),
    '',
    '=== LESSON ===',
    ...lessonLines(lesson),
  ].join('\n');
}

export function portraitPrompt({ look }: Pick<LessonCharacter, 'look'>): string {
  return [
    'A friendly character illustration in a clean modern comic style: confident dark outlines, soft flat colors, light shading.',
    `Exactly one person, an invented character and not a real or known one: ${look}.`,
    'Chest-up portrait, centered, facing the viewer and looking straight at them with a warm, confident smile. The whole head, with any helmet or hat, is inside the frame with a little empty space above it.',
    'The clothes and the gear are worn correctly, the way this job requires.',
    'Plain light cream background with nothing else in it: no scene, no objects, no frame, no speech bubble.',
    'No text, letters, numbers, logos, badges with writing or signs anywhere.',
  ].join('\n');
}
