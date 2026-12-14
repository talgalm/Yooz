import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const TEXT = '#3b3850';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const VIOLET = '#6c5ce7';
const VIOLET_SOFT = '#efedfd';
const VIOLET_INK = '#4f41cf';

export const TopicFiles = styled('ul')({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  borderTop: `1px solid ${LINE}`,
});

export const TopicFile = styled('li')({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  padding: '16px 0',
  borderBottom: `1px solid ${LINE}`,
  '&:last-of-type': { borderBottom: 'none', paddingBottom: 0 },
  '& .head': { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: INK, minWidth: 0 },
  '& .head .icon': { display: 'inline-flex', color: FAINT, flex: 'none' },
  '& .head small': { fontSize: 12.5, fontWeight: 500, color: FAINT, whiteSpace: 'nowrap' },
  '& .chips': { display: 'flex', flexWrap: 'wrap', gap: 6 },
});

export const TopicChip = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '5px 10px',
  borderRadius: 8,
  background: '#f6f5fb',
  border: `1px solid ${LINE}`,
  fontSize: 13,
  color: TEXT,
  lineHeight: 1.35,
  '& .by': { fontSize: 10.5, fontWeight: 800, letterSpacing: '0.04em', color: VIOLET_INK, background: VIOLET_SOFT, borderRadius: 4, padding: '1px 5px' },
});

export const PickerCard = styled('div')({
  width: '100%',
  maxWidth: 640,
  maxHeight: 'min(720px, calc(100vh - 32px))',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 18,
  background: '#fff',
  boxShadow: '0 24px 60px -20px rgba(16,12,40,0.45)',
  overflow: 'hidden',
  '& header': { display: 'flex', flexDirection: 'column', gap: 12, padding: '22px 24px 14px', borderBottom: `1px solid ${LINE}` },
  '& h2': { margin: 0, fontSize: 18, fontWeight: 800, color: INK },
  '& footer': { display: 'flex', alignItems: 'center', gap: 10, padding: '14px 24px', borderTop: `1px solid ${LINE}` },
  '& footer .count': { flex: 1, fontSize: 13, color: FAINT, fontVariantNumeric: 'tabular-nums' },
});

export const SearchBox = styled('label')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  height: 40,
  padding: '0 12px',
  borderRadius: 10,
  border: '1px solid #e4e0ef',
  color: FAINT,
  '&:focus-within': { borderColor: VIOLET, boxShadow: '0 0 0 3px #e3defc' },
  '& input': { flex: 1, minWidth: 0, border: 'none', outline: 'none', fontSize: 14, color: INK, background: 'transparent', fontFamily: 'inherit' },
});

export const PickerList = styled('div')({
  flex: 1,
  overflowY: 'auto',
  padding: '16px 24px 12px',
  '& fieldset': { border: 'none', margin: 0, padding: 0, minWidth: 0 },
  '& fieldset + fieldset': { marginTop: 22 },
  '& legend': { padding: 0, marginBottom: 2, fontSize: 13, fontWeight: 700, color: INK },
  '& .empty': { padding: '24px 0', textAlign: 'center', fontSize: 14, color: FAINT },
});

export const PickRow = styled('label')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  minHeight: 36,
  padding: '4px 8px',
  marginInline: -8,
  borderRadius: 8,
  fontSize: 14,
  color: TEXT,
  cursor: 'pointer',
  '&:hover': { background: '#f7f6fc' },
  '& input': { width: 17, height: 17, margin: 0, accentColor: VIOLET, flex: 'none', cursor: 'pointer' },
  '& .topic': { flex: 1, minWidth: 0 },
  '& .by': { fontSize: 10.5, fontWeight: 800, letterSpacing: '0.04em', color: VIOLET_INK, background: VIOLET_SOFT, borderRadius: 4, padding: '1px 5px' },
});

export const EmptyTopics = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  padding: '18px 0 2px',
  borderTop: `1px solid ${LINE}`,
  '& b': { fontSize: 14.5, color: INK },
  '& p': { margin: 0, fontSize: 13.5, lineHeight: 1.55, color: FAINT, maxWidth: 560 },
});
