import { keyframes, styled } from '@mui/material/styles';

const ART = '/images/evidence-board';
const PAPER = '#f8f1de';
const HEADER_PAPER = '#f3e7cc';
const INK = '#2b2119';
const SOURCE_INK = '#6b4a22';
const SUSPECT_RED = '#a81f16';
const TAG_RED = '#c0271c';
const CLEAR_GREEN = '#1f6148';
const GOLD = '#e2b45c';
const GOLD_TEXT = '#ffd987';
const NIGHT = '#2a1d13';
const CARD_SHADOW = '0 3px 7px rgba(30, 16, 6, 0.45)';
const EDGE = 22;
const SUSPECT_PICTURE = 'clamp(84px, calc((100svh - 398px) / 2), 150px)';
const SUSPECT_CAPTION_PX = 126;

const rise = keyframes`
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
`;

const fade = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const plainButton = {
  appearance: 'none',
  border: 0,
  margin: 0,
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation',
  '&:focus-visible': { outline: `3px solid ${GOLD_TEXT}`, outlineOffset: 2 },
} as const;

export const Backdrop = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 990,
  display: 'flex',
  justifyContent: 'center',
  background: '#1a110a',
  color: INK,
  textAlign: 'start',
  animation: `${fade} 160ms ease-out`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const Board = styled('div')({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  maxWidth: 480,
  height: '100%',
  overflow: 'hidden',
  background: `#8d6239 url('${ART}/cork-board.webp') center / 100% 100% no-repeat`,
});

export const BoardHeader = styled('header')({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexShrink: 0,
  padding: `max(19px, env(safe-area-inset-top)) ${EDGE - 2}px 0`,
});

export const RoundButton = styled('button')<{ art: 'back' | 'close' }>(({ art }) => ({
  ...plainButton,
  flexShrink: 0,
  width: 46,
  height: 46,
  padding: 0,
  borderRadius: '50%',
  background: `url('${ART}/${art}.svg') center / contain no-repeat`,
  ...(art === 'back' && { '[dir="ltr"] &': { transform: 'scaleX(-1)' } }),
}));

export const HeaderCard = styled('div')({
  flex: 1,
  minWidth: 0,
  minHeight: 57,
  padding: '7px 14px 8px',
  background: HEADER_PAPER,
  boxShadow: CARD_SHADOW,
});

export const HeaderTitle = styled('h2')({
  margin: 0,
  fontSize: 21,
  fontWeight: 900,
  lineHeight: 1.2,
  overflowWrap: 'anywhere',
});

export const HeaderNote = styled('p')({
  margin: '2px 0 0',
  fontSize: 15,
  fontWeight: 500,
  lineHeight: 1.2,
});

export const Scroller = styled('div')({
  position: 'relative',
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  WebkitOverflowScrolling: 'touch',
  marginTop: 8,
  padding: `16px ${EDGE}px max(28px, env(safe-area-inset-bottom))`,
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
});

export const Pin = styled('i')<{ size?: number }>(({ size = 14 }) => ({
  position: 'absolute',
  top: -size / 2,
  left: '50%',
  zIndex: 2,
  width: size,
  height: size,
  marginLeft: -size / 2,
  background: `url('${ART}/pin.svg') center / contain no-repeat`,
  filter: 'drop-shadow(1px 3px 2px rgba(30, 16, 6, 0.55))',
  pointerEvents: 'none',
}));

export const PageList = styled(Scroller)({
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
});

export const PageCard = styled('button')<{ tilt: number }>(({ tilt }) => ({
  ...plainButton,
  position: 'relative',
  flex: '0 0 auto',
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  width: '100%',
  padding: 14,
  textAlign: 'start',
  background: PAPER,
  boxShadow: CARD_SHADOW,
  transform: `rotate(${tilt}deg)`,
}));

export const PagePicture = styled('span')({
  flexShrink: 0,
  width: 'clamp(84px, min(37vw, calc((100svh - 252px) / 3)), 145px)',
  aspectRatio: '1',
  display: 'grid',
  overflow: 'hidden',
  '&[data-faces="true"]': { gridTemplateColumns: '1fr 1fr', gridAutoRows: '1fr', gap: 4 },
});

export const Cropped = styled('img')({
  display: 'block',
  width: '100%',
  height: '100%',
  minHeight: 0,
  objectFit: 'cover',
  objectPosition: 'center',
});

