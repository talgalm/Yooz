import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useGameSounds } from '../../../hooks/useGameSounds';
import { useActivityGameDesign } from '../../../hooks/useActivityGameDesign';
import GameBackdrop from '../GameBackdrop';
import {
  useActivityPlayingHeaderHostActive,
  useRegisterActivityGameHeader,
  type ActivityGameHeaderPhase,
} from '../../../context/activityPlayingHeaderContext';
import { useThemedSceneOverlaySetter } from '../../../context/themedSceneOverlayContext';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './OrderGame.i18n';
import { shuffleArray } from '../../../utils/shuffleArray';
import { useGameHint } from '../../../hooks/useGameHint';
import { useEndScreenPopups } from '../../../hooks/useEndScreenPopups';
import HintModals from '../HintModals';
import HintButton from '../HintButton';
import { GameProps, HintConfig, GAME_CONSTANTS } from '../types';
import GolfChallenge from './GolfChallenge';
import OrderSurveyGame, { type OrderSurveySubmitPayload } from './OrderSurveyGame';
import SuccessPopup, { hasSuccessPopupContent, type SuccessPopupContent } from '../SuccessPopup';
import {
  hintPenaltyPoints,
  maxOrderScore,
  placedCorrectly,
  roundPoints,
  speedBonusPoints,
  type OrderScoringRules,
} from './orderScoring';
import { golfTexts } from './GolfChallenge.i18n';
import { GameIntroHeaderBar, GameHeaderMuteButton } from '../styled';
import {
  OrderFullScreenSceneBackdrop,
  GolfFullScreenSceneBackdrop,
  OrderPhaseRoot,
  OrderContainer,
  OrderTopBar,
  OrderTopBarItem,
  OrderTopBarTimer,
  OrderRoundBanner,
  OrderRoundBannerText,
  NatureCard,
  NatureCardNumber,
  NatureCardText,
  NatureDragHandle,
  NatureLockMark,
  OrderRetryText,
  OrderRetryHow,
  SecondTryNote,
  OrderActionBar,
  NatureCheckButton,
  OrderFeedbackFloater,
  OrderFeedbackContainer,
  OrderCorrectText,
  OrderWrongText,
  OrderPointsBadge,
  OrderPlacedText,
  NatureHintWrapper,
  IntroContainer,
  IntroContent,
  IntroTitle,
  IntroWelcomeMidSpacer,
  IntroDescStack,
  IntroDescCard,
  IntroDescText,
  IntroStartButton,
  InstructionsCard,
  InstructionsTitle,
  InstructionsText,
  FinishContainer,
  FinishContent,
  FinishStumpStage,
  FinishStump,
  OrderWoodBlocksImage,
  ORDER_WOOD_BLOCKS_URL,
  ORDER_ARCHIVE_DOSSIER_URL,
  FinishScoreNumber,
  FinishScoreLabel,
} from './styled';
import { LockIcon } from './OrderGame.icons';
import OrderCards from './OrderCards';
import { roundTitleStyle } from './roundTitle';
import FitToSpace from '../../FitToSpace';
import { freeTarget, moveSkippingLocked } from './lockedReorder';

interface OrderRound {
  title?: string;
  cards: string[];
  successPopup?: SuccessPopupContent;
}

interface OrderSettings {
  mode?: 'quiz' | 'survey';
  instructions?: string;
  hint?: HintConfig;
  rounds: OrderRound[];
  scoring: OrderScoringRules;
}

export type { OrderSurveySubmitPayload };

type CardStatus = 'neutral' | 'correct' | 'incorrect';


