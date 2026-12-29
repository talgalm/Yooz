import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { useRegisterActivityGameHeader, type ActivityGameHeaderPhase } from '../../../context/activityPlayingHeaderContext';
import { useThemedSceneOverlaySetter } from '../../../context/themedSceneOverlayContext';
import { useActivityGameDesign } from '../../../hooks/useActivityGameDesign';
import GameBackdrop from '../GameBackdrop';
import { texts } from './OrderGame.i18n';
import { shuffleArray } from '../../../utils/shuffleArray';
import { apiFetch } from '../../../utils/api';
import type { GameProps, GameResult } from '../types';
import {
  OrderFullScreenSceneBackdrop,
  OrderPhaseRoot,
  OrderContainer,
  OrderRoundBanner,
  OrderRoundBannerText,
  NatureCard,
  NatureCardNumber,
  NatureCardText,
  NatureDragHandle,
  OrderActionBar,
  NatureCheckButton,
  IntroContainer,
  IntroContent,
  IntroTitle,
  IntroWelcomeMidSpacer,
  IntroDescStack,
  IntroDescCard,
  IntroDescText,
  IntroStartButton,
  OrderWoodBlocksImage,
  ORDER_WOOD_BLOCKS_URL,
  ORDER_ARCHIVE_DOSSIER_URL,
} from './styled';
import OrderCards from './OrderCards';
import { roundTitleStyle } from './roundTitle';
import FitToSpace from '../../FitToSpace';

interface OrderRound {
  title?: string;
  cards: string[];
}

interface OrderSurveySettings {
  mode?: 'quiz' | 'survey';
  instructions?: string;
  rounds: OrderRound[];
}

export interface OrderSurveySubmitPayload {
  ranking: string[];
  items: string[];
  roundIndex: number;
  durationMs: number;
}

interface OrderSurveyGameProps extends GameProps {
  activityCode?: string;
  itemIndex?: number;
  onSurveySubmit?: (payload: OrderSurveySubmitPayload) => void | Promise<void>;
}

const NEUTRAL = { border: '#4a6572', bg: '#e3ebf3' };
const TAPPED = { border: '#2980b9', bg: '#dbeeff' };

