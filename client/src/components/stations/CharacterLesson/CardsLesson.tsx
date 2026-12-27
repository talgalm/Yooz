import { useRef, useState, type PointerEvent } from 'react';
import { CharacterPicture, ProgressDots, pictureClass, type LessonViewProps } from './parts';
import { Action, ActionRow, Badge, Card, CardDots, Column, Deck, Foot, Host, HostPhoto, HostSays, Pile } from './styled';

const SWIPE_PX = 48;

export default function CardsLesson({ lesson, t, onDone }: LessonViewProps) {
  const { points } = lesson;
  const [at, setAt] = useState(0);
  const startX = useRef<number | null>(null);
  const isLast = at >= points.length - 1;
  const point = points[at];
  const says = isLast ? lesson.takeaway || lesson.intro : lesson.intro;

  const turnTo = (index: number) => setAt(Math.max(0, Math.min(points.length - 1, index)));

  const endSwipe = (event: PointerEvent<HTMLDivElement>) => {
    if (startX.current === null) return;
    const moved = event.clientX - startX.current;
    startX.current = null;
    if (Math.abs(moved) < SWIPE_PX) return;
    const isRtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    turnTo(at + ((moved > 0) === isRtl ? 1 : -1));
  };

  return (
    <Column>
      <Host>
        <HostPhoto className={pictureClass(lesson)} aria-hidden><CharacterPicture character={lesson} /></HostPhoto>
        {says && <HostSays key={says} aria-live="polite">{says}</HostSays>}
      </Host>
      <Deck onPointerDown={(event) => { startX.current = event.clientX; }} onPointerUp={endSwipe} onPointerCancel={() => { startX.current = null; }}>
        {point && (
          <Pile className={isLast ? 'end' : undefined}>
            <Card key={at} aria-live="polite">
              <header>
                <Badge aria-hidden>{at + 1}</Badge>
                <span className="of">{t.cardOf(at + 1, points.length)}</span>
              </header>
              {point.title && <h3>{point.title}</h3>}
              <p>{point.text}</p>
            </Card>
          </Pile>
        )}
        <CardDots><ProgressDots count={points.length} at={at} /></CardDots>
      </Deck>
      <Foot>
        <ActionRow>
          {at > 0 && <Action type="button" className="ghost" onClick={() => turnTo(at - 1)}>{t.back}</Action>}
          <Action type="button" onClick={() => (isLast ? onDone() : turnTo(at + 1))}>{isLast ? t.done : t.next}</Action>
        </ActionRow>
      </Foot>
    </Column>
  );
}
