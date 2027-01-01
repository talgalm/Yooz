import { useLayoutEffect, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useFrameTopInset } from '../../../context/stageTopInsetContext';
import { texts as machineTexts } from '../../stations/InvestigationStation.i18n';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { texts } from './TrueFalseGame.i18n';
import { useGameHint } from '../../../hooks/useGameHint';
import HintModals from '../HintModals';
import HintButton from '../HintButton';
import { GameProps, QuestionAnswerRecord, HintConfig, GAME_CONSTANTS } from '../types';
import { useGameSounds } from '../../../hooks/useGameSounds';
import { useGameDesign } from '../../../hooks/useGameDesign';
import { gameStyleOf } from '../../../utils/gameStyle';
import { parseGameDesign } from '../../../utils/gameDesign';
import { newLookDesign } from '../../../utils/newLookColors';
import { rayColorOf, RAYS_PLAY_SCENE, TRUE_FALSE_INTRO_SCENE, withBackdrop } from '../../../utils/sceneRays';
import { useRayBackdrop } from '../../../hooks/useRayBackdrop';
import GameBackdrop from '../GameBackdrop';
import { decodeJwtPayload } from '../../../utils/jwt';
import {
  useActivityPlayingHeaderHostActive,
  useRegisterActivityGameHeader,
  type ActivityGameHeaderPhase,
} from '../../../context/activityPlayingHeaderContext';
import { useThemedSceneOverlaySetter } from '../../../context/themedSceneOverlayContext';
import { GameIntroHeaderBar, GameHeaderMuteButton } from '../styled';
import {
  NatureContainer,
  TFHeader,
  TFHeaderLeft,
  TFHeaderRight,
  TFScoreBadge,
  TFProgressBadge,
  QuestionBanner,
  QuestionBannerText,
  StatementInstruction,
  TFTimerBadge,
  StatementStage,
  TrueOrFalsePrompt,
  NatureButtonRow,
  WrongButton,
  CorrectButton,
  FeedbackAboveButtons,
  FeedbackOverlayRoot,
  FeedbackOverlayCard,
  FeedbackExplanation,
  FeedbackNextButton,
  NatureCountdown,
  NatureCountdownBody,
  NatureCountdownLabel,
  NatureCountdownNumber,
  NatureMediaContainer,
  NatureMediaImage,
  IntroContainer,
  IntroFullScreenSceneBackdrop,
  PlayFullScreenSceneBackdrop,
  PlayPhaseRoot,
  IntroContent,
  IntroGameTitleSticker,
  IntroGameTitleLine,
  IntroWelcomeMidSpacer,
  IntroDescStack,
  IntroDescCard,
  IntroDescLine,
  IntroDescCustom,
  IntroStartButton,
  FinishContainer,
  FinishContent,
  FinishStumpStage,
  FinishStump,
  FinishScoreNumber,
  FinishScoreLabel,
} from './styled';

