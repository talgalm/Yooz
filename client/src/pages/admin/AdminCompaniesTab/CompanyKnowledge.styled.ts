import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const TEXT = '#3b3850';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const VIOLET_SOFT = '#efedfd';
const VIOLET_INK = '#4f41cf';
export const GREEN = '#22a55a';
export const GREEN_INK = '#16723a';
export const RED = '#d64545';
export const RED_INK = '#b3261e';
const OK_FILL = '#dcdaea';
const AMBER_BG = '#fdf3dc';
const AMBER_INK = '#8a5a0b';

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

export type Tone = 'strong' | 'ok' | 'weak' | 'amber' | 'violet' | 'neutral';

const TONES: Record<Tone, { bg: string; ink: string }> = {
  strong: { bg: '#e6f6ec', ink: GREEN_INK },
  ok: { bg: '#f1f0f7', ink: TEXT },
  weak: { bg: '#fdecec', ink: RED_INK },
  amber: { bg: AMBER_BG, ink: AMBER_INK },
  violet: { bg: VIOLET_SOFT, ink: VIOLET_INK },
  neutral: { bg: '#f1f0f7', ink: SOFT },
};

export const Root = styled('div')({ display: 'flex', flexDirection: 'column', gap: 18 });

export const Head = styled('div')({
  '& h3': { margin: 0, fontSize: 18, fontWeight: 800, color: INK },
  '& p': { margin: '4px 0 0', fontSize: 13.5, color: SOFT },
});

export const Panel = styled('section')({
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 16,
  boxShadow: '0 1px 2px rgba(29,26,46,0.04)',
  padding: '20px 22px',
  minWidth: 0,
});

export const PanelHead = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
  marginBottom: 12,
  '& h4': { margin: 0, fontSize: 16, fontWeight: 700, color: INK },
  '& p': { margin: '3px 0 0', fontSize: 13, color: SOFT },
});

export const Totals = styled('div')({
  display: 'flex',
  gap: 16,
  flexWrap: 'wrap',
  fontSize: 13,
  color: SOFT,
  fontVariantNumeric: 'tabular-nums',
  '& b': { color: INK, fontSize: 15, fontWeight: 800, marginInlineEnd: 4 },
});

export const TableScroll = styled('div')({ overflowX: 'auto', margin: '0 -4px', padding: '0 4px' });

export const Table = styled('table')({
  width: '100%',
  minWidth: 640,
  borderCollapse: 'collapse',
  fontSize: 13.5,
  color: TEXT,
  '& th': { textAlign: 'start', fontSize: 12, fontWeight: 600, color: FAINT, padding: '8px 10px', borderBottom: `1px solid ${LINE}`, whiteSpace: 'nowrap' },
  '& td': { padding: '12px 10px', borderBottom: `1px solid ${LINE}`, verticalAlign: 'middle' },
  '& tbody tr:last-of-type td': { borderBottom: 'none' },
  '& .num': { fontVariantNumeric: 'tabular-nums' },
  '& .end': { textAlign: 'end' },
  '& .center': { textAlign: 'center' },
  '& .faint': { color: FAINT },
  '@media (max-width: 1100px)': { '& .index, & .tested': { display: 'none' } },
});

export const ClickRow = styled('tr')({
  cursor: 'pointer',
  transition: 'background 120ms ease',
  '&:hover, &:focus-within': { background: '#f8f7fd' },
  '&:hover .label, &:focus-within .label': { opacity: 1 },
  '&:hover svg, &:focus-within svg': { color: VIOLET_INK },
});

export const NameButton = styled('button')({
  display: 'block',
  padding: 0,
  border: 'none',
  background: 'none',
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 700,
  color: INK,
  textAlign: 'start',
  cursor: 'pointer',
  borderRadius: 6,
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
});

export const HeadTools = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
  '& select': { width: 'auto', minWidth: 180 },
});

export const SortButton = styled('button')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 34,
  padding: '0 12px',
  border: `1px solid ${LINE}`,
  borderRadius: 10,
  background: '#fff',
  color: TEXT,
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  '&:hover': { background: '#f8f7fd' },
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
});

