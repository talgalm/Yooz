import { keyframes, styled } from '@mui/material/styles';
import { COVER_SUBTEXT_ALPHA } from './companyColors';

const GROUND = '#f6f6fb';
const INK = '#1d1a2e';
const TEXT = '#3b3850';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const VIOLET = '#6c5ce7';
const VIOLET_SOFT = '#efedfd';
const FOCUS_RING = '0 0 0 3px #e3defc';
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const SUBTEXT = `rgba(255,255,255,${COVER_SUBTEXT_ALPHA})`;

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

const sectionIn = keyframes({ from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } });

export const CompaniesRoot = styled('div')({
  minWidth: 0,
  color: INK,
  '& ::selection': { background: '#ddd7fb', color: INK },
});

export const ListHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  flexWrap: 'wrap',
  marginBottom: 18,
  '& p': { margin: 0, flex: '1 1 320px', fontSize: 14.5, lineHeight: 1.6, color: SOFT, maxWidth: 640 },
});

export const SearchBox = styled('label')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  height: 44,
  padding: '0 14px',
  border: `1px solid ${LINE}`,
  borderRadius: 12,
  background: '#fff',
  color: FAINT,
  transition: 'border-color 0.15s, box-shadow 0.15s',
  '&:focus-within': { borderColor: '#b9aef5', boxShadow: FOCUS_RING },
  '& input': { flex: 1, minWidth: 0, height: '100%', border: 'none', outline: 'none', background: 'transparent', fontFamily: 'inherit', fontSize: 14.5, color: INK, caretColor: VIOLET },
  '& input::placeholder': { color: FAINT },
});

export const CompanyGrid = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
  gap: 20,
  marginTop: 20,
});

export const CompanyTile = styled('button')({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  padding: 0,
  border: `1px solid ${LINE}`,
  borderRadius: 18,
  background: '#fff',
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  overflow: 'hidden',
  textAlign: 'start',
  fontFamily: 'inherit',
  color: INK,
  cursor: 'pointer',
  transition: `transform 0.2s ${EASE}, box-shadow 0.2s ${EASE}`,
  '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 2px 4px rgba(16,12,40,0.05), 0 18px 40px rgba(16,12,40,0.09)' },
  '&:focus-visible': { outline: 'none', boxShadow: `${FOCUS_RING}, 0 10px 30px rgba(16,12,40,0.05)` },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } },
});

export const TileCover = styled('span', noForward)<{ $background: string }>(({ $background }) => ({
  display: 'block',
  height: 76,
  background: `radial-gradient(420px 120px at 15% 0%, rgba(255,255,255,0.14), transparent 70%), ${$background}`,
}));

export const TileBody = styled('span')({ display: 'flex', flexDirection: 'column', flex: 1, padding: '0 22px 18px' });

export const MarkRing = styled('span')({ alignSelf: 'flex-start', marginTop: -30, padding: 4, borderRadius: 20, background: '#fff' });

export const TileName = styled('span')({ marginTop: 10, fontSize: 18, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' });

export const TileField = styled('span')({ marginTop: 2, marginBottom: 20, fontSize: 13, color: FAINT, minHeight: 19, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });

export const Facts = styled('span')({
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
  marginTop: 'auto',
  paddingTop: 16,
  borderTop: '1px solid #f2f1f7',
  '& > span': { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, color: SOFT },
  '& b': { fontSize: 24, fontWeight: 800, lineHeight: 1.15, color: INK, fontVariantNumeric: 'tabular-nums' },
  '& b.strong': { color: '#16723a' },
  '& b.weak': { color: '#b3261e' },
  '& b.none': { color: '#8a86a0' },
});

export const TileFoot = styled('span')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
  marginTop: -8,
  marginBottom: 16,
});

export const NewTile = styled('button')({
  display: 'grid',
  placeItems: 'center',
  minHeight: 248,
  border: '1.5px dashed #d6d2e6',
  borderRadius: 18,
  background: 'transparent',
  color: SOFT,
  fontFamily: 'inherit',
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'border-color 0.15s, background 0.15s, color 0.15s',
  '& > span': { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 },
  '& i': { display: 'grid', placeItems: 'center', width: 48, height: 48, borderRadius: 14, background: VIOLET_SOFT, color: VIOLET },
  '&:hover': { borderColor: '#b9aef5', background: '#fbfaff', color: INK },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
});

