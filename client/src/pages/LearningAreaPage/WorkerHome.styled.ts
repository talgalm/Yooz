import { styled } from '@mui/material/styles';
import { keyframes } from '@emotion/react';
import { Link } from 'react-router-dom';
import { color, font, motion } from '../../utils/designTokens';

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

export const Screen = styled('div')({
  minHeight: '100dvh',
  maxWidth: 480,
  margin: '0 auto',
  paddingBottom: 40,
  background: color.canvas,
  color: color.ink,
  fontFamily: font.sans,
  fontSize: 16,
  lineHeight: 1.5,
  WebkitFontSmoothing: 'antialiased',
  '& ::selection': { background: 'var(--accent-soft)', color: color.ink },
  '& .num': { fontVariantNumeric: 'tabular-nums' },
});

export const Reveal = styled('div')({
  animation: `${fadeIn} ${motion.fade} ${motion.standard} both`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const Hero = styled('header')<{ tone: 'accent' | 'mint' }>(({ tone }) => ({
  padding: '18px 20px 26px',
  borderRadius: '0 0 26px 26px',
  background: tone === 'mint' ? color.mint600 : 'var(--accent)',
  color: tone === 'mint' ? '#FFFFFF' : 'var(--accent-ink)',
  '--tint': tone === 'mint' ? color.mint100 : 'var(--accent-tint)',
  '--press': tone === 'mint' ? color.mint700 : 'var(--accent-press)',
  '--me-bg': 'rgba(255, 255, 255, 0.12)',
  '--me-hover': 'rgba(255, 255, 255, 0.22)',
  '--me-line': 'rgba(255, 255, 255, 0.32)',
  '--me-ink': tone === 'mint' ? '#FFFFFF' : 'var(--accent-ink)',
}));

export const PlainHeader = styled('header')({
  padding: '18px 20px 0',
  '--tint': color.ink2,
  '--press': 'var(--accent)',
  '--me-bg': color.surface,
  '--me-hover': color.soft,
  '--me-line': color.line,
  '--me-ink': color.ink,
});

export const HeroTop = styled('div')({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  '@media (max-width: 359px)': { gap: 6 },
  '& > :first-of-type': { minWidth: 0, overflowWrap: 'anywhere' },
});

export const Hi = styled('div')({ font: `700 clamp(15px, 4.6vw, 18px)/1.2 ${font.sans}` });

export const OrgLine = styled('div')({ marginTop: 2, color: 'var(--tint)', fontSize: 14 });

export const AccountWrap = styled('div')({ position: 'relative', flex: 'none' });

export const HeaderActions = styled('div')({ display: 'flex', alignItems: 'center', gap: 8, flex: 'none', '@media (max-width: 359px)': { gap: 5 } });

export const LanguageButton = styled('button')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 48,
  padding: '0 clamp(8px, 3.2vw, 14px)',
  border: '1px solid var(--me-line)',
  borderRadius: 999,
  background: 'var(--me-bg)',
  color: 'var(--me-ink)',
  font: `700 14px ${font.sans}`,
  cursor: 'pointer',
  transition: `background ${motion.quick} ${motion.standard}`,
  '&:hover': { background: 'var(--me-hover)' },
  '&:focus-visible': { outline: '2px solid var(--accent-ink)', outlineOffset: 2 },
});

export const AvatarButton = styled('button')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  height: 48,
  padding: 4,
  paddingInlineEnd: 8,
  border: '1px solid var(--me-line)',
  borderRadius: 999,
  background: 'var(--me-bg)',
  color: 'var(--me-ink)',
  font: `700 15px ${font.sans}`,
  cursor: 'pointer',
  transition: `background ${motion.quick} ${motion.standard}`,
  '& .initials': { display: 'grid', placeItems: 'center', width: 38, height: 38, borderRadius: '50%', background: 'var(--press)', color: 'var(--accent-ink)' },
  '& svg': { transform: 'rotate(-90deg)', transition: `transform ${motion.quick} ${motion.standard}` },
  '&[aria-expanded="true"] svg': { transform: 'rotate(90deg)' },
  '&:hover, &[aria-expanded="true"]': { background: 'var(--me-hover)' },
  '&:focus-visible': { outline: '2px solid var(--accent-ink)', outlineOffset: 2 },
});

