import { keyframes, styled } from '@mui/material/styles';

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

export const PlanCard = styled('section')({ ...card, padding: '22px 26px' });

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

export const CheckLine = styled('label')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 14,
  color: TEXT,
  cursor: 'pointer',
  '& input': { width: 17, height: 17, margin: 0, accentColor: '#6c5ce7', cursor: 'pointer' },
});

type DotKind = 'done' | 'ready' | 'next' | 'plan' | 'skip' | 'live' | 'failed' | 'alert';

const DOTS: Record<DotKind, { fill: string; ring: string }> = {
  done: { fill: '#22a55a', ring: '#22a55a' },
  ready: { fill: '#22a55a', ring: '#22a55a' },
  next: { fill: '#fff', ring: VIOLET },
  plan: { fill: '#fff', ring: '#cfcbe0' },
  skip: { fill: '#fff', ring: '#cfcbe0' },
  live: { fill: VIOLET, ring: VIOLET },
  failed: { fill: '#d64545', ring: '#d64545' },
  alert: { fill: '#fff', ring: '#d64545' },
};

const pulse = keyframes({ from: { boxShadow: '0 0 0 0 rgba(108,92,231,0.45)' }, to: { boxShadow: '0 0 0 9px rgba(108,92,231,0)' } });

const rise = keyframes({ from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } });

export const Timeline = styled('ol')({
  position: 'relative',
  minWidth: 0,
  margin: 0,
  padding: '4px 0',
  listStyle: 'none',
  '&::before': { content: '""', position: 'absolute', top: 0, bottom: 0, insetInlineStart: 21, width: 2, background: SPINE },
  '&.fresh > li': { animation: `${rise} 0.4s ease-out both` },
  ...Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`&.fresh > li:nth-of-type(${index + 2})`, { animationDelay: `${(index + 1) * 70}ms` }])),
  '@media (prefers-reduced-motion: reduce)': { '&.fresh > li': { animation: 'none' } },
});

export const TimelineNode = styled('li')({
  position: 'relative',
  display: 'flex',
  marginBottom: 12,
  paddingInlineStart: 52,
});

export const Dot = styled('span', noForward)<{ $kind: DotKind }>(({ $kind }) => ({
  position: 'absolute',
  top: 20,
  insetInlineStart: 11,
  zIndex: 1,
  display: 'grid',
  placeItems: 'center',
  width: 22,
  height: 22,
  borderRadius: '50%',
  border: `2px ${$kind === 'skip' ? 'dashed' : 'solid'} ${DOTS[$kind].ring}`,
  background: DOTS[$kind].fill,
  color: '#fff',
  boxShadow: $kind === 'next' ? `0 0 0 5px ${VIOLET_SOFT}` : 'none',
  animation: $kind === 'live' ? `${pulse} 1.6s ease-out infinite` : 'none',
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}));

