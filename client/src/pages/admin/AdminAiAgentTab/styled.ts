import { styled, keyframes } from '@mui/material/styles';

const VIOLET = '#6c5ce7';
const VIOLET_INK = '#4a3bc4';
const VIOLET_TINT = '#f0edfb';
const INK = '#241f38';
const TEXT = '#333';
const SOFT = '#6b6580';
const MUTED = '#6f6886';
const LINE = '#ecebf4';
const HAIR = '#f1eff6';
const BORDER = '#e4e0ef';
const FOCUS_RING = '0 0 0 3px #e3defc';
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

export const Card = styled('section')({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  padding: 20,
  borderRadius: 16,
  border: `1px solid ${LINE}`,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  minWidth: 0,
  marginBottom: 18,
  '@media (max-width: 600px)': { padding: 16, borderRadius: 14 },
});

export const CardTitle = styled('h2')({ margin: 0, fontSize: 16, fontWeight: 800, color: INK });

export const PageSub = styled('p')({ margin: 0, fontSize: 14, color: SOFT, maxWidth: 720, lineHeight: 1.6 });

export const PageActions = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  flexWrap: 'wrap',
  marginBottom: 18,
});

export const Spacer = styled('div')({ flex: 1 });

export const Row = styled('div')({ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' });

export const Stack = styled('div')({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 });

export const Grid = styled('div')({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 });

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet';

export const Button = styled('button', noForward)<{ $variant?: ButtonVariant; $small?: boolean }>(({ $variant = 'secondary', $small }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  height: $small ? 32 : 38,
  padding: $small ? '0 12px' : '0 16px',
  fontSize: $small ? 13 : 14,
  fontWeight: 700,
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
  borderRadius: 10,
  cursor: 'pointer',
  border: $variant === 'primary' || $variant === 'quiet' ? 'none' : `1px solid ${$variant === 'danger' ? '#f1c4c4' : BORDER}`,
  background: $variant === 'primary' ? `linear-gradient(135deg, ${VIOLET} 0%, #8b2fc9 100%)` : $variant === 'quiet' ? 'transparent' : '#fff',
  color: $variant === 'primary' ? '#fff' : $variant === 'danger' ? '#c0392b' : $variant === 'quiet' ? '#5b4bd6' : '#443c66',
  boxShadow: $variant === 'primary' ? '0 4px 12px rgba(108,92,231,0.28)' : 'none',
  transition: `background 0.15s, border-color 0.15s, box-shadow 0.15s`,
  '&:hover:not(:disabled)': $variant === 'primary'
    ? { boxShadow: '0 6px 16px rgba(108,92,231,0.36)' }
    : { background: $variant === 'danger' ? '#fdf3f3' : '#f7f5fc', borderColor: $variant === 'danger' ? '#eba9a9' : '#d5cfe6' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '&:disabled': { opacity: 0.55, cursor: 'default' },
  '& svg': { flexShrink: 0 },
}));

export const IconButton = styled('button')({
  width: 32,
  height: 32,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 8,
  border: `1px solid ${BORDER}`,
  background: '#fff',
  color: SOFT,
  cursor: 'pointer',
  '&:hover:not(:disabled)': { background: '#f7f5fc', color: INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '&:disabled': { opacity: 0.4, cursor: 'default' },
  '[dir="ltr"] & svg': { transform: 'scaleX(-1)' },
});

const control = {
  padding: '10px 12px',
  fontSize: 14,
  lineHeight: 1.55,
  color: INK,
  border: `1px solid ${BORDER}`,
  borderRadius: 10,
  fontFamily: 'inherit',
  background: '#fff',
  minWidth: 0,
  transition: 'border-color 0.15s, box-shadow 0.15s',
  '&::placeholder': { color: '#77708e' },
  '&:focus': { outline: 'none', borderColor: '#b9aef5', boxShadow: FOCUS_RING },
  '&:disabled': { background: '#faf9fd', color: SOFT },
};

export const TextInput = styled('input')(control);

export const TextArea = styled('textarea')({ ...control, resize: 'none', minHeight: 64 });

const chevron = `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${MUTED.replace('#', '%23')}' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

export const SelectInput = styled('select')({
  ...control,
  appearance: 'none',
  WebkitAppearance: 'none',
  paddingInlineEnd: 36,
  cursor: 'pointer',
  backgroundImage: chevron,
  backgroundRepeat: 'no-repeat',
  backgroundSize: 15,
  backgroundPosition: 'right 12px center',
  '[dir="rtl"] &': { backgroundPosition: 'left 12px center' },
  '&:disabled': { backgroundColor: '#faf9fd', color: SOFT, cursor: 'default' },
});

export const Field = styled('label')({ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: MUTED });

export const FieldLabel = styled('span')({ fontSize: 12.5, fontWeight: 600, color: MUTED });

export const Hint = styled('span')({ fontSize: 12.5, color: MUTED, lineHeight: 1.5 });

export const Muted = styled('span')({ fontSize: 13, color: MUTED });

export const Segments = styled('div')({
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: 2,
  padding: 3,
  borderRadius: 10,
  background: '#ece9f6',
  alignSelf: 'flex-start',
  maxWidth: '100%',
});

export const Segment = styled('button', noForward)<{ $active: boolean; $correct?: boolean }>(({ $active, $correct }) => ({
  padding: '6px 14px',
  fontSize: 13.5,
  fontWeight: 600,
  fontFamily: 'inherit',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  background: $active ? ($correct ? '#f3fbf6' : '#fff') : 'transparent',
  color: $active ? ($correct ? '#1f7a45' : INK) : SOFT,
  boxShadow: $active ? ($correct ? 'inset 0 0 0 1px #bfe6cd' : '0 1px 3px rgba(16,12,40,0.1)') : 'none',
  transition: 'background 0.15s, color 0.15s',
  '&:hover': { color: INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
}));

type Tone = 'violet' | 'green' | 'amber' | 'red' | 'grey';

export const Chip = styled('span', noForward)<{ $tone?: Tone | 'purple' }>(({ $tone = 'grey' }) => {
  const tones: Record<Tone | 'purple', [string, string]> = {
    violet: [VIOLET_TINT, '#5b4bd6'],
    purple: [VIOLET_TINT, '#5b4bd6'],
    green: ['#e8f5ec', '#1f7a45'],
    amber: ['#fff4e0', '#a35f00'],
    red: ['#fdeaea', '#b03a2e'],
    grey: ['#f1eff6', SOFT],
  };
  const [bg, fg] = tones[$tone];
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '3px 9px',
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 600,
    background: bg,
    color: fg,
    whiteSpace: 'nowrap',
  };
});

const note = { padding: '10px 14px', borderRadius: 10, fontSize: 13.5, lineHeight: 1.55 };

export const ErrorBox = styled('div')({ ...note, background: '#fdeaea', color: '#a93226', fontWeight: 600 });

export const InfoBox = styled('div')({ ...note, background: VIOLET_TINT, color: VIOLET_INK });

export const SuccessBox = styled('div')({ ...note, background: '#e8f5ec', color: '#1e6b45', fontWeight: 600 });

export const Table = styled('table')({
  width: '100%',
  borderCollapse: 'collapse',
  '& th, & td': { textAlign: 'start', padding: '13px 18px' },
  '& th': {
    fontWeight: 600,
    color: MUTED,
    fontSize: 12.5,
    whiteSpace: 'nowrap',
    background: '#faf9fd',
    borderBottom: '1px solid #eeecf5',
  },
  '& td': { fontSize: 14, color: TEXT, borderBottom: '1px solid #f4f2f9', verticalAlign: 'middle' },
  '& tbody tr:last-child td': { borderBottom: 'none' },
  '@media (max-width: 600px)': { '& th, & td': { padding: '10px 12px', fontSize: 13 } },
});

export const ClickableRow = styled('tr')({
  cursor: 'pointer',
  transition: 'background 0.15s',
  '&:hover': { background: '#faf8fe' },
  '&:focus-visible': { outline: 'none', background: '#f5f2fe' },
});

export const TableCard = styled('div')({
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 16,
  overflow: 'hidden',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
});

export const Disclosure = styled('details')({
  borderTop: `1px solid ${HAIR}`,
  paddingTop: 12,
  '& > summary': { cursor: 'pointer', fontSize: 13.5, fontWeight: 600, color: SOFT },
  '&[open] > summary': { marginBottom: 14 },
});

export const ComposerTitle = styled('h2')({ margin: 0, fontSize: 20, fontWeight: 800, color: INK, letterSpacing: '-0.01em' });

export const BigTextArea = styled('textarea')({
  ...control,
  padding: '14px 16px',
  fontSize: 16,
  lineHeight: 1.6,
  minHeight: 96,
  resize: 'none',
});

export const ExampleChip = styled('button')({
  padding: '6px 12px',
  borderRadius: 999,
  border: `1px solid ${BORDER}`,
  background: '#fff',
  color: SOFT,
  fontSize: 13,
  fontFamily: 'inherit',
  cursor: 'pointer',
  transition: 'border-color 0.15s, color 0.15s',
  '&:hover': { borderColor: '#c9c0f5', color: VIOLET_INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
});

export const UploadSlot = styled('div')({
  display: 'inline-flex',
  '& > button': {
    display: 'inline-flex',
    alignItems: 'center',
    height: 38,
    padding: '0 16px',
    borderRadius: 10,
    border: `1px solid ${BORDER}`,
    background: '#fff',
    color: '#443c66',
    fontSize: 14,
    fontWeight: 700,
    fontFamily: 'inherit',
  },
  '& > button:hover:not(:disabled)': { background: '#f7f5fc', borderColor: '#d5cfe6', color: '#443c66' },
});

export const EmptyBank = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  padding: '44px 20px 36px',
  marginTop: 18,
  borderTop: `1px solid ${HAIR}`,
  '& .icon': { display: 'grid', placeItems: 'center', width: 56, height: 56, borderRadius: 16, background: VIOLET_TINT, color: VIOLET, marginBottom: 16 },
  '& b': { fontSize: 17, fontWeight: 700, color: INK },
  '& p': { margin: '6px 0 22px', maxWidth: 420, fontSize: 14, lineHeight: 1.6, color: SOFT },
});

export const EmptyUpload = styled('div')({
  display: 'inline-flex',
  '& > button': {
    height: 44,
    padding: '0 28px',
    borderRadius: 12,
    border: 'none',
    background: `linear-gradient(135deg, ${VIOLET} 0%, #8b2fc9 100%)`,
    color: '#fff',
    fontSize: 15,
    fontWeight: 700,
    fontFamily: 'inherit',
    boxShadow: '0 6px 16px rgba(108,92,231,0.28)',
  },
  '& > button:hover:not(:disabled)': { background: `linear-gradient(135deg, ${VIOLET} 0%, #8b2fc9 100%)`, color: '#fff', boxShadow: '0 8px 20px rgba(108,92,231,0.38)' },
  '& > button:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
});

export const SettingsPanel = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  paddingTop: 16,
  borderTop: `1px solid ${HAIR}`,
});

