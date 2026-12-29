import { styled } from '@mui/material/styles';
import { keyframes } from '@emotion/react';
import { color, font, motion } from '../../utils/designTokens';

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const popIn = keyframes({ from: { opacity: 0, transform: 'scale(0.6)' }, to: { opacity: 1, transform: 'scale(1)' } });

export const Screen = styled('div')({
  minHeight: '100dvh',
  maxWidth: 480,
  margin: '0 auto',
  paddingBottom: 130,
  background: color.canvas,
  color: color.ink,
  fontFamily: font.sans,
  fontSize: 16,
  lineHeight: 1.5,
  WebkitFontSmoothing: 'antialiased',
  animation: `${fadeIn} ${motion.fade} ${motion.standard} both`,
  '& ::selection': { background: 'var(--accent-soft)', color: color.ink },
  '& .num': { fontVariantNumeric: 'tabular-nums' },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const Win = styled('header')({
  padding: '18px 20px 30px',
  borderRadius: '0 0 26px 26px',
  background: color.mint600,
  color: '#FFFFFF',
  textAlign: 'center',
  '& h1': { margin: 0, font: `400 44px/1 ${font.display}` },
  '& .test': { margin: '10px 0 0', color: color.mint100, font: `500 16px ${font.sans}` },
  '& .score': { display: 'flex', alignItems: 'baseline', justifyContent: 'center', flexWrap: 'wrap', gap: '4px 10px', marginTop: 18 },
  '& .score b': { font: `400 56px/1 ${font.display}` },
  '& .score span': { color: color.mint100, fontSize: 16, whiteSpace: 'nowrap' },
});

export const Medal = styled('div')({
  display: 'grid',
  placeItems: 'center',
  width: 92,
  height: 92,
  margin: '26px auto 18px',
  borderRadius: '50%',
  background: '#FFFFFF',
  color: color.mint600,
  boxShadow: `0 6px 0 ${color.mint700}`,
  animation: `${popIn} 600ms cubic-bezier(0.34, 1.56, 0.64, 1) both`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const Cert = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  marginTop: 12,
  padding: 16,
  border: `1px solid ${color.line}`,
  borderRadius: 18,
  background: color.surface,
  '& .seal': { display: 'grid', placeItems: 'center', flex: 'none', width: 48, height: 48, borderRadius: 14, background: 'var(--accent-soft)', color: 'var(--accent)' },
  '& b': { display: 'block', font: `700 16px/1.3 ${font.sans}` },
  '& small': { color: color.ink2, fontSize: 14 },
});

export const End = styled('div')({
  position: 'fixed',
  bottom: 0,
  left: '50%',
  zIndex: 3,
  width: '100%',
  maxWidth: 480,
  transform: 'translateX(-50%)',
  padding: '12px 20px calc(30px + env(safe-area-inset-bottom))',
  background: color.canvas,
});