export const IndexDot = styled('span')({
  display: 'inline-grid',
  placeItems: 'center',
  width: 26,
  height: 26,
  borderRadius: '50%',
  background: '#f1f0f7',
  color: FAINT,
  fontSize: 12,
  fontWeight: 700,
});

export const TopicName = styled('div')({
  '& b': { display: 'block', fontSize: 14.5, fontWeight: 700, color: INK },
  '& small': { display: 'block', marginTop: 2, fontSize: 12.5, color: SOFT },
});

export const Spread = styled('div')({
  display: 'flex',
  gap: 3,
  height: 24,
  minWidth: 180,
  '& span': {
    display: 'grid',
    placeItems: 'center',
    minWidth: 24,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums',
  },
  '& .weak': { background: RED, color: '#fff' },
  '& .ok': { background: OK_FILL, color: TEXT },
  '& .strong': { background: GREEN, color: '#fff' },
  '& .untested': { background: 'transparent', border: '1px dashed #cfcbe0', color: FAINT },
});

export const Legend = styled('div')({
  display: 'flex',
  gap: 18,
  flexWrap: 'wrap',
  marginTop: 14,
  fontSize: 12.5,
  color: SOFT,
  '& span': { display: 'inline-flex', alignItems: 'center', gap: 6 },
  '& i': { width: 11, height: 11, borderRadius: 3, display: 'inline-block' },
  '& .weak': { background: RED },
  '& .ok': { background: OK_FILL },
  '& .strong': { background: GREEN },
  '& .untested': { border: '1px dashed #cfcbe0' },
});

export const Score = styled('span', noForward)<{ $tone?: 'strong' | 'weak' | 'plain' }>(({ $tone = 'plain' }) => ({
  fontSize: 15,
  fontWeight: 800,
  fontVariantNumeric: 'tabular-nums',
  color: $tone === 'strong' ? GREEN_INK : $tone === 'weak' ? RED_INK : INK,
}));

export const Chip = styled('span', noForward)<{ $tone: Tone; $dashed?: boolean }>(({ $tone, $dashed }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  height: 24,
  padding: '0 9px',
  borderRadius: 999,
  background: $dashed ? 'transparent' : TONES[$tone].bg,
  border: $dashed ? '1px dashed #cfcbe0' : 'none',
  color: TONES[$tone].ink,
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: 'nowrap',
}));

export const Chips = styled('div')({ display: 'flex', gap: 6, flexWrap: 'wrap' });

export const TestsGrid = styled('div')({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(440px, 1fr))', gap: 18, '@media (max-width: 1100px)': { gridTemplateColumns: '1fr' } });

export const TestHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  marginBottom: 14,
  '& .icon': { display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: 10, background: VIOLET_SOFT, color: VIOLET_INK, flex: 'none' },
  '& b': { display: 'block', fontSize: 15, fontWeight: 700, color: INK },
  '& small': { display: 'block', marginTop: 2, fontSize: 12.5, color: SOFT },
});

