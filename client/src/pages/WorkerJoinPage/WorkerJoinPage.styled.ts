import { styled } from '@mui/material/styles';
import { keyframes } from '@emotion/react';
import { Link } from 'react-router-dom';
import { color, font, motion } from '../../utils/designTokens';
import { DEFAULT_ACCENT } from '../../utils/themeFromActivity';

const grape = DEFAULT_ACCENT.accent;
const grapePress = DEFAULT_ACCENT.accentPress;
const grapeSoft = DEFAULT_ACCENT.accentSoft;
const page = '#F6F1FA';
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

export const Screen = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100dvh',
  maxWidth: 480,
  margin: '0 auto',
  paddingBottom: 28,
  background: `linear-gradient(180deg, #EFE2F9 0%, ${page} 140px)`,
  color: color.ink,
  fontFamily: font.sans,
  fontSize: 16,
  lineHeight: 1.5,
  WebkitFontSmoothing: 'antialiased',
  animation: `${fadeIn} ${motion.fade} ${motion.standard} both`,
  '& ::selection': { background: grapeSoft, color: color.ink },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const Top = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '18px 20px 0',
  '& img.logo': { height: 34, display: 'block', mixBlendMode: 'multiply' },
});

export const Ticket = styled('section')({
  position: 'relative',
  overflow: 'hidden',
  margin: '22px 20px 0',
  borderRadius: 28,
  background: `linear-gradient(160deg, #761CA4 0%, ${grapePress} 100%)`,
  color: '#FFFFFF',
  boxShadow: '0 18px 40px rgba(79, 0, 115, 0.22)',
  '& .head': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '20px 22px 14px',
    color: 'rgba(255, 255, 255, 0.82)',
    font: `500 15px ${font.sans}`,
  },
  '& .badge': { display: 'flex', alignItems: 'center', gap: 6 },
  '& .rule': { height: 1, margin: '0 22px', background: 'rgba(255, 255, 255, 0.18)' },
  '& .org': { display: 'flex', alignItems: 'center', gap: 16, padding: '20px 22px 22px' },
  '& .org b': { display: 'block', font: `700 21px/1.3 ${font.sans}` },
  '& .org small': { display: 'block', marginTop: 2, color: 'rgba(255, 255, 255, 0.82)', fontSize: 16 },
  '& .tear': {
    position: 'relative',
    margin: '0 22px',
    borderTop: '1.5px dashed rgba(255, 255, 255, 0.35)',
  },
  '& .tear::before, & .tear::after': {
    content: '""',
    position: 'absolute',
    top: -12,
    width: 22,
    height: 22,
    borderRadius: '50%',
    background: page,
  },
  '& .tear::before': { insetInlineStart: -33 },
  '& .tear::after': { insetInlineEnd: -33 },
  '& .features': {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '4px 8px',
    padding: '14px 20px 18px',
    color: 'rgba(255, 255, 255, 0.86)',
    fontSize: 14,
  },
  '& .features i': { width: 4, height: 4, borderRadius: '50%', background: 'rgba(255, 255, 255, 0.5)' },
});

export const OrgMark = styled('span')({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 64,
  height: 64,
  borderRadius: 18,
  background: '#FFFFFF',
  color: grape,
  font: `400 26px ${font.display}`,
  overflow: 'hidden',
  '& img': { display: 'block', width: '100%', height: '100%', padding: 8, objectFit: 'contain' },
});

export const Body = styled('div')({ padding: '30px 20px 0' });

export const Title = styled('h1')({ margin: 0, font: `400 34px/1.2 ${font.display}` });

export const Sub = styled('p')({ margin: '10px 0 0', color: color.ink2, fontSize: 17, lineHeight: 1.55 });

