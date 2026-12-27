import type { ReactNode } from 'react';
import { useActivityPalette } from '../../../context/activityPaletteContext';
import { useTranslations } from '../../../context/LanguageContext';
import { lessonColors, lessonFrom, type LessonStyle } from '../../../utils/characterLesson';
import { texts } from './CharacterLesson.i18n';
import CardsLesson from './CardsLesson';
import ChatLesson from './ChatLesson';
import QuickLesson from './QuickLesson';
import SceneLesson from './SceneLesson';
import type { LessonViewProps } from './parts';
import { LessonGround } from './styled';

const VIEWS: Record<LessonStyle, (props: LessonViewProps) => ReactNode> = {
  chat: ChatLesson,
  scene: SceneLesson,
  cards: CardsLesson,
  quick: QuickLesson,
};

interface CharacterLessonProps {
  settings?: Record<string, unknown>;
  header?: ReactNode;
  onDone: () => void;
}

export default function CharacterLesson({ settings, header, onDone }: CharacterLessonProps) {
  const t = useTranslations(texts);
  const palette = useActivityPalette();
  const lesson = lessonFrom(settings);
  const View = VIEWS[lesson.style];
  return (
    <LessonGround className={header ? 'page' : undefined} style={lessonColors(palette)}>
      {header}
      <View lesson={lesson} t={t} onDone={onDone} />
    </LessonGround>
  );
}
