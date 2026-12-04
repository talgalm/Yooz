import type { ReactNode } from 'react';
import type { StationKind } from './aiAgentApi';

const KIND_PATHS: Record<StationKind, ReactNode> = {
  text: <><path d="M5 6h14" /><path d="M5 10h14" /><path d="M5 14h9" /><path d="M5 18h6" /></>,
  trivia: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.5" /><path d="M12 17h.01" /></>,
  trueFalse: <><path d="m4 12 3 3 5-6" /><path d="m14 9 6 6" /><path d="m20 9-6 6" /></>,
  order: <><path d="M10 6h10" /><path d="M10 12h10" /><path d="M10 18h10" /><path d="M4 5h1.5v3" /><path d="M4 11.5h2l-2 2.5h2" /><path d="M4 17h2v3H4" /></>,
  ballGame: <><circle cx="12" cy="12" r="9" /><path d="m12 7 4 3-1.5 4.5h-5L8 10z" /><path d="M12 3v4M21 10l-5 0M3 10h5M7 20l2.5-5.5M17 20l-2.5-5.5" /></>,
  riddle: <><circle cx="8" cy="15" r="4" /><path d="m11 12 8-8" /><path d="m16 7 2 2" /><path d="m14 9 2 2" /></>,
  enteringText: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>,
  feedback: <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>,
  photoTask: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
};

export type UiIconName = 'doc' | 'globe' | 'save' | 'refresh' | 'check' | 'next' | 'prev' | 'warn' | 'plus' | 'close' | 'play' | 'external' | 'spark' | 'message';

const UI_PATHS: Record<UiIconName, ReactNode> = {
  doc: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" /></>,
  save: <><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M8 3v5h7V3" /><rect x="7" y="13" width="10" height="6" rx="1" /></>,
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  next: <path d="m15 6-6 6 6 6" />,
  prev: <path d="m9 6 6 6-6 6" />,
  warn: <><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17h.01" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  play: <><circle cx="12" cy="12" r="9" /><path d="m10 8.5 6 3.5-6 3.5z" /></>,
  external: <><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
  spark: <><path d="M11 3l1.9 4.9L17.8 9.8l-4.9 1.9L11 16.6l-1.9-4.9L4.2 9.8l4.9-1.9L11 3z" /><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" /></>,
  message: <><path d="M4 5h16v11H9l-5 4z" /></>,
};

function Glyph({ children, size, stroke }: { children: ReactNode; size: number; stroke: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

export function KindGlyph({ kind, size = 18 }: { kind: StationKind; size?: number }) {
  return <Glyph size={size} stroke={2}>{KIND_PATHS[kind]}</Glyph>;
}

export function UiIcon({ name, size = 17, stroke = 1.9 }: { name: UiIconName; size?: number; stroke?: number }) {
  return <Glyph size={size} stroke={stroke}>{UI_PATHS[name]}</Glyph>;
}

const CONNECTOR_MOTION = '220ms cubic-bezier(0.16, 1, 0.3, 1)';

export function ConnectorPath({ width, height, fromX, fromY, toX, toY }: { width: number; height: number; fromX: number; fromY: number; toX: number; toY: number }) {
  const mid = width / 2;
  const d = `M${fromX} ${fromY} H${mid + (fromX > toX ? 6 : -6)} C${mid} ${fromY} ${mid} ${toY} ${mid + (fromX > toX ? -6 : 6)} ${toY} H${toX}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', overflow: 'visible' }} aria-hidden>
      <path d={d} fill="none" stroke="#6c5ce7" strokeWidth={2} strokeLinecap="round" style={{ transition: `d ${CONNECTOR_MOTION}` }} />
      <circle cx={fromX} cy={fromY} r={4.5} fill="#6c5ce7" style={{ transition: `cx ${CONNECTOR_MOTION}, cy ${CONNECTOR_MOTION}` }} />
      <circle cx={toX} cy={toY} r={4.5} fill="#6c5ce7" style={{ transition: `cx ${CONNECTOR_MOTION}, cy ${CONNECTOR_MOTION}` }} />
    </svg>
  );
}
