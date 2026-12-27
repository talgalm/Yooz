import { styled } from '@mui/material/styles';

export const Tiles = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
  gap: 12,
  marginTop: 14,
  '@media (max-width: 600px)': { gridTemplateColumns: '1fr' },
});

export const Tile = styled('button')({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  padding: 10,
  borderRadius: 14,
  border: '2px solid #e0e0e0',
  background: '#fff',
  color: '#333',
  fontFamily: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  transition: 'border-color 0.15s, background-color 0.15s',
  '&:hover': { borderColor: '#6c5ce7' },
  '&:focus-visible': { outline: '3px solid #c9c1f7', outlineOffset: 2 },
  '&[aria-pressed="true"]': { borderColor: '#6c5ce7', background: '#f0eefa' },
});

export const Thumb = styled('img')({
  width: 68,
  height: 121,
  flexShrink: 0,
  borderRadius: 9,
  objectFit: 'cover',
  background: '#e9e6f5',
});

export const TileText = styled('span')({ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 });

export const TileName = styled('span')({
  fontSize: 15,
  fontWeight: 700,
  lineHeight: 1.25,
  '[aria-pressed="true"] &': { color: '#5a4bd1' },
});

export const TileHint = styled('span')({ fontSize: 12.5, lineHeight: 1.4, color: '#6b6880' });
