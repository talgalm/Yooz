import { useEffect, useId, useRef, useState } from 'react';
import { keyframes, styled } from '@mui/material/styles';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { CELLS_AMBER, CELLS_INK } from './cellLook';
import { OpenMenuIcon } from './QuestionMenu.icons';
import { texts } from './QuestionMenu.i18n';

type Look = 'classic' | 'room';

interface Colours {
  surface: string;
  ink: string;
  quiet: string;
  line: string;
  edge: string;
  accent: string;
  accentInk: string;
  pressed: string;
  more: string;
}

const COLOURS: Record<Look, Colours> = {
  room: {
    surface: '#1c1f25',
    ink: CELLS_INK,
    quiet: 'rgba(255, 255, 255, 0.7)',
    line: 'rgba(255, 255, 255, 0.12)',
    edge: CELLS_AMBER,
    accent: CELLS_AMBER,
    accentInk: '#1b1306',
    pressed: '#2b2a29',
    more: 'rgba(231, 163, 62, 0.38)',
  },
  classic: {
    surface: '#ffffff',
    ink: '#1a1a2e',
    quiet: '#5d6679',
    line: '#e6e9f1',
    edge: '#cfd5e2',
    accent: '#6c5ce7',
    accentInk: '#ffffff',
    pressed: '#f0eefa',
    more: 'rgba(76, 60, 199, 0.22)',
  },
};

const LEAVE_MS = 540;
const MENU_FADE_MS = 180;
const SEVEN_ROWS_AND_A_HALF = 394;
const MORE_BELOW = 26;
const SMOOTH = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CLOSE_THE_GAP = '200ms cubic-bezier(0.4, 0, 0.2, 1) 320ms';
const CALM = '@media (prefers-reduced-motion: reduce)';
const ROOM_WIDE = '@container (min-width: 900px)';

const Holder = styled('div')<{ $look: Look; $open: boolean }>(({ $look, $open }) => ({
  position: 'relative',
  flexShrink: 0,
  width: '100%',
  zIndex: $open ? 41 : 0,
  transition: $open ? 'none' : `z-index 0s linear ${MENU_FADE_MS}ms`,
  ...($look === 'room' && { maxWidth: 560, [ROOM_WIDE]: { gridArea: 'ask', maxWidth: 'none' } }),
}));

const Backdrop = styled('div')<{ $open: boolean }>(({ $open }) => ({
  position: 'fixed',
  inset: 0,
  background: 'rgba(4, 5, 8, 0.5)',
  opacity: $open ? 1 : 0,
  pointerEvents: $open ? 'auto' : 'none',
  transition: `opacity ${MENU_FADE_MS}ms ease-out`,
}));

const Trigger = styled('button')<{ $look: Look; $open: boolean }>(({ $look, $open }) => ({
  appearance: 'none',
  position: 'relative',
  boxSizing: 'border-box',
  width: '100%',
  height: 54,
  margin: 0,
  paddingInline: '18px 6px',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  border: `1.5px solid ${COLOURS[$look].edge}`,
  borderRadius: $look === 'room' ? 14 : 27,
  background: COLOURS[$look].surface,
  color: COLOURS[$look].ink,
  font: 'inherit',
  fontSize: 18,
  fontWeight: 700,
  textAlign: 'start',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '& > span:first-of-type': { flex: 1, minWidth: 0 },
  '&:active': { background: COLOURS[$look].pressed },
  '&:focus-visible': { outline: `2px solid ${COLOURS[$look].accent}`, outlineOffset: 2 },
  '&:disabled': { cursor: 'default', borderColor: COLOURS[$look].line, color: COLOURS[$look].quiet, fontWeight: 500, justifyContent: 'center', background: COLOURS[$look].surface },
  '& > i': {
    flexShrink: 0,
    width: 42,
    height: 42,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: $look === 'room' ? 10 : '50%',
    background: COLOURS[$look].accent,
    color: COLOURS[$look].accentInk,
  },
  '& > i > svg': {
    transform: $open ? 'rotate(180deg)' : 'none',
    transition: `transform 240ms ${SMOOTH}`,
  },
}));

const countIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`;

const Left = styled('small')<{ $look: Look }>(({ $look }) => ({
  flexShrink: 0,
  color: COLOURS[$look].quiet,
  fontSize: 15,
  fontWeight: 500,
  animation: `${countIn} 240ms ${SMOOTH}`,
  [CALM]: { animation: 'none' },
}));

const Menu = styled('div')<{ $look: Look; $open: boolean }>(({ $look, $open }) => ({
  position: 'absolute',
  insetInline: 0,
  bottom: 'calc(100% + 8px)',
  boxSizing: 'border-box',
  maxHeight: $look === 'room' ? `min(56cqh, ${SEVEN_ROWS_AND_A_HALF}px)` : `min(48vh, ${SEVEN_ROWS_AND_A_HALF}px)`,
  overflowX: 'hidden',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: 6,
  border: `1.5px solid ${COLOURS[$look].edge}`,
  borderRadius: 18,
  background: [
    `linear-gradient(transparent, ${COLOURS[$look].surface} 60%) bottom / 100% ${MORE_BELOW * 2}px no-repeat local`,
    `linear-gradient(transparent, ${COLOURS[$look].more}) bottom / 100% ${MORE_BELOW}px no-repeat scroll`,
    COLOURS[$look].surface,
  ].join(', '),
  boxShadow: '0 18px 44px rgba(0, 0, 0, 0.45)',
  transformOrigin: 'bottom',
  opacity: $open ? 1 : 0,
  visibility: $open ? 'visible' : 'hidden',
  transform: $open ? 'none' : 'translateY(10px) scale(0.98)',
  transition: `opacity ${MENU_FADE_MS}ms ease-out, transform ${MENU_FADE_MS}ms ${SMOOTH}, visibility 0s linear ${$open ? 0 : MENU_FADE_MS}ms`,
  [ROOM_WIDE]: { maxHeight: $look === 'room' ? `min(44cqh, ${SEVEN_ROWS_AND_A_HALF}px)` : undefined },
  [CALM]: { transform: 'none' },
}));

const Row = styled('div')<{ $look: Look; $leaving: boolean }>(({ $look, $leaving }) => ({
  display: 'grid',
  gridTemplateRows: $leaving ? '0fr' : '1fr',
  transition: $leaving ? `grid-template-rows ${CLOSE_THE_GAP}` : 'none',
  '& + &': { borderTop: `1px solid ${COLOURS[$look].line}` },
}));

const Question = styled('button')<{ $look: Look; $leaving: boolean; $away: string }>(({ $look, $leaving, $away }) => ({
  appearance: 'none',
  minHeight: $leaving ? 0 : 50,
  margin: 0,
  padding: $leaving ? '0 14px' : '12px 14px',
  overflow: 'hidden',
  border: 0,
  borderRadius: 12,
  background: $leaving ? COLOURS[$look].accent : 'transparent',
  color: $leaving ? COLOURS[$look].accentInk : COLOURS[$look].ink,
  font: 'inherit',
  fontSize: 18,
  fontWeight: 600,
  lineHeight: 1.35,
  textAlign: 'start',
  overflowWrap: 'anywhere',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  opacity: $leaving ? 0 : 1,
  transform: $leaving ? `translateX(${$away})` : 'none',
  transition: $leaving
    ? `background 90ms ease-out, color 90ms ease-out, transform 240ms cubic-bezier(0.5, 0, 0.75, 0) 120ms, opacity 140ms ease-in 220ms, min-height ${CLOSE_THE_GAP}, padding ${CLOSE_THE_GAP}`
    : 'background 120ms ease-out',
  '@media (hover: hover)': { '&:hover': { background: $leaving ? COLOURS[$look].accent : COLOURS[$look].pressed } },
  '&:active': { background: $leaving ? COLOURS[$look].accent : COLOURS[$look].pressed },
  '&:focus-visible': { outline: `2px solid ${COLOURS[$look].accent}`, outlineOffset: -2 },
  [CALM]: { transform: 'none' },
}));

interface QuestionMenuProps {
  look: Look;
  questions: string[];
  asked: string[];
  onAsk: (question: string) => void;
}

export default function QuestionMenu({ look, questions, asked, onAsk }: QuestionMenuProps) {
  const t = useTranslations(texts);
  const { dir } = useLang();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const waiting = questions.filter((question) => !asked.includes(question));
  const listed = questions.filter((question) => question === leaving || waiting.includes(question));

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (leaving === null) return undefined;
    const timer = window.setTimeout(() => {
      setLeaving(null);
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const pick = (question: string) => {
    if (leaving !== null) return;
    setLeaving(question);
    onAsk(question);
  };

  return (
    <Holder $look={look} $open={open} onKeyDown={(e) => { if (e.key === 'Escape' && open) close(); }}>
      <Backdrop $open={open} onClick={close} />
      <Menu id={menuId} $look={look} $open={open} role="group" aria-label={t.questions}>
        {listed.map((question) => (
          <Row key={question} $look={look} $leaving={question === leaving}>
            <Question
              type="button"
              $look={look}
              $leaving={question === leaving}
              $away={dir === 'rtl' ? '-100%' : '100%'}
              onClick={() => pick(question)}
            >
              {question}
            </Question>
          </Row>
        ))}
      </Menu>
      <Trigger
        ref={triggerRef}
        type="button"
        $look={look}
        $open={open}
        disabled={waiting.length === 0 && leaving === null}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {waiting.length === 0 ? <b>{t.allAsked}</b> : (
          <>
            <span>{t.choose}</span>
            <Left key={waiting.length} $look={look}>{t.left(waiting.length)}</Left>
            <i><OpenMenuIcon /></i>
          </>
        )}
      </Trigger>
    </Holder>
  );
}