export const Strip = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flexWrap: 'wrap',
  padding: '12px 12px 12px 16px',
  borderRadius: 16,
  border: `1px solid ${LINE}`,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  '[dir="rtl"] &': { padding: '12px 16px 12px 12px' },
});

export const StripPrompt = styled('p')({
  flex: '1 1 320px',
  minWidth: 0,
  margin: 0,
  fontSize: 15,
  fontWeight: 500,
  color: INK,
  lineHeight: 1.5,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  '& b': { fontWeight: 600, color: MUTED, marginInlineEnd: 8 },
});

export const TitleRow = styled('div')({
  display: 'flex',
  alignItems: 'baseline',
  gap: '6px 16px',
  flexWrap: 'wrap',
  margin: '26px 4px 14px',
});

export const TitleInput = styled('input')({
  flex: '0 1 auto',
  minWidth: 0,
  width: 'auto',
  maxWidth: '100%',
  margin: 0,
  padding: '2px 6px',
  marginInlineStart: -6,
  fontSize: 24,
  fontWeight: 800,
  letterSpacing: '-0.01em',
  color: INK,
  fontFamily: 'inherit',
  border: '1px solid transparent',
  borderRadius: 8,
  background: 'transparent',
  transition: 'border-color 0.15s, background 0.15s',
  '&:hover:not(:disabled)': { borderColor: BORDER },
  '&:focus': { outline: 'none', borderColor: '#b9aef5', background: '#fff', boxShadow: FOCUS_RING },
  '&:disabled': { color: INK },
  '@media (max-width: 600px)': { fontSize: 19 },
});

