import { keyframes, styled } from '@mui/material/styles';

const INK = '#1d1424';
const INK_SOFT = '#52495a';
const INK_FAINT = '#6d6475';
const LINE = '#e5e1e9';
const CANVAS = '#f8f6fa';
export const CREAM = '#f9f5e4';
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const STILL = '@media (prefers-reduced-motion: reduce)';
const SHORT_PHONE = '@media (max-height: 680px)';
const COLUMN_MAX = 520;

const arrive = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
`;

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
`;

const hop = keyframes`
  0%, 60%, 100% { transform: none; opacity: 0.45; }
  30% { transform: translateY(-4px); opacity: 1; }
`;

export const LessonGround = styled('div')({
  position: 'relative',
  flex: 1,
  height: '100%',
  minHeight: 0,
  '&.page': { height: '100dvh' },
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  background: `linear-gradient(180deg, var(--lesson-soft) 0%, ${CANVAS} 55%)`,
});

export const Column = styled('div')({
  flex: 1,
  minHeight: 0,
  width: '100%',
  maxWidth: COLUMN_MAX,
  marginInline: 'auto',
  paddingTop: 12,
  display: 'flex',
  flexDirection: 'column',
  color: INK,
  fontSize: 16,
  lineHeight: 1.5,
  textAlign: 'start',
});

export const Face = styled('span')<{ size: number }>(({ size }) => ({
  position: 'relative',
  flex: 'none',
  display: 'grid',
  placeItems: 'center',
  width: size,
  height: size,
  borderRadius: '50%',
  overflow: 'hidden',
  background: CREAM,
  border: '2px solid #fff',
  boxShadow: '0 0 0 2px var(--lesson-edge)',
  color: 'var(--lesson-deep)',
  fontSize: size * 0.44,
  fontWeight: 800,
  lineHeight: 1,
  '& img': { position: 'absolute', top: 0, insetInlineStart: '-17.5%', width: '135%', maxWidth: 'none', height: '135%', objectFit: 'cover', objectPosition: '50% 0' },
  '&.blank': { visibility: 'hidden' },
  '&.letter': { background: 'var(--lesson-soft)' },
}));

export const Foot = styled('div')({
  flex: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  padding: '14px 18px max(20px, env(safe-area-inset-bottom))',
});

export const FootNote = styled('p')({
  margin: 0,
  minHeight: 20,
  textAlign: 'center',
  color: INK_FAINT,
  fontSize: 14,
  lineHeight: 1.4,
});

export const ActionRow = styled('div')({ display: 'flex', gap: 10 });

export const Action = styled('button')({
  flex: 1,
  minHeight: 56,
  padding: '10px 18px',
  border: 0,
  borderRadius: 14,
  background: 'var(--lesson-accent)',
  color: 'var(--lesson-ink)',
  boxShadow: '0 4px 0 var(--lesson-deep)',
  fontFamily: 'inherit',
  fontSize: 18,
  fontWeight: 700,
  lineHeight: 1.25,
  cursor: 'pointer',
  transition: `transform 120ms ${EASE}, box-shadow 120ms ${EASE}, background-color 200ms, color 200ms`,
  '&:active:not(:disabled)': { transform: 'translateY(3px)', boxShadow: '0 1px 0 var(--lesson-deep)' },
  '&:focus-visible': { outline: '3px solid var(--lesson-mid)', outlineOffset: 3 },
  '&:disabled': { background: 'var(--lesson-edge)', color: 'var(--lesson-deep)', boxShadow: 'none', cursor: 'default', opacity: 0.75 },
  '&.ghost': {
    flex: '0 0 32%',
    background: '#fff',
    color: 'var(--lesson-deep)',
    border: '1.5px solid var(--lesson-edge)',
    boxShadow: '0 4px 0 var(--lesson-edge)',
  },
});

export const Dots = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  '& i': {
    width: 8,
    height: 8,
    borderRadius: 4,
    background: 'var(--lesson-edge)',
    transition: `width 220ms ${EASE}, background-color 220ms`,
  },
  '& .done': { background: 'var(--lesson-mid)' },
  '& .on': { width: 22, background: 'var(--lesson-accent)' },
});

export const Who = styled('div')({
  flex: 'none',
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  padding: '6px 18px 12px',
  borderBottom: `1px solid ${LINE}`,
  '& b': { display: 'block', fontSize: 17, fontWeight: 700, lineHeight: 1.3 },
  '& span.role': { color: INK_FAINT, fontSize: 14, lineHeight: 1.4 },
});

export const Thread = styled('div')({
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  padding: '16px 16px 8px',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '&.finished': { cursor: 'default' },
});

export const Message = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  gap: 10,
  animation: `${arrive} 320ms ${EASE} both`,
  [STILL]: { animation: 'none' },
});

