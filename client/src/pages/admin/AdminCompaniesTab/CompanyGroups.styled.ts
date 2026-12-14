import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const TEXT = '#3b3850';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const VIOLET = '#6c5ce7';
const FOCUS_RING = '0 0 0 3px #e3defc';

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

export const GroupsHead = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  gap: 14,
  flexWrap: 'wrap',
  marginBottom: 18,
  '& > div:first-of-type': { flex: '1 1 320px', minWidth: 0 },
  '& h3': { margin: 0, fontSize: 19, fontWeight: 800, color: INK },
  '& p': { margin: '4px 0 0', fontSize: 14, lineHeight: 1.55, color: SOFT, maxWidth: 620 },
});

export const GroupTile = styled('button')({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  minHeight: 236,
  padding: '20px 22px 18px',
  border: `1px solid ${LINE}`,
  borderRadius: 18,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(29,26,46,0.04)',
  color: INK,
  fontFamily: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  transition: 'border-color 0.15s, box-shadow 0.15s, transform 0.15s',
  '&:hover': { borderColor: '#d9d4f5', boxShadow: '0 14px 30px -18px rgba(29,26,46,0.28)' },
  '&:active': { transform: 'translateY(1px)' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
});

export const GroupTop = styled('span')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  '& b': { flex: 1, minWidth: 0, fontSize: 17, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' },
  '& > svg': { flexShrink: 0, color: FAINT },
  '[dir="ltr"] & > svg': { transform: 'scaleX(-1)' },
});

export const GroupIcon = styled('span', noForward)<{ $color: string }>(({ $color }) => ({
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  width: 42,
  height: 42,
  borderRadius: 12,
  background: `${$color}1a`,
  color: $color,
}));

export const MiniChips = styled('span')({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
  '& span': { display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 10px', borderRadius: 8, background: '#f3f2f8', color: TEXT, fontSize: 12.5, fontWeight: 600 },
});

export const GroupStats = styled('span')({
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
  marginTop: 'auto',
  paddingTop: 12,
  borderTop: '1px solid #f2f1f7',
  '& > span': { display: 'flex', flexDirection: 'column', gap: 1 },
  '& b': { fontSize: 18, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: INK },
  '& b.strong': { color: '#16723a' },
  '& b.weak': { color: '#b3261e' },
  '& b.none': { color: FAINT },
  '& small': { fontSize: 12.5, color: FAINT },
});

export const GroupNext = styled('span')({ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: SOFT });

export const NewGroupCard = styled('form')({
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  gap: 12,
  minHeight: 236,
  padding: '20px 22px',
  border: '1.5px dashed #c9c1f3',
  borderRadius: 18,
  background: '#fbfaff',
  '& > b': { fontSize: 16, fontWeight: 700, color: INK },
});

export const UnitLayout = styled('div')({
  display: 'grid',
  gridTemplateColumns: '252px minmax(0, 1fr)',
  gap: 24,
  alignItems: 'start',
  marginTop: 24,
  '@media (max-width: 980px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
});

export const UnitRail = styled('nav')({
  position: 'sticky',
  top: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  padding: 10,
  border: `1px solid ${LINE}`,
  borderRadius: 16,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(29,26,46,0.04)',
  '@media (max-width: 980px)': { position: 'static' },
});

export const UnitItem = styled('button', noForward)<{ $active: boolean }>(({ $active }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  width: '100%',
  padding: '10px 12px',
  border: 'none',
  borderRadius: 12,
  background: $active ? '#f0eefd' : 'transparent',
  color: $active ? '#4f41cf' : INK,
  fontFamily: 'inherit',
  fontSize: 14.5,
  fontWeight: $active ? 700 : 600,
  textAlign: 'start',
  cursor: 'pointer',
  transition: 'background 0.15s',
  '&:hover': $active ? {} : { background: '#f7f6fb' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '&::before': $active ? { content: '""', position: 'absolute', insetInlineStart: -10, top: 10, bottom: 10, width: 3, borderRadius: 3, background: VIOLET } : {},
  '& .icon': { display: 'grid', placeItems: 'center', flexShrink: 0, width: 32, height: 32, borderRadius: 10, background: $active ? '#fff' : '#f3f2f8', color: $active ? VIOLET : SOFT },
  '& .text': { flex: 1, minWidth: 0, overflowWrap: 'anywhere' },
  '& small': { display: 'block', marginTop: 2, fontSize: 12, fontWeight: 500, color: FAINT },
  '& i': { fontStyle: 'normal', minWidth: 22, padding: '1px 8px', borderRadius: 999, background: $active ? '#fff' : '#f1f0f6', color: $active ? '#4f41cf' : SOFT, fontSize: 12, fontWeight: 600, textAlign: 'center', fontVariantNumeric: 'tabular-nums' },
}));

export const UnitLabel = styled('div')({
  display: 'flex',
  justifyContent: 'space-between',
  margin: '8px 0 2px',
  padding: '14px 12px 6px',
  borderTop: `1px solid ${LINE}`,
  fontSize: 12,
  fontWeight: 700,
  color: FAINT,
});

export const UnitAdd = styled('button')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  marginTop: 6,
  padding: '10px 12px',
  border: '1px dashed #d4cdf6',
  borderRadius: 12,
  background: 'transparent',
  color: '#4f41cf',
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 600,
  textAlign: 'start',
  cursor: 'pointer',
  '&:hover': { background: '#faf9ff', borderColor: '#b9aef5' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
});