export default function OrderSurveyGame({
  game,
  onComplete,
  activityCode,
  itemIndex,
  onSurveySubmit,
}: OrderSurveyGameProps) {
  const settings = game.settings as unknown as OrderSurveySettings;
  const t = useTranslations(texts);
  const round = settings.rounds?.[0];
  const referenceItems = round?.cards ?? [];

  const [showInstructions, setShowInstructions] = useState(true);
  const [cards, setCards] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [submittedRanking, setSubmittedRanking] = useState<string[]>([]);
  const [resultsRevealed, setResultsRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const gameStartTime = useRef(Date.now());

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

  const activityHeaderPhase: ActivityGameHeaderPhase = submitted
    ? 'finish'
    : showInstructions
      ? 'intro'
      : 'playing';
  useRegisterActivityGameHeader(false, activityHeaderPhase, false, () => {});

  const setThemedSceneOverlay = useThemedSceneOverlaySetter();
  const design = useActivityGameDesign(game.settings, 'order');
  useEffect(() => {
    if (!setThemedSceneOverlay) return;
    setThemedSceneOverlay(
      design.backdrop ? <GameBackdrop background={design.backdrop} /> : <OrderFullScreenSceneBackdrop aria-hidden />,
    );
    return () => setThemedSceneOverlay(null);
  }, [setThemedSceneOverlay, design.backdrop]);

  const inlineBackdrop = !setThemedSceneOverlay;

  const initCards = useCallback(() => {
    if (referenceItems.length === 0) return;
    let shuffled = shuffleArray(referenceItems);
    let attempts = 0;
    while (shuffled.length > 1 && shuffled.every((c, i) => c === referenceItems[i]) && attempts < 20) {
      shuffled = shuffleArray(referenceItems);
      attempts++;
    }
    setCards(shuffled);
    setTapIndex(null);
    setDragInfo(null);
  }, [referenceItems]);

  useEffect(() => {
    if (showInstructions) return;
    initCards();
  }, [showInstructions, initCards]);

  useEffect(() => {
    if (!activityCode || itemIndex === undefined) return;
    let cancelled = false;
    (async () => {
      try {
        const progress = await apiFetch<{
          itemResults?: Array<{ itemIndex: number; stationIndex?: number; metadata?: Record<string, unknown> }>;
        }>(`/api/activities/${activityCode}/my-progress`);
        if (cancelled) return;
        const matches = (progress.itemResults ?? []).filter((ir) => {
          if ((ir.stationIndex ?? ir.itemIndex) !== itemIndex) return false;
          return ir.metadata?.orderSurvey === true && Array.isArray(ir.metadata.ranking);
        });
        const last = matches[matches.length - 1];
        if (last?.metadata?.ranking) {
          const ranking = last.metadata.ranking as string[];
          setSubmittedRanking(ranking);
          setCards(ranking);
          setSubmitted(true);
        }
      } catch {
      }
    })();
    return () => { cancelled = true; };
  }, [activityCode, itemIndex]);

  useEffect(() => {
    if (!submitted || !activityCode) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const status = await apiFetch<{
          active: boolean;
          itemIndex: number | null;
          resultsRevealed: boolean;
        }>(`/api/activities/${activityCode}/order-survey/status`);
        if (cancelled) return;
        if (status.active && status.itemIndex === itemIndex && status.resultsRevealed) {
          setResultsRevealed(true);
        }
      } catch {
      }
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [submitted, activityCode, itemIndex]);

  const handleSubmit = async () => {
    if (submitted || submitting || cards.length === 0) return;
    setSubmitting(true);
    const payload: OrderSurveySubmitPayload = {
      ranking: [...cards],
      items: [...referenceItems],
      roundIndex: 0,
      durationMs: Date.now() - gameStartTime.current,
    };
    try {
      await onSurveySubmit?.(payload);
      setSubmittedRanking(payload.ranking);
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinue = () => {
    const result: GameResult = {
      score: 0,
      maxPossibleScore: 0,
      durationMs: Date.now() - gameStartTime.current,
      hintUsed: false,
      metadata: {
        orderSurvey: true,
        ranking: submittedRanking,
        items: referenceItems,
        roundIndex: 0,
      },
    };
    onComplete(result);
  };

  const handlePointerDown = (index: number, e: React.PointerEvent) => {
    if (submitted) return;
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
    if (!dragInfo || submitted) return;
    const deltaY = e.clientY - dragInfo.startY;
    if (Math.abs(deltaY) > 5) didDragRef.current = true;
    setDragInfo({ ...dragInfo, currentY: e.clientY });
  };

  const handlePointerUp = () => {
    if (!dragInfo || submitted) return;
    const deltaY = dragInfo.currentY - dragInfo.startY;
    const shift = Math.round(deltaY / dragInfo.cardHeight);
    const fromIdx = dragInfo.index;
    const toIdx = Math.max(0, Math.min(cards.length - 1, fromIdx + shift));
    if (didDragRef.current && fromIdx !== toIdx) {
      const newCards = [...cards];
      const [removed] = newCards.splice(fromIdx, 1);
      newCards.splice(toIdx, 0, removed);
      setCards(newCards);
      setTapIndex(null);
    }
    setDragInfo(null);
  };

  const handleCardTap = (index: number) => {
    if (submitted || didDragRef.current) return;
    if (tapIndex === null) setTapIndex(index);
    else if (tapIndex === index) setTapIndex(null);
    else {
      const newCards = [...cards];
      [newCards[tapIndex], newCards[index]] = [newCards[index], newCards[tapIndex]];
      setCards(newCards);
      setTapIndex(null);
    }
  };

  const getCardDragStyle = (index: number): React.CSSProperties => {
    if (!dragInfo || submitted) return {};
    const deltaY = dragInfo.currentY - dragInfo.startY;
    if (index === dragInfo.index) {
      return {
        transform: `translateY(${deltaY / dragInfo.scale}px) scale(1.03)`,
        zIndex: 10,
        boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
      };
    }
    const shift = Math.round(deltaY / dragInfo.cardHeight);
    const targetIdx = Math.max(0, Math.min(cards.length - 1, dragInfo.index + shift));
    const draggedFrom = dragInfo.index;
    if (draggedFrom < targetIdx && index > draggedFrom && index <= targetIdx) {
      return { transform: `translateY(-${dragInfo.cardHeight / dragInfo.scale}px)`, transition: 'transform 0.15s ease' };
    }
    if (draggedFrom > targetIdx && index < draggedFrom && index >= targetIdx) {
      return { transform: `translateY(${dragInfo.cardHeight / dragInfo.scale}px)`, transition: 'transform 0.15s ease' };
    }
    return { transition: 'transform 0.15s ease' };
  };

  if (showInstructions) {
    return (
      <OrderPhaseRoot $inlineBackdrop={inlineBackdrop} className={design.className} style={design.style}>
        {design.styles}
        <IntroContainer>
          <IntroContent>
            <IntroTitle className="archive-sign">{game.name}</IntroTitle>
            <IntroWelcomeMidSpacer aria-hidden>
              <OrderWoodBlocksImage className="archive-blocks" src={design.isArchive ? ORDER_ARCHIVE_DOSSIER_URL : ORDER_WOOD_BLOCKS_URL} alt="" />
            </IntroWelcomeMidSpacer>
            <IntroDescStack>
              <IntroDescCard className="archive-paper">
                <IntroDescText>{settings.instructions?.trim() || t.surveyInstructions}</IntroDescText>
              </IntroDescCard>
              <IntroStartButton className="archive-action" onClick={() => setShowInstructions(false)}>
                {((game.settings as Record<string, unknown>).startButtonText as string)?.trim() || t.continue}
              </IntroStartButton>
            </IntroDescStack>
          </IntroContent>
        </IntroContainer>
      </OrderPhaseRoot>
    );
  }

  if (!round || referenceItems.length < 2) return null;

  const displayCards = submitted ? submittedRanking : cards;

  return (
    <OrderPhaseRoot $inlineBackdrop={inlineBackdrop} className={design.className} style={design.style}>
      {design.styles}
      <OrderContainer>
        <FitToSpace contentKey={`${submitted}-${resultsRevealed}`} whenTooLong="smallest">
        {round.title && (
          <OrderRoundBanner>
            <OrderRoundBannerText className="archive-sign" style={roundTitleStyle(round.title)}>{round.title}</OrderRoundBannerText>
          </OrderRoundBanner>
        )}

        {submitted && (
          <IntroDescCard className="archive-paper" style={{ marginBottom: 12, textAlign: 'center' }}>
            <IntroDescText style={{ fontWeight: 600 }}>{t.surveySuccess}</IntroDescText>
            {!resultsRevealed && (
              <IntroDescText style={{ marginTop: 8, opacity: 0.75 }}>{t.waitingForResults}</IntroDescText>
            )}
          </IntroDescCard>
        )}

        {submitted && (
          <IntroDescText className="archive-paper" style={{ textAlign: 'center', marginBottom: 8, fontWeight: 700 }}>
            {t.yourRanking}
          </IntroDescText>
        )}

        <OrderCards
          listRef={listRef}
          cardCount={displayCards.length}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => setDragInfo(null)}
        >
          {displayCards.map((card, index) => {
            const isDragging = !submitted && dragInfo?.index === index;
            const isTapped = !submitted && tapIndex === index;
            const borderColor = isTapped ? TAPPED.border : NEUTRAL.border;
            const bgColor = isTapped ? TAPPED.bg : NEUTRAL.bg;

            return (
              <NatureCard
                className="archive-row"
                data-state={isTapped ? 'selected' : 'neutral'}
                key={`survey-${index}-${card}`}
                borderColor={borderColor}
                bgColor={bgColor}
                isDragging={isDragging}
                roundComplete={submitted}
                $designInk={!isTapped}
                onPointerDown={(e) => handlePointerDown(index, e)}
                onClick={() => handleCardTap(index)}
                style={getCardDragStyle(index)}
              >
                <NatureCardNumber status="neutral">{index + 1}</NatureCardNumber>
                <NatureCardText>{card}</NatureCardText>
                {!submitted && <NatureDragHandle data-drag-handle>&#x2807;</NatureDragHandle>}
              </NatureCard>
            );
          })}
        </OrderCards>

        <OrderActionBar>
          {!submitted ? (
            <NatureCheckButton className="archive-action" onClick={() => void handleSubmit()} disabled={submitting}>
              {t.submitRanking}
            </NatureCheckButton>
          ) : resultsRevealed ? (
            <NatureCheckButton className="archive-action" onClick={handleContinue}>{((game.settings as Record<string, unknown>).endButtonText as string)?.trim() || t.continueAfterResults}</NatureCheckButton>
          ) : null}
        </OrderActionBar>
        </FitToSpace>
      </OrderContainer>
    </OrderPhaseRoot>
  );
}
