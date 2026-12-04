import { keyframes, styled } from '@mui/material/styles';

const GROUND = '#f6f6fb';
const INK = '#1d1a2e';
const TEXT = '#3b3850';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const SPINE = '#e3e1ee';
const VIOLET = '#6c5ce7';
const NARROW = '@media (max-width: 900px)';
const VIOLET_SOFT = '#efedfd';
const VIOLET_INK = '#4f41cf';

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

const card = {
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 16,
  boxShadow: '0 1px 2px rgba(29,26,46,0.04)',
};

export const ScheduleRoot = styled('div')({ display: 'flex', flexDirection: 'column', gap: 18 });

export const PlanCard = styled('section')({ ...card, padding: '18px 22px' });

export const PlanHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  flexWrap: 'wrap',
  '& .text': { flex: '1 1 320px', minWidth: 0 },
  '& h3': { margin: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 16, fontWeight: 700, color: INK },
  '& p': { margin: '4px 0 0', fontSize: 14, lineHeight: 1.55, color: SOFT },
  '& .actions': { display: 'flex', gap: 8, flexWrap: 'wrap' },
});

export const PlanIcon = styled('span')({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 44,
  height: 44,
  borderRadius: 12,
  background: VIOLET_SOFT,
  color: VIOLET_INK,
});

export const LiveDot = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 13,
  fontWeight: 600,
  color: '#16723a',
  '&::before': { content: '""', width: 8, height: 8, borderRadius: '50%', background: '#22a55a', boxShadow: '0 0 0 3px #e3f7ec' },
});

export const PlanForm = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
  gap: 14,
  marginTop: 18,
  paddingTop: 18,
  borderTop: `1px solid ${LINE}`,
});

export const FormFoot = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flexWrap: 'wrap',
  marginTop: 16,
  '& .grow': { flex: 1 },
});

export const CheckLine = styled('label')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 14,
  color: TEXT,
  cursor: 'pointer',
  '& input': { width: 17, height: 17, margin: 0, accentColor: '#6c5ce7', cursor: 'pointer' },
});

export const OrderTitle = styled('div')({ marginTop: 16, fontSize: 13, fontWeight: 600, color: TEXT });

export const OrderList = styled('ol')({
  margin: '8px 0 0',
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap',
  counterReset: 'step',
  '& li': {
    counterIncrement: 'step',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    height: 32,
    padding: '0 12px 0 10px',
    borderRadius: 10,
    background: GROUND,
    fontSize: 13,
    color: TEXT,
  },
  '& li::before': {
    content: 'counter(step)',
    display: 'grid',
    placeItems: 'center',
    width: 20,
    height: 20,
    borderRadius: '50%',
    background: '#fff',
    border: `1px solid ${LINE}`,
    fontSize: 11.5,
    fontWeight: 700,
    color: VIOLET_INK,
  },
});

type DotKind = 'done' | 'next' | 'plan' | 'skip' | 'live' | 'failed' | 'alert';

const DOTS: Record<DotKind, { fill: string; ring: string }> = {
  done: { fill: '#22a55a', ring: '#22a55a' },
  next: { fill: '#fff', ring: VIOLET },
  plan: { fill: '#fff', ring: '#cfcbe0' },
  skip: { fill: '#fff', ring: '#cfcbe0' },
  live: { fill: VIOLET, ring: VIOLET },
  failed: { fill: '#d64545', ring: '#d64545' },
  alert: { fill: '#fff', ring: '#d64545' },
};

const pulse = keyframes({ from: { boxShadow: '0 0 0 0 rgba(108,92,231,0.45)' }, to: { boxShadow: '0 0 0 9px rgba(108,92,231,0)' } });

export const Timeline = styled('ol')({
  position: 'relative',
  margin: 0,
  padding: '4px 0',
  listStyle: 'none',
  '&::before': { content: '""', position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, marginLeft: -1, background: SPINE },
  [NARROW]: { '&::before': { left: 'auto', insetInlineStart: 21, marginLeft: 0 } },
});

export const TimelineNode = styled('li', noForward)<{ $side: 'start' | 'end' }>(({ $side }) => ({
  position: 'relative',
  display: 'flex',
  justifyContent: $side === 'start' ? 'flex-start' : 'flex-end',
  marginBottom: 12,
  [NARROW]: { justifyContent: 'flex-start', paddingInlineStart: 52 },
}));

