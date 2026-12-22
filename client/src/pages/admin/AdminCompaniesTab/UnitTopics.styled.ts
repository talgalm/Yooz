import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const TEXT = '#3b3850';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const HAIR = '#f3f2f8';
const VIOLET = '#6c5ce7';
const VIOLET_SOFT = '#efedfd';
const VIOLET_INK = '#4f41cf';

const CARD = {
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 16,
  boxShadow: '0 1px 2px rgba(16,12,40,0.04), 0 10px 30px rgba(16,12,40,0.05)',
  minWidth: 0,
};

export const Split = styled('div')({
  ...CARD,
  display: 'grid',
  gridTemplateColumns: 'minmax(220px, 300px) minmax(0, 1fr)',
  alignItems: 'start',
  overflow: 'hidden',
  '@media (max-width: 760px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
});

export const FileList = styled('ul')({
  listStyle: 'none',
  margin: 0,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  alignSelf: 'stretch',
  background: '#fbfbfe',
  borderInlineEnd: `1px solid ${LINE}`,
  '& li': { display: 'flex', alignItems: 'center', gap: 2 },
  '& input': { width: 17, height: 17, margin: '0 8px', accentColor: VIOLET, flex: 'none', cursor: 'pointer' },
  '& input:disabled': { cursor: 'progress' },
  '& li.off button': { color: FAINT, fontWeight: 500 },
  '& li.off button bdi': { textDecoration: 'line-through', textDecorationColor: '#c9c6d8' },
  '@media (max-width: 760px)': { borderInlineEnd: 'none', borderBottom: `1px solid ${LINE}` },
});

export const FileItem = styled('button')({
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  minHeight: 44,
  padding: '8px 12px',
  border: 'none',
  borderRadius: 10,
  background: 'transparent',
  font: 'inherit',
  fontSize: 14,
  fontWeight: 600,
  color: TEXT,
  textAlign: 'start',
  cursor: 'pointer',
  '& svg': { color: FAINT, flex: 'none' },
  '& bdi': { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  '& small': { fontSize: 12.5, fontWeight: 700, color: FAINT, fontVariantNumeric: 'tabular-nums' },
  '&:hover': { background: '#f3f2fa' },
  '&[aria-current="true"]': { background: VIOLET_SOFT, color: VIOLET_INK },
  '&[aria-current="true"] svg, &[aria-current="true"] small': { color: VIOLET_INK },
  '&:focus-visible': { outline: `2px solid ${VIOLET}`, outlineOffset: 2 },
});

export const Pane = styled('section')({
  padding: '20px 26px 12px',
  minWidth: 0,
  '& .head': { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  '& .head > div:first-of-type': { minWidth: 0 },
  '& .actions': { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  '& h4': { margin: 0, fontSize: 16, fontWeight: 800, color: INK, overflowWrap: 'anywhere' },
  '& .head small': { display: 'block', marginTop: 2, fontSize: 13, color: FAINT },
  '& .note': { margin: '12px 0 0', padding: '10px 12px', borderRadius: 10, background: '#f6f5fb', fontSize: 13.5, lineHeight: 1.55, color: TEXT },
  '& ul.off li': { color: FAINT },
  '& ul': { listStyle: 'none', margin: '14px 0 0', padding: 0, borderTop: `1px solid ${LINE}` },
  '& li': { display: 'flex', alignItems: 'center', minHeight: 46, padding: '6px 0', borderBottom: `1px solid ${HAIR}`, fontSize: 14.5, color: INK },
  '& li:last-of-type': { borderBottom: 'none' },
});

export const TopicsRoot = styled('div')({ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 18 });

export const TopicsHead = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'space-between',
  gap: 16,
  flexWrap: 'wrap',
  '& h3': { margin: 0, fontSize: 18, fontWeight: 800, color: INK },
  '& p': { margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.55, color: FAINT, maxWidth: 620 },
  '& .title': { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  '& .count': { minWidth: 26, padding: '2px 9px', borderRadius: 999, background: VIOLET_SOFT, color: VIOLET_INK, fontSize: 13, fontWeight: 700, textAlign: 'center', fontVariantNumeric: 'tabular-nums' },
});

export const AddWrap = styled('div')({ position: 'relative' });

export const MenuCard = styled('div')({
  position: 'absolute',
  top: 'calc(100% + 8px)',
  insetInlineEnd: 0,
  zIndex: 30,
  width: 'min(420px, calc(100vw - 32px))',
  maxHeight: 'min(480px, calc(100vh - 160px))',
  display: 'flex',
  flexDirection: 'column',
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  boxShadow: '0 18px 48px -16px rgba(16,12,40,0.32)',
  overflow: 'hidden',
  '& .list': { flex: 1, overflowY: 'auto', padding: '8px 8px 4px' },
  '& .group + .group': { marginTop: 6, paddingTop: 6, borderTop: `1px solid ${HAIR}` },
  '& label': { display: 'flex', alignItems: 'center', gap: 10, minHeight: 36, padding: '4px 10px', borderRadius: 8, cursor: 'pointer' },
  '& label:hover': { background: '#f7f6fc' },
  '& input': { width: 17, height: 17, margin: 0, accentColor: VIOLET, flex: 'none', cursor: 'pointer' },
  '& .file': { fontSize: 13.5, fontWeight: 700, color: INK },
  '& .file small': { fontSize: 12, fontWeight: 500, color: FAINT, whiteSpace: 'nowrap' },
  '& .topic': { paddingInlineStart: 37, fontSize: 13.5, color: TEXT },
  '& footer': { display: 'flex', justifyContent: 'flex-start', gap: 8, padding: '10px 12px', borderTop: `1px solid ${LINE}`, background: '#fcfcfe' },
});

export const OpenLink = styled('a')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 34,
  padding: '0 12px',
  borderRadius: 10,
  border: `1px solid ${LINE}`,
  background: '#fff',
  fontSize: 13,
  fontWeight: 600,
  color: VIOLET_INK,
  textDecoration: 'none',
  '&:hover': { background: '#f7f5fc', borderColor: '#d5cfe6' },
  '&:focus-visible': { outline: `2px solid ${VIOLET}`, outlineOffset: 2 },
});

export const TopicsCard = styled('section')({
  ...CARD,
  padding: '10px 26px 14px',
  '@media (max-width: 600px)': { padding: '8px 16px 12px' },
});

export const TopicSection = styled('section')({
  paddingTop: 10,
  '& + &': { marginTop: 16, paddingTop: 18, borderTop: `1px solid ${LINE}` },
  '& h4': { display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 4px', fontSize: 13, fontWeight: 700, color: FAINT },
  '& h4 span': { fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums', padding: '1px 8px', borderRadius: 999, background: HAIR, color: FAINT },
});

export const TopicGrid = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
  columnGap: 40,
});

export const PickRow = styled('label')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  minHeight: 48,
  padding: '6px 8px',
  marginInline: -8,
  borderRadius: 8,
  borderBottom: `1px solid ${HAIR}`,
  fontSize: 14.5,
  color: FAINT,
  cursor: 'pointer',
  '&:hover': { background: '#f7f6fc' },
  '&:has(input:checked)': { color: INK },
  '& input': { width: 18, height: 18, margin: 0, accentColor: VIOLET, flex: 'none', cursor: 'pointer' },
  '& .topic': { flex: 1, minWidth: 0 },
});

export const ReadRow = styled('div')({
  display: 'flex',
  alignItems: 'center',
  minHeight: 48,
  padding: '6px 0',
  borderBottom: `1px solid ${HAIR}`,
  fontSize: 14.5,
  color: INK,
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
