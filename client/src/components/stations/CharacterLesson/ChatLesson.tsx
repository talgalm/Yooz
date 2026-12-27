import { useEffect, useRef, useState } from 'react';
import { lessonLines, readingTime, typingTime } from '../../../utils/characterLesson';
import { CharacterFace, stillMotion, type LessonViewProps } from './parts';
import { Action, Bubble, Column, Foot, FootNote, Message, Thread, Who } from './styled';

export default function ChatLesson({ lesson, t, onDone }: LessonViewProps) {
  const lines = lessonLines(lesson);
  const [shown, setShown] = useState(() => (stillMotion() ? lines.length : 0));
  const thread = useRef<HTMLDivElement>(null);
  const finished = shown >= lines.length;
  const previous = shown > 0 ? lines[shown - 1] : '';
  const upcoming = finished ? '' : lines[shown];
  const [typing, setTyping] = useState(true);

  useEffect(() => {
    if (!upcoming) return undefined;
    setTyping(false);
    const pause = previous ? readingTime(previous) : 0;
    const startTyping = window.setTimeout(() => setTyping(true), pause);
    const arrive = window.setTimeout(() => setShown((n) => n + 1), pause + typingTime(upcoming));
    return () => {
      window.clearTimeout(startTyping);
      window.clearTimeout(arrive);
    };
  }, [previous, upcoming]);

  useEffect(() => {
    const box = thread.current;
    box?.scrollTo({ top: box.scrollHeight, behavior: stillMotion() ? 'auto' : 'smooth' });
  }, [shown, typing]);

  const showNext = () => setShown((n) => Math.min(lines.length, n + 1));
  const isKey = (index: number) => Boolean(lesson.takeaway.trim()) && index === lines.length - 1;

  return (
    <Column>
      <Who>
        <CharacterFace character={lesson} size={50} />
        <div>
          <b>{lesson.characterName}</b>
          <span className="role">{[lesson.characterRole, !finished && typing ? t.typing : t.present].filter(Boolean).join(' · ')}</span>
        </div>
      </Who>
      <Thread ref={thread} role="log" className={finished ? 'finished' : undefined} onClick={showNext}>
        {lines.slice(0, shown).map((line, index) => (
          <Message key={index}>
            <CharacterFace character={lesson} size={30} blank={index < shown - 1 || (!finished && typing)} />
            <Bubble className={isKey(index) ? 'key' : undefined}>{line}</Bubble>
          </Message>
        ))}
        {!finished && typing && (
          <Message aria-hidden>
            <CharacterFace character={lesson} size={30} />
            <Bubble className="typing"><i /><i /><i /></Bubble>
          </Message>
        )}
      </Thread>
      <Foot>
        <Action type="button" disabled={!finished} onClick={onDone}>{t.done}</Action>
        <FootNote>{finished ? t.chatEnd : t.chatHint}</FootNote>
      </Foot>
    </Column>
  );
}
