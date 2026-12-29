import { useState, useRef, useEffect, useCallback } from 'react';
import { styled, keyframes } from '@mui/material/styles';
import type { StationItemData } from '../../pages/StoryModulePage/types';
import type { GameResult } from '../games/types';
import { resolveVideoSource } from '../../utils/videoSource';
import { StationContinueButton, StationTextCard } from '../games/styled';
import ImageZoomOverlay, { ZoomBadge, ZoomGlassIcon, useZoomBadgeOnImage } from '../ImageZoomOverlay';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { texts } from './RiddleStation.i18n';
import { themedTitleInk } from '../../utils/themeInk';
import AttemptsMeter from './AttemptsMeter';
import { participantSessionId } from '../../utils/participantActivity';
import { RIDDLE_ATTEMPT_LIMIT, outOfRiddleAttempts, readRiddleAttempts, riddleAttemptsKey, writeRiddleAttempts } from '../../utils/riddleAttempts';
import { LETTER_GAP, WORD_GAP, answerWords, letterBoxWidth } from '../../utils/riddleBoxes';

interface RiddleSettings {
  clue?: string;
  answer?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  maxScore?: number;
  successMessage?: string;
  failureMessage?: string;
  continueButtonText?: string;
  successImageUrl?: string;
  unlimitedAttempts?: boolean;
  attemptsText?: string;
  lockedBoxes?: number[];
}

function isHebrewText(text: string): boolean {
  return /[\u0590-\u05FF]/.test(text);
}

function getScoreForAttempt(maxScore: number, attempt: number): number {
  if (attempt === 0) return maxScore;
  if (attempt === 1) return Math.floor(maxScore / 2);
  return Math.floor(Math.floor(maxScore / 2) / 2);
}

const shakeAnim = keyframes`
  0%   { transform: translateX(0); }
  20%  { transform: translateX(-5px); }
  40%  { transform: translateX(5px); }
  60%  { transform: translateX(-3px); }
  80%  { transform: translateX(3px); }
  100% { transform: translateX(0); }
`;

const popIn = keyframes`
  from { transform: scale(0.7); opacity: 0; }
  to   { transform: scale(1); opacity: 1; }
`;

