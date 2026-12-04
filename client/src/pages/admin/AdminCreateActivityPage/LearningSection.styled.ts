import { styled } from '@mui/material/styles';

export const Card = styled('section')({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  padding: '20px 24px',
  marginTop: 16,
  borderRadius: 16,
  border: '1px solid #ececf4',
  background: '#fff',
  minWidth: 0,
  '@media (max-width: 600px)': { padding: '16px 14px' },
});

export const Header = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  paddingBottom: 10,
  borderBottom: '1px solid #f0f0f4',
});

export const Title = styled('h3')({ margin: 0, fontSize: 15, fontWeight: 700, color: '#333' });

export const Toggle = styled('label')({ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600, color: '#333' });

export const Grid = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
  gap: 14,
});

export const Field = styled('label')({ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 });

export const Notice = styled('div')({
  padding: '10px 14px',
  borderRadius: 12,
  background: '#fff8e6',
  border: '1px solid #f3dfae',
  color: '#7a5a12',
  fontSize: 13,
  lineHeight: 1.6,
});

export const Chips = styled('div')({ display: 'flex', flexWrap: 'wrap', gap: 8 });

export const Chip = styled('button')<{ selected: boolean }>(({ selected }) => ({
  padding: '7px 12px',
  borderRadius: 999,
  border: `1.5px solid ${selected ? '#6c5ce7' : '#e3e1ee'}`,
  background: selected ? '#f1eefe' : '#fff',
  color: selected ? '#5a4bd6' : '#443c66',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
}));

export const Check = styled('input')({ width: 18, height: 18, accentColor: '#6c5ce7', flexShrink: 0 });

export const Divider = styled('div')({ height: 1, background: '#f0f0f4', margin: '6px 0 2px' });

export const SubTitle = styled('h4')({ margin: '4px 0 0', fontSize: 15, fontWeight: 800, color: '#1d1a2e' });

export const MediaList = styled('ul')({ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 });

export const MediaRow = styled('li')({
  display: 'grid',
  gridTemplateColumns: '64px minmax(0, 1fr) minmax(0, 1.4fr) auto',
  alignItems: 'center',
  gap: 10,
  padding: 8,
  borderRadius: 12,
  border: '1px solid #ececf4',
  background: '#fbfbfd',
  '@media (max-width: 700px)': { gridTemplateColumns: '64px minmax(0, 1fr)', '& > .wide': { gridColumn: '1 / -1' } },
});

export const MediaThumb = styled('div')({
  width: 64,
  height: 48,
  borderRadius: 8,
  overflow: 'hidden',
  background: '#ecebf4',
  display: 'grid',
  placeItems: 'center',
  color: '#5f5c75',
  fontSize: 11,
  fontWeight: 700,
  '& img, & video': { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
});

export const RemoveButton = styled('button')({
  border: 'none',
  background: 'none',
  color: '#b3261e',
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  padding: '6px 8px',
  borderRadius: 8,
  cursor: 'pointer',
  '&:hover': { background: '#fdecec' },
  '&:focus-visible': { outline: 'none', boxShadow: '0 0 0 3px #f6d5d3' },
});