export const Form = styled('form')({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', marginTop: 26 });

export const Label = styled('label')({ display: 'block', margin: '18px 0 10px', font: `700 18px ${font.sans}` });

export const Field = styled('div')<{ invalid: boolean }>(({ invalid }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  height: 64,
  padding: '0 18px',
  borderRadius: 18,
  background: color.surface,
  direction: 'ltr',
  boxShadow: `inset 0 0 0 1.5px ${invalid ? color.coral500 : color.line}`,
  transition: `box-shadow ${motion.quick} ${motion.standard}`,
  '&:focus-within': { boxShadow: `inset 0 0 0 2px ${invalid ? color.coral600 : grape}, 0 0 0 5px ${invalid ? color.coral100 : grapeSoft}` },
  '& input': {
    flex: 1,
    minWidth: 0,
    height: '100%',
    border: 0,
    outline: 'none',
    background: 'transparent',
    color: color.ink,
    caretColor: grape,
    font: `400 19px ${font.sans}`,
  },
  '& input.masked': { letterSpacing: '0.2em', fontSize: 21 },
}));

export const Valid = styled('span')({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 32,
  height: 32,
  borderRadius: '50%',
  background: color.mint100,
  color: color.mint600,
});

export const EyeButton = styled('button')({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 40,
  height: 40,
  marginInlineEnd: -8,
  border: 0,
  borderRadius: 12,
  background: 'transparent',
  color: color.ink2,
  cursor: 'pointer',
  '&:focus-visible': { outline: `2px solid ${grape}`, outlineOffset: 0 },
});

export const Forgot = styled(Link)({
  justifySelf: 'start',
  marginTop: 12,
  color: grape,
  font: `500 15px ${font.sans}`,
  textDecoration: 'none',
  '&:focus-visible': { outline: `2px solid ${grape}`, outlineOffset: 2, borderRadius: 4 },
});

export const Meter = styled('div')({
  marginTop: 14,
  '& .bars': { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 },
  '& .bars i': { height: 5, borderRadius: 3, background: color.line, transition: `background ${motion.base} ${motion.standard}` },
  '& .row': { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10, fontSize: 15 },
  '& .label': { fontWeight: 500 },
  '& .min': { display: 'flex', alignItems: 'center', gap: 6, color: color.ink3 },
});

export const FieldError = styled('p')({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 6,
  margin: '10px 0 0',
  color: color.coral600,
  font: `400 14px/1.4 ${font.sans}`,
  '& svg': { flex: 'none', marginTop: 1 },
});

export const Submit = styled('button')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  width: '100%',
  height: 64,
  marginTop: 34,
  border: 0,
  borderRadius: 18,
  background: grape,
  color: '#FFFFFF',
  font: `700 19px ${font.sans}`,
  boxShadow: `0 5px 0 ${grapePress}`,
  cursor: 'pointer',
  transition: `transform ${motion.instant} ${motion.standard}, box-shadow ${motion.instant} ${motion.standard}`,
  '&:active:not(:disabled)': { transform: 'translateY(5px)', boxShadow: 'none' },
  '&:focus-visible': { outline: `2px solid ${grape}`, outlineOffset: 3 },
  '&:disabled': { cursor: 'default', opacity: 0.85 },
});

export const Alt = styled('p')({
  margin: '24px 0 0',
  textAlign: 'center',
  color: color.ink2,
  fontSize: 16,
  '& a': { color: grape, fontWeight: 700, textDecoration: 'none' },
});

export const LinkButton = styled('button')({
  padding: 0,
  border: 0,
  background: 'none',
  color: grape,
  font: `700 16px ${font.sans}`,
  cursor: 'pointer',
  '&:focus-visible': { outline: `2px solid ${grape}`, outlineOffset: 2, borderRadius: 4 },
  '&:disabled': { cursor: 'default', opacity: 0.6 },
});

export const Done = styled('p')({
  margin: '24px 0 0',
  padding: '14px 16px',
  borderRadius: 14,
  background: color.mint100,
  color: color.mint600,
  fontSize: 16,
  lineHeight: 1.55,
});

export const Notice = styled('p')({ margin: '18px 0 0', color: color.ink2, fontSize: 17, lineHeight: 1.55 });
