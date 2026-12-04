import { styled } from '@mui/material/styles';
import { color, font, motion } from '../../utils/designTokens';
import { DEFAULT_ACCENT } from '../../utils/themeFromActivity';

const grape = DEFAULT_ACCENT.accent;
const grapePress = DEFAULT_ACCENT.accentPress;
const grapeSoft = DEFAULT_ACCENT.accentSoft;

export const Page = styled('main')({
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  minHeight: '100dvh',
  maxWidth: 480,
  margin: '0 auto',
  padding: '18px 20px 40px',
  background: 'linear-gradient(180deg, #EFE2F9 0%, #F6F1FA 140px)',
  color: color.ink,
  fontFamily: font.sans,
  WebkitFontSmoothing: 'antialiased',
  '& ::selection': { background: grapeSoft, color: color.ink },
});

export const Logo = styled('img')({ height: 34, alignSelf: 'flex-start', mixBlendMode: 'multiply' });

export const Heading = styled('h1')({ margin: '22px 0 0', font: `400 30px/1.2 ${font.display}` });

export const Lead = styled('p')({ margin: '8px 0 0', color: color.ink2, fontSize: 16, lineHeight: 1.6 });

export const Message = styled('p')({
  margin: '22px 0 0',
  padding: '18px 20px',
  border: `1px solid ${color.line}`,
  borderRadius: 18,
  background: color.surface,
  color: color.ink2,
  fontSize: 16,
  lineHeight: 1.6,
});

export const FormCard = styled('form')({
  display: 'grid',
  gap: 10,
  padding: 20,
  border: `1px solid ${color.line}`,
  borderRadius: 22,
  background: color.surface,
});

export const CardTitle = styled('h2')({ margin: 0, font: `700 18px/1.35 ${font.sans}` });

export const Meta = styled('p')({ margin: 0, color: color.ink2, fontSize: 15, lineHeight: 1.55 });

export const FieldLabel = styled('label')({ marginTop: 6, font: `700 16px ${font.sans}` });

export const EmailInput = styled('input')({
  height: 56,
  padding: '0 16px',
  border: 0,
  borderRadius: 14,
  background: color.surface,
  boxShadow: `inset 0 0 0 1.5px ${color.line}`,
  color: color.ink,
  caretColor: grape,
  font: `400 18px ${font.sans}`,
  outline: 'none',
  transition: `box-shadow ${motion.quick} ${motion.standard}`,
  '&:focus': { boxShadow: `inset 0 0 0 2px ${grape}, 0 0 0 4px ${grapeSoft}` },
});

export const Primary = styled('button')({
  height: 56,
  marginTop: 8,
  border: 0,
  borderRadius: 14,
  background: grape,
  color: '#FFFFFF',
  font: `700 17px ${font.sans}`,
  boxShadow: `0 4px 0 ${grapePress}`,
  cursor: 'pointer',
  transition: `transform ${motion.instant} ${motion.standard}, box-shadow ${motion.instant} ${motion.standard}`,
  '&:active:not(:disabled)': { transform: 'translateY(4px)', boxShadow: 'none' },
  '&:focus-visible': { outline: `2px solid ${grape}`, outlineOffset: 3 },
  '&:disabled': { cursor: 'default', opacity: 0.85 },
});

export const ErrorLine = styled('p')({ margin: 0, color: color.coral600, fontSize: 14 });

export const SentNote = styled('p')({
  margin: '8px 0 0',
  padding: '12px 14px',
  borderRadius: 12,
  background: color.mint100,
  color: color.mint600,
  fontSize: 15,
  lineHeight: 1.5,
});
