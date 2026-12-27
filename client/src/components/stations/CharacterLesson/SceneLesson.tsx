import { useEffect, useState } from 'react';
import { lessonLines } from '../../../utils/characterLesson';
import { BackIcon, ForwardIcon } from './CharacterLesson.icons';
import { CharacterFace, CharacterPicture, ProgressDots, pictureClass, stillMotion, type LessonViewProps } from './parts';
import { Action, BackButton, Floor, NameTag, Portrait, SceneTap, SpeechBox, SpeechMeta, Stage } from './styled';

const LETTER_MS = 26;
const LETTERS_AT_ONCE = 2;

function useTypedLetters(lines: string[], at: number): [number, () => void] {
  const [typing, setTyping] = useState({ at: 0, letters: 0 });
  const length = lines[at]?.length ?? 0;
  const letters = at < typing.at || stillMotion() ? length : at === typing.at ? typing.letters : 0;
  const isTyping = letters < length;
  useEffect(() => {
    if (!isTyping) return undefined;
    const timer = window.setInterval(() => {
      setTyping((now) => ({ at, letters: Math.min(length, (now.at === at ? now.letters : 0) + LETTERS_AT_ONCE) }));
    }, LETTER_MS * LETTERS_AT_ONCE);
    return () => window.clearInterval(timer);
  }, [at, length, isTyping]);
  return [letters, () => setTyping({ at, letters: length })];
}

export default function SceneLesson({ lesson, t, onDone }: LessonViewProps) {
  const lines = lessonLines(lesson);
  const [at, setAt] = useState(0);
  const line = lines[at] ?? '';
  const [typed, finishTyping] = useTypedLetters(lines, at);
  const isTyping = typed < line.length;
  const isLast = at >= lines.length - 1;

  const goOn = () => {
    if (isTyping) finishTyping();
    else if (!isLast) setAt(at + 1);
  };

  return (
    <Stage>
      <Portrait className={pictureClass(lesson)}>
        {lesson.characterImage ? <CharacterPicture character={lesson} /> : <CharacterFace character={lesson} size={190} />}
      </Portrait>
      <Floor />
      <SceneTap type="button" aria-label={t.tapNext} onClick={goOn} />
      <SpeechBox className={isLast ? 'last' : undefined}>
        {lesson.characterName && <NameTag>{lesson.characterName}</NameTag>}
        <p aria-label={line} aria-live="polite">
          <span aria-hidden className={isTyping ? 'caret' : undefined}>{line.slice(0, typed)}</span>
          <span aria-hidden className="unsaid">{line.slice(typed)}</span>
        </p>
        {isLast && <Action type="button" style={{ width: '100%' }} onClick={onDone}>{t.done}</Action>}
        <SpeechMeta>
          {at > 0 && <BackButton type="button" aria-label={t.back} onClick={() => setAt(at - 1)}><BackIcon /></BackButton>}
          <span role="img" aria-label={t.line(at + 1, lines.length)}><ProgressDots count={lines.length} at={at} /></span>
          {!isLast && <span className="hint">{t.tapNext}<ForwardIcon /></span>}
        </SpeechMeta>
      </SpeechBox>
    </Stage>
  );
}