export const TitleMeta = styled('span')({ fontSize: 14, color: MUTED, fontVariantNumeric: 'tabular-nums' });

export const Columns = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(232px, 1fr) minmax(300px, 1.6fr) 36px minmax(230px, 1fr)',
  alignItems: 'start',
  '& > :nth-of-type(1)': { marginInlineEnd: 16 },
  '@media (max-width: 1100px)': {
    gridTemplateColumns: 'minmax(210px, 280px) minmax(0, 1fr)',
    rowGap: 20,
    '& > :nth-of-type(3)': { display: 'none' },
    '& > :nth-of-type(4)': { gridColumn: '2' },
  },
  '@media (max-width: 760px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
    '& > :nth-of-type(1)': { marginInlineEnd: 0 },
    '& > :nth-of-type(4)': { gridColumn: '1' },
  },
});

export const ListCard = styled('div')({
  padding: 10,
  borderRadius: 16,
  border: `1px solid ${LINE}`,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

export const StationRow = styled('button', noForward)<{ $active?: boolean; $dim?: boolean }>(({ $active, $dim }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flex: '1 1 auto',
  minWidth: 0,
  padding: '10px 12px',
  border: 'none',
  borderRadius: 12,
  background: $active ? VIOLET_TINT : 'transparent',
  fontFamily: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  opacity: $dim ? 0.55 : 1,
  transition: 'background 0.15s, opacity 0.3s',
  '&:hover': { background: $active ? VIOLET_TINT : '#f8f6fc' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '&:disabled': { cursor: 'default' },
}));

export const RowNum = styled('span', noForward)<{ $active?: boolean }>(({ $active }) => ({
  width: 16,
  flexShrink: 0,
  fontSize: 13,
  fontWeight: 700,
  textAlign: 'center',
  color: $active ? VIOLET : MUTED,
  fontVariantNumeric: 'tabular-nums',
}));

export const KindBadge = styled('span', noForward)<{ $ink: string; $bg: string; $size?: number }>(({ $ink, $bg, $size = 32 }) => ({
  width: $size,
  height: $size,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: Math.round($size * 0.28),
  background: $bg,
  color: $ink,
}));

export const RowText = styled('span')({ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 });

export const RowTitle = styled('span', noForward)<{ $active?: boolean }>(({ $active }) => ({
  fontSize: 14.5,
  fontWeight: 700,
  lineHeight: 1.35,
  color: $active ? VIOLET_INK : INK,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
}));

export const RowSub = styled('span')({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
  fontSize: 12.5,
  lineHeight: 1.4,
  color: MUTED,
  '& > span': { minWidth: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
});

const shimmer = keyframes({ from: { backgroundPosition: '200% 0' }, to: { backgroundPosition: '-200% 0' } });

export const SkeletonBar = styled('span', noForward)<{ $width: string }>(({ $width }) => ({
  display: 'block',
  width: $width,
  height: 11,
  borderRadius: 6,
  background: 'linear-gradient(90deg, #f1eff6 25%, #e7e3f1 50%, #f1eff6 75%)',
  backgroundSize: '200% 100%',
  animation: `${shimmer} 1.6s linear infinite`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}));

const pulse = keyframes({ '0%, 100%': { opacity: 1, transform: 'scale(1)' }, '50%': { opacity: 0.45, transform: 'scale(0.8)' } });

export const PulseDot = styled('span')({
  width: 8,
  height: 8,
  borderRadius: '50%',
  background: VIOLET,
  flexShrink: 0,
  animation: `${pulse} 1.2s ease-in-out infinite`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const GapNote = styled('div')({
  display: 'flex',
  gap: 10,
  alignItems: 'flex-start',
  margin: '8px 2px 2px',
  padding: '11px 13px',
  border: '1px dashed #efc36f',
  borderRadius: 12,
  background: '#fffaf0',
  fontSize: 13,
  color: '#7a4b00',
  lineHeight: 1.5,
  '& svg': { flexShrink: 0, marginTop: 2, color: '#cf8a00' },
});

export const LinkButton = styled('button')({
  padding: 0,
  border: 'none',
  background: 'none',
  color: '#5b4bd6',
  fontWeight: 600,
  fontSize: 'inherit',
  fontFamily: 'inherit',
  cursor: 'pointer',
  textAlign: 'start',
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING, borderRadius: 4 },
  '&:disabled': { color: MUTED, cursor: 'default', textDecoration: 'none' },
});

export const AddRow = styled('div')({
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap',
  alignItems: 'center',
  margin: '6px 2px 2px',
  padding: 10,
  border: '1px dashed #d5cfe6',
  borderRadius: 12,
  '& select': { flex: '1 1 120px' },
});

export const EditorCard = styled('div', noForward)<{ $busy?: boolean }>(({ $busy }) => ({
  padding: 22,
  borderRadius: 16,
  border: `1px solid ${LINE}`,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  minWidth: 0,
  opacity: $busy ? 0.6 : 1,
  transition: `opacity 0.3s ${EASE}`,
  '@media (max-width: 600px)': { padding: 16 },
}));

export const EditorHead = styled('div')({ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' });

export const EditorTitleInput = styled('input')({
  width: '100%',
  margin: 0,
  padding: '1px 6px',
  marginInlineStart: -6,
  fontSize: 19,
  fontWeight: 800,
  color: INK,
  fontFamily: 'inherit',
  border: '1px solid transparent',
  borderRadius: 8,
  background: 'transparent',
  transition: 'border-color 0.15s',
  '&:hover:not(:disabled)': { borderColor: BORDER },
  '&:focus': { outline: 'none', borderColor: '#b9aef5', boxShadow: FOCUS_RING },
  '&:disabled': { color: INK },
});

export const Pager = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  fontWeight: 600,
  color: SOFT,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});

export const AnswerRow = styled('div', noForward)<{ $correct?: boolean }>(({ $correct }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '4px 4px 4px 12px',
  border: `1px solid ${$correct ? '#bfe6cd' : BORDER}`,
  borderRadius: 10,
  background: $correct ? '#f3fbf6' : '#fff',
  transition: 'background 0.15s, border-color 0.15s',
  '[dir="rtl"] &': { padding: '4px 12px 4px 4px' },
  '& input': { flex: 1, border: 'none', background: 'transparent', padding: '7px 4px', boxShadow: 'none' },
  '& input:focus': { boxShadow: 'none' },
  '&:focus-within': { borderColor: $correct ? '#8fd0a9' : '#b9aef5' },
}));

export const RadioDot = styled('button', noForward)<{ $on?: boolean }>(({ $on }) => ({
  width: 22,
  height: 22,
  flexShrink: 0,
  padding: 0,
  borderRadius: '50%',
  border: `1.5px solid ${$on ? '#1e9e63' : '#cfc9de'}`,
  background: $on ? '#1e9e63' : '#fff',
  color: '#fff',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  transition: 'background 0.15s, border-color 0.15s',
  '&:hover:not(:disabled)': { borderColor: '#1e9e63' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '&:disabled': { cursor: 'default' },
}));

export const ItemBlock = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  paddingTop: 14,
  borderTop: `1px solid ${HAIR}`,
  '&:first-of-type': { paddingTop: 0, borderTop: 'none' },
});

export const RewriteRow = styled('div')({
  display: 'flex',
  gap: 8,
  alignItems: 'center',
  paddingTop: 16,
  borderTop: `1px solid ${HAIR}`,
  '& input': { flex: 1 },
});

export const Gutter = styled('div')({ alignSelf: 'stretch', position: 'relative', zIndex: 1, minHeight: 1, pointerEvents: 'none' });

export const SourceCard = styled('div')({
  padding: 20,
  borderRadius: 16,
  border: `1px solid ${LINE}`,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  minWidth: 0,
});

export const SourceHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  paddingBottom: 14,
  borderBottom: `1px solid ${HAIR}`,
  minWidth: 0,
});

