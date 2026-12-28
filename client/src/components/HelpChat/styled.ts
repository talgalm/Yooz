import { styled, keyframes } from '@mui/material/styles';
import {
  HeaderActionIconButton,
  DarkHeaderActionIconButton,
  PuzzleDarkHeaderActionIconButton,
  PRIMARY,
  PRIMARY_LIGHT,
  TEXT,
  TEXT_LIGHT,
  BORDER,
  BG_INPUT,
} from '../styled';

const PAPER = 'var(--palette-paper, #fff)';
const PAPER_INK = `var(--palette-paper-ink, ${TEXT})`;
const PAPER_INK_LIGHT = `var(--palette-paper-ink, ${TEXT_LIGHT})`;
const HEADER = `var(--palette-frame, ${PRIMARY})`;
const HEADER_INK = 'var(--palette-frame-title, #fff)';
const ACCENT = `var(--palette-accent, ${PRIMARY})`;
const ACCENT_INK = 'var(--palette-accent-ink, #fff)';
const ACCENT_TEXT = `var(--palette-accent-deep, ${PRIMARY})`;
const SOFT_EDGE = `var(--palette-accent-edge, ${PRIMARY_LIGHT})`;
const LINE = `var(--palette-accent-edge, ${BORDER})`;
const NOTE = `var(--palette-note, ${PRIMARY_LIGHT})`;

const PLAIN = '#8d8d97';

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

const slideUp = keyframes`
  from { opacity: 0; transform: translateY(20px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
`;

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

export const HelpFab = styled('button', noForward)<{ $plain?: boolean }>(({ $plain }) => ({
  position: 'fixed',
  bottom: 24,
  insetInlineEnd: 24,
  width: 52,
  height: 52,
  borderRadius: '50%',
  boxSizing: 'border-box',
  background: $plain ? PLAIN : ACCENT,
  color: ACCENT_INK,
  border: '2px solid var(--palette-accent-edge, transparent)',
  cursor: 'pointer',
  boxShadow: $plain ? 'none' : '0 4px 16px var(--palette-accent-glow, rgba(108, 92, 231, 0.4))',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 24,
  fontWeight: 700,
  zIndex: 900,
  transition: 'transform 0.2s, box-shadow 0.2s',
  fontFamily: 'inherit',
  '&:hover': {
    transform: 'scale(1.08)',
    boxShadow: $plain ? 'none' : '0 6px 20px var(--palette-accent-glow, rgba(108, 92, 231, 0.5))',
  },
  '&:active': {
    transform: 'scale(0.95)',
  },
}));

export const ChatBackdrop = styled('div')({
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.3)',
  zIndex: 950,
  animation: `${fadeIn} 0.2s ease`,
});

export const ChatPanel = styled('div', {
  shouldForwardProp: (prop) => prop !== '$anchor',
})<{ $anchor?: 'fab' | 'header' }>(({ $anchor = 'fab' }) => ({
  position: 'fixed',
  width: 340,
  background: PAPER,
  borderRadius: 20,
  boxShadow: '0 12px 48px rgba(0,0,0,0.15)',
  zIndex: 960,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  animation: `${slideUp} 0.25s ease`,
  ...($anchor === 'fab'
    ? {
        bottom: 88,
        insetInlineEnd: 24,
        maxHeight: 'calc(100dvh - 120px)',
      }
    : {
        bottom: 24,
        insetInlineEnd: 12,
        maxHeight: 'calc(100dvh - 40px)',
      }),
  '@media (max-width: 480px)': {
    insetInlineEnd: 12,
    insetInlineStart: 12,
    width: 'auto',
    ...($anchor === 'fab' ? { bottom: 80 } : { bottom: 16 }),
  },
}));

export const ChatHeader = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '16px 20px',
  background: HEADER,
  color: HEADER_INK,
});

export const ChatHeaderTitle = styled('span')({
  fontWeight: 700,
  fontSize: 16,
});

export const ChatCloseButton = styled('button')({
  background: 'rgba(255,255,255,0.2)',
  border: 'none',
  color: HEADER_INK,
  width: 28,
  height: 28,
  borderRadius: '50%',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 16,
  fontFamily: 'inherit',
  transition: 'background 0.2s',
  '&:hover': {
    background: 'rgba(255,255,255,0.3)',
  },
});