const fadeIn = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`;

const PINNED_ACTIONS_ROOM = 96;

const Container = styled('div')({
  flex: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '16px 20px 20px',
  gap: 12,
  overflowX: 'hidden',
  overflowY: 'auto',
  scrollPaddingBottom: PINNED_ACTIONS_ROOM,
  '@media (max-width: 359px)': {
    paddingInline: 4,
  },
  '@media (max-height: 680px) and (max-width: 767px)': {
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  '@media (min-width: 768px)': {
    width: 'min(840px, 90vw)',
    marginInline: 'auto',
    padding: '24px 24px 28px',
    gap: 18,
  },
});

const StationTitle = styled('h2')({
  fontSize: 24,
  fontWeight: 800,
  color: '#fff',
  WebkitTextStroke: '1.5px #000',
  paintOrder: 'stroke fill',
  margin: 0,
  textAlign: 'center',
  flexShrink: 0,
  '@media (min-width: 768px)': {
    fontSize: 34,
  },
});

const MediaSlot = styled('div')({
  position: 'relative',
  flex: '0 1 auto',
  minHeight: 120,
  width: '100%',
});

const MediaWrapper = styled('div')({
  display: 'inline-block',
  maxWidth: '100%',
  borderRadius: 14,
  overflow: 'hidden',
  boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
  flexShrink: 0,
  lineHeight: 0,
  '@media (min-width: 768px)': {
    maxWidth: 'min(560px, 60vw)',
  },
});

const RiddleMediaImage = styled('img')({
  position: 'absolute',
  inset: 0,
  margin: 'auto',
  maxWidth: '100%',
  maxHeight: '100%',
  objectFit: 'contain',
  borderRadius: 14,
  boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
  cursor: 'zoom-in',
});

const BoxesArea = styled('div')<{ isrtl: string }>(({ isrtl }) => ({
  display: 'flex',
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: WORD_GAP,
  justifyContent: 'center',
  containerType: 'inline-size',
  direction: isrtl === 'true' ? 'rtl' : 'ltr',
  width: '100%',
  padding: '4px 0',
  flexShrink: 0,
  position: 'relative',
}));

const WordGroup = styled('div')<{ box: string }>(({ box }) => ({
  '--box': box,
  '@supports not (width: 1cqw)': { '--box': '36px' },
  display: 'flex',
  flexDirection: 'row',
  gap: LETTER_GAP,
}));

const ACCENT = 'var(--palette-accent, #6c5ce7)';
const ACCENT_INK = 'var(--palette-accent-ink, #fff)';
const TYPING_NOW = 'var(--palette-accent-deep, #8B2FC9)';

const LetterBox = styled('div')<{ filled: string; shaking: string; active: string; fixed?: string }>(({ filled, shaking, active, fixed }) => {
  const isFixed = fixed === 'true';
  const isShaking = shaking === 'true' && !isFixed;
  const isActive = active === 'true' && !isFixed;
  return {
    width: 'var(--box)',
    flexShrink: 0,
    height: 46,
    boxSizing: 'border-box',
    border: `2.5px solid ${isFixed ? ACCENT : isShaking ? '#e74c3c' : isActive ? TYPING_NOW : filled === 'true' ? ACCENT : '#ccc'}`,
    borderRadius: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 'min(20px, calc(var(--box) * 0.62))',
    fontWeight: 700,
    lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
    color: isFixed ? ACCENT_INK : isShaking ? '#c0392b' : '#111',
    background: isFixed ? ACCENT : isShaking ? '#fdecea' : isActive ? 'var(--palette-note, #f5f0ff)' : filled === 'true' ? 'var(--palette-note, #f0eefa)' : '#fafafa',
    transition: 'border-color 0.15s, background 0.15s, box-shadow 0.15s, color 0.15s',
    cursor: isFixed ? 'default' : 'text',
    userSelect: 'none',
    animation: isShaking ? `${shakeAnim} 0.45s ease` : 'none',
    boxShadow: isShaking
      ? '0 0 0 3px rgba(231,76,60,0.18)'
      : isActive ? '0 0 0 3px var(--palette-accent-soft, rgba(139,47,201,0.18))' : 'none',
  };
});

const AnswerInput = styled('input')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  margin: 0,
  padding: 0,
  border: 0,
  outline: 'none',
  appearance: 'none',
  fontSize: 16,
  color: 'transparent',
  background: 'transparent',
  caretColor: 'transparent',
  pointerEvents: 'none',
  '&::selection': {
    color: 'transparent',
    background: 'transparent',
  },
});

const ActionsRow = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  marginTop: 4,
  flexShrink: 0,
  position: 'sticky',
  bottom: 0,
  zIndex: 2,
});

const InlineHintButton = styled('button')({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '11px 22px',
  borderRadius: 999,
  border: '2px solid var(--palette-accent-deep, #5143c6)',
  background: 'var(--palette-accent, linear-gradient(135deg, #8276f2 0%, #6c5ce7 100%))',
  color: ACCENT_INK,
  fontFamily: 'inherit',
  fontSize: 15,
  fontWeight: 700,
  cursor: 'pointer',
  boxShadow: '0 4px 14px var(--palette-accent-glow, rgba(108, 92, 231, 0.4))',
  WebkitTapHighlightColor: 'transparent',
  flexShrink: 0,
  '&:active': {
    transform: 'translateY(2px)',
    boxShadow: '0 2px 8px var(--palette-accent-glow, rgba(108, 92, 231, 0.35))',
  },
});

const SubmitButton = styled(StationContinueButton)({
  flexShrink: 0,
  width: 'auto',
  padding: '14px min(48px, 12.4vw)',
  borderRadius: 50,
  whiteSpace: 'nowrap',
  '&:active': {
    transform: 'translateY(3px)',
  },
  '&:disabled, &[aria-disabled="true"]': {
    filter: 'grayscale(0.6) brightness(0.85)',
    cursor: 'default',
  },
});


const ResultOverlay = styled('div')({
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.72)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 200,
  animation: `${fadeIn} 0.25s ease`,
  padding: '0 16px',
  gap: 24,
});

const SuccessBanner = styled('div')({
  position: 'relative',
  width: '100%',
  maxWidth: 520,
  animation: `${popIn} 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)`,
  '& svg': { display: 'block', width: '100%', height: 'auto' },
});

const SuccessBannerText = styled('div')({
  position: 'absolute',
  top: '22%',
  bottom: '22%',
  left: '32%',
  right: '6%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  fontWeight: 900,
  color: '#EAD787',
  pointerEvents: 'none',
});

const SuccessBannerTitle = styled('div')({
  fontSize: 'clamp(22px, 6vw, 40px)',
  letterSpacing: '1.5px',
  lineHeight: 1.1,
});

const SuccessBannerSubtitle = styled('div')({
  fontSize: 'clamp(16px, 4.5vw, 28px)',
  letterSpacing: '1px',
  lineHeight: 1.2,
  marginTop: 6,
});

const SuccessContinueBtn = styled('button')({
  background: 'linear-gradient(180deg, #5cb85c 0%, #28a745 48%, #1e7e34 100%)',
  color: '#fff',
  border: '4px solid #155724',
  borderRadius: 16,
  padding: '14px 52px',
  fontSize: 18,
  fontWeight: 800,
  fontFamily: 'inherit',
  cursor: 'pointer',
  boxShadow: '0 5px 0 #0f3d18, 0 10px 20px rgba(0,0,0,0.3)',
  transition: 'transform 0.1s ease, box-shadow 0.1s ease',
  whiteSpace: 'nowrap',
  animation: `${popIn} 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) 0.15s both`,
  '&:active': {
    transform: 'translateY(4px)',
    boxShadow: '0 1px 0 #0f3d18',
  },
});

const ResultCard = styled('div')({
  background: '#fff',
  borderRadius: 24,
  padding: '36px 40px',
  textAlign: 'center',
  maxWidth: 320,
  width: '88%',
  boxShadow: '0 8px 40px rgba(0,0,0,0.22)',
  animation: `${popIn} 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)`,
});

const ResultEmoji = styled('div')({
  fontSize: 56,
  lineHeight: 1.1,
  marginBottom: 10,
});

const ResultTitle = styled('div')({
  fontSize: 22,
  fontWeight: 800,
  color: '#111',
  marginBottom: 8,
});

const ResultMessage = styled('div')({
  fontSize: 15,
  color: '#555',
  lineHeight: 1.5,
  marginBottom: 12,
});

interface RiddleStationProps {
  station: StationItemData;
  onComplete: (result: GameResult) => void;
  textColor?: string;
  stationHintText?: string | null;
  stationHintImageUrl?: string | null;
  stationHintUsed?: boolean;
  onStationHintClick?: () => void;
  hintLabel?: string;
  code?: string;
}

function sessionStore(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export default function RiddleStation({
  station,
  onComplete,
  code,
  textColor,
  stationHintText,
  stationHintImageUrl,
  onStationHintClick,
  hintLabel,
}: RiddleStationProps) {
  const [imageFullscreen, setImageFullscreen] = useState(false);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const mediaImage = useRef<HTMLImageElement | null>(null);
  const t = useTranslations(texts);
  const { dir } = useLang();
  const settings = (station.settings || {}) as RiddleSettings;
  const zoomSpot = useZoomBadgeOnImage(mediaImage, settings.mediaUrl);
  const clue = settings.clue || '';
  const answer = settings.answer || '';
  const maxScore = typeof settings.maxScore === 'number' ? settings.maxScore : 100;
  const unlimitedAttempts = settings.unlimitedAttempts === true;
  const failureMessage = settings.failureMessage || t.failure;
  const isRTL = isHebrewText(answer);
  const continueLabel = settings.continueButtonText?.trim() || t.continue;
  const checkLabel = t.check;
  const customSuccessImage = settings.successImageUrl?.trim();
  const attemptsText = settings.attemptsText?.trim();

  const words = answerWords(answer);
  const boxWidth = letterBoxWidth(words.map((word) => word.length));
  const letters = answer ? answer.replace(/ /g, '').split('') : [];
  const totalChars = letters.length;

  const wordGroups: number[][] = [];
  let charCount = 0;
  for (const word of words) {
    const indices: number[] = [];
    for (let i = 0; i < word.length; i++) {
      indices.push(charCount++);
    }
    wordGroups.push(indices);
  }

  const lockedSet = new Set((settings.lockedBoxes ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < totalChars));
  const locked = lockedSet.size < totalChars ? lockedSet : new Set<number>();
  const freeBoxes = letters.map((_, i) => i).filter((i) => !locked.has(i));
  const totalFree = freeBoxes.length;

  const [typed, setTyped] = useState('');
  const [cursor, setCursor] = useState(0);
  const [answerFocused, setAnswerFocused] = useState(false);
  const typedChars = Array.from(typed);
  const inputs = Array.from({ length: totalChars }, (_, i) => (locked.has(i) ? letters[i] : typedChars[freeBoxes.indexOf(i)] ?? ''));
  const attemptsKey = riddleAttemptsKey(code, station._id, participantSessionId());
  const [attempt, setAttempt] = useState(() => readRiddleAttempts(sessionStore(), attemptsKey));
  const [shaking, setShaking] = useState(false);
  const [justMissed, setJustMissed] = useState(false);
  const [outOfAttemptsOnLoad] = useState(() => outOfRiddleAttempts(attempt, unlimitedAttempts));
  const [phase, setPhase] = useState<'playing' | 'success' | 'failure'>(outOfAttemptsOnLoad ? 'failure' : 'playing');
  const [earnedScore, setEarnedScore] = useState(0);
  const [startTime] = useState(() => Date.now());
  const answerInput = useRef<HTMLInputElement | null>(null);
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const el = container.current;
      const everythingFits = el !== null && el.scrollHeight <= el.clientHeight;
      if (everythingFits) answerInput.current?.focus();
    }, 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    writeRiddleAttempts(sessionStore(), attemptsKey, attempt);
  }, [attemptsKey, attempt]);

  useEffect(() => {
    if (!outOfAttemptsOnLoad) return;
    const timer = setTimeout(() => {
      onComplete({ score: 0, maxPossibleScore: maxScore, durationMs: 0, hintUsed: false, attempts: RIDDLE_ATTEMPT_LIMIT });
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCheck = useCallback(() => {
    if (phase !== 'playing') return;
    const userAnswer = inputs.join('').toLowerCase();
    const correctAnswer = answer.replace(/ /g, '').toLowerCase();
    if (userAnswer === correctAnswer) {
      const score = getScoreForAttempt(maxScore, attempt);
      setEarnedScore(score);
      setPhase('success');
    } else {
      const nextAttempt = attempt + 1;
      setShaking(true);
      setJustMissed(true);
      setTimeout(() => setShaking(false), 500);
      if (outOfRiddleAttempts(nextAttempt, unlimitedAttempts)) {
        setAttempt(nextAttempt);
        setPhase('failure');
        setTimeout(() => {
          onComplete({ score: 0, maxPossibleScore: maxScore, durationMs: Date.now() - startTime, hintUsed: false, attempts: RIDDLE_ATTEMPT_LIMIT });
        }, 2500);
      } else {
        setAttempt(nextAttempt);
        setTimeout(() => {
          setTyped('');
          setCursor(0);
          setTimeout(() => answerInput.current?.focus(), 80);
        }, 400);
      }
    }
  }, [phase, inputs, answer, attempt, maxScore, startTime, onComplete, unlimitedAttempts]);

  const followCaret = (el: HTMLInputElement) => {
    setCursor(Math.min(el.selectionStart ?? el.value.length, Math.max(totalFree - 1, 0)));
  };

  const handleAnswerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setJustMissed(false);
    setTyped(Array.from(e.target.value.replace(/\s/g, '')).slice(0, totalFree).join(''));
    followCaret(e.target);
  };

  const handleAnswerKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (inputs.every((c) => c !== '')) handleCheck();
  };

  const focusBox = (index: number) => {
    const el = answerInput.current;
    if (!el || phase !== 'playing') return;
    el.focus();
    el.scrollIntoView({ block: 'nearest' });
    const freePosition = freeBoxes.findIndex((box) => box >= index);
    const at = Math.min(freePosition === -1 ? totalFree : freePosition, typedChars.length);
    el.setSelectionRange(at, at < typedChars.length ? at + 1 : at);
    setCursor(Math.min(at, Math.max(totalFree - 1, 0)));
  };

  const allFilled = inputs.every((c) => c !== '');
  const goToNextEmptyBox = () => focusBox(freeBoxes[typedChars.length] ?? freeBoxes[0]);
  const attemptNumber = unlimitedAttempts ? attempt + 1 : Math.min(attempt + 1, RIDDLE_ATTEMPT_LIMIT);
  const attemptsLabel = attemptsText
    ? attemptsText.replace('{n}', String(attemptNumber))
    : unlimitedAttempts ? t.attempt(attemptNumber) : t.attemptOfThree(attemptNumber);
  return (
    <>
      <Container ref={container}>
        <StationTitle style={themedTitleInk(textColor)}>{station.name}</StationTitle>

        {clue ? <StationTextCard>{clue}</StationTextCard> : null}

        {settings.mediaUrl && settings.mediaType === 'image' && (
          <MediaSlot style={imageSize ? { aspectRatio: `${imageSize.width} / ${imageSize.height}`, maxHeight: imageSize.height } : undefined}>
            <RiddleMediaImage
              ref={mediaImage}
              src={settings.mediaUrl}
              alt=""
              onLoad={(e) => setImageSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
              onClick={() => setImageFullscreen(true)}
              onTouchStart={(e) => { if (e.touches.length >= 2) setImageFullscreen(true); }}
            />
            <ZoomBadge type="button" aria-label="Enlarge image" title="Enlarge image"
              style={zoomSpot}
              onClick={() => setImageFullscreen(true)}>
              <ZoomGlassIcon zoomed={false} />
            </ZoomBadge>
          </MediaSlot>
        )}

        {settings.mediaUrl && settings.mediaType === 'video' && (() => {
          const source = resolveVideoSource(settings.mediaUrl);
          return (
            <MediaWrapper>
              {source.kind === 'iframe' ? (
                <div style={{ position: 'relative', width: '100%', paddingTop: '56.25%', background: '#000' }}>
                  <iframe
                    src={source.src}
                    allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                    allowFullScreen
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                  />
                </div>
              ) : (
                <video src={source.src} controls autoPlay muted playsInline style={{ width: '100%', display: 'block', maxHeight: 260 }} />
              )}
            </MediaWrapper>
          );
        })()}

        <BoxesArea isrtl={String(isRTL)}>
          {wordGroups.map((indices, wIdx) => (
            <WordGroup key={wIdx} box={boxWidth}>
              {indices.map((flatIndex) => (
                <LetterBox
                  key={flatIndex}
                  filled={String(inputs[flatIndex] !== '')}
                  shaking={String(shaking)}
                  active={String(answerFocused && phase === 'playing' && freeBoxes[cursor] === flatIndex)}
                  fixed={String(locked.has(flatIndex))}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => focusBox(flatIndex)}
                >
                  {inputs[flatIndex]}
                </LetterBox>
              ))}
            </WordGroup>
          ))}
          <AnswerInput
            ref={answerInput}
            type="text"
            value={typed}
            maxLength={totalFree}
            onChange={handleAnswerChange}
            onKeyDown={handleAnswerKeyDown}
            onSelect={(e) => followCaret(e.currentTarget)}
            onFocus={() => setAnswerFocused(true)}
            onBlur={() => setAnswerFocused(false)}
            disabled={phase !== 'playing'}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            dir={isRTL ? 'rtl' : 'ltr'}
            aria-label={t.answerLabel}
          />
        </BoxesArea>

        <AttemptsMeter
          total={unlimitedAttempts ? 0 : RIDDLE_ATTEMPT_LIMIT}
          used={attempt}
          label={attemptsLabel}
          alert={justMissed ? t.wrong : undefined}
        />

        <ActionsRow>
          {(stationHintText || stationHintImageUrl) && onStationHintClick && phase === 'playing' && (
            <InlineHintButton type="button" onClick={onStationHintClick}>
              💡 {hintLabel || t.hint}
            </InlineHintButton>
          )}
          {phase !== 'success' && (
            <SubmitButton
              onMouseDown={(e) => e.preventDefault()}
              onClick={allFilled ? handleCheck : goToNextEmptyBox}
              disabled={phase !== 'playing'}
              aria-disabled={!allFilled}
            >
              {checkLabel}
            </SubmitButton>
          )}
        </ActionsRow>
      </Container>

      {imageFullscreen && settings.mediaUrl && settings.mediaType === 'image' && (
        <ImageZoomOverlay src={settings.mediaUrl} onClose={() => setImageFullscreen(false)} />
      )}

      {phase === 'success' && (
        <ResultOverlay>
          <SuccessBanner>
            {customSuccessImage ? (
              <img
                src={customSuccessImage}
                alt=""
                style={{ width: '100%', maxHeight: 360, objectFit: 'contain', display: 'block', borderRadius: 14 }}
              />
            ) : (
            <>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260">
              <defs>
                <linearGradient id="riddle-cupGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#D7AA3C" />
                  <stop offset="25%" stopColor="#FCE082" />
                  <stop offset="50%" stopColor="#F9C03C" />
                  <stop offset="85%" stopColor="#E29826" />
                  <stop offset="100%" stopColor="#D7AA3C" />
                </linearGradient>
              </defs>

              <rect width="800" height="260" fill="none" />
              <rect x="30" y="30" width="740" height="200" rx="100" ry="100" fill="#D7AA3C" />
              <rect x="42" y="42" width="716" height="176" rx="88" ry="88" fill="#2A4384" />

              <g transform="translate(-15, 10)">
                <path d="M142,75 C90,70 100,125 155,115" fill="none" stroke="#E29826" strokeWidth="14" strokeLinecap="round" />
                <path d="M142,75 C90,70 100,125 155,115" fill="none" stroke="#F9C03C" strokeWidth="8" strokeLinecap="round" />
                <path d="M238,75 C290,70 280,125 225,115" fill="none" stroke="#E29826" strokeWidth="14" strokeLinecap="round" />
                <path d="M238,75 C290,70 280,125 225,115" fill="none" stroke="#F9C03C" strokeWidth="8" strokeLinecap="round" />
                <path d="M145,170 L235,170 L235,185 L145,185 Z" fill="#684631" />
                <path d="M155,155 L225,155 L225,170 L155,170 Z" fill="#7A533A" />
                <path d="M172,160 L208,160 L208,166 L172,166 Z" fill="#F9C03C" />
                <path d="M175,115 L205,115 L198,155 L182,155 Z" fill="#E29826" />
                <path d="M137,68 Q128,118 155,118 L225,118 Q252,118 243,68 Z" fill="url(#riddle-cupGrad)" />
                <ellipse cx="190" cy="65" rx="55" ry="14" fill="#D7AA3C" />
                <ellipse cx="190" cy="63" rx="48" ry="10" fill="#FCE082" />
                <polygon points="90,105 115,80 110,75" fill="#F9C03C" />
                <polygon points="94,101 108,87 104,83 90,97" fill="#E29826" />
                <circle cx="115" cy="77" r="5" fill="#E63946" />
                <path d="M118,73 C125,60 105,55 115,45" fill="none" stroke="#2A82E4" strokeWidth="3" strokeLinecap="round" />
                <path d="M100,65 C105,55 90,50 95,40" fill="none" stroke="#E63946" strokeWidth="3" strokeLinecap="round" />
                <circle cx="128" cy="55" r="3.5" fill="#F9C03C" />
                <circle cx="85" cy="65" r="2.5" fill="#E63946" />
                <circle cx="100" cy="45" r="2" fill="#2A82E4" />
                <path d="M260,80 A 15,15 0 0,1 290,80 Z" fill="#F9C03C" />
                <ellipse cx="275" cy="80" rx="15" ry="3" fill="#D7AA3C" />
                <path d="M265,80 Q260,95 270,110" fill="none" stroke="#E63946" strokeWidth="3" strokeLinecap="round" />
                <path d="M275,80 Q285,95 275,110" fill="none" stroke="#2A82E4" strokeWidth="3" strokeLinecap="round" />
                <path d="M285,80 Q295,90 285,105" fill="none" stroke="#E63946" strokeWidth="3" strokeLinecap="round" />
                <circle cx="288" cy="65" r="3" fill="#F9C03C" />
                <circle cx="270" cy="58" r="3" fill="#E63946" />
                <circle cx="295" cy="85" r="2" fill="#2A82E4" />
                <path d="M245,170 Q255,170 255,160 Q255,170 265,170 Q255,170 255,180 Q255,170 245,170 Z" fill="#FCE082" />
                <path d="M230,185 Q235,185 235,180 Q235,185 240,185 Q235,185 235,190 Q235,185 230,185 Z" fill="#FCE082" />
              </g>
            </svg>
              <SuccessBannerText dir={dir}>
                <SuccessBannerTitle>{t.wellDone}</SuccessBannerTitle>
                <SuccessBannerSubtitle>
                  {t.earned(earnedScore)}
                </SuccessBannerSubtitle>
              </SuccessBannerText>
            </>
            )}
          </SuccessBanner>
          <SuccessContinueBtn
            onClick={() => onComplete({ score: earnedScore, maxPossibleScore: maxScore, durationMs: Date.now() - startTime, hintUsed: false, attempts: attempt + 1 })}
          >
            {continueLabel}
          </SuccessContinueBtn>
        </ResultOverlay>
      )}

      {phase === 'failure' && (
        <ResultOverlay>
          <ResultCard>
            <ResultEmoji>😔</ResultEmoji>
            <ResultTitle>{t.gameOver}</ResultTitle>
            <ResultMessage>{failureMessage}</ResultMessage>
            <div style={{ fontSize: 14, color: '#888', marginTop: 8 }}>
              {t.theAnswerWas}
              <strong style={{ color: '#333' }}>{answer}</strong>
            </div>
          </ResultCard>
        </ResultOverlay>
      )}
    </>
  );
}
