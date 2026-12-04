import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ConnectorPath } from './AdminAiAgentTab.icons';
import { Gutter } from './styled';

interface Geometry {
  width: number;
  height: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

const FROM_ANCHOR_MAX = 22;
const TO_ANCHOR_MAX = 14;
const DOT_CLEARANCE = 7;

interface SourceConnectorProps {
  fromRef: RefObject<HTMLElement | null>;
  toRef: RefObject<HTMLElement | null>;
  containerRef: RefObject<HTMLElement | null>;
  tick: number;
}

export default function SourceConnector({ fromRef, toRef, containerRef, tick }: SourceConnectorProps) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<Geometry | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const gutter = gutterRef.current;
      const from = fromRef.current;
      const to = toRef.current;
      if (!gutter || !from || !to || gutter.offsetParent === null) {
        setGeometry(null);
        return;
      }
      const g = gutter.getBoundingClientRect();
      const f = from.getBoundingClientRect();
      const s = to.getBoundingClientRect();
      if (g.width === 0 || f.height === 0 || s.height === 0) {
        setGeometry(null);
        return;
      }
      const nearEdge = (r: DOMRect) => Math.round(r.left + r.width / 2 > g.left + g.width / 2
        ? r.left - g.left - DOT_CLEARANCE
        : r.right - g.left + DOT_CLEARANCE);
      setGeometry({
        width: g.width,
        height: g.height,
        fromX: nearEdge(f),
        fromY: Math.round(f.top + Math.min(f.height / 2, FROM_ANCHOR_MAX) - g.top),
        toX: nearEdge(s),
        toY: Math.round(s.top + Math.min(s.height / 2, TO_ANCHOR_MAX) - g.top),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    [containerRef.current, fromRef.current, toRef.current].forEach((el) => el && observer.observe(el));
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [fromRef, toRef, containerRef, tick]);

  return (
    <Gutter ref={gutterRef}>
      {geometry && <ConnectorPath {...geometry} />}
    </Gutter>
  );
}
