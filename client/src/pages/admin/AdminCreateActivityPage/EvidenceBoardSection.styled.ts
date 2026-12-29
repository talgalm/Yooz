import { styled } from '@mui/material/styles';
import { PopupCard, PopupContentInput } from '../styled';

export const EnableLabel = styled('label')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  cursor: 'pointer',
  fontSize: 14,
  '& input': { width: 18, height: 18, accentColor: '#6c5ce7' },
});

export const Hint = styled('p')({
  margin: '4px 0 0',
  fontSize: 13,
  lineHeight: 1.5,
  color: '#666',
});

export const Block = styled('section')({
  marginTop: 22,
  paddingTop: 18,
  borderTop: '1px solid #f0f0f0',
});

export const BlockTitle = styled('h3')({
  margin: 0,
  fontSize: 15,
  fontWeight: 700,
  color: '#333',
});

export const SuspectGrid = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
  gap: 12,
  marginTop: 12,
});

export const SuspectBox = styled(PopupCard)({
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: 12,
  padding: 12,
});

export const PictureColumn = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: 6,
  flexShrink: 0,
  width: 92,
  '& button': { width: '100%', padding: '6px 4px', fontSize: 12 },
});

export const Picture = styled('div')({
  width: '100%',
  aspectRatio: '1',
  '&[data-wide="true"]': { aspectRatio: '7 / 6' },
  borderRadius: 8,
  border: '1px solid #e0e0e0',
  background: '#eeedf5',
  overflow: 'hidden',
  display: 'grid',
  placeItems: 'center',
  color: '#777',
  fontSize: 12,
  '& img': { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
});

export const Fields = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  flex: 1,
  minWidth: 0,
  '& > input, & > select, & > textarea': { flex: 'none', width: '100%', boxSizing: 'border-box' },
});

export const FieldLabel = styled('label')({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
  color: '#555',
  '& input, & select': { flex: 'none', width: '100%', boxSizing: 'border-box', fontWeight: 400 },
});

export const FieldPair = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: 12,
});

export const LongText = styled(PopupContentInput.withComponent('textarea'))({
  minHeight: 92,
  resize: 'vertical',
  lineHeight: 1.5,
  fontFamily: 'inherit',
});

export const PageRow = styled('div')({
  display: 'flex',
  gap: 8,
  maxWidth: 520,
  marginTop: 10,
});

export const EvidenceList = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  marginTop: 12,
});

export const EvidenceRow = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flexWrap: 'wrap',
});

export const Thumb = styled(Picture)({
  width: 56,
  flexShrink: 0,
});

export const RowText = styled('div')({
  flex: '1 1 200px',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

export const RowTitle = styled('b')({
  fontSize: 14,
  color: '#333',
  overflowWrap: 'anywhere',
});

export const RowDetails = styled('span')({
  fontSize: 13,
  color: '#666',
  overflowWrap: 'anywhere',
});

export const Missing = styled('span')({
  fontSize: 13,
  fontWeight: 600,
  color: '#b3372b',
});

export const RowButtons = styled('div')({
  display: 'flex',
  gap: 6,
  flexShrink: 0,
});

export const RowButton = styled('button')<{ danger?: boolean }>(({ danger }) => ({
  minWidth: 34,
  height: 34,
  padding: '0 12px',
  borderRadius: 8,
  border: `1px solid ${danger ? '#e3bdb8' : '#dcdce4'}`,
  background: '#fff',
  color: danger ? '#c0392b' : '#444',
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  '&:hover:not(:disabled)': danger ? { background: '#fdeeea' } : { borderColor: '#6c5ce7', color: '#6c5ce7' },
  '&:disabled': { opacity: 0.35, cursor: 'default' },
}));

export const Editor = styled('div')({
  display: 'flex',
  gap: 16,
  flexWrap: 'wrap',
  paddingTop: 12,
  borderTop: '1px solid #e8e8ec',
});

export const PlacePills = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
});