function StumpRingsSvg() {
  return (
    <svg
      width="100%" height="100%"
      viewBox="0 0 200 200"
      style={{ position: 'absolute', inset: 0, zIndex: 0 }}
    >
      <circle cx="100" cy="100" r="12" fill="none" stroke="#b8944a" strokeWidth="1" opacity="0.4" />
      <circle cx="100" cy="100" r="24" fill="none" stroke="#a88440" strokeWidth="1.2" opacity="0.35" />
      <circle cx="100" cy="100" r="36" fill="none" stroke="#b8944a" strokeWidth="1" opacity="0.3" />
      <circle cx="100" cy="100" r="48" fill="none" stroke="#a07838" strokeWidth="1.5" opacity="0.25" />
      <circle cx="100" cy="100" r="60" fill="none" stroke="#b8944a" strokeWidth="1" opacity="0.22" />
      <circle cx="100" cy="100" r="72" fill="none" stroke="#907030" strokeWidth="1.5" opacity="0.2" />
      <circle cx="100" cy="100" r="84" fill="none" stroke="#b8944a" strokeWidth="1" opacity="0.18" />
      <path d="M100,100 L98,60 L102,35 L99,12" fill="none" stroke="#7a5828" strokeWidth="2" opacity="0.35" strokeLinecap="round" />
      <path d="M100,100 L104,70 L108,50" fill="none" stroke="#7a5828" strokeWidth="1.2" opacity="0.2" strokeLinecap="round" />
    </svg>
  );
}

const RETRY_FEEDBACK_MS = 2600;

const CARD_COLORS = {
  neutral: { border: '#4a6572', bg: '#e3ebf3' },
  correct: { border: '#27ae60', bg: '#d5f5e3' },
  incorrect: { border: '#e74c3c', bg: '#fde8e8' },
  tapped: { border: '#2980b9', bg: '#dbeeff' },
  over: { border: '#2980b9', bg: '#eef5ff' },
};

interface OrderGameProps extends GameProps {
  activityCode?: string;
  itemIndex?: number;
  onSurveySubmit?: (payload: OrderSurveySubmitPayload) => void | Promise<void>;
}