export const NodeCard = styled('div', noForward)<{ $tone?: 'next' | 'dim' | 'alert' }>(({ $tone }) => ({
  ...card,
  flex: 1,
  minWidth: 0,
  padding: '14px 18px',
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
  ...($tone === 'next' && { borderColor: '#d9d4fb', boxShadow: '0 0 0 3px #f3f1fe' }),
  ...($tone === 'dim' && { background: '#f7f7fb', border: '1px dashed #dcd9ea', boxShadow: 'none' }),
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
  '& .top': { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  '& .top .when': { flex: 1 },
  '& .when': { fontSize: 12.5, fontWeight: 600, color: $tone === 'next' ? VIOLET_INK : FAINT, fontVariantNumeric: 'tabular-nums' },
  '& .title': { margin: '3px 0 0', fontSize: 15.5, fontWeight: 800, lineHeight: 1.4, color: $tone === 'dim' ? FAINT : $tone === 'alert' ? '#b3261e' : INK, overflowWrap: 'anywhere' },
  '& .sub': { fontSize: 13, color: $tone === 'dim' ? FAINT : SOFT, lineHeight: 1.5 },
  '& .note': { fontSize: 12.5, color: FAINT },
  '& .activity': { display: 'inline-flex', alignItems: 'center', gap: 7, alignSelf: 'flex-start', marginTop: 8, padding: 0, border: 'none', borderRadius: 6, background: 'none', fontFamily: 'inherit', fontSize: 15, fontWeight: 700, lineHeight: 1.45, color: VIOLET_INK, textAlign: 'start', cursor: 'pointer' },
  '& .activity svg': { flex: 'none' },
  '& .activity bdi': { textDecoration: 'underline', textDecorationColor: '#cfc8fb', textDecorationThickness: 2, textUnderlineOffset: 5, overflowWrap: 'anywhere' },
  '& .activity:hover:not(:disabled) bdi': { textDecorationColor: 'currentColor' },
  '& .activity:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
  '& .activity:disabled': { cursor: 'default' },
  '& .activity:disabled bdi': { textDecoration: 'none' },
  '& .foot': { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 4px', marginTop: 2, marginInlineStart: -8 },
  '& .foot .end': { display: 'flex', alignItems: 'center', gap: 4, marginInlineStart: 'auto', marginInlineEnd: -8 },
  '& .foot button': { height: 26 },
  '& .done': { paddingInlineStart: 8, marginInlineEnd: 8, fontSize: 13, fontWeight: 600, color: '#16723a', fontVariantNumeric: 'tabular-nums' },
  '& .quiet': { paddingInlineStart: 8, marginInlineEnd: 8, fontSize: 13, color: SOFT },
}));

const centered = {
  position: 'relative' as const,
  display: 'flex',
  justifyContent: 'flex-start',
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

export const TopicField = styled('div')({
  position: 'relative',
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 6,
  minHeight: 44,
  padding: '5px 8px',
  border: '1px solid #e4e0ef',
  borderRadius: 10,
  background: '#fff',
  transition: 'border-color 0.15s, box-shadow 0.15s',
  '&:focus-within': { borderColor: '#b9aef5', boxShadow: '0 0 0 3px #e3defc' },
  '& input': { flex: '1 1 160px', minWidth: 0, padding: '5px 4px', border: 'none', outline: 'none', background: 'transparent', fontFamily: 'inherit', fontSize: 14, color: INK },
  '& input::placeholder': { color: '#77708e' },
});

export const TopicTag = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  maxWidth: '100%',
  paddingBlock: 4,
  paddingInlineStart: 10,
  paddingInlineEnd: 4,
  borderRadius: 8,
  background: VIOLET_SOFT,
  color: VIOLET_INK,
  fontSize: 13.5,
  fontWeight: 600,
  '& button': { display: 'grid', placeItems: 'center', width: 22, height: 22, padding: 0, border: 'none', borderRadius: 6, background: 'transparent', color: 'inherit', cursor: 'pointer' },
  '& button:hover': { background: 'rgba(108, 92, 231, 0.14)' },
});

export const TimeEditor = styled(TopicEditor)({
  flexWrap: 'wrap',
  '& input, & select': { flex: 'none', height: 38, paddingBlock: 0 },
  '& input': { width: 148 },
  '& select': { width: 100 },
  '& .actions': { display: 'flex', gap: 8, marginInlineStart: 'auto' },
});

export const PlanNote = styled('p')({ margin: '6px 0 0', fontSize: 13.5, fontWeight: 500, color: VIOLET_INK });

export const LessonNote = styled('p')({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 10,
  margin: '14px 0 0',
  padding: '12px 14px',
  borderRadius: 12,
  background: VIOLET_SOFT,
  border: '1px solid #ddd8fb',
  fontSize: 14,
  lineHeight: 1.55,
  color: TEXT,
  '& .icon': { display: 'inline-flex', flex: 'none', marginTop: 1, color: VIOLET },
  '& strong': { color: VIOLET_INK, fontWeight: 700 },
});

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

const FOCUS_RING = '0 0 0 3px #e3defc';

export const Steps = styled('ol')({ margin: '22px 0 0', padding: 0, listStyle: 'none' });

export const Step = styled('li')({
  position: 'relative',
  display: 'flex',
  gap: 16,
  paddingBottom: 22,
  '&::after': { content: '""', position: 'absolute', insetInlineStart: 14, top: 36, bottom: 6, width: 2, borderRadius: 2, background: '#eceaf5' },
  '&:last-of-type': { paddingBottom: 0, '&::after': { display: 'none' } },
  '& .num': { display: 'grid', placeItems: 'center', flexShrink: 0, width: 30, height: 30, borderRadius: '50%', background: VIOLET_SOFT, color: VIOLET_INK, fontSize: 14, fontWeight: 800 },
  '& .num.optional': { background: '#fff', border: `1.5px dashed ${SPINE}`, color: FAINT },
  '& .body': { flex: 1, minWidth: 0 },
  '& h4': { display: 'flex', alignItems: 'center', gap: 8, margin: '5px 0 12px', fontSize: 15, fontWeight: 700, color: INK },
  '& h4 .optional': { padding: '3px 11px', borderRadius: 999, background: '#e8f5ec', color: '#1f7a45', fontSize: 13, fontWeight: 800 },
  '& textarea': { width: '100%', maxWidth: 640, boxSizing: 'border-box' },
  '& .hint': { margin: '8px 0 0', fontSize: 13, color: FAINT, '& strong': { color: TEXT } },
});

export const StepRow = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  flexWrap: 'wrap',
  '& .word': { fontSize: 14, color: SOFT },
  '& .divider': { width: 1, height: 26, margin: '0 6px', background: LINE },
  '& select': { width: 'auto', minWidth: 96 },
});