export const ChatBody = styled('div')({
  flex: 1,
  overflowY: 'auto',
  padding: '16px 16px 8px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const BotMessage = styled('div')({
  background: NOTE,
  borderRadius: '16px 16px 16px 4px',
  padding: '12px 16px',
  fontSize: 14,
  color: PAPER_INK,
  lineHeight: 1.5,
  maxWidth: '90%',
  alignSelf: 'flex-start',
  whiteSpace: 'pre-line',
  animation: `${fadeIn} 0.3s ease`,
  '[dir="rtl"] &': {
    borderRadius: '16px 16px 4px 16px',
  },
});

export const UserMessage = styled('div')({
  background: ACCENT,
  borderRadius: '16px 16px 4px 16px',
  padding: '12px 16px',
  fontSize: 14,
  color: ACCENT_INK,
  lineHeight: 1.5,
  maxWidth: '90%',
  alignSelf: 'flex-end',
  animation: `${fadeIn} 0.3s ease`,
  '[dir="rtl"] &': {
    borderRadius: '16px 16px 16px 4px',
  },
});

export const OptionsGrid = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '4px 0',
});

export const OptionButton = styled('button')({
  width: '100%',
  padding: '12px 16px',
  fontSize: 14,
  fontWeight: 500,
  color: ACCENT_TEXT,
  background: PAPER,
  border: `1.5px solid ${SOFT_EDGE}`,
  borderRadius: 12,
  cursor: 'pointer',
  fontFamily: 'inherit',
  textAlign: 'start',
  transition: 'all 0.2s',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  '&:hover': {
    background: NOTE,
    borderColor: ACCENT,
  },
  '&:active': {
    transform: 'scale(0.98)',
  },
});

export const OptionIcon = styled('span')({
  fontSize: 18,
  flexShrink: 0,
});

export const PhoneBar = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: '12px 16px',
  borderTop: `1px solid ${BORDER}`,
  background: '#fafafa',
  fontSize: 13,
  color: TEXT_LIGHT,
});

export const PhoneLink = styled('a')({
  color: PRIMARY,
  fontWeight: 600,
  textDecoration: 'none',
  fontSize: 14,
  '&:hover': {
    textDecoration: 'underline',
  },
});

export const InputArea = styled('div')({
  display: 'flex',
  gap: 8,
  padding: '12px 16px',
  borderTop: `1px solid ${LINE}`,
  alignItems: 'center',
});

export const ChatInput = styled('input')({
  flex: 1,
  padding: '10px 14px',
  fontSize: 14,
  border: `1.5px solid ${LINE}`,
  borderRadius: 20,
  outline: 'none',
  color: 'var(--palette-paper-ink, fieldtext)',
  background: `var(--palette-note, ${BG_INPUT})`,
  fontFamily: 'inherit',
  textAlign: 'start',
  transition: 'border-color 0.2s',
  '&:focus': {
    borderColor: ACCENT,
    background: PAPER,
  },
  '&::placeholder': {
    color: 'var(--palette-accent-deep, #bbb)',
  },
});

export const SendButton = styled('button')({
  width: 36,
  height: 36,
  borderRadius: '50%',
  background: ACCENT,
  color: ACCENT_INK,
  border: 'none',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 16,
  flexShrink: 0,
  fontFamily: 'inherit',
  transition: 'background 0.2s, transform 0.1s',
  '&:hover': {
    background: 'var(--palette-accent, #5a4bd1)',
  },
  '&:active': {
    transform: 'scale(0.92)',
  },
  '&:disabled': {
    background: '#ccc',
    cursor: 'not-allowed',
  },
});

const dotBounce = keyframes`
  0%, 80%, 100% { transform: translateY(0); }
  40% { transform: translateY(-4px); }
`;

export const TypingDots = styled('div')({
  display: 'flex',
  gap: 4,
  padding: '8px 12px',
  alignSelf: 'flex-start',
  '& span': {
    width: 6,
    height: 6,
    borderRadius: '50%',
    background: 'var(--palette-accent-edge, #bbb)',
    display: 'block',
    animation: `${dotBounce} 1s infinite`,
    '&:nth-of-type(2)': {
      animationDelay: '0.15s',
    },
    '&:nth-of-type(3)': {
      animationDelay: '0.3s',
    },
  },
});