export const Unknown = styled('span')<{ size: number }>(({ size }) => ({
  display: 'grid',
  placeItems: 'center',
  width: '100%',
  height: '100%',
  minHeight: 0,
  color: '#fbe9c4',
  background: '#7a5632',
  fontSize: size,
  fontWeight: 900,
  lineHeight: 1,
}));

export const PageText = styled('span')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 9,
  minWidth: 0,
});

export const PageTitle = styled('b')({
  fontSize: 24,
  fontWeight: 900,
  lineHeight: 1.2,
  overflowWrap: 'anywhere',
});

export const PageCount = styled('span')({
  fontSize: 16,
  fontWeight: 500,
  lineHeight: 1.2,
});

export const Tag = styled('span')({
  padding: '4px 10px',
  background: TAG_RED,
  color: '#fff6e6',
  fontSize: 14,
  fontWeight: 800,
  lineHeight: 1.1,
});

export const CornerTag = styled(Tag)({
  position: 'absolute',
  top: 0,
  insetInlineEnd: 0,
  zIndex: 1,
});

export const SuspectGrid = styled(Scroller)({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gridAutoRows: `minmax(calc(${SUSPECT_PICTURE} + ${SUSPECT_CAPTION_PX}px), auto)`,
  alignContent: 'start',
  gap: '18px 14px',
});

export const SuspectCard = styled('button')({
  ...plainButton,
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  minWidth: 0,
  padding: 8,
  textAlign: 'center',
  background: PAPER,
  boxShadow: CARD_SHADOW,
});

export const SuspectPicture = styled('span')({
  position: 'relative',
  flexShrink: 0,
  width: '100%',
  height: SUSPECT_PICTURE,
  overflow: 'hidden',
  '&[data-cleared="true"] img': { filter: 'grayscale(1)', opacity: 0.5 },
});

export const Stamp = styled('span')({
  position: 'absolute',
  top: '50%',
  left: '50%',
  padding: '5px clamp(8px, 4vw, 22px) 6px',
  border: `3px solid ${CLEAR_GREEN}`,
  background: PAPER,
  color: CLEAR_GREEN,
  fontSize: 'clamp(16px, 5.4vw, 21px)',
  fontWeight: 900,
  lineHeight: 1.1,
  whiteSpace: 'nowrap',
  transform: 'translate(-50%, -40%) rotate(-8deg)',
});

export const SuspectName = styled('b')({
  marginTop: 9,
  fontSize: 20,
  fontWeight: 900,
  lineHeight: 1.15,
  overflowWrap: 'anywhere',
});

export const SuspectRole = styled('span')({
  flex: '1 0 auto',
  width: '100%',
  marginTop: 5,
  minHeight: 32,
  fontSize: 14,
  lineHeight: 1.15,
  overflowWrap: 'anywhere',
});

export const SuspectAction = styled('span')({
  width: '100%',
  marginTop: 6,
  padding: '8px 6px 9px',
  borderRadius: 7,
  background: CLEAR_GREEN,
  color: '#fbf3df',
  fontSize: 16,
  fontWeight: 700,
  lineHeight: 1.1,
});

export const HiddenSuspect = styled('div')({
  display: 'grid',
  placeItems: 'center',
  border: '2px dashed rgba(43, 26, 12, 0.55)',
  background: 'rgba(58, 34, 14, 0.5)',
  color: '#fbe9c4',
  fontSize: 58,
  fontWeight: 900,
});

export const EvidenceCard = styled('button')({
  ...plainButton,
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  width: '100%',
  minHeight: 116,
  padding: 10,
  textAlign: 'start',
  background: PAPER,
  boxShadow: CARD_SHADOW,
  '& + &': { marginTop: 18 },
  '&:not(:last-of-type)::after': {
    content: '""',
    position: 'absolute',
    top: '100%',
    left: '50%',
    zIndex: 1,
    width: 3,
    height: 18,
    marginLeft: -1.5,
    background: SUSPECT_RED,
  },
});

export const EvidencePicture = styled('span')({
  flexShrink: 0,
  width: 112,
  height: 96,
  overflow: 'hidden',
});

export const EvidenceText = styled('span')({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  '&[data-new="true"]': { padding: '14px 0' },
});

export const EvidenceTitle = styled('b')({
  fontSize: 18,
  fontWeight: 800,
  lineHeight: 1.25,
  overflowWrap: 'anywhere',
});

