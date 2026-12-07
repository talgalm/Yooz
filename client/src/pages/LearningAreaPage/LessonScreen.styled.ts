import { styled } from '@mui/material/styles';
import { keyframes } from '@emotion/react';
import { Link } from 'react-router-dom';
import { color, font, motion } from '../../utils/designTokens';

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

export const Screen = styled('div')({
  minHeight: '100dvh',
  maxWidth: 480,
  margin: '0 auto',
  paddingBottom: 160,
  background: color.surface,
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

export const TopBar = styled('div')({
  position: 'sticky',
  top: 0,
  zIndex: 2,
  background: color.surface,
});

export const Bar = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '14px 16px 12px',
  '& .what': { flex: 1, color: color.ink2, font: `500 15px ${font.sans}` },
});

export const IconLink = styled(Link)({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 44,
  height: 44,
  border: `1px solid ${color.line}`,
  borderRadius: 12,
  background: color.surface,
  color: color.ink,
  '&:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: 2 },
});

export const Progress = styled('div')({
  height: 4,
  background: color.soft,
  overflow: 'hidden',
  '& > i': {
    display: 'block',
    height: '100%',
    background: 'var(--accent)',
    transition: `transform ${motion.quick} linear`,
  },
});

export const Article = styled('article')({
  padding: '22px 20px 0',
  '& .kicker': { margin: 0, color: 'var(--accent)', font: `500 15px ${font.sans}` },
  '& h1': { margin: '6px 0 0', font: `400 27px/1.25 ${font.display}` },
  '& .why': { margin: '12px 0 0', color: color.ink2, fontSize: 16, lineHeight: 1.55 },
});

export const Points = styled('ol')({
  display: 'grid',
  gap: 12,
  margin: '20px 0 0',
  padding: 0,
  listStyle: 'none',
  '& li': {
    display: 'grid',
    gridTemplateColumns: '44px 1fr',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    border: `1px solid ${color.line}`,
    borderRadius: 16,
    background: color.surface,
    boxShadow: `0 3px 0 ${color.line}`,
  },
  '& .n': {
    display: 'grid',
    placeItems: 'center',
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'var(--accent-soft)',
    color: 'var(--accent)',
    font: `400 21px ${font.display}`,
  },
  '& b': { display: 'block', font: `700 16px/1.35 ${font.sans}` },
});

export const More = styled('section')({
  marginTop: 28,
  '& h2': { margin: 0, font: `700 17px/1.35 ${font.sans}` },
  '& p': { margin: '10px 0 0', color: color.ink, fontSize: 16, lineHeight: 1.65 },
});

export const Figures = styled('div')({
  display: 'grid',
  gap: 14,
  marginTop: 24,
  '& figure': { margin: 0, border: `1px solid ${color.line}`, borderRadius: 16, overflow: 'hidden', background: color.soft },
  '& img, & video': { display: 'block', width: '100%', maxHeight: 360, objectFit: 'cover', background: color.soft },
  '& .frame': { position: 'relative', width: '100%', paddingTop: '56.25%' },
  '& .frame iframe': { position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 },
  '& figcaption': { padding: '10px 14px', color: color.ink2, fontSize: 14, lineHeight: 1.45, background: color.surface },
});

export const Source = styled('p')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  margin: '18px 0 0',
  padding: '12px 14px',
  borderRadius: 12,
  background: color.soft,
  color: color.ink2,
  fontSize: 14,
  lineHeight: 1.4,
  '& + &': { marginTop: 8 },
  '& svg': { flex: 'none' },
});

export const Dock = styled('div')({
  position: 'fixed',
  bottom: 0,
  left: '50%',
  zIndex: 3,
  width: '100%',
  maxWidth: 480,
  transform: 'translateX(-50%)',
  padding: '14px 20px calc(30px + env(safe-area-inset-bottom))',
  borderTop: `1px solid ${color.line}`,
  background: color.surface,
  '& p': { margin: '12px 0 0', textAlign: 'center', color: color.ink3, fontSize: 14 },
});

export const DoneButton = styled('button')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: 56,
  border: 0,
  borderRadius: 14,
  background: 'var(--accent)',
  color: 'var(--accent-ink)',
  font: `700 17px ${font.sans}`,
  boxShadow: '0 4px 0 var(--accent-press)',
  cursor: 'pointer',
  transition: `transform ${motion.instant} ${motion.standard}, box-shadow ${motion.instant} ${motion.standard}, background ${motion.quick} ${motion.standard}`,
  '&:active:not(:disabled)': { transform: 'translateY(4px)', boxShadow: 'none' },
  '&:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: 3 },
  '&:disabled': { background: color.soft, color: color.ink3, boxShadow: 'none', cursor: 'default' },
});

export const DoneLink = styled(Link)({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: 56,
  borderRadius: 14,
  background: 'var(--accent)',
  color: 'var(--accent-ink)',
  font: `700 17px ${font.sans}`,
  textDecoration: 'none',
  boxShadow: '0 4px 0 var(--accent-press)',
  transition: `transform ${motion.instant} ${motion.standard}, box-shadow ${motion.instant} ${motion.standard}`,
  '&:active': { transform: 'translateY(4px)', boxShadow: 'none' },
  '&:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: 3 },
});