export const Bubble = styled('span')({
  maxWidth: '80%',
  padding: '11px 15px',
  border: `1px solid ${LINE}`,
  borderRadius: 18,
  borderEndStartRadius: 6,
  background: '#fff',
  boxShadow: '0 2px 6px -4px rgba(29,20,36,.25)',
  fontSize: 17,
  lineHeight: 1.5,
  overflowWrap: 'anywhere',
  '&.key': { background: 'var(--lesson-accent)', borderColor: 'transparent', color: 'var(--lesson-ink)', fontWeight: 600 },
  '&.typing': { display: 'flex', gap: 5, padding: '16px 17px' },
  '&.typing i': { width: 8, height: 8, borderRadius: '50%', background: 'var(--lesson-mid)', animation: `${hop} 1.1s infinite` },
  '&.typing i:nth-of-type(2)': { animationDelay: '140ms' },
  '&.typing i:nth-of-type(3)': { animationDelay: '280ms' },
  [STILL]: { '&.typing i': { animation: 'none' } },
});

export const Stage = styled('div')({
  position: 'relative',
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
  background: CREAM,
  '&.letter': { background: 'var(--lesson-edge)' },
});

export const Portrait = styled('div')({
  position: 'absolute',
  inset: '0 0 130px',
  maxWidth: 640,
  marginInline: 'auto',
  WebkitMaskImage: 'linear-gradient(180deg, #000 74%, transparent 100%)',
  maskImage: 'linear-gradient(180deg, #000 74%, transparent 100%)',
  '& img': { width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 0' },
  '&.letter': { display: 'grid', placeItems: 'center', WebkitMaskImage: 'none', maskImage: 'none' },
});

export const Floor = styled('div')({
  position: 'absolute',
  insetInline: 0,
  bottom: 0,
  height: 230,
  background: 'linear-gradient(180deg, rgba(249,245,228,0) 0%, #efe5c9 60%)',
});

export const SceneTap = styled('button')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  border: 0,
  background: 'transparent',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '&:focus-visible': { outline: '3px solid var(--lesson-mid)', outlineOffset: -4 },
});

export const SpeechBox = styled('div')({
  position: 'absolute',
  insetInline: 14,
  bottom: 'max(18px, env(safe-area-inset-bottom))',
  maxWidth: COLUMN_MAX,
  marginInline: 'auto',
  padding: '26px 18px 14px',
  border: '2px solid var(--lesson-edge)',
  borderRadius: 20,
  background: '#fff',
  color: INK,
  boxShadow: '0 12px 30px -12px rgba(29,20,36,.45)',
  textAlign: 'start',
  pointerEvents: 'none',
  '& > p': { margin: 0, minHeight: '4.5em', fontSize: 19, fontWeight: 500, lineHeight: 1.5, overflowWrap: 'anywhere' },
  '& .unsaid': { visibility: 'hidden' },
  '& .caret': { position: 'relative' },
  '& .caret::after': {
    content: '""',
    position: 'absolute',
    insetInlineStart: 2,
    bottom: 0,
    width: 2,
    height: '1.1em',
    background: 'var(--lesson-accent)',
    animation: `${blink} 700ms steps(1) infinite`,
  },
  '& button': { pointerEvents: 'auto' },
  '&.last > p': { minHeight: '3em', marginBottom: 12 },
  [SHORT_PHONE]: { '& > p': { fontSize: 17, minHeight: '3em' }, '&.last > p': { minHeight: 0 } },
});

export const NameTag = styled('b')({
  position: 'absolute',
  top: -17,
  insetInlineStart: 18,
  maxWidth: 'calc(100% - 36px)',
  padding: '5px 14px',
  borderRadius: 10,
  background: 'var(--lesson-accent)',
  color: 'var(--lesson-ink)',
  boxShadow: '0 3px 0 var(--lesson-deep)',
  fontSize: 15,
  fontWeight: 700,
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
});

export const SpeechMeta = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  minHeight: 44,
  marginTop: 6,
  '& .hint': { display: 'inline-flex', alignItems: 'center', gap: 4, marginInlineStart: 'auto', color: 'var(--lesson-deep)', fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' },
  '& svg': { width: 16, height: 16 },
  '[dir="rtl"] & svg.forward': { transform: 'scaleX(-1)' },
});

export const BackButton = styled('button')({
  display: 'grid',
  placeItems: 'center',
  width: 44,
  height: 44,
  marginInlineStart: -10,
  border: 0,
  borderRadius: 12,
  background: 'transparent',
  color: 'var(--lesson-deep)',
  cursor: 'pointer',
  '&:focus-visible': { outline: '3px solid var(--lesson-mid)' },
});

