import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const WARN = '#a93226';

export const ContactRows = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 10,
});

export const ContactRow = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 220px) minmax(0, 300px) 32px',
  alignItems: 'end',
  gap: 10,
  width: '100%',
  '@media (max-width: 640px)': {
    gridTemplateColumns: 'minmax(0, 1fr) 32px',
    '& > label:first-of-type': { gridColumn: '1 / -1' },
  },
});

export const SetupCard = styled('form')({
  gridColumn: '1 / -1',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  padding: '22px 24px',
  border: '1.5px dashed #c9c1f3',
  borderRadius: 18,
  background: '#fbfaff',
  '& > b': { fontSize: 16, fontWeight: 700, color: INK },
});

export const ContactWarning = styled('span')({ fontSize: 12.5, lineHeight: 1.5, color: WARN, fontWeight: 600 });
