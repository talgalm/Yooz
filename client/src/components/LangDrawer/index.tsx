import { useState, useRef, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { styled, keyframes } from '@mui/material/styles';
import { useAuth } from '../../context/AuthContext';
import { LANGS, useLang } from '../../context/LanguageContext';
import { langScope, storeLang } from '../../utils/currentLang';
import { saveParticipantLanguage } from '../../utils/participantLanguage';
import { IconButton, DarkHeaderActionIconButton, PuzzleDarkHeaderActionIconButton } from '../styled';
import { GlobeIcon, CheckIcon } from './LangDrawer.icons';

interface LangDrawerProps {
  variant?: 'default' | 'darkHeader' | 'puzzleHeader' | 'fab';
  only?: string[];
  iconColor?: string;
  onChoose?: (code: string) => Promise<void>;
  renderTrigger?: (open: () => void) => ReactNode;
}

export function useLanguageChoices(only?: string[]) {
  const { lang } = useLang();
  return only
    ? LANGS.filter((l) => l.code === 'he' || l.code === lang || only.includes(l.code))
    : LANGS;
}

const PRIMARY = '#6C5CE7';
const PICKED = `var(--palette-accent-deep, ${PRIMARY})`;

const LangFab = styled('button')({
  position: 'fixed',
  bottom: 88,
  insetInlineEnd: 24,
  width: 52,
  height: 52,
  borderRadius: '50%',
  background: `var(--palette-accent, ${PRIMARY})`,
  color: 'var(--palette-accent-ink, #fff)',
  boxSizing: 'border-box',
  border: '2px solid var(--palette-accent-edge, transparent)',
  cursor: 'pointer',
  boxShadow: '0 4px 16px var(--palette-accent-glow, rgba(108, 92, 231, 0.4))',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 900,
  transition: 'transform 0.2s, box-shadow 0.2s',
  '&:hover': { transform: 'scale(1.08)', boxShadow: '0 6px 20px var(--palette-accent-glow, rgba(108, 92, 231, 0.5))' },
  '&:active': { transform: 'scale(0.95)' },
});

const fadeIn = keyframes`from { opacity: 0 } to { opacity: 1 }`;
const fadeOut = keyframes`from { opacity: 1 } to { opacity: 0 }`;
const riseUp = keyframes`from { transform: translateY(100%) } to { transform: translateY(0) }`;
const sinkDown = keyframes`from { transform: translateY(0) } to { transform: translateY(100%) }`;

const EXIT_MS = 220;

const Scrim = styled('div', { shouldForwardProp: (p) => p !== 'closing' })<{ closing?: boolean }>(({ closing }) => ({
  position: 'fixed',
  inset: 0,
  background: 'rgba(28,22,48,0.45)',
  zIndex: 1000,
  animation: closing ? `${fadeOut} ${EXIT_MS}ms ease-in forwards` : `${fadeIn} 0.18s ease-out`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: closing ? 0 : 1 },
}));

const Sheet = styled('div', { shouldForwardProp: (p) => p !== 'closing' })<{ closing?: boolean }>(({ closing }) => ({
  position: 'fixed',
  insetInline: 0,
  bottom: 0,
  zIndex: 1001,
  background: '#fff',
  borderRadius: '20px 20px 0 0',
  padding: '10px 0 calc(12px + env(safe-area-inset-bottom, 0px))',
  boxShadow: '0 -8px 32px rgba(40,30,70,0.22)',
  animation: closing
    ? `${sinkDown} ${EXIT_MS}ms cubic-bezier(0.4, 0, 1, 1) forwards`
    : `${riseUp} 0.22s cubic-bezier(0, 0, 0.2, 1)`,
  maxHeight: '70dvh',
  overflowY: 'auto',
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}));

const Grip = styled('span')({
  display: 'block',
  width: 40,
  height: 4,
  borderRadius: 999,
  background: '#e2ddf0',
  margin: '2px auto 10px',
});

const Option = styled('button')<{ current?: boolean }>(({ current }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  width: '100%',
  padding: '15px 22px',
  border: 'none',
  background: current ? 'var(--palette-note, #f4f1ff)' : 'transparent',
  color: current ? PICKED : '#2d2540',
  fontSize: 17,
  fontWeight: current ? 800 : 600,
  fontFamily: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  '&:hover': { background: current ? 'var(--palette-note, #efeaff)' : '#f7f6fb' },
}));

export default function LangDrawer({ variant = 'default', only, iconColor, onChoose, renderTrigger }: LangDrawerProps) {
  const { lang } = useLang();
  const { participant } = useAuth();
  const available = useLanguageChoices(only);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const exitTimer = useRef<number | null>(null);

  const close = () => {
    if (closing) return;
    setClosing(true);
    exitTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, EXIT_MS);
  };

  useEffect(() => () => {
    if (exitTimer.current) window.clearTimeout(exitTimer.current);
  }, []);

  if (available.length < 2) return null;

  const choose = async (code: string) => {
    if (code === lang) {
      close();
      return;
    }
    if (onChoose) {
      close();
      await onChoose(code);
      return;
    }
    storeLang(code);
    if (participant?.activityCode && langScope(window.location.pathname) === 'participant') await saveParticipantLanguage(participant.activityCode, code);
    window.location.reload();
  };

  const openSheet = () => setOpen(true);
  const globe = <GlobeIcon size={variant === 'fab' ? 26 : 21} />;
  const trigger = renderTrigger ? renderTrigger(openSheet) : variant === 'darkHeader' || variant === 'puzzleHeader' ? (
    variant === 'puzzleHeader' ? (
      <PuzzleDarkHeaderActionIconButton type="button" onClick={openSheet} aria-label="Language" title="Language" aria-haspopup="menu">
        {globe}
      </PuzzleDarkHeaderActionIconButton>
    ) : (
      <DarkHeaderActionIconButton type="button" onClick={openSheet} aria-label="Language" title="Language" aria-haspopup="menu" iconColor={iconColor}>
        {globe}
      </DarkHeaderActionIconButton>
    )
  ) : variant === 'fab' ? (
    <LangFab type="button" onClick={openSheet} aria-label="Language" aria-haspopup="menu">{globe}</LangFab>
  ) : (
    <IconButton type="button" onClick={openSheet} aria-label="Language" aria-haspopup="menu">{globe}</IconButton>
  );

  return (
    <>
      {trigger}

      {open && createPortal(
        <>
          <Scrim closing={closing} onClick={close} />
          <Sheet closing={closing} role="menu" aria-label="Language">
            <Grip aria-hidden />
            {available.map((l) => (
              <Option
                key={l.code}
                type="button"
                role="menuitemradio"
                aria-checked={l.code === lang}
                current={l.code === lang}
                onClick={() => void choose(l.code)}
              >
                <span lang={l.code}>{l.label}</span>
                {l.code === lang && <CheckIcon />}
              </Option>
            ))}
          </Sheet>
        </>,
        document.body,
      )}
    </>
  );
}
