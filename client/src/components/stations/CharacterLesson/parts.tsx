import { Dots, Face } from './styled';
import type { CharacterLessonSettings } from '../../../utils/characterLesson';
import type { LessonTexts } from './CharacterLesson.i18n';

export interface LessonViewProps {
  lesson: CharacterLessonSettings;
  t: LessonTexts;
  onDone: () => void;
}

type Character = Pick<CharacterLessonSettings, 'characterImage' | 'characterName'>;

export const firstLetter = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '?';

export function CharacterPicture({ character }: { character: Character }) {
  return character.characterImage ? <img src={character.characterImage} alt="" draggable={false} /> : <>{firstLetter(character.characterName)}</>;
}

export const pictureClass = (character: Character): string | undefined => (character.characterImage ? undefined : 'letter');

export function CharacterFace({ character, size, blank = false }: { character: Character; size: number; blank?: boolean }) {
  return (
    <Face size={size} aria-hidden className={blank ? 'blank' : pictureClass(character)}>
      <CharacterPicture character={character} />
    </Face>
  );
}

export function ProgressDots({ count, at }: { count: number; at: number }) {
  return (
    <Dots aria-hidden>
      {Array.from({ length: count }, (_, i) => <i key={i} className={i === at ? 'on' : i < at ? 'done' : undefined} />)}
    </Dots>
  );
}

export const stillMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