function OrderQuizGame({ game, onComplete }: GameProps) {
  const settings = game.settings as unknown as OrderSettings;
  const t = useTranslations(texts);
  const hint = useGameHint(settings.hint);
  const sounds = useGameSounds({
    correct: '/sounds/applause.mp3',
    bgMusic: '/sounds/backgtound-music.mp3',
  });

  const [currentRound, setCurrentRound] = useState(0);
  const [cards, setCards] = useState<string[]>([]);
  const [cardStatuses, setCardStatuses] = useState<CardStatus[]>([]);
  const [roundScore, setRoundScore] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [showFeedback, setShowFeedback] = useState<'correct' | 'incorrect' | null>(null);
  const [placedCount, setPlacedCount] = useState<{ placed: number; total: number } | null>(null);
  const [firstTry, setFirstTry] = useState<boolean[] | null>(null);
  const [awaitingRetry, setAwaitingRetry] = useState(false);
  const [earnedPopups, setEarnedPopups] = useState<SuccessPopupContent[]>([]);
  const hideFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [checked, setChecked] = useState(false);
  const [gameComplete, setGameComplete] = useState(false);
  const [showInstructions, setShowInstructions] = useState(true);
  const [noContent, setNoContent] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const gameStartTime = useRef(Date.now());

  const currentRoundRef = useRef(0);
  const roundsRef = useRef<OrderRound[]>([]);
  const initRoundRef = useRef<(idx: number) => void>(() => {});

  const golfEnabled = (settings as unknown as Record<string, unknown>).golfChallenge !== false;
  const [showGolf, setShowGolf] = useState(false);
  const [golfBonus, setGolfBonus] = useState(0);
  const [golfDone, setGolfDone] = useState(false);
  const golfT = useTranslations(golfTexts);

  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activityHeaderAudio = useActivityPlayingHeaderHostActive();
  const activityHeaderPhase: ActivityGameHeaderPhase = gameComplete
    ? 'finish'
    : showInstructions
      ? 'intro'
      : 'playing';
  useRegisterActivityGameHeader(
    activityHeaderAudio,
    activityHeaderPhase,
    sounds.isMuted,
    sounds.toggleMute,
  );

  const setThemedSceneOverlay = useThemedSceneOverlaySetter();
  const design = useActivityGameDesign(game.settings, 'order');

  useEffect(() => {
    if (!setThemedSceneOverlay) return;
    if (showGolf) {
      setThemedSceneOverlay(<GolfFullScreenSceneBackdrop aria-hidden />);
      return () => setThemedSceneOverlay(null);
    }
    setThemedSceneOverlay(
      design.backdrop ? <GameBackdrop background={design.backdrop} /> : <OrderFullScreenSceneBackdrop aria-hidden />,
    );
    return () => setThemedSceneOverlay(null);
  }, [setThemedSceneOverlay, showInstructions, showGolf, design.backdrop]);

  const isGolfPhaseActive = showGolf || (gameComplete && golfEnabled && !golfDone);
  const endPopups = useEndScreenPopups(earnedPopups, gameComplete && !noContent && (!golfEnabled || golfDone));

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('yooz:order-golf-visibility', { detail: { active: isGolfPhaseActive } }));
    return () => {
      window.dispatchEvent(new CustomEvent('yooz:order-golf-visibility', { detail: { active: false } }));
    };
  }, [isGolfPhaseActive]);

  const inlineBackdrop = !setThemedSceneOverlay;

  const [dragInfo, setDragInfo] = useState<{
    index: number;
    startY: number;
    currentY: number;
    cardHeight: number;
    scale: number;
  } | null>(null);
  const didDragRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);

  const [tapIndex, setTapIndex] = useState<number | null>(null);

  const rounds = useMemo(() => {
    return settings.rounds || [];
  }, [settings.rounds]);
  const scoring = useMemo<OrderScoringRules>(
    () => settings.scoring || { firstAttemptPoints: 100, retryPoints: 50, speedBonus: false },
    [settings.scoring],
  );
  const hintPenalty = hintPenaltyPoints(scoring);
  const scoreAfterHint = Math.max(0, totalScore - (hint.hintUsed ? hintPenalty : 0));

  const initRound = useCallback((roundIdx: number) => {
    const round = rounds[roundIdx];
    if (!round) return;
    const correctOrder = round.cards;
    let shuffled = shuffleArray(correctOrder);
    let shuffleAttempts = 0;
    while (shuffled.length > 1 && shuffled.every((c, i) => c === correctOrder[i]) && shuffleAttempts < 20) {
      shuffled = shuffleArray(correctOrder);
      shuffleAttempts++;
    }
    setCards(shuffled);
    setCardStatuses(shuffled.map(() => 'neutral'));
    setRoundScore(0);
    setShowFeedback(null);
    setPlacedCount(null);
    setFirstTry(null);
    setAwaitingRetry(false);
    setChecked(false);
    setTapIndex(null);
    setDragInfo(null);

    if (scoring.timeLimitSeconds && scoring.timeLimitSeconds > 0) {
      setTimeLeft(scoring.timeLimitSeconds);
    } else {
      setTimeLeft(null);
    }
  }, [rounds, scoring]);

  currentRoundRef.current = currentRound;
  roundsRef.current = rounds;
  initRoundRef.current = initRound;

  const didInitRef = useRef(false);
  useEffect(() => {
    if (rounds.length === 0) {
      setNoContent(true);
      setGameComplete(true);
      return;
    }
    if (showInstructions) return;
    if (didInitRef.current) return;
    didInitRef.current = true;
    initRound(0);
  }, [showInstructions]);

  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0 || checked) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timeLeft === null, timeLeft === 0, checked]);

  useEffect(() => {
    if (timeLeft === 0 && !checked) {
      handleCheck();
    }
  }, [timeLeft]);

  const goToNextRound = () => {
    const next = currentRoundRef.current + 1;
    if (next >= roundsRef.current.length) {
      setGameComplete(true);
    } else {
      setCurrentRound(next);
      initRoundRef.current(next);
    }
  };

  const finishRound = (points: number, delayMs: number, popup?: SuccessPopupContent) => {
    setRoundScore(points);
    setTotalScore((prev) => prev + points);
    setAwaitingRetry(false);
    if (popup) setEarnedPopups((prev) => [...prev, popup]);
    if (delayMs > 0) setTimeout(goToNextRound, delayMs);
    else goToNextRound();
  };

  const popupFor = (round: OrderRound | undefined, allCorrect: boolean) => {
    const popup = round?.successPopup;
    if (!hasSuccessPopupContent(popup)) return undefined;
    return popup.showWhen === 'correct' && !allCorrect ? undefined : popup;
  };

  const handleCheck = () => {
    if (checked) return;
    setAttempts((prev) => prev + 1);
    const round = rounds[currentRound];
    if (!round) return;

    const placed = placedCorrectly(cards, round.cards);
    setCardStatuses(placed.map((ok) => (ok ? 'correct' : 'incorrect')));
    setChecked(true);
    setTapIndex(null);
    setDragInfo(null);
    if (timerRef.current) clearInterval(timerRef.current);

    const allCorrect = placed.every(Boolean);
    const isRetry = firstTry !== null;
    const points = (isRetry ? roundPoints(scoring, firstTry, placed) : roundPoints(scoring, placed))
      + (allCorrect ? speedBonusPoints(scoring, timeLeft) : 0);
    setPlacedCount({ placed: placed.filter(Boolean).length, total: placed.length });
    setShowFeedback(allCorrect ? 'correct' : 'incorrect');
    if (allCorrect) sounds.playCorrect();
    else sounds.playWrong();

    const canRetry = !allCorrect && !isRetry && scoring.allowRetry === true && timeLeft !== 0;
    if (canRetry) {
      if (design.isRedesigned) setTimeLeft(null);
      setFirstTry(placed);
      setRoundScore(points);
      setAwaitingRetry(true);
      if (!design.isRedesigned) hideFeedbackTimer.current = setTimeout(startRetry, RETRY_FEEDBACK_MS);
      return;
    }
    finishRound(points, GAME_CONSTANTS.FEEDBACK_DURATION_MS, popupFor(round, allCorrect));
  };

  const startRetry = () => {
    setAwaitingRetry(false);
    setTapIndex(null);
    setShowFeedback(null);
    setCardStatuses((prev) => prev.map((s) => (s === 'correct' ? 'correct' : 'neutral')));
    setChecked(false);
  };

  const handleFinish = () => {
    onComplete({
      score: scoreAfterHint + golfBonus,
      maxPossibleScore: maxOrderScore(scoring, rounds.length, golfEnabled),
      durationMs: Date.now() - gameStartTime.current,
      hintUsed: hint.hintUsed,
      hintPenalty: hint.hintUsed ? hintPenalty : 0,
      attempts,
    });
  };

  if (showInstructions) {
    return (
      <OrderPhaseRoot $inlineBackdrop={inlineBackdrop} className={design.className} style={design.style}>
        {design.styles}
        {!activityHeaderAudio && (
          <div style={{ position: 'relative', zIndex: 1 }}>
            <GameIntroHeaderBar>
              <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
                {sounds.isMuted ? '🔇' : '🔊'}
              </GameHeaderMuteButton>
            </GameIntroHeaderBar>
          </div>
        )}
        <IntroContainer>
          <IntroContent>
            <IntroTitle className="archive-sign">{game.name}</IntroTitle>

            <IntroWelcomeMidSpacer aria-hidden>
              <OrderWoodBlocksImage className="archive-blocks" src={design.isArchive ? ORDER_ARCHIVE_DOSSIER_URL : ORDER_WOOD_BLOCKS_URL} alt="" />
            </IntroWelcomeMidSpacer>

            <IntroDescStack>
              <IntroDescCard className="archive-paper">
                <IntroDescText>{settings.instructions?.trim() || t.instructions}</IntroDescText>
              </IntroDescCard>
              <IntroStartButton className="archive-action"
                onClick={() => { setShowInstructions(false); sounds.startBgMusic(); }}
              >
                {((game.settings as Record<string, unknown>).startButtonText as string)?.trim() || t.continue}
              </IntroStartButton>
            </IntroDescStack>
          </IntroContent>
        </IntroContainer>
      </OrderPhaseRoot>
    );
  }

  if (showGolf) {
    return (
      <OrderPhaseRoot>
        <GolfChallenge
          onComplete={(bonus) => { setGolfBonus(bonus); setShowGolf(false); setGolfDone(true); }}
          onSkip={() => { setGolfBonus(0); setShowGolf(false); setGolfDone(true); }}
        />
      </OrderPhaseRoot>
    );
  }

  if (gameComplete && (!golfEnabled || golfDone)) {
    if (noContent) {
      return null;
    }
    const finalScore = scoreAfterHint + golfBonus;
    return (
      <OrderPhaseRoot $inlineBackdrop={inlineBackdrop} className={design.className} style={design.style}>
        {design.styles}
        <FinishContainer>
          {!activityHeaderAudio && (
            <GameIntroHeaderBar>
              <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
                {sounds.isMuted ? '🔇' : '🔊'}
              </GameHeaderMuteButton>
            </GameIntroHeaderBar>
          )}
          <FinishContent style={{ justifyContent: 'space-between' }}>
            <IntroTitle className="archive-sign" style={{ marginBottom: 0 }}>{((game.settings as Record<string, unknown>).endTitle as string)?.trim() || t.gameComplete}</IntroTitle>

            <FinishStumpStage aria-hidden>
              <FinishStump className="archive-score">
                <StumpRingsSvg />
                <FinishScoreNumber>{finalScore}</FinishScoreNumber>
                <FinishScoreLabel>{t.points}</FinishScoreLabel>
              </FinishStump>
            </FinishStumpStage>

            <IntroStartButton className="archive-action" style={{ marginTop: 'auto', marginBottom: 'clamp(8px, 2vh, 20px)' }} onClick={endPopups.pending ? endPopups.showNow : handleFinish}>
              {((game.settings as Record<string, unknown>).endButtonText as string)?.trim() || t.continue}
            </IntroStartButton>
          </FinishContent>
          {endPopups.popup && <SuccessPopup popup={endPopups.popup} continueLabel={t.continue} onClose={endPopups.close} />}
        </FinishContainer>
      </OrderPhaseRoot>
    );
  }

  if (gameComplete && golfEnabled && !golfDone) {
    return (
      <OrderPhaseRoot $inlineBackdrop={inlineBackdrop} className={design.className} style={design.style}>
        {design.styles}
      <OrderContainer style={{ justifyContent: 'center' }}>
        <InstructionsCard className="archive-paper" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>⛳</div>
          <InstructionsTitle>{golfT.title}</InstructionsTitle>
          <InstructionsText>{golfT.disclaimer}</InstructionsText>
          <NatureCheckButton className="archive-action" onClick={() => setShowGolf(true)} style={{ marginTop: 20 }}>
            {golfT.continueBtn}
          </NatureCheckButton>
        </InstructionsCard>
      </OrderContainer>
      </OrderPhaseRoot>
    );
  }

  const round = rounds[currentRound];
  if (!round) return null;

  const retryAvailable = design.isRedesigned && awaitingRetry;
  const lockedSlots = cards.map((_, i) => firstTry?.[i] === true);

  const handlePointerDown = (index: number, e: React.PointerEvent) => {
    if ((checked && !retryAvailable) || lockedSlots[index]) return;
    const listEl = listRef.current;
    if (!listEl) return;
    const firstCard = listEl.children[0] as HTMLElement | undefined;
    if (!firstCard) return;
    const drawnHeight = firstCard.getBoundingClientRect().height;
    const scale = drawnHeight / firstCard.offsetHeight || 1;
    didDragRef.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragInfo({ index, startY: e.clientY, currentY: e.clientY, cardHeight: drawnHeight + 5 * scale, scale });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragInfo) return;
    const deltaY = e.clientY - dragInfo.startY;
    if (Math.abs(deltaY) > 5) didDragRef.current = true;
    setDragInfo({ ...dragInfo, currentY: e.clientY });
  };

  const handlePointerUp = () => {
    if (!dragInfo) return;
    const deltaY = dragInfo.currentY - dragInfo.startY;
    const shift = Math.round(deltaY / dragInfo.cardHeight);
    const fromIdx = dragInfo.index;
    const toIdx = freeTarget(lockedSlots, fromIdx, fromIdx + shift);

    if (didDragRef.current && fromIdx !== toIdx) {
      const newCards = moveSkippingLocked(cards, lockedSlots, fromIdx, toIdx);
      if (retryAvailable) startRetry();
      setCards(newCards);
      setCardStatuses(newCards.map((_, i) => lockedSlots[i] ? 'correct' : 'neutral'));
      setShowFeedback(null);
      setTapIndex(null);
    }
    setDragInfo(null);
  };

  const handleCardTap = (index: number) => {
    if ((checked && !retryAvailable) || didDragRef.current || lockedSlots[index]) return;
    if (tapIndex === null) {
      setTapIndex(index);
    } else if (tapIndex === index) {
      setTapIndex(null);
    } else {
      const newCards = [...cards];
      [newCards[tapIndex], newCards[index]] = [newCards[index], newCards[tapIndex]];
      if (retryAvailable) startRetry();
      setCards(newCards);
      setCardStatuses(newCards.map((_, i) => lockedSlots[i] ? 'correct' : 'neutral'));
      setTapIndex(null);
      setShowFeedback(null);
    }
  };

  const getCardDragStyle = (index: number): React.CSSProperties => {
    if (!dragInfo) return {};
    const deltaY = dragInfo.currentY - dragInfo.startY;
    if (index === dragInfo.index) {
      return {
        transform: `translateY(${deltaY / dragInfo.scale}px) scale(1.03)`,
        zIndex: 10,
        boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
        transition: 'box-shadow 0.15s ease',
      };
    }
    const shift = Math.round(deltaY / dragInfo.cardHeight);
    const targetIdx = freeTarget(lockedSlots, dragInfo.index, dragInfo.index + shift);
    const slots = cards.map((_, slot) => slot);
    const lands = moveSkippingLocked(slots, lockedSlots, dragInfo.index, targetIdx).indexOf(index);
    if (lands !== index) {
      return { transform: `translateY(${((lands - index) * dragInfo.cardHeight) / dragInfo.scale}px)`, transition: 'transform 0.15s ease' };
    }
    return { transition: 'transform 0.15s ease' };
  };

  return (
    <OrderPhaseRoot $inlineBackdrop={inlineBackdrop} className={design.className} style={design.style}>
      {design.styles}
    <OrderContainer>
      <FitToSpace contentKey={currentRound} whenTooLong="smallest">
      <OrderTopBar className="archive-meter">
        <OrderTopBarItem>
          {t.roundOf} {currentRound + 1} {t.of} {rounds.length}
        </OrderTopBarItem>
        {timeLeft !== null && (
          <OrderTopBarTimer critical={timeLeft <= GAME_CONSTANTS.TIMER_WARNING_SECONDS}>
            {t.timeLeft}: {timeLeft}s
          </OrderTopBarTimer>
        )}
        <OrderTopBarItem>
          {t.score}: {totalScore} {t.points}
        </OrderTopBarItem>
      </OrderTopBar>

      {round.title && (
        <OrderRoundBanner>
          <OrderRoundBannerText className="archive-sign" style={roundTitleStyle(round.title)}>{round.title}</OrderRoundBannerText>
        </OrderRoundBanner>
      )}

      {firstTry !== null && !checked && <SecondTryNote>{t.secondTryNote}</SecondTryNote>}

      {settings.hint?.enabled && (settings.hint.text || settings.hint.imageUrl) && !checked && (
        <NatureHintWrapper>
          <HintButton
            hintUsed={hint.hintUsed}
            useHintLabel={t.useHint}
            showHintLabel={t.showHint}
            onClick={hint.handleHintClick}
          />
        </NatureHintWrapper>
      )}

      <OrderCards
        listRef={listRef}
        cardCount={cards.length}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragInfo(null)}
      >
        {cards.map((card, index) => {
          const status = cardStatuses[index];
          const isDragging = dragInfo?.index === index;
          const isTapped = tapIndex === index;

          let borderColor = CARD_COLORS.neutral.border;
          let bgColor = CARD_COLORS.neutral.bg;

          if (status === 'correct') {
            borderColor = CARD_COLORS.correct.border;
            bgColor = CARD_COLORS.correct.bg;
          } else if (status === 'incorrect') {
            borderColor = CARD_COLORS.incorrect.border;
            bgColor = CARD_COLORS.incorrect.bg;
          } else if (isTapped) {
            borderColor = CARD_COLORS.tapped.border;
            bgColor = CARD_COLORS.tapped.bg;
          }

          return (
            <NatureCard
              className="archive-row"
              data-state={isTapped && (status === 'neutral' || retryAvailable) ? 'selected' : status}
              key={`${currentRound}-${index}`}
              borderColor={borderColor}
              bgColor={bgColor}
              isDragging={isDragging}
              roundComplete={(checked && !retryAvailable) || lockedSlots[index]}
              $designInk={status === 'neutral' && !isTapped}
              onPointerDown={(e) => handlePointerDown(index, e)}
              onClick={() => handleCardTap(index)}
              style={getCardDragStyle(index)}
            >
              <NatureCardNumber status={status}>
                {index + 1}
              </NatureCardNumber>
              <NatureCardText className="archive-card-text">{card}</NatureCardText>
              {design.isRedesigned && status !== 'neutral' ? (
                <strong aria-label={status === 'correct' ? t.correct : t.incorrect}>{status === 'correct' ? '✓' : '✕'}</strong>
              ) : !checked && (lockedSlots[index] ? (
                <NatureLockMark aria-label={t.lockedInPlace} title={t.lockedInPlace}><LockIcon /></NatureLockMark>
              ) : (
                <NatureDragHandle data-drag-handle>&#x2807;</NatureDragHandle>
              ))}
            </NatureCard>
          );
        })}
      </OrderCards>

      <OrderActionBar>
        <NatureCheckButton className="archive-action" onClick={retryAvailable ? startRetry : handleCheck}
          disabled={(checked && !retryAvailable) || timeLeft === 0}>
          {design.isRedesigned ? (awaitingRetry ? t.retryAction : t.checkOrder) : firstTry !== null ? t.lastCheck : t.checkAnswer}
        </NatureCheckButton>
      </OrderActionBar>
      </FitToSpace>

      {showFeedback && !retryAvailable && (
        <OrderFeedbackFloater>
          <OrderFeedbackContainer className="archive-feedback" variant={showFeedback === 'correct' ? 'correct' : awaitingRetry ? 'retry' : 'incorrect'}>
            {showFeedback === 'correct' ? (
              <OrderCorrectText>{t.correct}</OrderCorrectText>
            ) : (
              <>
                {awaitingRetry ? <OrderRetryText>{t.retryTitle}</OrderRetryText> : <OrderWrongText>{t.incorrect}</OrderWrongText>}
                {placedCount && (
                  <OrderPlacedText>
                    {t.placedOfTotal.replace('{placed}', String(placedCount.placed)).replace('{total}', String(placedCount.total))}
                  </OrderPlacedText>
                )}
                {awaitingRetry && <OrderRetryHow>{t.retryHow}</OrderRetryHow>}
              </>
            )}
            {roundScore > 0 && !awaitingRetry && (
              <OrderPointsBadge>+{roundScore} {t.points}</OrderPointsBadge>
            )}
          </OrderFeedbackContainer>
        </OrderFeedbackFloater>
      )}

      <HintModals
        hintText={settings.hint?.text}
        hintImageUrl={settings.hint?.imageUrl}
        showHintWarning={hint.showHintWarning}
        showHintText={hint.showHintText}
        onConfirm={hint.confirmHint}
        onDismissWarning={hint.dismissHintWarning}
        onDismissText={hint.dismissHintText}
        t={{ ...t, hintWarning: t.hintWarning.replace('{points}', String(hintPenalty)) }}
      />
    </OrderContainer>
    </OrderPhaseRoot>
  );
}

export default function OrderGame({ game, onComplete, activityCode, itemIndex, onSurveySubmit }: OrderGameProps) {
  const mode = (game.settings as unknown as OrderSettings).mode;
  if (mode === 'survey') {
    return (
      <OrderSurveyGame
        game={game}
        onComplete={onComplete}
        activityCode={activityCode}
        itemIndex={itemIndex}
        onSurveySubmit={onSurveySubmit}
      />
    );
  }
  return <OrderQuizGame game={game} onComplete={onComplete} />;
}
