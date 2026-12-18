import { styled } from '@mui/material/styles';
import type { LevelTone } from './knowledgeFormat';
import { GREEN, GREEN_INK, ORANGE, ORANGE_INK, Panel, RED, RED_INK } from './CompanyKnowledge.styled';

const INK = '#1d1a2e';
const TEXT = '#3b3850';
const SOFT = '#5f5c75';
const FAINT = '#6f6b85';
const NOTE = '#8a86a0';
const ROW_LINE = '#f1f0f6';

export const DOTS = { tested: '#cfcbe3', passed: GREEN, below: RED, readiness: '#6c5ce7' };
export const TONE_FILL: Record<LevelTone, string> = { strong: GREEN, ok: ORANGE, weak: RED };
export const TONE_INK: Record<LevelTone, string> = { strong: GREEN_INK, ok: ORANGE_INK, weak: RED_INK };

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

export const Hero = styled(Panel)({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 30,
  padding: '26px 30px',
});

export const HistogramStrip = styled('div')({
  flexBasis: '100%',
  minWidth: 0,
  paddingTop: 22,
  borderTop: `1px solid ${ROW_LINE}`,
});

export const Kicker = styled('div')({ fontSize: 15, fontWeight: 700, color: SOFT });

export const Headline = styled('h4')({
  margin: '4px 0 0',
  fontSize: 28,
  lineHeight: 1.25,
  fontWeight: 800,
  color: INK,
  '& .value': { fontVariantNumeric: 'tabular-nums' },
});

export const Stats = styled('ul')({
  listStyle: 'none',
  margin: '20px 0 0',
  padding: 0,
  display: 'grid',
  gap: 11,
  '& li': { display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: TEXT },
  '& i': { width: 10, height: 10, borderRadius: 3, flex: 'none' },
  '& b': { fontSize: 16, fontWeight: 700, color: INK, fontVariantNumeric: 'tabular-nums' },
});

export const Note = styled('p')({ margin: '16px 0 0', fontSize: 12.5, color: NOTE });

export const GaugeBox = styled('div')({
  position: 'relative',
  width: 300,
  height: 198,
  flex: 'none',
  '& .center': { position: 'absolute', insetInline: 0, top: 104, textAlign: 'center' },
  '& strong': { display: 'block', fontSize: 46, lineHeight: 1, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' },
  '& small': { display: 'block', marginTop: 6, fontSize: 13, fontWeight: 500, color: FAINT },
});

export const ListsHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 12,
  marginBottom: 6,
  '& p': { margin: 0, fontSize: 12.5, color: NOTE },
});

export const Row = styled('div')({
  display: 'grid',
  gridTemplateColumns: '1fr 150px',
  gap: 28,
  alignItems: 'center',
  padding: '15px 0',
  '& + &': { borderTop: `1px solid ${ROW_LINE}` },
});

export const RowText = styled('div')({
  minWidth: 0,
  '& b': {
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
    fontSize: 15,
    lineHeight: 1.45,
    fontWeight: 500,
    color: INK,
  },
  '& b.topic': { fontWeight: 600 },
  '& small': { display: 'block', marginTop: 3, fontSize: 13, lineHeight: 1.45, color: FAINT },
});

export const Measure = styled('div', noForward)<{ $tone: LevelTone }>(({ $tone }) => ({
  '& .value': { display: 'block', textAlign: 'end', fontSize: 22, fontWeight: 800, color: TONE_INK[$tone], fontVariantNumeric: 'tabular-nums' },
  '& .value small': { fontSize: 13, fontWeight: 400, color: FAINT },
  '& .track': { display: 'flex', marginTop: 6, height: 6, borderRadius: 3, background: '#f1f0f7', overflow: 'hidden' },
  '& .track span': { borderRadius: 3, background: TONE_FILL[$tone] },
}));