export const AccountMenu = styled('div')({
  position: 'absolute',
  top: 56,
  insetInlineEnd: 0,
  zIndex: 5,
  minWidth: 170,
  padding: 6,
  borderRadius: 14,
  background: color.surface,
  color: color.ink,
  boxShadow: '0 12px 32px rgba(29, 20, 36, 0.14), 0 2px 6px rgba(29, 20, 36, 0.08)',
  transformOrigin: 'top',
  animation: `${fadeIn} ${motion.quick} ${motion.standard} both`,
  '& button': {
    display: 'block',
    width: '100%',
    padding: '11px 14px',
    border: 0,
    borderRadius: 10,
    background: 'transparent',
    color: color.ink,
    font: `500 15px ${font.sans}`,
    textAlign: 'start',
    cursor: 'pointer',
  },
  '& button:hover, & button:focus-visible': { background: color.soft, outline: 'none' },
});

export const Avatar = styled('span')({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 42,
  height: 42,
  borderRadius: '50%',
  background: 'var(--press)',
  color: 'var(--accent-ink)',
  font: `700 15px ${font.sans}`,
});

export const Kicker = styled('p')({ margin: '26px 0 0', color: 'var(--tint)', font: `500 15px ${font.sans}` });

export const Title = styled('h1')({ margin: '4px 0 0', font: `400 30px/1.15 ${font.display}`, whiteSpace: 'pre-line' });

export const Track = styled('ol')({ display: 'flex', margin: '22px 0 24px', padding: 0, listStyle: 'none' });

export const Step = styled('li')<{ state: 'done' | 'now' | 'next' }>(({ state }) => ({
  position: 'relative',
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  textAlign: 'center',
  '&:not(:last-child)::after': {
    content: '""',
    position: 'absolute',
    top: 18,
    insetInlineStart: 'calc(50% + 24px)',
    insetInlineEnd: 'calc(-50% + 24px)',
    height: 3,
    borderRadius: 2,
    background: state === 'done' ? 'var(--accent-ink)' : 'rgba(var(--ink-rgb), 0.28)',
    transition: `background ${motion.base} ${motion.standard}`,
  },
  '& > i': {
    display: 'grid',
    placeItems: 'center',
    width: 38,
    height: 38,
    borderRadius: '50%',
    fontStyle: 'normal',
    font: `700 15px ${font.sans}`,
    ...(state === 'done' && { border: '2px solid var(--accent-ink)', background: 'var(--accent-ink)', color: 'var(--accent)' }),
    ...(state === 'now' && { border: '3px solid var(--accent-ink)', background: 'var(--accent-press)', color: 'var(--accent-ink)', boxShadow: '0 0 0 6px rgba(var(--ink-rgb), 0.16)' }),
    ...(state === 'next' && { border: '2px solid rgba(var(--ink-rgb), 0.4)', color: 'var(--accent-tint)' }),
  },
  '& > b': { font: `${state === 'next' ? 500 : 700} 15px ${font.sans}`, color: state === 'next' ? 'var(--accent-tint)' : 'inherit' },
  '& > small': { color: 'var(--accent-tint)', fontSize: 13 },
}));

const pieceBase = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
  width: '100%',
  height: 56,
  border: 0,
  borderRadius: 14,
  font: `700 17px ${font.sans}`,
  textDecoration: 'none',
  cursor: 'pointer',
  transition: `transform ${motion.instant} ${motion.standard}, box-shadow ${motion.instant} ${motion.standard}`,
  '& small': { font: `500 14px ${font.sans}`, opacity: 0.8 },
  '&:active:not(:disabled)': { transform: 'translateY(4px)', boxShadow: 'none' },
  '&:focus-visible': { outline: '2px solid var(--accent-ink)', outlineOffset: 3 },
  '&:disabled': { cursor: 'default', opacity: 0.85 },
} as const;

const whitePiece = (tone: 'accent' | 'mint') => ({
  ...pieceBase,
  background: tone === 'mint' ? '#FFFFFF' : 'var(--accent-ink)',
  color: tone === 'mint' ? color.mint700 : 'var(--accent)',
  boxShadow: `0 4px 0 ${tone === 'mint' ? color.mintLip : 'var(--accent-deep)'}`,
});

export const PieceButton = styled('button')<{ tone: 'accent' | 'mint' }>(({ tone }) => whitePiece(tone));

export const PieceLink = styled(Link)<{ tone: 'accent' | 'mint' }>(({ tone }) => whitePiece(tone));