export const EvidenceSource = styled('span')({
  color: SOURCE_INK,
  fontSize: 14,
  fontWeight: 500,
  lineHeight: 1.25,
  overflowWrap: 'anywhere',
});

export const EmptyPage = styled('p')({
  margin: 0,
  padding: '18px 16px',
  background: PAPER,
  boxShadow: CARD_SHADOW,
  fontSize: 17,
  fontWeight: 500,
  lineHeight: 1.45,
  textAlign: 'center',
});

export const OpinionBar = styled('div')({
  flexShrink: 0,
  padding: `12px ${EDGE}px max(16px, env(safe-area-inset-bottom))`,
  borderTop: `2px solid ${GOLD}`,
  background: NIGHT,
});

export const OpinionLabel = styled('p')({
  margin: '0 0 9px',
  color: GOLD_TEXT,
  fontSize: 16,
  fontWeight: 600,
  lineHeight: 1.2,
});

export const OpinionButtons = styled('div')({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 9,
});

export const OpinionButton = styled('button')<{ means: 'suspect' | 'clear' }>(({ means }) => ({
  ...plainButton,
  height: 46,
  padding: '0 8px',
  border: `2px solid ${GOLD}`,
  borderRadius: 9,
  background: '#17100a',
  color: '#fbf3df',
  fontSize: 17,
  fontWeight: 700,
  '&[aria-pressed="true"]': { background: means === 'suspect' ? SUSPECT_RED : CLEAR_GREEN },
}));

export const Shade = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  display: 'grid',
  placeItems: 'center',
  padding: '24px 16px',
  background: 'rgba(18, 10, 4, 0.76)',
  color: INK,
  textAlign: 'start',
  overscrollBehavior: 'none',
  animation: `${fade} 180ms ease-out`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const OpenCard = styled('article')({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  maxWidth: 344,
  maxHeight: '100%',
  minHeight: 0,
  padding: '26px 20px 20px',
  background: PAPER,
  boxShadow: '0 12px 34px rgba(0, 0, 0, 0.55)',
  animation: `${rise} 220ms cubic-bezier(0.22, 1, 0.36, 1)`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

export const NewRow = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  marginBottom: 12,
});

export const NewLabel = styled(Tag)({
  padding: '7px 12px 8px',
  fontSize: 17,
});

export const NewPosition = styled('span')({
  color: SOURCE_INK,
  fontSize: 15,
  fontWeight: 700,
});

export const OpenPicture = styled('img')({
  display: 'block',
  flexShrink: 0,
  width: '100%',
  height: 'auto',
  maxHeight: 'max(104px, min(36svh, calc(100svh - 400px)))',
  objectFit: 'contain',
  marginBottom: 14,
});

export const OpenTitle = styled('h3')({
  margin: '0 0 8px',
  flexShrink: 0,
  fontSize: 21,
  fontWeight: 900,
  lineHeight: 1.25,
  overflowWrap: 'anywhere',
});

export const OpenText = styled('p')({
  margin: 0,
  minHeight: 26,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  WebkitOverflowScrolling: 'touch',
  fontSize: 17,
  lineHeight: 1.47,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const OpenSource = styled('p')({
  margin: '12px 0 0',
  flexShrink: 0,
  color: SOURCE_INK,
  fontSize: 15,
  fontWeight: 700,
  lineHeight: 1.3,
  overflowWrap: 'anywhere',
});

export const OpenButton = styled('button')({
  ...plainButton,
  flexShrink: 0,
  width: '100%',
  minHeight: 50,
  marginTop: 14,
  padding: '8px 12px',
  border: '2px solid #b98a3c',
  borderRadius: 9,
  background: CLEAR_GREEN,
  color: '#fbf3df',
  fontSize: 18,
  fontWeight: 700,
});

export const ButtonIcon = styled('img')({
  display: 'block',
  width: 37,
  maxWidth: '82%',
  height: 'auto',
  pointerEvents: 'none',
});

export const ButtonPlace = styled('span')({
  position: 'relative',
  display: 'block',
});

export const NewDot = styled('img')({
  position: 'absolute',
  top: -6,
  left: -5,
  zIndex: 1,
  width: 14,
  height: 14,
  pointerEvents: 'none',
  '[dir="ltr"] &': { left: 'auto', right: -5 },
});