export const EmptyNote = styled('div')({
  padding: '28px 4px 8px',
  '& b': { display: 'block', fontSize: 17, fontWeight: 700 },
  '& p': { margin: '6px 0 0', fontSize: 14, color: SOFT, maxWidth: 520, lineHeight: 1.6 },
});

type PillTone = 'violet' | 'red' | 'green' | 'amber' | 'grey';

const PILL_TONES: Record<PillTone, { bg: string; fg: string }> = {
  violet: { bg: VIOLET_SOFT, fg: '#4f41cf' },
  red: { bg: '#fde8e8', fg: '#b3261e' },
  green: { bg: '#e3f7ec', fg: '#16723a' },
  amber: { bg: '#fff1d9', fg: '#9a5a00' },
  grey: { bg: '#f1f0f6', fg: '#5f5c75' },
};

export const Pill = styled('span', noForward)<{ $tone?: PillTone }>(({ $tone = 'grey' }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  height: 24,
  padding: '0 10px',
  borderRadius: 999,
  background: PILL_TONES[$tone].bg,
  color: PILL_TONES[$tone].fg,
  fontSize: 12.5,
  fontWeight: 600,
  whiteSpace: 'nowrap',
}));

export const Crumbs = styled('nav')({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  marginBottom: 14,
  fontSize: 14,
  color: FAINT,
  '& a, & button': { padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', cursor: 'pointer', textDecoration: 'none', borderRadius: 4 },
  '& a:hover, & button:hover': { color: VIOLET },
  '& a:focus-visible, & button:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
  '& svg': { flexShrink: 0 },
  '[dir="ltr"] & svg': { transform: 'scaleX(-1)' },
  '& b': { color: INK, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
});

export const Cover = styled('header', noForward)<{ $background: string }>(({ $background }) => ({
  position: 'relative',
  padding: '28px 32px 0',
  borderRadius: 22,
  background: $background,
  color: '#fff',
  overflow: 'hidden',
  '&::before': {
    content: '""',
    position: 'absolute',
    inset: 0,
    background: 'radial-gradient(680px 260px at 12% 0%, rgba(255,255,255,0.16), transparent 70%), linear-gradient(180deg, transparent 55%, rgba(0,0,0,0.12))',
    pointerEvents: 'none',
  },
  '@media (max-width: 700px)': { padding: '22px 18px 0', borderRadius: 18 },
}));

export const CoverTop = styled('div')({
  position: 'relative',
  display: 'flex',
  alignItems: 'flex-start',
  gap: 20,
  flexWrap: 'wrap',
});

export const CoverText = styled('div')({
  flex: '1 1 320px',
  minWidth: 0,
  paddingTop: 6,
  '& h2': { margin: 0, color: '#fff', fontSize: 30, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.01em', overflowWrap: 'anywhere' },
  '& p': { margin: '8px 0 0', fontSize: 14, lineHeight: 1.5, color: SUBTEXT },
  '@media (max-width: 700px)': { '& h2': { fontSize: 24 } },
});

export const CoverActions = styled('div')({ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 8 });

const coverButton = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  height: 40,
  padding: '0 16px',
  borderRadius: 11,
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 700,
  whiteSpace: 'nowrap' as const,
  cursor: 'pointer',
  transition: 'background 0.15s, box-shadow 0.15s, transform 0.15s',
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px rgba(255,255,255,0.55)' },
  '&:active': { transform: 'translateY(1px)' },
};

export const WhiteButton = styled('button', noForward)<{ $ink: string }>(({ $ink }) => ({
  ...coverButton,
  border: 'none',
  background: '#fff',
  color: $ink,
  boxShadow: '0 8px 20px -10px rgba(0,0,0,0.5)',
  '&:hover': { boxShadow: '0 10px 24px -10px rgba(0,0,0,0.6)' },
}));

export const Tabs = styled('div')({
  position: 'relative',
  display: 'flex',
  gap: 4,
  marginTop: 26,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
});

export const Tab = styled('button', noForward)<{ $active: boolean }>(({ $active }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  flexShrink: 0,
  height: 48,
  padding: '0 18px',
  border: 'none',
  borderRadius: '12px 12px 0 0',
  background: $active ? GROUND : 'transparent',
  color: $active ? INK : SUBTEXT,
  fontFamily: 'inherit',
  fontSize: 15,
  fontWeight: $active ? 700 : 600,
  cursor: 'pointer',
  transition: 'background 0.15s, color 0.15s',
  '&:hover': $active ? {} : { background: 'rgba(255,255,255,0.1)', color: '#fff' },
  '&:focus-visible': { outline: 'none', boxShadow: $active ? `inset ${FOCUS_RING}` : 'inset 0 0 0 2px rgba(255,255,255,0.6)' },
}));

export const TabCount = styled('span', noForward)<{ $active: boolean }>(({ $active }) => ({
  minWidth: 22,
  padding: '1px 8px',
  borderRadius: 999,
  background: $active ? '#e6e4f0' : 'rgba(255,255,255,0.16)',
  color: $active ? SOFT : '#fff',
  fontSize: 12,
  fontWeight: 600,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
}));

export const SectionBody = styled('div')({
  paddingTop: 24,
  animation: `${sectionIn} 0.24s ${EASE} backwards`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const SectionBar = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  flexWrap: 'wrap',
  marginBottom: 14,
  '& h3': { margin: 0, flex: '1 1 200px', fontSize: 17, fontWeight: 700 },
});

export const CodeText = styled('span')({ direction: 'ltr', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, color: FAINT });

export const NameCell = styled('span')({ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', '& b': { fontWeight: 600, color: INK } });

export const Swatches = styled('div')({ display: 'flex', gap: 10, flexWrap: 'wrap' });

export const Swatch = styled('button', noForward)<{ $color: string; $active: boolean }>(({ $color, $active }) => ({
  display: 'grid',
  placeItems: 'center',
  width: 36,
  height: 36,
  padding: 0,
  border: 'none',
  borderRadius: 11,
  background: $color,
  color: '#fff',
  cursor: 'pointer',
  boxShadow: $active ? `0 0 0 2px #fff, 0 0 0 4px ${$color}` : 'inset 0 0 0 1px rgba(0,0,0,0.08)',
  transition: `box-shadow 0.15s, transform 0.15s ${EASE}`,
  '&:hover': { transform: 'translateY(-1px)' },
  '&:focus-visible': { outline: 'none', boxShadow: `0 0 0 2px #fff, 0 0 0 4px ${$color}, 0 0 0 7px #e3defc` },
}));

export const FormGrid = styled('div')({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 });

export const FieldBlock = styled('div')({ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 });

export const FieldTitle = styled('span')({ fontSize: 13, fontWeight: 600, color: TEXT });

export const Divider = styled('hr')({ width: '100%', margin: '4px 0', border: 'none', borderTop: `1px solid ${LINE}` });

export const LogoRow = styled('div')({ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' });

export const DangerCard = styled('section')({
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  flexWrap: 'wrap',
  padding: '18px 22px',
  border: '1px solid #f3d0d0',
  borderRadius: 16,
  background: '#fff',
  '& > div:first-of-type': { flex: '1 1 260px', minWidth: 0 },
  '& b': { display: 'block', fontSize: 15, fontWeight: 700, color: '#8f1f1f' },
  '& p': { margin: '2px 0 0', fontSize: 13, color: SOFT, lineHeight: 1.5 },
});

export const InviteBox = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  flexWrap: 'wrap',
  '& code': {
    flex: '1 1 320px',
    minWidth: 0,
    padding: '9px 12px',
    border: '1px solid #e4e0ef',
    borderRadius: 10,
    background: '#fbfaff',
    color: '#443c66',
    fontSize: 13,
    direction: 'ltr',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

export const StatusNote = styled('div')({
  padding: '12px 14px',
  border: '1px solid #cfe9db',
  borderRadius: 12,
  background: '#effaf4',
  color: '#1f6f47',
  fontSize: 14,
});

export const ComboPanel = styled('ul')({
  position: 'absolute',
  top: 'calc(100% + 6px)',
  insetInlineStart: 0,
  zIndex: 30,
  minWidth: '100%',
  width: 'max-content',
  maxHeight: 280,
  margin: 0,
  padding: 6,
  overflowY: 'auto',
  listStyle: 'none',
  background: '#fff',
  border: '1px solid #e4e0ef',
  borderRadius: 12,
  boxShadow: '0 14px 32px -12px rgba(16,12,40,0.28)',
});

export const ComboOption = styled('li', noForward)<{ $active: boolean; $selected: boolean }>(({ $active, $selected }) => ({
  padding: '8px 12px',
  borderRadius: 8,
  fontSize: 14,
  fontWeight: $selected ? 700 : 500,
  color: $selected ? '#4a3bc4' : '#241f38',
  background: $active ? '#efedfd' : 'transparent',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  '&:hover': { background: '#efedfd' },
}));