export const SourceName = styled('div')({ fontSize: 14, fontWeight: 700, color: INK, overflowWrap: 'anywhere' });

export const SourceSub = styled('div')({ fontSize: 12.5, color: MUTED, marginTop: 2 });

export const Passage = styled('div')({
  fontSize: 14,
  lineHeight: 1.8,
  color: MUTED,
  overflowWrap: 'anywhere',
  '& p': { margin: '0 0 10px' },
  '& p:last-child': { marginBottom: 0 },
});

export const Mark = styled('mark')({
  background: '#ece8fd',
  color: INK,
  borderRadius: 4,
  padding: '2px 3px',
  boxDecorationBreak: 'clone',
  WebkitBoxDecorationBreak: 'clone',
});

export const PlainSentence = styled('span')({ color: TEXT });

export const SourceList = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  paddingTop: 12,
  borderTop: `1px solid ${HAIR}`,
});

export const SourceListItem = styled('button', noForward)<{ $active?: boolean }>(({ $active }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '7px 8px',
  border: 'none',
  borderRadius: 8,
  background: $active ? '#f6f4fc' : 'transparent',
  color: $active ? INK : SOFT,
  fontSize: 13,
  fontWeight: $active ? 600 : 500,
  fontFamily: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  '&:hover': { background: '#f6f4fc', color: INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '& span': { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  '& svg': { flexShrink: 0 },
}));

export const StepList = styled('ol')({ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 });

export const StepItem = styled('li', noForward)<{ $state: 'done' | 'active' | 'todo' }>(({ $state }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  fontSize: 14.5,
  fontWeight: $state === 'active' ? 700 : 500,
  color: $state === 'todo' ? MUTED : INK,
  transition: 'color 0.3s',
}));