export const Host = styled('div')({
  flex: 'none',
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  padding: '6px 16px 14px',
});

export const HostPhoto = styled('div')({
  flex: 'none',
  display: 'grid',
  placeItems: 'center',
  width: 144,
  height: 178,
  overflow: 'hidden',
  border: '2px solid #fff',
  borderRadius: 22,
  background: CREAM,
  boxShadow: '0 6px 16px -8px rgba(29,20,36,.4)',
  '& img': { width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 0', transform: 'scale(1.12)', transformOrigin: '50% 0' },
  '&.letter': { background: 'var(--lesson-soft)', color: 'var(--lesson-deep)', fontSize: 60, fontWeight: 800 },
  [SHORT_PHONE]: { width: 92, height: 108 },
});

export const HostSays = styled('p')({
  position: 'relative',
  margin: 0,
  padding: '12px 15px',
  border: `1px solid ${LINE}`,
  borderRadius: 18,
  background: '#fff',
  boxShadow: '0 2px 8px -4px rgba(29,20,36,.25)',
  fontSize: 16,
  fontWeight: 500,
  lineHeight: 1.45,
  overflowWrap: 'anywhere',
  animation: `${arrive} 320ms ${EASE} both`,
  '&::after': {
    content: '""',
    position: 'absolute',
    insetInlineStart: -8,
    top: 'calc(50% - 7px)',
    width: 14,
    height: 14,
    background: '#fff',
    borderInlineStart: `1px solid ${LINE}`,
    borderBottom: `1px solid ${LINE}`,
    transform: 'rotate(45deg)',
  },
  '[dir="rtl"] &::after': { transform: 'rotate(-45deg)' },
  [STILL]: { animation: 'none' },
});

export const Deck = styled('div')({
  position: 'relative',
  flex: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  margin: '4px 22px 0 18px',
  touchAction: 'pan-y',
});

export const Pile = styled('div')({
  position: 'relative',
  minHeight: 0,
  display: 'flex',
  '&::before': {
    content: '""',
    position: 'absolute',
    inset: '10px -8px -10px 8px',
    borderRadius: 22,
    background: 'var(--lesson-edge)',
    transform: 'rotate(-3deg)',
  },
  '&.end::before': { display: 'none' },
});

export const Card = styled('article')({
  position: 'relative',
  flex: 1,
  minWidth: 0,
  minHeight: 'min(292px, 100%)',
  overflowY: 'auto',
  padding: '20px 20px 24px',
  border: `1px solid ${LINE}`,
  borderRadius: 22,
  background: '#fff',
  boxShadow: '0 16px 30px -18px rgba(29,20,36,.45)',
  animation: `${arrive} 320ms ${EASE} both`,
  '& header': { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  '& .of': { color: INK_FAINT, fontSize: 14 },
  '& h3': { margin: '14px 0 0', color: 'var(--lesson-deep)', fontSize: 27, fontWeight: 900, lineHeight: 1.2, overflowWrap: 'anywhere' },
  '& p': { margin: '10px 0 0', color: INK_SOFT, fontSize: 19, lineHeight: 1.55, overflowWrap: 'anywhere' },
  [STILL]: { animation: 'none' },
  [SHORT_PHONE]: {
    padding: '14px 16px 16px',
    '& h3': { marginTop: 10, fontSize: 22 },
    '& p': { marginTop: 6, fontSize: 17, lineHeight: 1.5 },
    '& header > :first-of-type': { width: 38, height: 38, borderRadius: 12, fontSize: 19 },
  },
});

export const Badge = styled('span')({
  flex: 'none',
  display: 'grid',
  placeItems: 'center',
  width: 50,
  height: 50,
  borderRadius: 16,
  background: 'var(--lesson-soft)',
  color: 'var(--lesson-deep)',
  fontSize: 26,
  fontWeight: 900,
  '&.small': { width: 38, height: 38, borderRadius: 12, fontSize: 19 },
});

export const CardDots = styled('div')({ flex: 'none', display: 'flex', justifyContent: 'center', padding: '22px 0 4px' });

export const Steps = styled('ol')({
  flex: 'none',
  display: 'flex',
  gap: 6,
  margin: 0,
  padding: '4px 16px 0',
  listStyle: 'none',
  '& li': { flex: 1, color: INK_FAINT, fontSize: 13, lineHeight: 1.4, textAlign: 'center' },
  '& li::before': { content: '""', display: 'block', height: 6, marginBottom: 5, borderRadius: 3, background: 'var(--lesson-edge)', transition: 'background-color 240ms' },
  '& li.done::before': { background: 'var(--lesson-mid)' },
  '& li.on': { color: 'var(--lesson-deep)', fontWeight: 700 },
  '& li.on::before': { background: 'var(--lesson-accent)' },
});

export const StepBody = styled('div')({
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  display: 'flex',
  flexDirection: 'column',
  padding: '16px 16px 8px',
  animation: `${arrive} 340ms ${EASE} both`,
  [STILL]: { animation: 'none' },
});

export const Opening = styled('div')({
  flex: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  '& .photo': {
    flex: 1,
    minHeight: 160,
    display: 'grid',
    placeItems: 'center',
    overflow: 'hidden',
    border: '2px solid #fff',
    borderRadius: 24,
    background: CREAM,
    boxShadow: '0 10px 24px -14px rgba(29,20,36,.45)',
  },
  '& .photo.letter': { background: 'var(--lesson-soft)' },
  '& .photo img': { width: '100%', height: '100%', minHeight: 0, objectFit: 'cover', objectPosition: '50% 0' },
  '& .who': { margin: '16px 0 0', color: 'var(--lesson-deep)', fontSize: 15, fontWeight: 600 },
  '& h2': { margin: '2px 0 0', color: 'var(--lesson-deep)', fontSize: 28, fontWeight: 900, lineHeight: 1.2, overflowWrap: 'anywhere' },
  '& p.intro': { margin: '8px 0 0', color: INK_SOFT, fontSize: 18, lineHeight: 1.5 },
});

export const Speaker = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  '& p': {
    margin: 0,
    padding: '11px 15px',
    border: `1px solid ${LINE}`,
    borderRadius: 18,
    borderEndStartRadius: 6,
    background: '#fff',
    fontSize: 17,
    fontWeight: 700,
    lineHeight: 1.35,
  },
});

