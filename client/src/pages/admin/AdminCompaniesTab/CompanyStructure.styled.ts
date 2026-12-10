import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const LINE = '#ecebf4';
const VIOLET = '#6c5ce7';
const FOCUS_RING = '0 0 0 3px #e3defc';

export const SiteList = styled('div')({ display: 'flex', flexDirection: 'column', gap: 12 });

export const SiteBlock = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  padding: '14px 16px',
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  background: '#fcfbff',
});

export const SiteHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  '& input': { flex: '1 1 auto', maxWidth: 360, fontWeight: 700 },
});

export const UnitIcon = styled('span')({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 34,
  height: 34,
  borderRadius: 10,
  background: '#efedfd',
  color: VIOLET,
});

export const DepartmentRow = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
  paddingInlineStart: 44,
});

export const DepartmentPill = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  height: 32,
  paddingInlineStart: 4,
  paddingInlineEnd: 2,
  border: '1px solid #ddd8f3',
  borderRadius: 999,
  background: '#fff',
  transition: 'border-color 0.15s, box-shadow 0.15s',
  '&:focus-within': { borderColor: '#b9aef5', boxShadow: FOCUS_RING },
  '& input': {
    width: 'var(--chars)',
    minWidth: 48,
    maxWidth: 220,
    height: '100%',
    padding: '0 8px',
    border: 'none',
    outline: 'none',
    background: 'transparent',
    fontFamily: 'inherit',
    fontSize: 13.5,
    fontWeight: 600,
    color: INK,
  },
});

export const PillRemove = styled('button')({
  display: 'grid',
  placeItems: 'center',
  width: 26,
  height: 26,
  border: 'none',
  borderRadius: '50%',
  background: 'transparent',
  color: '#8a85a3',
  cursor: 'pointer',
  '&:hover': { background: '#f3f1fa', color: '#b03a2e' },
  '&:focus-visible': { outline: 'none', boxShadow: FOCUS_RING },
});