export const Dot = styled('span', noForward)<{ $kind: DotKind }>(({ $kind }) => ({
  position: 'absolute',
  top: 20,
  left: '50%',
  zIndex: 1,
  display: 'grid',
  placeItems: 'center',
  width: 22,
  height: 22,
  marginLeft: -11,
  borderRadius: '50%',
  border: `2px ${$kind === 'skip' ? 'dashed' : 'solid'} ${DOTS[$kind].ring}`,
  background: DOTS[$kind].fill,
  color: '#fff',
  boxShadow: $kind === 'next' ? `0 0 0 5px ${VIOLET_SOFT}` : 'none',
  animation: $kind === 'live' ? `${pulse} 1.6s ease-out infinite` : 'none',
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  [NARROW]: { left: 'auto', insetInlineStart: 10, marginLeft: 0 },
}));

export const NodeCard = styled('div', noForward)<{ $tone?: 'next' | 'dim' | 'alert' }>(({ $tone }) => ({
  ...card,
  width: 'calc(50% - 34px)',
  padding: '14px 18px',
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
  ...($tone === 'next' && { borderColor: '#d9d4fb', boxShadow: '0 0 0 3px #f3f1fe' }),
  ...($tone === 'dim' && { background: '#f7f7fb', border: '1px dashed #dcd9ea', boxShadow: 'none' }),
  [NARROW]: { width: '100%' },
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
  '& .when': { fontSize: 12.5, fontWeight: 600, color: $tone === 'next' ? VIOLET_INK : FAINT, fontVariantNumeric: 'tabular-nums' },
  '& .title': { margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.4, color: $tone === 'dim' ? FAINT : $tone === 'alert' ? '#b3261e' : INK, overflowWrap: 'anywhere' },
  '& .sub': { fontSize: 13, color: $tone === 'dim' ? FAINT : SOFT, lineHeight: 1.5 },
  '& .note': { fontSize: 12.5, color: FAINT },
  '& .foot': { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 4px', marginTop: 2, marginInlineStart: -8 },
  '& .foot button': { height: 26 },
  '& .done': { paddingInlineStart: 8, marginInlineEnd: 8, fontSize: 13, fontWeight: 600, color: '#16723a', fontVariantNumeric: 'tabular-nums' },
  '& .quiet': { paddingInlineStart: 8, marginInlineEnd: 8, fontSize: 13, color: SOFT },
}));

const centered = {
  position: 'relative' as const,
  display: 'flex',
  justifyContent: 'center',
  [NARROW]: { justifyContent: 'flex-start' },
};

export const TodayMark = styled('li')({
  ...centered,
  margin: '6px 0 18px',
  '& span': {
    position: 'relative',
    zIndex: 1,
    padding: '6px 14px',
    borderRadius: 999,
    background: VIOLET,
    color: '#fff',
    fontSize: 13,
    fontWeight: 700,
    boxShadow: '0 6px 14px -6px rgba(108,92,231,0.6)',
    fontVariantNumeric: 'tabular-nums',
  },
});

export const EarlierItem = styled('li')({
  ...centered,
  marginBottom: 14,
  '& button': {
    position: 'relative',
    zIndex: 1,
    height: 32,
    padding: '0 14px',
    border: `1px solid ${LINE}`,
    borderRadius: 999,
    background: '#fff',
    color: VIOLET_INK,
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': { background: '#f7f5fc' },
    '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
  },
});

export const VisuallyHidden = styled('span')({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
});

export const TopicEditor = styled('form')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  marginTop: 6,
  '& input': { flex: 1, minWidth: 0 },
});

export const TimeEditor = styled(TopicEditor)({
  flexWrap: 'wrap',
  '& input': { flex: '1 1 150px' },
});

export const PlanNote = styled('p')({ margin: '6px 0 0', fontSize: 13.5, fontWeight: 500, color: VIOLET_INK });

export const LinkButton = styled('button')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 32,
  padding: '0 8px',
  border: 'none',
  borderRadius: 8,
  background: 'none',
  color: VIOLET_INK,
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  '&:hover:not(:disabled)': { background: '#f4f2fe' },
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
  '&:disabled': { opacity: 0.5, cursor: 'default' },
});