export const BackButton = styled('button')({
  background: 'none',
  border: 'none',
  color: ACCENT_TEXT,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
  padding: '4px 0',
  alignSelf: 'flex-start',
  transition: 'opacity 0.2s',
  '&:hover': {
    opacity: 0.7,
  },
});

export const HelpHeaderIconButton = DarkHeaderActionIconButton;

export const HelpHeaderIconButtonPuzzle = PuzzleDarkHeaderActionIconButton;

export const HelpHeaderIconButtonLight = styled(HeaderActionIconButton)({
  margin: 0,
  color: PRIMARY,
  border: `1px solid ${PRIMARY_LIGHT}`,
  background: 'rgba(108, 92, 231, 0.06)',
  fontSize: 18,
  fontWeight: 700,
  transition: 'background 0.15s ease',
  appearance: 'none',
  WebkitTapHighlightColor: 'transparent',
  '&:hover': {
    background: 'rgba(108, 92, 231, 0.1)',
  },
  '&:active': {
    background: 'rgba(108, 92, 231, 0.12)',
  },
});

const wiggle = keyframes`
  0%, 100% { transform: rotate(0); }
  15% { transform: rotate(-14deg) scale(1.1); }
  30% { transform: rotate(12deg) scale(1.1); }
  45% { transform: rotate(-10deg) scale(1.08); }
  60% { transform: rotate(8deg) scale(1.05); }
  75% { transform: rotate(-4deg); }
`;

export const NudgeWrap = styled('span')<{ active?: boolean }>(({ active }) => ({
  position: 'relative',
  display: 'inline-flex',
  '& > button': active
    ? { animation: `${wiggle} 0.9s ease-in-out infinite`, transformOrigin: '50% 50%' }
    : undefined,
  '@media (prefers-reduced-motion: reduce)': { '& > button': { animation: 'none' } },
}));

export const NudgeBubble = styled('span')({
  position: 'absolute',
  top: 'calc(100% + 10px)',
  insetInlineEnd: 0,
  zIndex: 30,
  background: '#fff',
  color: '#333',
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1.3,
  padding: '8px 12px',
  borderRadius: 12,
  boxShadow: '0 6px 20px rgba(0,0,0,0.3)',
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
  animation: `${fadeIn} 0.25s ease-out both`,
  '&::before': {
    content: '""',
    position: 'absolute',
    top: -6,
    insetInlineEnd: 14,
    width: 12,
    height: 12,
    background: '#fff',
    transform: 'rotate(45deg)',
    borderRadius: 2,
  },
});

export const HelpTabs = styled('div')({
  display: 'flex',
  gap: 8,
  padding: '12px 16px 0',
  background: PAPER,
});

export const HelpTab = styled('button', { shouldForwardProp: (prop) => prop !== '$active' })<{ $active: boolean }>(({ $active }) => ({
  flex: 1,
  padding: '9px 12px',
  borderRadius: 999,
  border: `1.5px solid ${$active ? ACCENT : SOFT_EDGE}`,
  background: $active ? ACCENT : PAPER,
  color: $active ? ACCENT_INK : ACCENT_TEXT,
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
  transition: 'background 0.15s, color 0.15s',
}));

export const ContactList = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const ContactsHeading = styled('div')({
  fontSize: 13,
  fontWeight: 700,
  color: PAPER_INK_LIGHT,
  marginTop: 6,
});

export const ContactCard = styled('a')({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '12px 14px',
  borderRadius: 12,
  border: `1.5px solid ${SOFT_EDGE}`,
  background: PAPER,
  color: PAPER_INK,
  textDecoration: 'none',
  transition: 'background 0.15s',
  '&:active': { background: NOTE },
});

export const ContactText = styled('span')({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 2,
});

export const ContactName = styled('span')({
  fontSize: 15,
  fontWeight: 700,
  color: PAPER_INK,
});

export const ContactPhone = styled('span')({
  fontSize: 14,
  color: PAPER_INK_LIGHT,
  unicodeBidi: 'isolate',
  direction: 'ltr',
});

export const CallBadge = styled('span')({
  flexShrink: 0,
  padding: '8px 14px',
  borderRadius: 999,
  background: '#27ae60',
  color: '#fff',
  fontSize: 14,
  fontWeight: 700,
});
