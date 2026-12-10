import { styled } from '@mui/material/styles';
import { GREEN, GREEN_INK, RED, RED_INK } from './CompanyKnowledge.styled';

const INK = '#1d1a2e';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const LINE = '#ecebf4';
const OK_BAR = '#aaa6c4';
const VIOLET = '#6c5ce7';

export type Band = 'weak' | 'ok' | 'strong';

export const BAND_COLORS: Record<Band, string> = { weak: RED, ok: OK_BAR, strong: GREEN };

export const Layout = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(220px, 260px) 1fr',
  gap: 28,
  alignItems: 'stretch',
  '@media (max-width: 900px)': { gridTemplateColumns: '1fr' },
});

export const Kpis = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  paddingInlineEnd: 28,
  borderInlineEnd: `1px solid ${LINE}`,
  '@media (max-width: 900px)': { paddingInlineEnd: 0, borderInlineEnd: 'none' },
});

export const Kpi = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  '& .label': { fontSize: 13, fontWeight: 700, color: SOFT },
  '& .value': { fontSize: 34, lineHeight: 1.1, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' },
  '& .value.strong': { color: GREEN_INK },
  '& .value.weak': { color: RED_INK },
  '& .value.none': { fontSize: 15, fontWeight: 600, color: FAINT, letterSpacing: 0, padding: '8px 0' },
  '& small': { fontSize: 12.5, color: FAINT, lineHeight: 1.45 },
});

export const Meter = styled('div')({
  position: 'relative',
  height: 8,
  borderRadius: 4,
  background: '#efedf6',
  overflow: 'hidden',
  '& span': { position: 'absolute', insetBlock: 0, insetInlineStart: 0, borderRadius: 4, background: VIOLET },
});

export const ChartHead = styled('div')({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
  marginBottom: 14,
  '& h4': { margin: 0, fontSize: 16, fontWeight: 700, color: INK },
  '& p': { margin: '3px 0 0', fontSize: 13, color: SOFT },
});

export const ChartLegend = styled('div')({
  display: 'flex',
  gap: 14,
  fontSize: 12.5,
  color: SOFT,
  '& span': { display: 'inline-flex', alignItems: 'center', gap: 6 },
  '& i': { width: 12, height: 12, borderRadius: 3, background: '#7c7896' },
  '& i.rest': { opacity: 0.32 },
});

export const Plot = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
  columnGap: 2,
  alignItems: 'end',
  height: 170,
  paddingTop: 20,
  borderBottom: `1px solid #dcd9e8`,
});

export const Column = styled('div')({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'flex-end',
  height: '100%',
  minWidth: 0,
  '& .count': { position: 'absolute', insetInline: 0, textAlign: 'center', fontSize: 12.5, fontWeight: 700, color: INK, fontVariantNumeric: 'tabular-nums' },
});

export const Bar = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'flex-end',
  marginInline: '14%',
  borderRadius: '4px 4px 0 0',
  overflow: 'hidden',
  '& .rest': { opacity: 0.32 },
});

export const AxisLabels = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
  columnGap: 2,
  marginTop: 6,
  '& span': { textAlign: 'center', fontSize: 11.5, color: FAINT, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
});

export const ChartNote = styled('p')({ margin: '10px 0 0', fontSize: 12.5, color: FAINT });
