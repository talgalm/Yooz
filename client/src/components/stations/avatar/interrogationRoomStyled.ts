import { keyframes, styled } from '@mui/material/styles';
import { CELLS_AMBER, CELLS_COLOR, CELLS_IMAGE, CELLS_INK, CELL_WINDOW } from './cellLook';

const ROOMY = '@container (min-width: 600px)';
const WIDE = '@container (min-width: 900px)';
const CALM = '@media (prefers-reduced-motion: reduce)';
const BRASS = 'linear-gradient(180deg, #f0d38a, #b8892f)';
const BRASS_INK = '#2a1d05';
const FRAME_EDGE = 8;
const PLATE_DROP = 19;
const HAIRLINE = 'rgba(255, 255, 255, 0.24)';

const focusRing = { outline: `2px solid ${CELLS_AMBER}`, outlineOffset: 2 } as const;

export const Room = styled('div')({
  position: 'relative',
  flex: 1,
  minHeight: 0,
  width: '100%',
  overflow: 'hidden',
  containerType: 'size',
  color: CELLS_INK,
  background: `linear-gradient(180deg, rgba(6,8,12,.82) 0%, rgba(6,8,12,.56) 26%, rgba(6,8,12,.58) 52%, rgba(6,8,12,.93) 72%, rgba(6,8,12,.98) 100%), url(${CELLS_IMAGE}) 50% 40% / cover ${CELLS_COLOR}`,
});

export const Scene = styled('div')({
  boxSizing: 'border-box',
  height: '100%',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '0 16px max(20px, env(safe-area-inset-bottom))',
  [WIDE]: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 440px) minmax(0, 520px)',
    gridTemplateRows: '1fr auto auto minmax(200px, max-content) auto auto 1fr',
    gridTemplateAreas: '"window ." "window title" "window brief" "window talk" "window ask" "window go" "window ."',
    justifyContent: 'center',
    alignItems: 'stretch',
    columnGap: 64,
    paddingInline: 40,
  },
});

export const RoomTitle = styled('h2')({
  flexShrink: 0,
  margin: 0,
  maxWidth: 520,
  color: '#fff',
  fontSize: 'clamp(23px, 7.2cqw, 28px)',
  fontWeight: 800,
  lineHeight: 1.2,
  textAlign: 'center',
  textWrap: 'balance',
  overflowWrap: 'anywhere',
  textShadow: '0 2px 12px rgba(0, 0, 0, 0.6)',
  [ROOMY]: { fontSize: 36 },
  [WIDE]: { gridArea: 'title', textAlign: 'start', fontSize: 38, maxWidth: 'none' },
});

export const RoomBrief = styled('p')({
  flexShrink: 0,
  margin: '8px 0 0',
  maxWidth: 350,
  color: '#fff',
  fontSize: 'clamp(16px, 4.5cqw, 18px)',
  fontWeight: 500,
  lineHeight: 1.45,
  textAlign: 'center',
  textWrap: 'balance',
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
  textShadow: '0 1px 3px rgba(0, 0, 0, 0.95), 0 0 14px rgba(0, 0, 0, 0.9)',
  [ROOMY]: { fontSize: 21, maxWidth: 560 },
  [WIDE]: { gridArea: 'brief', textAlign: 'start', maxWidth: 'none', marginTop: 10 },
});

export const WindowArea = styled('div')({
  flex: `0 10 ${306 + FRAME_EDGE * 2 + PLATE_DROP}px`,
  minHeight: 150 + FRAME_EDGE * 2 + PLATE_DROP,
  width: '100%',
  display: 'flex',
  justifyContent: 'center',
  marginTop: 14,
  boxSizing: 'border-box',
  paddingBottom: PLATE_DROP,
  [ROOMY]: { flexBasis: 520 + FRAME_EDGE * 2 + PLATE_DROP },
  [WIDE]: { gridArea: 'window', alignSelf: 'center', justifyContent: 'flex-end', marginTop: 0, height: 'clamp(300px, calc(100cqh - 160px), 540px)' },
});

export const SteelFrame = styled('div')({
  position: 'relative',
  boxSizing: 'content-box',
  height: `calc(100% - ${FRAME_EDGE * 2}px)`,
  aspectRatio: String(CELL_WINDOW),
  padding: FRAME_EDGE,
  borderRadius: 6,
  background: 'linear-gradient(160deg, #6a7079, #2b2e34 60%, #41454c)',
  boxShadow: '0 22px 44px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
});