export const UnitAddForm = styled('form')({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  marginTop: 6,
  padding: 10,
  border: '1px dashed #d4cdf6',
  borderRadius: 12,
  background: '#faf9ff',
  '& input': { width: '100%', height: 38, padding: '0 12px', border: '1px solid #b9aef5', borderRadius: 10, outline: 'none', fontFamily: 'inherit', fontSize: 14, color: INK, background: '#fff', boxShadow: FOCUS_RING },
  '& > div': { display: 'flex', gap: 6 },
});

export const UnitHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  flexWrap: 'wrap',
  '& h2': { margin: 0, fontSize: 24, fontWeight: 800, lineHeight: 1.25, color: INK, overflowWrap: 'anywhere' },
  '& p': { margin: 0, fontSize: 13.5, color: SOFT },
});

export const SchedulePill = styled('span', noForward)<{ $on: boolean }>(({ $on }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '4px 10px',
  borderRadius: 999,
  background: $on ? '#e5f6ec' : '#f1f0f6',
  color: $on ? '#16723a' : SOFT,
  fontSize: 12.5,
  fontWeight: 600,
}));

export const LineTabs = styled('div')({
  display: 'flex',
  gap: 28,
  marginTop: 6,
  borderBottom: '1px solid #e6e4f0',
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
});

export const LineTab = styled('button', noForward)<{ $active: boolean }>(({ $active }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  flexShrink: 0,
  height: 46,
  padding: 0,
  border: 'none',
  borderBottom: `2.5px solid ${$active ? VIOLET : 'transparent'}`,
  background: 'transparent',
  color: $active ? INK : SOFT,
  fontFamily: 'inherit',
  fontSize: 15,
  fontWeight: $active ? 700 : 600,
  cursor: 'pointer',
  '&:hover': $active ? {} : { color: INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING, borderRadius: 6 },
  '& i': { fontStyle: 'normal', minWidth: 22, padding: '1px 8px', borderRadius: 999, background: $active ? '#f0eefd' : '#eceaf5', color: $active ? '#4f41cf' : SOFT, fontSize: 12, fontWeight: 600, textAlign: 'center', fontVariantNumeric: 'tabular-nums' },
}));

export const GroupMark = styled('span', noForward)<{ $color: string }>(({ $color }) => ({
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  width: 60,
  height: 60,
  borderRadius: 16,
  background: '#fff',
  color: $color,
  boxShadow: '0 10px 24px -14px rgba(0,0,0,0.5)',
}));