export const StepMark = styled('span', noForward)<{ $state: 'done' | 'active' | 'todo' }>(({ $state }) => ({
  width: 22,
  height: 22,
  flexShrink: 0,
  borderRadius: '50%',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: $state === 'active' ? VIOLET_TINT : '#f1eff6',
  color: INK,
}));

export const NoticePanel = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  maxWidth: 720,
  marginTop: 16,
  padding: 20,
  borderRadius: 16,
  border: '1px solid #f3d9a4',
  background: '#fffaf0',
  color: '#5f3d00',
  fontSize: 14,
  lineHeight: 1.6,
  '& h3': { margin: 0, fontSize: 17, fontWeight: 800, color: '#5f3d00' },
  '& ul': { margin: 0, paddingInlineStart: 20 },
});

export const PlanStationBox = styled('div')({
  display: 'flex',
  gap: 12,
  alignItems: 'flex-start',
  padding: 14,
  borderRadius: 12,
  background: '#faf9fd',
});

export const CoverageList = styled('ul')({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  '& li': { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 14, color: INK },
});

export const Preview = styled('div')({ fontSize: 14, color: '#3b3852', lineHeight: 1.7, whiteSpace: 'pre-wrap' });

export const EditorBlock = styled('div')({ display: 'flex', flexDirection: 'column', gap: 8 });

export const EditorLabel = styled('span')({ fontSize: 12.5, fontWeight: 600, color: MUTED });

const dialogIn = keyframes({ from: { opacity: 0, transform: 'translateY(8px) scale(0.98)' }, to: { opacity: 1, transform: 'none' } });

export const DialogBackdrop = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 1400,
  display: 'grid',
  placeItems: 'center',
  padding: 16,
  background: 'rgba(29,26,46,0.42)',
});

export const DialogCard = styled('div')({
  width: '100%',
  maxWidth: 440,
  padding: '24px 24px 20px',
  borderRadius: 18,
  background: '#fff',
  boxShadow: '0 24px 60px -20px rgba(16,12,40,0.45)',
  animation: `${dialogIn} 0.18s ${EASE}`,
  '& h2': { margin: 0, fontSize: 18, fontWeight: 800, color: INK, overflowWrap: 'anywhere' },
  '& p': { margin: '8px 0 0', fontSize: 14.5, lineHeight: 1.6, color: SOFT },
  '& footer': { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});