export const Glass = styled('div')({
  position: 'relative',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  borderRadius: 2,
  background: 'linear-gradient(180deg, #1c2a33, #0c1216)',
  color: '#06090b',
  '& > img, & > video, & > svg': { display: 'block', width: '100%', height: '100%', objectFit: 'cover' },
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    background: 'linear-gradient(118deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0) 34%)',
  },
});

const recordingPulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
`;

export const RecordingBadge = styled('div')({
  position: 'absolute',
  top: 16,
  insetInlineEnd: 16,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '4px 9px',
  borderRadius: 999,
  background: 'rgba(0, 0, 0, 0.5)',
  color: '#fff',
  fontSize: 12,
  fontWeight: 700,
  '& > i': {
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: '#ff4d3d',
    boxShadow: '0 0 8px #ff4d3d',
    animation: `${recordingPulse} 1.8s ease-in-out infinite`,
    [CALM]: { animation: 'none' },
  },
});

export const WindowActions = styled('div')({
  position: 'absolute',
  top: 14,
  insetInlineStart: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const RoundButton = styled('button')({
  appearance: 'none',
  width: 36,
  height: 36,
  padding: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '50%',
  border: '1px solid rgba(255, 255, 255, 0.3)',
  background: 'rgba(12, 14, 18, 0.7)',
  color: CELLS_INK,
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '&:active': { background: 'rgba(12, 14, 18, 0.95)' },
  '&:focus-visible': focusRing,
});

export const NamePlate = styled('div')({
  position: 'absolute',
  bottom: -PLATE_DROP,
  left: '50%',
  transform: 'translateX(-50%)',
  boxSizing: 'border-box',
  maxWidth: '94%',
  minHeight: 34,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: '7px 18px',
  borderRadius: 4,
  background: BRASS,
  color: BRASS_INK,
  fontSize: 15,
  fontWeight: 800,
  lineHeight: 1.3,
  boxShadow: '0 4px 10px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.6)',
  '& > span': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
});

const voiceBar = keyframes`
  0%, 100% { transform: scaleY(0.35); }
  50% { transform: scaleY(1); }
`;

export const VoiceBars = styled('i')({
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'flex-end',
  gap: 2,
  height: 13,
  '& > b': {
    width: 3,
    height: '100%',
    borderRadius: 2,
    background: 'currentColor',
    transformOrigin: 'bottom',
    animation: `${voiceBar} 0.9s ease-in-out infinite`,
    [CALM]: { animation: 'none' },
  },
  '& > b:nth-of-type(2)': { animationDelay: '-0.55s' },
  '& > b:nth-of-type(3)': { animationDelay: '-0.25s' },
  '& > b:nth-of-type(4)': { animationDelay: '-0.7s' },
});

export const Talk = styled('div')({
  flex: '1 0.1 auto',
  minHeight: 126,
  width: '100%',
  maxWidth: 560,
  display: 'flex',
  flexDirection: 'column',
  padding: '16px 8px 4px',
  boxSizing: 'border-box',
  [WIDE]: { gridArea: 'talk', maxWidth: 'none', padding: '26px 0 8px', maxHeight: '42cqh' },
});

export const TalkHead = styled('div')({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  marginBottom: 4,
  fontSize: 15,
  color: 'rgba(255, 255, 255, 0.86)',
  '& > span': { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  [ROOMY]: { fontSize: 17 },
});

export const WholeTalkButton = styled('button')({
  appearance: 'none',
  flexShrink: 0,
  margin: 0,
  padding: '8px 0',
  border: 0,
  background: 'none',
  color: CELLS_AMBER,
  font: 'inherit',
  fontWeight: 700,
  cursor: 'pointer',
  borderRadius: 4,
  WebkitTapHighlightColor: 'transparent',
  '&:focus-visible': focusRing,
});

const answerIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`;

const ANSWER_FADE = 22;

export const Answer = styled('p')({
  flex: '0 1 auto',
  minHeight: 58,
  overflowY: 'auto',
  margin: 0,
  paddingBottom: ANSWER_FADE,
  maskImage: `linear-gradient(#000 calc(100% - ${ANSWER_FADE}px), transparent)`,
  color: '#fff',
  fontSize: 'clamp(17px, 4.9cqw, 19px)',
  fontWeight: 500,
  lineHeight: 1.5,
  textAlign: 'start',
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
  animation: `${answerIn} 260ms ease-out`,
  [CALM]: { animation: 'none' },
  [ROOMY]: { fontSize: 24 },
  [WIDE]: { flex: '0 1 auto' },
});

export const StartHint = styled(Answer)({
  paddingTop: 8,
  color: 'rgba(255, 255, 255, 0.86)',
  fontSize: 17,
  fontWeight: 400,
  textAlign: 'center',
  [ROOMY]: { fontSize: 19 },
  [WIDE]: { textAlign: 'start' },
});

