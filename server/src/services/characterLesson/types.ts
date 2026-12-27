export const CHARACTER_LESSON = 'characterLesson';

export const LESSON_STYLES = ['chat', 'scene', 'cards', 'quick'] as const;
export type LessonStyle = typeof LESSON_STYLES[number];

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

export interface LessonTexts {
  title: string;
  intro: string;
  points: LessonPoint[];
  question: LessonQuestion | null;
  takeaway: string;
}

export interface CharacterLessonSettings extends LessonTexts {
  style: LessonStyle;
  characterName: string;
  characterRole: string;
  characterImage: string;
}

export interface LessonCharacter {
  name: string;
  role: string;
  look: string;
}

export interface WrittenLesson extends LessonTexts {
  question: LessonQuestion;
  character: LessonCharacter;
  proofs: string[];
}

export function isLessonStyle(value: unknown): value is LessonStyle {
  return (LESSON_STYLES as readonly unknown[]).includes(value);
}

export function lessonSettings(lesson: WrittenLesson, style: LessonStyle, characterImage: string): CharacterLessonSettings {
  const { title, intro, points, question, takeaway, character } = lesson;
  return { style, characterName: character.name, characterRole: character.role, characterImage, title, intro, points, question, takeaway };
}