export const GhostLink = styled('a')({
  ...pieceBase,
  marginTop: 16,
  height: 52,
  fontSize: 16,
  background: color.surface,
  color: color.ink,
  border: `1.5px solid ${color.line}`,
  boxShadow: `0 3px 0 ${color.line}`,
  '&:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: 3 },
});

export const Facts = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '8px 12px',
  marginTop: 16,
  color: 'var(--tint)',
  fontSize: 14,
  '& .when': { display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' },
  '& .when svg': { flex: 'none' },
});

export const Pill = styled('span')({
  flex: 'none',
  padding: '4px 12px',
  borderRadius: 999,
  background: 'rgba(var(--ink-rgb), 0.16)',
  color: 'var(--accent-ink)',
  font: `500 13px ${font.sans}`,
  whiteSpace: 'nowrap',
});

export const Body = styled('p')({ margin: '8px 0 0', color: 'var(--tint)', fontSize: 15, lineHeight: 1.5 });

export const Wait = styled('span')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  marginTop: 18,
  padding: '12px 14px',
  borderRadius: 12,
  background: 'rgba(var(--ink-rgb), 0.12)',
  font: `500 15px ${font.sans}`,
});

export const StateCard = styled('div')<{ tone: 'alert' | 'calm' }>(({ tone }) => ({
  position: 'relative',
  overflow: 'hidden',
  margin: '20px 20px 0',
  padding: 20,
  border: `1px solid ${color.line}`,
  borderRadius: 22,
  background: color.surface,
  color: color.ink,
  ...(tone === 'alert' && {
    '&::before': { content: '""', position: 'absolute', insetBlock: 0, insetInlineStart: 0, width: 4, background: color.coral500 },
  }),
  '& .k': { color: tone === 'alert' ? color.coral600 : color.ink2, font: `500 14px ${font.sans}` },
  '& h2': { margin: '4px 0 0', font: `400 24px/1.2 ${font.display}` },
  '& p': { margin: '8px 0 0', color: color.ink2, fontSize: 15, lineHeight: 1.5 },
}));

export const Section = styled('section')({
  padding: '26px 20px 0',
  '& h2': { margin: 0, font: `700 19px/1.3 ${font.sans}` },
  '& .sub': { margin: '2px 0 0', color: color.ink2, fontSize: 15 },
});

export const List = styled('div')({
  marginTop: 12,
  overflow: 'hidden',
  border: `1px solid ${color.line}`,
  borderRadius: 18,
  background: color.surface,
});

export const TopicRow = styled('div')<{ weak: boolean; zero: boolean }>(({ weak, zero }) => ({
  display: 'grid',
  gridTemplateColumns: '1fr auto',
  alignItems: 'center',
  gap: '8px 12px',
  padding: '14px 16px',
  borderBottom: `1px solid ${color.soft}`,
  '&:last-child': { borderBottom: 0 },
  '& .name': { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, font: `500 16px ${font.sans}` },
  '& .score': { color: color.ink2, font: `500 14px ${font.sans}` },
  '& .bar': { gridColumn: '1 / -1', height: 8, overflow: 'hidden', borderRadius: 4, background: color.soft },
  '& .bar > i': {
    display: 'block',
    height: '100%',
    minWidth: zero ? 0 : 8,
    borderRadius: 4,
    background: weak ? color.coral500 : color.mint500,
    transition: `width ${motion.base} ${motion.standard}`,
  },
}));

export const NewChip = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  height: 22,
  padding: '0 8px',
  borderRadius: 8,
  background: 'var(--accent)',
  color: 'var(--accent-ink)',
  font: `600 12px ${font.sans}`,
});

export const Chip = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  height: 24,
  padding: '0 9px',
  borderRadius: 8,
  background: color.coral100,
  color: color.coral600,
  font: `500 13px ${font.sans}`,
});

export const ActivityRow = styled('button')<{ done: boolean }>(({ done }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  width: '100%',
  padding: '14px 16px',
  border: 0,
  borderBottom: `1px solid ${color.soft}`,
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'start',
  cursor: done ? 'default' : 'pointer',
  '&:last-child': { borderBottom: 0 },
  '&:disabled': { cursor: 'wait', opacity: 0.6 },
  '&:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: -2 },
  '& .badge': {
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    width: 40,
    height: 40,
    borderRadius: 12,
    background: done ? color.mint100 : 'var(--accent-soft)',
    color: done ? color.mint600 : 'var(--accent)',
  },
  '& .t': { flex: 1, minWidth: 0 },
  '& .t b': { display: 'flex', alignItems: 'center', gap: 8, font: `500 16px/1.3 ${font.sans}` },
  '& .t small': { color: color.ink3, fontSize: 14 },
  '& .chev': { display: 'flex', color: color.ink3 },
}));