const dotIn = keyframes`
  0%, 80%, 100% { opacity: 0.25; }
  40% { opacity: 1; }
`;

export const WaitingDots = styled('div')({
  display: 'flex',
  gap: 7,
  padding: '14px 2px',
  '& > i': {
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: CELLS_INK,
    animation: `${dotIn} 1.2s ease-in-out infinite`,
  },
  '& > i:nth-of-type(2)': { animationDelay: '0.18s' },
  '& > i:nth-of-type(3)': { animationDelay: '0.36s' },
});

export const AskBar = styled('form')({
  flexShrink: 0,
  width: '100%',
  maxWidth: 560,
  boxSizing: 'border-box',
  height: 54,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  paddingInline: '16px 5px',
  borderRadius: 14,
  border: `1px solid ${HAIRLINE}`,
  background: 'rgba(28, 30, 35, 0.86)',
  '&:focus-within': { borderColor: CELLS_AMBER },
  [WIDE]: { gridArea: 'ask', maxWidth: 'none' },
});

export const AskInput = styled('input')({
  flex: 1,
  minWidth: 0,
  height: '100%',
  padding: 0,
  border: 0,
  outline: 'none',
  background: 'transparent',
  color: '#fff',
  fontFamily: 'inherit',
  fontSize: 16,
  textOverflow: 'ellipsis',
  '&::placeholder': { color: 'rgba(255, 255, 255, 0.62)', opacity: 1 },
});

export const AskButton = styled('button')({
  appearance: 'none',
  flexShrink: 0,
  width: 44,
  height: 44,
  padding: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 0,
  borderRadius: 11,
  background: CELLS_AMBER,
  color: '#1b1306',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '&:active': { background: '#cf8d2b' },
  '&:disabled': { background: 'rgba(231, 163, 62, 0.3)', color: 'rgba(255, 255, 255, 0.55)', cursor: 'default' },
  '&:focus-visible': focusRing,
});

export const PaperButton = styled('button')({
  appearance: 'none',
  flexShrink: 0,
  width: '100%',
  maxWidth: 560,
  height: 54,
  marginTop: 14,
  border: 0,
  borderRadius: 14,
  background: '#f3efe6',
  color: '#15171c',
  fontFamily: 'inherit',
  fontSize: 18,
  fontWeight: 700,
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '&:active': { background: '#ddd7c8' },
  '&:disabled': { background: 'rgba(243, 239, 230, 0.16)', color: 'rgba(255, 255, 255, 0.6)', cursor: 'not-allowed' },
  '&:focus-visible': focusRing,
  [WIDE]: { gridArea: 'go', maxWidth: 'none' },
});

const veilIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const sheetIn = keyframes`
  from { opacity: 0; transform: translateY(24px); }
  to { opacity: 1; transform: none; }
`;

export const Veil = styled('div')({
  position: 'absolute',
  inset: 0,
  zIndex: 5,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0 16px max(20px, env(safe-area-inset-bottom))',
  background: 'rgba(4, 5, 8, 0.72)',
  animation: `${veilIn} 180ms ease-out`,
});

export const Sheet = styled('div')({
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: 520,
  maxHeight: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  borderRadius: 14,
  border: `1px solid ${HAIRLINE}`,
  background: '#15181e',
  color: CELLS_INK,
  boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
  animation: `${sheetIn} 240ms cubic-bezier(0.22, 1, 0.36, 1)`,
  [CALM]: { animation: 'none' },
});

export const SheetHead = styled('div')({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '12px 16px',
  borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
  fontSize: 17,
  fontWeight: 800,
  color: '#fff',
});

export const SheetBody = styled('div')({
  minHeight: 0,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '16px 16px 20px',
  fontSize: 16,
  lineHeight: 1.55,
  textAlign: 'start',
});

export const TalkLine = styled('div')<{ $character?: boolean }>(({ $character }) => ({
  color: $character ? '#fff' : 'rgba(255, 255, 255, 0.74)',
  fontWeight: $character ? 500 : 400,
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-line',
  ...(!$character && { '&:not(:first-of-type)': { marginTop: 16 } }),
  '& > strong': {
    display: 'block',
    fontSize: 13,
    fontWeight: 700,
    color: $character ? CELLS_AMBER : 'rgba(255, 255, 255, 0.6)',
  },
}));

export const BriefText = styled('p')({
  margin: 0,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const BriefFoot = styled('div')({
  flexShrink: 0,
  padding: '0 16px 16px',
  '& > button': { marginTop: 0 },
});
