import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { styled } from '@mui/material/styles';
import { currentScreenScale } from '../hooks/useScreenFit';

const SMALLEST_TEXT = 0.7;
const STEP = 0.04;

export const FIT_SCROLLER = { 'data-fit-scroller': true } as const;
const SCROLLER_SELECTOR = '[data-fit-scroller]';

const Frame = styled('div')({
  position: 'relative',
  flex: 1,
  minHeight: 0,
  width: '100%',
  alignSelf: 'stretch',
});

const Content = styled('div')({
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  transformOrigin: '0 0',
});

const TooLongContext = createContext(false);

export function useIsTooLongForScreen(): boolean {
  return useContext(TooLongContext);
}

export function isLastItemCut(scroller: HTMLElement): boolean {
  const last = scroller.lastElementChild as HTMLElement | null;
  if (!last) return false;
  const listTop = last.offsetParent === scroller ? 0 : scroller.offsetTop;
  return last.offsetTop - listTop + last.offsetHeight > scroller.clientHeight + 1;
}

function drawAt(content: HTMLElement, scale: number): void {
  const roomBeforeShrinking = `${100 / scale}%`;
  content.style.width = roomBeforeShrinking;
  content.style.height = roomBeforeShrinking;
  content.style.transform = scale === 1 ? '' : `scale(${scale})`;
}

function shrinkUntilItFits(content: HTMLElement, scroller: HTMLElement, from: number): number | null {
  const smallest = Math.min(from, SMALLEST_TEXT / currentScreenScale());
  for (let scale = from; scale >= smallest; scale -= STEP) {
    drawAt(content, scale);
    if (!isLastItemCut(scroller)) return scale;
  }
  return null;
}

interface FitToSpaceProps {
  contentKey: string | number;
  frozen?: boolean;
  whenTooLong: 'smallest' | 'fullSize';
  children: ReactNode;
}

export default function FitToSpace({ contentKey, frozen = false, whenTooLong, children }: FitToSpaceProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef(1);
  const [isTooLong, setIsTooLong] = useState(false);

  const fit = useCallback((from: number) => {
    const content = contentRef.current;
    const scroller = content?.querySelector<HTMLElement>(SCROLLER_SELECTOR);
    if (!content || !scroller || frozen) return;
    const fitting = shrinkUntilItFits(content, scroller, from);
    const smallest = Math.min(from, SMALLEST_TEXT / currentScreenScale());
    scaleRef.current = fitting ?? (whenTooLong === 'fullSize' ? 1 : smallest);
    if (fitting === null) drawAt(content, scaleRef.current);
    setIsTooLong(fitting === null);
  }, [frozen, whenTooLong]);

  useLayoutEffect(() => fit(1), [contentKey, fit]);
  useLayoutEffect(() => fit(scaleRef.current));

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const startOver = () => fit(1);
    const observer = new ResizeObserver(startOver);
    observer.observe(frame);
    document.fonts?.addEventListener('loadingdone', startOver);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener('loadingdone', startOver);
    };
  }, [fit]);

  return (
    <TooLongContext.Provider value={isTooLong}>
      <Frame ref={frameRef} onLoadCapture={() => fit(1)}>
        <Content ref={contentRef}>{children}</Content>
      </Frame>
    </TooLongContext.Provider>
  );
}
