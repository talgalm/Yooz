import { styled } from '@mui/material/styles';
import { Link } from 'react-router-dom';
import { PRIMARY, PRIMARY_DISABLED } from '../../components/styled';

const INK = '#241f38';
const MUTED = '#6f6886';
const LINE = '#ecebf4';

export const Page = styled('main')({
  minHeight: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  padding: '18px 18px 40px',
  boxSizing: 'border-box',
  background: '#f6f6fb',
  color: INK,
});

export const Logo = styled('img')({ height: 26, alignSelf: 'flex-start' });

export const Heading = styled('h1')({ margin: '6px 0 0', fontSize: 26, fontWeight: 800, lineHeight: 1.25 });

export const Lead = styled('p')({ margin: 0, fontSize: 15, lineHeight: 1.6, color: MUTED });

export const SectionTitle = styled('h2')({ margin: '6px 0 -6px', fontSize: 14, fontWeight: 800, color: MUTED });

export const Card = styled('section')<{ highlight?: boolean }>(({ highlight }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  padding: 18,
  borderRadius: 16,
  background: '#fff',
  border: `1px solid ${highlight ? '#d9d3fb' : LINE}`,
  boxShadow: highlight ? '0 10px 30px rgba(108,92,231,0.12)' : '0 1px 2px rgba(16,12,40,0.04)',
}));

export const CardTitle = styled('h3')({ margin: 0, fontSize: 17, fontWeight: 800, lineHeight: 1.35 });

export const Meta = styled('div')({ fontSize: 14, color: MUTED, lineHeight: 1.5 });

export const Row = styled('div')({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 });

export const Topics = styled('div')({ display: 'flex', flexWrap: 'wrap', gap: 6 });

export const Topic = styled('span')({ padding: '4px 10px', borderRadius: 999, background: '#f1eefe', color: '#5a4bd6', fontSize: 13, fontWeight: 700 });

export const Primary = styled('button')({
  width: '100%',
  minHeight: 50,
  border: 'none',
  borderRadius: 12,
  background: PRIMARY,
  color: '#fff',
  fontSize: 17,
  fontWeight: 800,
  fontFamily: 'inherit',
  cursor: 'pointer',
  '&:disabled': { background: PRIMARY_DISABLED, cursor: 'default' },
});

export const LinkButton = styled(Link)({
  flexShrink: 0,
  padding: '9px 16px',
  borderRadius: 10,
  border: `1px solid ${LINE}`,
  color: PRIMARY,
  fontSize: 14,
  fontWeight: 800,
  textDecoration: 'none',
  background: '#fff',
});

export const Badge = styled('span')<{ tone: 'green' | 'red' | 'grey' }>(({ tone }) => {
  const tones = { green: ['#edf8f2', '#1f7a4d'], red: ['#fff1f0', '#b42318'], grey: ['#f4f2f9', MUTED] };
  return { flexShrink: 0, padding: '4px 10px', borderRadius: 8, background: tones[tone][0], color: tones[tone][1], fontSize: 13, fontWeight: 800 };
});

export const Message = styled('div')({ padding: '28px 18px', textAlign: 'center', fontSize: 15, lineHeight: 1.6, color: MUTED });

export const ErrorLine = styled('div')({ fontSize: 14, color: '#b42318' });

export const Prose = styled('div')({
  fontSize: 17,
  lineHeight: 1.8,
  '& p': { margin: '0 0 14px' },
  '& p:last-child': { marginBottom: 0 },
});

export const Points = styled('ul')({ margin: 0, paddingInlineStart: 20, fontSize: 16, lineHeight: 1.7 });

export const BackLink = styled(Link)({ alignSelf: 'flex-start', color: PRIMARY, fontSize: 15, fontWeight: 700, textDecoration: 'none' });