function CrossIcon() {
  return (
    <svg width="50" height="50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="6" y1="18" x2="18" y2="6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="50" height="50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CorrectMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" style={{ position: 'absolute', top: -2, right: -2 }}>
      <circle cx="14" cy="14" r="13" fill="#3d8b37" stroke="#fff" strokeWidth="2" />
      <polyline points="8,14 12,19 20,9" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WrongMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" style={{ position: 'absolute', top: -2, right: -2 }}>
      <circle cx="14" cy="14" r="13" fill="#c0392b" stroke="#fff" strokeWidth="2" />
      <line x1="9" y1="9" x2="19" y2="19" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="19" y1="9" x2="9" y2="19" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

interface TrueFalseStatement {
  text: string;
  isTrue: boolean;
  media?: string;
  instruction?: string;
  explanation?: string;
}

interface TrueFalseScoring {
  correctPoints: number;
  wrongPenalty: number;
  timeLimitSeconds: number;
}

interface TrueFalseSettings {
  startButtonText?: string;
  endTitle?: string;
  endButtonText?: string;
  instructions?: string;
  hint?: HintConfig;
  statements: TrueFalseStatement[];
  scoring: TrueFalseScoring;
  showCountdown?: boolean;
  feedbackDurationMs?: number;
}

const defaultScoring = { correctPoints: 10, wrongPenalty: 0, timeLimitSeconds: 10 };
const emptyStatements: TrueFalseStatement[] = [];
const FEEDBACK_POPUP_MS = 3000;

const PROGRESS_KEY_PREFIX = 'yooz_game_progress_';

function getProgressKey(gameId: string): string {
  try {
    const token = localStorage.getItem('yooz_token');
    if (token) {
      const payload = decodeJwtPayload<{ participantName?: string; activityCode?: string }>(token);
      const userId = `${payload.participantName || ''}_${payload.activityCode || ''}`;
      return PROGRESS_KEY_PREFIX + userId + '_' + gameId;
    }
  } catch {}
  return PROGRESS_KEY_PREFIX + gameId;
}

interface SavedGameProgress {
  nextIndex: number;
  totalScore: number;
  questionAnswers: QuestionAnswerRecord[];
  hintUsed: boolean;
  gameStartTime: number;
}

function loadGameProgress(gameId: string): SavedGameProgress | null {
  try {
    const raw = sessionStorage.getItem(getProgressKey(gameId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveGameProgress(gameId: string, data: SavedGameProgress) {
  try { sessionStorage.setItem(getProgressKey(gameId), JSON.stringify(data)); } catch {}
}

function clearGameProgress(gameId: string) {
  try { sessionStorage.removeItem(getProgressKey(gameId)); } catch {}
}

const FIXED_COLORS = {};

export default function TrueFalseGame({ game, onComplete }: GameProps) {
  const settings = game.settings as unknown as TrueFalseSettings;
  const t = useTranslations(texts);
  const gameHint = useGameHint(settings.hint);
  const sounds = useGameSounds();
  const { playCorrect, playWrong, playGameOver } = sounds;
  const gameStyle = gameStyleOf(game.settings);
  const design = useGameDesign(gameStyle === 'case47' ? FIXED_COLORS : game.settings);
  const machine = gameStyle !== 'classic';
  const machineColors = useMemo(
    () => (gameStyle === 'neutral' ? newLookDesign(parseGameDesign(game.settings.design)) : null),
    [gameStyle, game.settings.design],
  );
  const rayColor = machine ? null : rayColorOf(game.settings.design);
  const introBackdrop = useRayBackdrop(TRUE_FALSE_INTRO_SCENE, rayColor) ?? design.backdrop;
  const playBackdrop = useRayBackdrop(RAYS_PLAY_SCENE, rayColor) ?? design.backdrop;
  const introStyle = withBackdrop(design.style, introBackdrop);
  const playStyle = withBackdrop(design.style, playBackdrop);

  const gameStartTime = useRef(Date.now());
  const questionStartTime = useRef(Date.now());

  const scoring = settings.scoring || defaultScoring;
  const timed = scoring.timeLimitSeconds > 0;
  const feedbackDuration = settings.feedbackDurationMs || GAME_CONSTANTS.FEEDBACK_DURATION_MS;

  const statements = settings.statements || emptyStatements;

  const savedProgress = useRef(loadGameProgress(game._id));
  const isResuming = savedProgress.current !== null && savedProgress.current.nextIndex < statements.length;

  const introStickerLines = useMemo(() => {
    const lines = game.name
      ? game.name.split(/\n/).map((line) => line.trim()).filter(Boolean)
      : [];
    return lines.length > 0 ? lines : null;
  }, [game.name]);

  const [showInstructions, setShowInstructions] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const shownScore = Math.max(0, totalScore);
  const [gameComplete, setGameComplete] = useState(false);
  const [noContent, setNoContent] = useState(false);
  const [questionAnswers, setQuestionAnswers] = useState<QuestionAnswerRecord[]>([]);

  const [answered, setAnswered] = useState(false);
  const [userAnswer, setUserAnswer] = useState<boolean | null>(null);
  const [isCorrect, setIsCorrect] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  const [timeLeft, setTimeLeft] = useState<number>(scoring.timeLimitSeconds);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!zoomedImageUrl) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedImageUrl(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [zoomedImageUrl]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentIndexRef = useRef(currentIndex);
  const answeredRef = useRef(answered);

  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);
  useEffect(() => { answeredRef.current = answered; }, [answered]);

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
    sounds.toggleMute
  );

  const setThemedSceneOverlay = useThemedSceneOverlaySetter();

  useEffect(() => {
    if (!setThemedSceneOverlay || machine) return;
    const backdrop = showInstructions ? introBackdrop : playBackdrop;
    if (backdrop) {
      setThemedSceneOverlay(<GameBackdrop background={backdrop} />);
    } else if (showInstructions) {
      setThemedSceneOverlay(<IntroFullScreenSceneBackdrop aria-hidden />);
    } else {
      setThemedSceneOverlay(<PlayFullScreenSceneBackdrop aria-hidden />);
    }
    return () => setThemedSceneOverlay(null);
  }, [showInstructions, setThemedSceneOverlay, introBackdrop, playBackdrop, machine]);

  const playPhaseInlineBackdrop = !setThemedSceneOverlay;

  useEffect(() => {
    if (statements.length === 0) {
      setNoContent(true);
      setGameComplete(true);
    }
  }, [statements.length]);

  const startQuestion = useCallback(() => {
    if (feedbackHideTimerRef.current) {
      clearTimeout(feedbackHideTimerRef.current);
      feedbackHideTimerRef.current = null;
    }
    answeredRef.current = false;
    setAnswered(false);
    setUserAnswer(null);
    setIsCorrect(false);
    setShowFeedback(false);
    setTimeLeft(scoring.timeLimitSeconds);
    questionStartTime.current = Date.now();
  }, [scoring.timeLimitSeconds]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      startQuestion();
      return;
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown, startQuestion]);

  const timerExpired = timeLeft <= 0;
  useEffect(() => {
    if (!timed || countdown !== null || showInstructions || gameComplete || answered) return;
    if (timerExpired) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [countdown, showInstructions, gameComplete, answered, timed, timerExpired]);

  const advanceQuestion = useCallback(() => {
    const nextIndex = currentIndexRef.current + 1;
    if (nextIndex >= statements.length) {
      setGameComplete(true);
    } else {
      setCurrentIndex(nextIndex);
      startQuestion();
    }
  }, [statements.length, startQuestion]);

  const handleAnswer = useCallback((answer: boolean | null) => {
    if (answeredRef.current) return;
    answeredRef.current = true;
    setAnswered(true);
    setUserAnswer(answer);
    if (timerRef.current) clearInterval(timerRef.current);

    const statement = statements[currentIndexRef.current];
    if (!statement) return;

    let points = 0;
    let correct = false;

    if (answer !== null) {
      correct = answer === statement.isTrue;
      if (correct) {
        points = scoring.correctPoints;
      } else {
        points = -(scoring.wrongPenalty || 0);
      }
    }

    setIsCorrect(correct);
    setShowFeedback(true);
    setTotalScore((prev) => prev + points);

    setQuestionAnswers((prev) => [...prev, {
      questionIndex: currentIndexRef.current,
      questionText: statement.text,
      selectedAnswers: answer !== null ? [answer ? 1 : 0] : [],
      correctAnswers: [statement.isTrue ? 1 : 0],
      isCorrect: correct,
      pointsEarned: points,
      timeSpentMs: Date.now() - questionStartTime.current,
    }]);

    if (answer !== null) {
      if (correct) playCorrect();
      else playWrong();
    } else {
      playWrong();
    }

    if (machine || statement.explanation?.trim()) return;
    if (feedbackHideTimerRef.current) clearTimeout(feedbackHideTimerRef.current);
    feedbackHideTimerRef.current = setTimeout(() => {
      setShowFeedback(false);
      feedbackHideTimerRef.current = null;
    }, FEEDBACK_POPUP_MS);

    const advanceAfterMs = Math.max(feedbackDuration, FEEDBACK_POPUP_MS);
    feedbackTimerRef.current = setTimeout(advanceQuestion, advanceAfterMs);
  }, [statements, scoring, feedbackDuration, advanceQuestion, machine, playCorrect, playWrong]);

  useEffect(() => {
    if (timed && timeLeft === 0 && !answered && countdown === null && !showInstructions && !gameComplete) {
      handleAnswer(null);
    }
  }, [timeLeft, answered, countdown, showInstructions, gameComplete, timed, handleAnswer]);

  useEffect(() => {
    if (gameComplete && !noContent) {
      playGameOver();
    }
  }, [gameComplete, noContent, playGameOver]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (feedbackHideTimerRef.current) clearTimeout(feedbackHideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (questionAnswers.length === 0 || gameComplete) return;
    saveGameProgress(game._id, {
      nextIndex: questionAnswers.length,
      totalScore,
      questionAnswers,
      hintUsed: gameHint.hintUsed,
      gameStartTime: gameStartTime.current,
    });
  }, [questionAnswers, totalScore, gameComplete, game._id, gameHint.hintUsed]);

  useEffect(() => {
    if (gameComplete) clearGameProgress(game._id);
  }, [gameComplete, game._id]);

  const handleFinish = () => {
    const maxPossible = statements.length * scoring.correctPoints;
    onComplete({
      score: gameHint.applyHintPenalty(shownScore),
      maxPossibleScore: maxPossible,
      durationMs: Date.now() - gameStartTime.current,
      hintUsed: gameHint.hintUsed,
      questionAnswers,
    });
  };

  const beginGame = () => {
    setShowInstructions(false);
    sounds.startBgMusic();

    const saved = savedProgress.current;
    if (saved && saved.nextIndex < statements.length) {
      setCurrentIndex(saved.nextIndex);
      setTotalScore(saved.totalScore);
      setQuestionAnswers(saved.questionAnswers);
      gameStartTime.current = saved.gameStartTime;
      if (saved.hintUsed) gameHint.forceHintUsed();
      savedProgress.current = null;
      startQuestion();
      return;
    }

    if (settings.showCountdown !== false) {
      setCountdown(3);
    } else {
      startQuestion();
    }
  };

  const hintModals = (
    <HintModals
      hintText={settings.hint?.text}
      hintImageUrl={settings.hint?.imageUrl}
      showHintWarning={gameHint.showHintWarning}
      showHintText={gameHint.showHintText}
      onConfirm={gameHint.confirmHint}
      onDismissWarning={gameHint.dismissHintWarning}
      onDismissText={gameHint.dismissHintText}
      t={t}
    />
  );

  const frame = useRef<HTMLIFrameElement>(null);
  const sendInset = useFrameTopInset(frame, 'yooz:investigation:inset');
  const labels = useTranslations(machineTexts);
  const { lang, dir } = useLang();
  const stage = showInstructions ? 'intro' : gameComplete ? 'results'
    : countdown !== null ? 'countdown' : answered ? 'feedback' : 'question';

  function syncMachine() {
    const statement = statements[currentIndex];
    frame.current?.contentWindow?.postMessage({
      type: 'yooz:tf:state', stage, count: statements.length, index: currentIndex,
      name: game.name || t.gameTitle, labels, lang, dir, backdrop: machineColors?.backdrop ?? null,
      theme: gameStyle === 'case47' ? 'case47' : 'neutral',
      designVars: machineColors?.cssVars ?? null,
      instructions: settings.instructions || (timed ? t.defaultInstructionLines : t.defaultInstructionLinesUntimed).join(' '),
      start: isResuming ? t.continue : settings.startButtonText || t.start,
      finish: settings.endButtonText || t.continue,
      endTitle: settings.endTitle || t.gameComplete,
      countdown, ready: t.getReady,
      score: (gameComplete ? gameHint.applyHintPenalty(shownScore) : shownScore) + ' ' + t.pointsFull,
      seconds: timed ? timeLeft : null,
      yes: t.true, no: t.false,
      question: statement?.text, instruction: statement?.instruction, media: statement?.media,
      userAnswer, isCorrect, feedbackDuration,
      feedback: userAnswer === null ? t.timeUp : isCorrect ? t.correct : t.missed,
      explanation: answered ? statement.explanation?.trim() : undefined, next: t.continue,
      solution: answered ? `${t.solution} · ${statement.isTrue ? t.true : t.false}` : undefined,
    }, window.location.origin);
  }

  useLayoutEffect(() => {
    if (!machine || !frame.current) return;
    function receive(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow ||
          event.data?.type !== 'yooz:tf:action') return;
      const { action, index, answer } = event.data;
      if (action === 'ready') syncMachine();
      if (action === 'start' && stage === 'intro') beginGame();
      if (index !== currentIndex) return;
      if (action === 'answer' && stage === 'question' && typeof answer === 'boolean') handleAnswer(answer);
      if (action === 'advance' && stage === 'feedback') advanceQuestion();
      if (action === 'finish' && stage === 'results') handleFinish();
    }
    window.addEventListener('message', receive);
    syncMachine();
    return () => window.removeEventListener('message', receive);
  });

  if (machine && statements.length) {
    return (
      <div style={{ ...design.style, position: 'relative', display: 'flex', flexDirection: 'column', height: '100%', width: '100%', minHeight: 0 }}>
        <iframe ref={frame} title={t.gameTitle} src="/assets/games/investigation/index.html?mode=trueFalse"
          onLoad={() => { syncMachine(); sendInset(); }} style={{ border: 0, flex: 1, width: '100%', minHeight: 0 }} />
        {!activityHeaderAudio && (
          <div style={{ position: 'absolute', top: 8, right: 8 }}>
            <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
              {sounds.isMuted ? '🔇' : '🔊'}
            </GameHeaderMuteButton>
          </div>
        )}
        {settings.hint?.enabled && (settings.hint.text || settings.hint.imageUrl) && (stage === 'question' || stage === 'feedback') && (
          <div style={{ textAlign: 'center', visibility: answered ? 'hidden' : 'visible' }}>
            <HintButton hintUsed={gameHint.hintUsed} useHintLabel={t.useHint}
              showHintLabel={t.showHint} onClick={gameHint.handleHintClick} />
          </div>
        )}
        {hintModals}
      </div>
    );
  }

  if (showInstructions) {
    return (
      <IntroContainer $externalBackdrop={Boolean(setThemedSceneOverlay)} style={introStyle}>
        {!activityHeaderAudio && (
          <GameIntroHeaderBar>
            <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
              {sounds.isMuted ? '🔇' : '🔊'}
            </GameHeaderMuteButton>
          </GameIntroHeaderBar>
        )}
        <IntroContent>
          <IntroGameTitleSticker dir="auto">
            {introStickerLines ? (
              introStickerLines.map((line, i) => (
                <IntroGameTitleLine key={i}>{line}</IntroGameTitleLine>
              ))
            ) : (
              <>
                <IntroGameTitleLine>{t.gameTitleLine1}</IntroGameTitleLine>
                <IntroGameTitleLine>{t.gameTitleLine2}</IntroGameTitleLine>
              </>
            )}
          </IntroGameTitleSticker>

          <IntroWelcomeMidSpacer aria-hidden />

          <IntroDescStack>
            <IntroDescCard>
              {settings.instructions?.trim() ? (
                <IntroDescCustom>{settings.instructions.trim()}</IntroDescCustom>
              ) : (
                (timed ? t.defaultInstructionLines : t.defaultInstructionLinesUntimed).map((line, i) => (
                  <IntroDescLine key={i}>{line}</IntroDescLine>
                ))
              )}
            </IntroDescCard>
            <IntroStartButton type="button" $overlap onClick={beginGame}>
              {isResuming ? t.continue : ((game.settings as Record<string, unknown>).startButtonText as string)?.trim() || t.start}
            </IntroStartButton>
          </IntroDescStack>

        </IntroContent>
      </IntroContainer>
    );
  }

  if (countdown !== null) {
    return (
      <PlayPhaseRoot $inlineBackdrop={playPhaseInlineBackdrop} style={playStyle}>
        <NatureCountdown>
          {!activityHeaderAudio && (
            <GameIntroHeaderBar>
              <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
                {sounds.isMuted ? '🔇' : '🔊'}
              </GameHeaderMuteButton>
            </GameIntroHeaderBar>
          )}
          <NatureCountdownBody>
            <NatureCountdownLabel>{t.getReady}</NatureCountdownLabel>
            <NatureCountdownNumber key={countdown}>{countdown}</NatureCountdownNumber>
          </NatureCountdownBody>
        </NatureCountdown>
      </PlayPhaseRoot>
    );
  }

  if (gameComplete) {
    if (noContent) return null;
    return (
      <PlayPhaseRoot $inlineBackdrop={playPhaseInlineBackdrop} style={playStyle}>
        <FinishContainer>
          {!activityHeaderAudio && (
            <GameIntroHeaderBar>
              <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
                {sounds.isMuted ? '🔇' : '🔊'}
              </GameHeaderMuteButton>
            </GameIntroHeaderBar>
          )}
          <FinishContent $stumpCentered>
          <IntroGameTitleSticker dir="auto">
            <IntroGameTitleLine>{((game.settings as Record<string, unknown>).endTitle as string)?.trim() || t.gameComplete}</IntroGameTitleLine>
          </IntroGameTitleSticker>

          <FinishStumpStage aria-hidden>
            <FinishStump>
              <FinishScoreNumber>{gameHint.applyHintPenalty(shownScore)}</FinishScoreNumber>
              <FinishScoreLabel>{t.pointsFull}</FinishScoreLabel>
            </FinishStump>
          </FinishStumpStage>

          <IntroStartButton type="button" $pinBottom onClick={handleFinish}>
            {((game.settings as Record<string, unknown>).endButtonText as string)?.trim() || t.continue}
          </IntroStartButton>
        </FinishContent>
        </FinishContainer>
      </PlayPhaseRoot>
    );
  }

  const statement = statements[currentIndex];
  if (!statement) return null;

  const explanation = statement.explanation?.trim();
  const timerCritical = timeLeft <= GAME_CONSTANTS.TIMER_CRITICAL_SECONDS;
  const feedbackVariant = userAnswer === null ? 'timeout' : isCorrect ? 'correct' : 'incorrect';
  const feedbackText = userAnswer === null
    ? t.timeUp
    : isCorrect
      ? `${t.correct} +${scoring.correctPoints} ${t.points}`
      : t.incorrect;

  return (
    <PlayPhaseRoot $inlineBackdrop={playPhaseInlineBackdrop} style={playStyle}>
      <NatureContainer>
      <TFHeader>
        <TFHeaderLeft>
          <TFScoreBadge>{shownScore} {t.points}</TFScoreBadge>
          {!activityHeaderAudio && (
            <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
              {sounds.isMuted ? '🔇' : '🔊'}
            </GameHeaderMuteButton>
          )}
        </TFHeaderLeft>
        <TFHeaderRight>
          <TFProgressBadge>{currentIndex + 1}/{statements.length}</TFProgressBadge>
        </TFHeaderRight>
      </TFHeader>

      <StatementStage $centered={!statement.media}>
        {timed && (
          <TFTimerBadge critical={timerCritical} role="timer" aria-label={`${t.timeLeft}: ${timeLeft}`}>
            {timeLeft}
          </TFTimerBadge>
        )}

        <QuestionBanner key={currentIndex} $roomy={!statement.media}>
          <QuestionBannerText $roomy={!statement.media}>{statement.text}</QuestionBannerText>
          {statement.instruction?.trim() && (
            <StatementInstruction $roomy={!statement.media}>{statement.instruction.trim()}</StatementInstruction>
          )}
        </QuestionBanner>

        {statement.media ? (
          <NatureMediaContainer>
            <NatureMediaImage
              src={statement.media}
              alt=""
              onClick={() => setZoomedImageUrl(statement.media!)}
            />
          </NatureMediaContainer>
        ) : (
          <TrueOrFalsePrompt key={`prompt-${currentIndex}`}>{t.trueOrFalse}</TrueOrFalsePrompt>
        )}
      </StatementStage>

      {zoomedImageUrl && createPortal(
        <div
          onClick={() => setZoomedImageUrl(null)}
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.92)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            cursor: 'zoom-out',
            padding: 16,
          }}
        >
          <button
            type="button"
            aria-label="Close"
            onClick={(e) => { e.stopPropagation(); setZoomedImageUrl(null); }}
            style={{
              position: 'absolute',
              top: 16,
              right: 16,
              width: 44,
              height: 44,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.15)',
              color: '#fff',
              fontSize: 28,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
            }}
          >×</button>
          <img
            src={zoomedImageUrl}
            alt=""
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8, cursor: 'default' }}
          />
        </div>,
        document.body
      )}

      {settings.hint?.enabled && (settings.hint.text || settings.hint.imageUrl) && (
        <div
          style={{
            visibility: answered ? 'hidden' : 'visible',
            pointerEvents: answered ? 'none' : 'auto',
          }}
          aria-hidden={answered ? true : undefined}
        >
          <HintButton
            hintUsed={gameHint.hintUsed}
            useHintLabel={t.useHint}
            showHintLabel={t.showHint}
            onClick={gameHint.handleHintClick}
          />
        </div>
      )}

      {showFeedback && explanation &&
        createPortal(
          <FeedbackOverlayRoot aria-live="polite">
            <FeedbackOverlayCard $withExplanation variant={feedbackVariant}>
              {feedbackText}
              <FeedbackExplanation dir="auto">{explanation}</FeedbackExplanation>
              <FeedbackNextButton type="button" onClick={advanceQuestion}>{t.continue}</FeedbackNextButton>
            </FeedbackOverlayCard>
          </FeedbackOverlayRoot>,
          document.body
        )}

      <NatureButtonRow>
        {showFeedback && !explanation && (
          <FeedbackAboveButtons aria-live="polite">
            <FeedbackOverlayCard variant={feedbackVariant}>{feedbackText}</FeedbackOverlayCard>
          </FeedbackAboveButtons>
        )}
        <WrongButton
          answered={answered}
          isCorrectAnswer={answered && !statement.isTrue}
          wasSelected={answered && userAnswer === false && statement.isTrue}
          onClick={() => !answered && handleAnswer(false)}
          disabled={answered}
        >
          <CrossIcon />
          {answered && !statement.isTrue && <CorrectMark />}
          {answered && userAnswer === false && statement.isTrue && <WrongMark />}
        </WrongButton>

        <CorrectButton
          answered={answered}
          isCorrectAnswer={answered && statement.isTrue}
          wasSelected={answered && userAnswer === true && !statement.isTrue}
          onClick={() => !answered && handleAnswer(true)}
          disabled={answered}
        >
          <CheckIcon />
          {answered && statement.isTrue && <CorrectMark />}
          {answered && userAnswer === true && !statement.isTrue && <WrongMark />}
        </CorrectButton>
      </NatureButtonRow>

      {hintModals}
      </NatureContainer>
    </PlayPhaseRoot>
  );
}