export const PointList = styled('ol')({
  display: 'grid',
  gap: 12,
  margin: '16px 0 0',
  padding: 0,
  listStyle: 'none',
  '& li': { display: 'flex', gap: 14, padding: 14, border: `1px solid ${LINE}`, borderRadius: 18, background: '#fff' },
  '& b': { display: 'block', color: 'var(--lesson-deep)', fontSize: 17, fontWeight: 800, lineHeight: 1.3 },
  '& p': { margin: '2px 0 0', color: INK_SOFT, fontSize: 16, lineHeight: 1.5, overflowWrap: 'anywhere' },
});

export const QuestionCard = styled('div')({
  marginTop: 14,
  padding: '18px 16px',
  border: `1px solid ${LINE}`,
  borderRadius: 20,
  background: '#fff',
  '& h3': { margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.45, overflowWrap: 'anywhere' },
});

export const Answer = styled('button')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  width: '100%',
  minHeight: 50,
  marginTop: 10,
  padding: '11px 14px',
  border: `1.5px solid ${LINE}`,
  borderRadius: 14,
  background: '#fff',
  color: INK,
  fontFamily: 'inherit',
  fontSize: 16,
  lineHeight: 1.4,
  textAlign: 'start',
  cursor: 'pointer',
  transition: 'border-color 160ms, background-color 160ms, color 160ms',
  '&:active:not(:disabled)': { background: 'var(--lesson-soft)' },
  '&:focus-visible': { outline: '3px solid var(--lesson-mid)', outlineOffset: 2 },
  '&:disabled': { color: INK_FAINT, cursor: 'default' },
  '&.right': { borderColor: '#0e9f6e', background: '#dbfbea', color: '#026c49', fontWeight: 700 },
  '&.wrong': { borderColor: '#cc2e38', background: '#ffebe9', color: '#a31f29', fontWeight: 700 },
  '& svg': { flex: 'none', width: 24, height: 24, padding: 5, borderRadius: '50%', background: '#018057', color: '#fff' },
  '&.wrong svg': { background: '#cc2e38' },
});

export const Reaction = styled('p')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  margin: '14px 0 0',
  scrollMarginBottom: 12,
  color: INK_SOFT,
  fontSize: 16,
  lineHeight: 1.45,
  animation: `${arrive} 320ms ${EASE} both`,
  '& b': { color: '#a31f29' },
  '&.right b': { color: '#018057' },
  [STILL]: { animation: 'none' },
});

export const Remember = styled('div')({
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 20,
  padding: '8px 4px',
  textAlign: 'center',
  '& h3': { margin: 0, color: INK_FAINT, fontSize: 16, fontWeight: 600 },
  '& p': {
    margin: 0,
    padding: '24px 22px',
    borderRadius: 24,
    background: 'var(--lesson-accent)',
    color: 'var(--lesson-ink)',
    boxShadow: '0 5px 0 var(--lesson-deep)',
    fontSize: 23,
    fontWeight: 800,
    lineHeight: 1.4,
    overflowWrap: 'anywhere',
  },
});