export const DayChip = styled('button', noForward)<{ $active: boolean }>(({ $active }) => ({
  display: 'grid',
  placeItems: 'center',
  minWidth: 42,
  height: 40,
  padding: '0 8px',
  border: `1px solid ${$active ? VIOLET : SPINE}`,
  borderRadius: 12,
  background: $active ? VIOLET : '#fff',
  color: $active ? '#fff' : TEXT,
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: $active ? 700 : 600,
  cursor: 'pointer',
  transition: 'background 0.15s, border-color 0.15s',
  '&:hover': $active ? {} : { borderColor: '#b9aef5' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
}));

export const Segmented = styled('div')({ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 12, background: '#f1f0f6' });

export const SegmentOption = styled('button', noForward)<{ $active: boolean }>(({ $active }) => ({
  minWidth: 38,
  height: 34,
  padding: '0 10px',
  border: 'none',
  borderRadius: 9,
  background: $active ? '#fff' : 'transparent',
  boxShadow: $active ? '0 1px 3px rgba(29,26,46,0.12)' : 'none',
  color: $active ? INK : SOFT,
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: $active ? 700 : 600,
  fontVariantNumeric: 'tabular-nums',
  cursor: 'pointer',
  '&:hover': $active ? {} : { color: INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
}));

export const LanguageChip = styled('button', noForward)<{ $active: boolean }>(({ $active }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 36,
  padding: '0 14px',
  border: `1px solid ${$active ? '#c9c1f3' : SPINE}`,
  borderRadius: 999,
  background: $active ? VIOLET_SOFT : '#fff',
  color: $active ? VIOLET_INK : TEXT,
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: $active ? 700 : 600,
  cursor: 'pointer',
  '&:hover': $active ? {} : { borderColor: '#b9aef5' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '&:disabled': { cursor: 'default' },
}));

export const SwitchLine = styled('label')({
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 10,
  fontSize: 14.5,
  fontWeight: 600,
  color: INK,
  cursor: 'pointer',
  '&.soft': { fontWeight: 500, color: SOFT },
  '& input': { position: 'absolute', width: 1, height: 1, margin: 0, opacity: 0 },
  '& .track': { position: 'relative', flexShrink: 0, width: 40, height: 24, borderRadius: 999, background: '#d9d7e6', transition: 'background 0.15s' },
  '& .track::after': { content: '""', position: 'absolute', top: 3, insetInlineStart: 3, width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'inset-inline-start 0.15s' },
  '& input:checked + .track': { background: VIOLET },
  '& input:checked + .track::after': { insetInlineStart: 19 },
  '& input:focus-visible + .track': { boxShadow: FOCUS_RING },
  '@media (prefers-reduced-motion: reduce)': { '& .track, & .track::after': { transition: 'none' } },
});

export const PlanFoot = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flexWrap: 'wrap',
  marginTop: 22,
  paddingTop: 18,
  borderTop: `1px solid ${LINE}`,
  '& .grow': { flex: 1 },
});

type PillKind = 'ok' | 'live' | 'muted' | 'auto' | 'alert';

const PILLS: Record<PillKind, { background: string; color: string }> = {
  ok: { background: '#e5f6ec', color: '#16723a' },
  live: { background: VIOLET_SOFT, color: VIOLET_INK },
  muted: { background: '#f1f0f6', color: FAINT },
  auto: { background: '#fff4dc', color: '#8a5300' },
  alert: { background: '#fdecea', color: '#b3261e' },
};

export const StatusPill = styled('span', noForward)<{ $kind: PillKind }>(({ $kind }) => ({
  flex: 'none',
  padding: '3px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  ...PILLS[$kind],
}));

