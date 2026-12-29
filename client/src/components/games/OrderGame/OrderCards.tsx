import { useEffect, useState, type HTMLAttributes, type RefObject } from 'react';
import { FIT_SCROLLER, useIsTooLongForScreen } from '../../FitToSpace';
import { ScrollMoreHint } from '../TriviaGame/styled';
import { MoreBelowIcon } from './OrderGame.icons';
import { NatureCardsList, OrderCardsArea } from './styled';

interface OrderCardsProps extends HTMLAttributes<HTMLDivElement> {
  listRef: RefObject<HTMLDivElement | null>;
  cardCount: number;
}

const ALMOST_AT_THE_END = 12;

export default function OrderCards({ listRef, cardCount, children, ...pointerHandlers }: OrderCardsProps) {
  const scrolls = useIsTooLongForScreen();
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !scrolls) {
      setHasMoreBelow(false);
      return;
    }
    const update = () => setHasMoreBelow(list.scrollHeight - list.scrollTop - list.clientHeight > ALMOST_AT_THE_END);
    update();
    list.addEventListener('scroll', update, { passive: true });
    return () => list.removeEventListener('scroll', update);
  }, [listRef, scrolls]);

  return (
    <OrderCardsArea>
      <NatureCardsList {...FIT_SCROLLER} ref={listRef} cardCount={cardCount} $scrolls={scrolls} {...pointerHandlers}>
        {children}
      </NatureCardsList>
      {hasMoreBelow && <ScrollMoreHint aria-hidden><MoreBelowIcon /></ScrollMoreHint>}
    </OrderCardsArea>
  );
}
