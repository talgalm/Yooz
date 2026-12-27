import { DEFAULT_PALETTE, mixHex, type ActivityPalette } from './activityPalette';

export const LESSON_STYLES = ['chat', 'scene', 'cards', 'quick'] as const;
export type LessonStyle = (typeof LESSON_STYLES)[number];

export const DEFAULT_LESSON_STYLE: LessonStyle = 'scene';
export const LESSON_POINTS = { min: 2, max: 4 } as const;
export const LESSON_ANSWERS = 3;

export interface LessonPoint {
  title: string;
  text: string;
}

export interface LessonQuestion {
  text: string;
  answers: string[];
  correct: number;
  explanation: string;
}

export interface CharacterLessonSettings {
  style: LessonStyle;
  characterName: string;
  characterRole: string;
  characterImage: string;
  title: string;
  intro: string;
  points: LessonPoint[];
  question: LessonQuestion | null;
  takeaway: string;
}

type LessonSample = Partial<CharacterLessonSettings>;

export type LessonProblem = 'title' | 'points' | 'question';

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const recordOf = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});

export function isLessonStyle(value: unknown): value is LessonStyle {
  return (LESSON_STYLES as readonly unknown[]).includes(value);
}

export function emptyQuestion(): LessonQuestion {
  return { text: '', answers: Array.from({ length: LESSON_ANSWERS }, () => ''), correct: 0, explanation: '' };
}

export function emptyLesson(): CharacterLessonSettings {
  return {
    style: DEFAULT_LESSON_STYLE,
    characterName: '',
    characterRole: '',
    characterImage: '',
    title: '',
    intro: '',
    points: Array.from({ length: LESSON_POINTS.max - 1 }, () => ({ title: '', text: '' })),
    question: null,
    takeaway: '',
  };
}

function questionFrom(raw: unknown): LessonQuestion | null {
  const question = recordOf(raw);
  if (!Array.isArray(question.answers)) return null;
  const answers = question.answers.map(textOf);
  const correct = Number(question.correct);
  return {
    text: textOf(question.text),
    answers,
    correct: Number.isInteger(correct) && correct >= 0 && correct < answers.length ? correct : 0,
    explanation: textOf(question.explanation),
  };
}

export function lessonFrom(raw: Record<string, unknown> | undefined): CharacterLessonSettings {
  const settings = raw ?? {};
  return {
    style: isLessonStyle(settings.style) ? settings.style : DEFAULT_LESSON_STYLE,
    characterName: textOf(settings.characterName),
    characterRole: textOf(settings.characterRole),
    characterImage: textOf(settings.characterImage),
    title: textOf(settings.title),
    intro: textOf(settings.intro),
    points: Array.isArray(settings.points)
      ? settings.points.map(recordOf).map((point) => ({ title: textOf(point.title), text: textOf(point.text) }))
      : [],
    question: questionFrom(settings.question),
    takeaway: textOf(settings.takeaway),
  };
}

const isFilled = (point: LessonPoint): boolean => Boolean(point.text.trim());

export function lessonToSave(lesson: CharacterLessonSettings): CharacterLessonSettings {
  const { question } = lesson;
  return {
    style: lesson.style,
    characterName: lesson.characterName.trim(),
    characterRole: lesson.characterRole.trim(),
    characterImage: lesson.characterImage.trim(),
    title: lesson.title.trim(),
    intro: lesson.intro.trim(),
    points: lesson.points.filter(isFilled).map((point) => ({ title: point.title.trim(), text: point.text.trim() })),
    question: question && {
      text: question.text.trim(),
      answers: question.answers.map((answer) => answer.trim()),
      correct: question.correct,
      explanation: question.explanation.trim(),
    },
    takeaway: lesson.takeaway.trim(),
  };
}

export function lessonWithSample(lesson: CharacterLessonSettings, sample: LessonSample): CharacterLessonSettings {
  const saved = lessonToSave(lesson);
  const hasContent = Boolean(saved.title || saved.intro || saved.takeaway || saved.points.length);
  return {
    ...saved,
    characterName: saved.characterName || sample.characterName || '',
    characterRole: saved.characterRole || (saved.characterName ? '' : sample.characterRole ?? ''),
    ...(hasContent ? {} : { title: sample.title ?? '', intro: sample.intro ?? '', points: sample.points ?? [], takeaway: sample.takeaway ?? '' }),
    question: saved.question?.text || hasContent ? saved.question : sample.question ?? null,
  };
}

export function lessonProblem(lesson: CharacterLessonSettings): LessonProblem | null {
  const saved = lessonToSave(lesson);
  if (!saved.title) return 'title';
  if (saved.points.length < LESSON_POINTS.min) return 'points';
  if (saved.question && (!saved.question.text || new Set(saved.question.answers.filter(Boolean)).size < saved.question.answers.length)) return 'question';
  return null;
}

export function lessonLines(lesson: CharacterLessonSettings): string[] {
  return [lesson.intro, ...lesson.points.map((point) => point.text), lesson.takeaway].filter((line) => line.trim());
}

export type QuickStep = 'see' | 'learn' | 'check' | 'remember';

export function quickSteps(lesson: CharacterLessonSettings): QuickStep[] {
  const steps: QuickStep[] = ['see', 'learn'];
  if (lesson.question) steps.push('check');
  if (lesson.takeaway) steps.push('remember');
  return steps;
}

const TYPING_MS_PER_LETTER = 16;
const TYPING_MS = { min: 650, max: 1700 };
const READING_MS_PER_LETTER = 38;

export function typingTime(text: string): number {
  return Math.min(TYPING_MS.max, Math.max(TYPING_MS.min, text.length * TYPING_MS_PER_LETTER));
}

export function readingTime(text: string): number {
  return text.length * READING_MS_PER_LETTER;
}

export function lessonColors(palette: ActivityPalette): Record<string, string> {
  const isDefault = palette === DEFAULT_PALETTE;
  const accent = isDefault ? '#721ba0' : palette.accent;
  return {
    '--lesson-accent': accent,
    '--lesson-ink': isDefault ? '#ffffff' : palette.accentInk,
    '--lesson-deep': isDefault ? '#4f0073' : palette.accentDeep,
    '--lesson-mid': mixHex(accent, '#ffffff', 0.72),
    '--lesson-edge': mixHex(accent, '#ffffff', 0.22),
    '--lesson-soft': mixHex(accent, '#ffffff', 0.1),
  };
}
