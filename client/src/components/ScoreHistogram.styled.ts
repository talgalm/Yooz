import { styled } from '@mui/material/styles';

const INK = '#1d1a2e';
const TEXT = '#3b3850';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const BASELINE = '#e3e1ee';
const VIOLET = '#6c5ce7';
const VIOLET_DEEP = '#5242d4';

export const BAR_AREA = 112;
const COUNT_SPACE = 22;
const PASS_BAND = 20;

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

export const Figure = styled('div')({ maxWidth: 640, minWidth: 0 });

export const Head = styled('div')({
  marginBottom: 4,
  '& h5': { margin: 0, fontSize: 14, fontWeight: 700, color: INK },
  '& p': { margin: '2px 0 0', fontSize: 12.5, color: SOFT },
});

export const Plot = styled('div')({ position: 'relative', paddingTop: PASS_BAND });

export const Columns = styled('div', noForward)<{ $count: number }>(({ $count }) => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${$count}, minmax(0, 1fr))`,
  columnGap: 2,
  height: BAR_AREA + COUNT_SPACE,
  borderBottom: `1px solid ${BASELINE}`,
}));

export const Column = styled('div')({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'flex-end',
  minWidth: 0,
  '& .count': { position: 'relative', zIndex: 2, marginBottom: 3, paddingInline: 3, borderRadius: 4, background: '#fff', fontSize: 12, lineHeight: '16px', fontWeight: 700, color: TEXT, fontVariantNumeric: 'tabular-nums' },
  '& .bar': { width: 'min(24px, 70%)', borderRadius: '4px 4px 0 0', background: VIOLET, transition: 'background-color 120ms ease-out' },
  '&:hover .bar': { background: VIOLET_DEEP },
  '& .tip': {
    display: 'none',
    position: 'absolute',
    bottom: '100%',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 3,
    padding: '6px 10px',
    borderRadius: 8,
    background: INK,
    color: '#fff',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    boxShadow: '0 6px 18px rgba(29,26,46,0.18)',
  },
  '& .tip b': { display: 'block', fontSize: 13, fontWeight: 700 },
  '& .tip small': { display: 'block', fontSize: 11.5, color: '#d9d6ea' },
  '&:hover .tip': { display: 'block' },
});

export const PassLine = styled('div')({
  position: 'absolute',
  top: 0,
  bottom: 0,
  width: 0,
  zIndex: 1,
  pointerEvents: 'none',
  '& .label': { display: 'flex', width: 0, height: PASS_BAND, fontSize: 11.5, lineHeight: '16px', fontWeight: 600, color: SOFT, whiteSpace: 'nowrap' },
  '& .line': { position: 'absolute', top: PASS_BAND - 2, bottom: 0, borderInlineStart: `1.5px dashed ${SOFT}` },
});

export const Axis = styled('div')({
  position: 'relative',
  height: 16,
  marginTop: 5,
  '& span': { position: 'absolute', top: 0, display: 'flex', justifyContent: 'center', width: 0, fontSize: 11.5, lineHeight: '16px', color: FAINT, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
});

export const Note = styled('p')({ margin: '10px 0 0', fontSize: 12.5, color: FAINT });

export const Empty = styled('p')({ margin: '8px 0 0', fontSize: 13, color: SOFT });