const sweep = keyframes({ from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(250%)' } });

export const BuildBar = styled('span')({
  position: 'relative',
  display: 'block',
  height: 6,
  marginTop: 10,
  borderRadius: 6,
  background: '#efedf8',
  overflow: 'hidden',
  '[dir="rtl"] &': { transform: 'scaleX(-1)' },
  '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, left: 0, width: '40%', borderRadius: 6, background: `linear-gradient(90deg, ${VIOLET}, #8b2fc9)`, animation: `${sweep} 1.6s ease-in-out infinite` },
  '@media (prefers-reduced-motion: reduce)': { '&::after': { animation: 'none', width: '100%', opacity: 0.35 } },
});

export const TailItem = styled('li')({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  marginInlineStart: 52,
  padding: '12px 14px',
  borderRadius: 12,
  border: '1px dashed #dcd8ef',
  background: '#fbfbfd',
  color: SOFT,
  fontSize: 13,
  lineHeight: 1.55,
  '& svg': { flex: 'none', color: FAINT },
});

export const ScheduleBody = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 264px',
  gap: 18,
  alignItems: 'start',
  [NARROW]: { gridTemplateColumns: 'minmax(0, 1fr)' },
});

export const AgentStepper = styled('ol')({
  ...card,
  display: 'flex',
  alignItems: 'center',
  margin: 0,
  padding: '16px 20px',
  listStyle: 'none',
  '& li': { display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: FAINT },
  '& li:not(:last-of-type)': { flex: 1 },
  '& li:not(:last-of-type)::after': { content: '""', flex: 1, minWidth: 16, height: 2, margin: '0 14px', borderRadius: 2, background: '#bfe6cd' },
  '& li.now:not(:last-of-type)::after, & li.wait:not(:last-of-type)::after': { background: '#eceaf5' },
  '& .circle': { display: 'grid', placeItems: 'center', flex: 'none', width: 28, height: 28, borderRadius: '50%', fontSize: 13, fontWeight: 800, background: '#f1f0f6', color: FAINT },
  '& .label': { whiteSpace: 'nowrap' },
  '& small': { display: 'block', fontSize: 12, fontWeight: 500, color: SOFT, fontVariantNumeric: 'tabular-nums' },
  '& li.ok': { color: INK },
  '& li.ok .circle': { background: '#e5f6ec', color: '#16723a' },
  '& li.now': { color: VIOLET_INK, fontWeight: 800 },
  '& li.now .circle': { background: VIOLET, color: '#fff', boxShadow: `0 0 0 5px ${VIOLET_SOFT}` },
  '& li.alert': { color: '#b3261e' },
  '& li.alert .circle': { background: '#fdecea', color: '#b3261e' },
  [NARROW]: { flexDirection: 'column', alignItems: 'stretch', gap: 12, '& li:not(:last-of-type)::after': { display: 'none' } },
});

export const AgentSideCard = styled('aside')({
  ...card,
  padding: '16px 18px',
  '& h4': { margin: '0 0 6px', fontSize: 13.5, fontWeight: 800, color: INK },
  '& ul': { margin: 0, padding: 0, listStyle: 'none' },
  '& .file': { display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, color: INK, overflowWrap: 'anywhere' },
  '& .file small': { display: 'block', marginTop: 2, fontSize: 12, fontWeight: 500, color: SOFT },
  '& .icon': { display: 'grid', placeItems: 'center', flex: 'none', width: 28, height: 28, borderRadius: 8, background: VIOLET_SOFT, color: VIOLET_INK },
});

export const TopicChips = styled('ul')({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  margin: '18px 0 0',
  padding: 0,
  listStyle: 'none',
  '& li': { padding: '6px 12px', borderRadius: 999, border: `1px solid ${LINE}`, background: '#fbfbfe', fontSize: 13.5, fontWeight: 500, color: TEXT, lineHeight: 1.4 },
});

export const CreateNote = styled('span')({ fontSize: 13.5, color: SOFT });

export const Gate = styled('section')({
  ...card,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  padding: '52px 32px 48px',
  '& .icon': { display: 'grid', placeItems: 'center', width: 64, height: 64, marginBottom: 18, borderRadius: 18, background: VIOLET_SOFT, color: VIOLET_INK },
  '& h3': { margin: '0 0 8px', fontSize: 20, fontWeight: 800, color: INK },
  '& p': { margin: '0 0 22px', maxWidth: 460, fontSize: 14.5, lineHeight: 1.65, color: SOFT },
});