export const ErrorLine = styled('p')({ margin: '12px 0 0', color: 'var(--accent-ink)', font: `500 14px ${font.sans}` });

export const Placeholder = styled('div')({
  height: 330,
  borderRadius: '0 0 26px 26px',
  background: color.soft,
});

export const MapCard = styled('section')({
  margin: '20px 20px 0',
  overflow: 'hidden',
  borderRadius: 24,
  background: color.ink,
  color: '#FFFFFF',
  boxShadow: '0 14px 30px rgba(29, 20, 36, 0.18)',
});

const MAP_SCALE = 0.8;

export const MapArea = styled('div')<{ look: 'clear' | 'dim' | 'blur' }>(({ look }) => ({
  position: 'relative',
  height: 260,
  overflow: 'hidden',
  '& .roadmap': {
    position: 'absolute',
    top: 0,
    left: 0,
    width: `${100 / MAP_SCALE}%`,
    height: `${100 / MAP_SCALE}%`,
    transform: `scale(${MAP_SCALE})`,
    transformOrigin: 'top left',
    pointerEvents: 'none',
    filter: { clear: 'none', dim: 'saturate(0.5) blur(1.5px)', blur: 'blur(5px) saturate(0.6) brightness(1.05)' }[look],
  },
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    background: { clear: 'transparent', dim: 'rgba(20, 12, 26, 0.62)', blur: 'rgba(20, 12, 26, 0.25)' }[look],
  },
}));

export const MapSeal = styled('div')<{ tone: 'done' | 'wait' }>(({ tone }) => ({
  position: 'absolute',
  inset: 0,
  zIndex: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 18,
  '& .seal': {
    display: 'grid',
    placeItems: 'center',
    width: 84,
    height: 84,
    borderRadius: '50%',
    background: tone === 'done' ? color.mint500 : '#FFFFFF',
    color: tone === 'done' ? '#FFFFFF' : 'var(--accent)',
    boxShadow: `0 6px 0 ${tone === 'done' ? color.mint700 : 'var(--accent-tint)'}, 0 14px 30px rgba(0, 0, 0, 0.28)`,
  },
  '& b': {
    padding: '6px 14px',
    borderRadius: 999,
    background: '#FFFFFF',
    color: color.ink,
    font: `700 16px ${font.sans}`,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
  },
}));

export const MapBody = styled('div')({
  padding: '18px 20px 20px',
  '& h2': { margin: 0, font: `800 23px/1.25 ${font.sans}` },
  '& p': { margin: '6px 0 0', color: 'rgba(255, 255, 255, 0.72)', fontSize: 15, lineHeight: 1.45 },
});

export const MapButton = styled('button')({
  ...pieceBase,
  marginTop: 16,
  background: '#FFFFFF',
  color: 'var(--accent)',
  boxShadow: '0 5px 0 #000000',
  '&:focus-visible': { outline: '2px solid #FFFFFF', outlineOffset: 3 },
});

export const MapNext = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  marginTop: 16,
  padding: '13px 14px',
  borderRadius: 14,
  background: 'rgba(255, 255, 255, 0.1)',
  font: `500 15px/1.4 ${font.sans}`,
  '& svg': { flex: 'none' },
});

export const MapError = styled('p')({ margin: '12px 0 0', color: color.coral100, font: `500 14px ${font.sans}` });

export const DoneGrid = styled('div')({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 12,
  marginTop: 12,
});

const doneCard = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  padding: 14,
  border: `1px solid ${color.line}`,
  borderRadius: 18,
  background: color.surface,
  color: color.ink,
  textDecoration: 'none',
  '& .badge': { display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: 13, background: color.mint100, color: color.mint600 },
  '& b': { marginTop: 10, font: `600 15px/1.35 ${font.sans}` },
  '& small': { marginTop: 4, color: color.ink3, font: `500 14px ${font.sans}` },
  '& small.pass': { color: color.mint600, fontWeight: 700 },
  '&.missed .badge': { background: color.soft, color: color.ink3 },
} as const;

export const DoneCard = styled('div')(doneCard);

export const DoneLink = styled(Link)({
  ...doneCard,
  '&:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: 2 },
});