export const StatStrip = styled('div', noForward)<{ $cols: number }>(({ $cols }) => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${$cols}, minmax(0, 1fr))`,
  border: `1px solid ${LINE}`,
  borderRadius: 12,
  overflow: 'hidden',
  '& > div': { padding: '10px 12px', borderInlineStart: `1px solid ${LINE}` },
  '& > div:first-of-type': { borderInlineStart: 'none' },
  '& b': { display: 'block', fontSize: 20, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' },
  '& small': { display: 'block', marginTop: 2, fontSize: 12, color: SOFT, lineHeight: 1.35 },
  '& .green': { color: GREEN_INK },
  '& .red': { color: RED_INK },
  '& .amber': { color: AMBER_INK },
  '& .faint': { color: FAINT },
  '@media (max-width: 760px)': { gridTemplateColumns: `repeat(${Math.min($cols, 3)}, minmax(0, 1fr))` },
}));

export const Avatar = styled('span', noForward)<{ $size?: number }>(({ $size = 32 }) => ({
  display: 'inline-grid',
  placeItems: 'center',
  flex: 'none',
  width: $size,
  height: $size,
  borderRadius: '50%',
  background: VIOLET_SOFT,
  color: VIOLET_INK,
  fontSize: Math.round($size * 0.36),
  fontWeight: 700,
}));

export const WorkerCell = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  '& small': { display: 'block', fontSize: 12, color: FAINT },
  '& small.alert': { color: RED_INK, fontWeight: 600 },
});

export const Change = styled('div')({
  fontSize: 13,
  '& .topic': { display: 'block', color: TEXT },
  '& .values': { display: 'inline-flex', gap: 5, marginTop: 2, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  '& .from': { color: GREEN_INK },
  '& .to': { color: RED_INK },
  '& .arrow': { color: FAINT, fontWeight: 400 },
});

export const ProfileLink = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  color: FAINT,
  fontSize: 13,
  fontWeight: 600,
  whiteSpace: 'nowrap',
  '& .label': { opacity: 0, color: VIOLET_INK, transition: 'opacity 120ms ease' },
  '[dir="ltr"] & svg': { transform: 'scaleX(-1)' },
});

export const Crumb = styled('nav')({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 13.5,
  color: FAINT,
  '& button': { border: 'none', background: 'none', padding: '4px 2px', fontFamily: 'inherit', fontSize: 13.5, color: FAINT, cursor: 'pointer', borderRadius: 6 },
  '& button:hover': { color: VIOLET_INK },
  '& button:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #e3defc' },
  '& b': { color: INK, fontWeight: 700 },
  '[dir="ltr"] & svg': { transform: 'scaleX(-1)' },
});

export const ProfileHead = styled(Panel)({
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  flexWrap: 'wrap',
  '& .who': { flex: '1 1 240px', minWidth: 0 },
  '& h3': { margin: 0, fontSize: 20, fontWeight: 800, color: INK },
  '& p': { margin: '3px 0 0', fontSize: 13, color: SOFT },
});

export const LevelBar = styled('div', noForward)<{ $tone: 'strong' | 'ok' | 'weak' }>(({ $tone }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  '& .track': { position: 'relative', width: 150, height: 7, borderRadius: 4, background: '#efeef5', overflow: 'hidden' },
  '& .fill': { position: 'absolute', insetBlock: 0, insetInlineStart: 0, borderRadius: 4, background: $tone === 'strong' ? GREEN : $tone === 'weak' ? RED : '#a9a6c0' },
  '& b': { fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: $tone === 'strong' ? GREEN_INK : $tone === 'weak' ? RED_INK : INK },
}));

export const History = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontVariantNumeric: 'tabular-nums',
  '& .point': { display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.2 },
  '& .point b': { fontSize: 13, fontWeight: 800 },
  '& .point small': { fontSize: 11.5, color: FAINT },
  '& .line': { width: 24, height: 1, background: '#d8d6e4' },
  '& .strong': { color: GREEN_INK },
  '& .weak': { color: RED_INK },
  '& .ok': { color: INK },
});

export const KindTile = styled('span', noForward)<{ $tone: Tone }>(({ $tone }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  color: TEXT,
  whiteSpace: 'nowrap',
  '& .icon': { display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: 8, background: TONES[$tone].bg, color: TONES[$tone].ink },
}));

export const DateCell = styled('div')({
  lineHeight: 1.3,
  fontVariantNumeric: 'tabular-nums',
  '& b': { display: 'block', fontSize: 14, fontWeight: 800, color: INK },
  '& small': { fontSize: 12, color: FAINT },
});

export const What = styled('div')({
  '& b': { display: 'block', fontSize: 14, fontWeight: 700, color: INK },
  '& small': { display: 'block', marginTop: 2, fontSize: 12.5, color: SOFT },
});

export const EmptyBox = styled('div')({ padding: '18px 4px', fontSize: 14, color: SOFT });

export const NoScores = styled('div')({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 20,
  padding: '6px 6px 4px',
  '& .icon': { display: 'grid', placeItems: 'center', flexShrink: 0, width: 48, height: 48, borderRadius: 14, background: VIOLET_SOFT, color: '#6c5ce7' },
  '& h4': { margin: '2px 0 6px', fontSize: 17, fontWeight: 700, color: INK },
  '& p': { margin: '0 0 16px', maxWidth: 640, fontSize: 14, lineHeight: 1.6, color: SOFT },
});
