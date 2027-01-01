import { useState, useEffect, useRef, useCallback, useMemo, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useActivityGameDesign } from '../../../hooks/useActivityGameDesign';
import { StageContainer, StageScroll, StageQuestion, StageAnswers, HelpersInButtonPlace, Choice, GoldButton } from './stageStyled';
import { StageHud, StageScene, StageWelcome } from './Stage';
import GameBackdrop from '../GameBackdrop';
import { rayColorOf, RAYS_PLAY_SCENE, TRIVIA_INTRO_SCENE } from '../../../utils/sceneRays';
import { useRayBackdrop } from '../../../hooks/useRayBackdrop';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './TriviaGame.i18n';
import { shuffleArray } from '../../../utils/shuffleArray';
import { decodeJwtPayload } from '../../../utils/jwt';
import { useGameHint } from '../../../hooks/useGameHint';
import { useEndScreenPopups } from '../../../hooks/useEndScreenPopups';
import HintModals from '../HintModals';
import HintButton from '../HintButton';
import SuccessPopup, { hasSuccessPopupContent, type SuccessPopupContent } from '../SuccessPopup';
import { GameProps, QuestionAnswerRecord, HintConfig, GAME_CONSTANTS } from '../types';
import { useGameSounds } from '../../../hooks/useGameSounds';
import {
  useActivityPlayingHeaderHostActive,
  useRegisterActivityGameHeader,
  type ActivityGameHeaderPhase,
} from '../../../context/activityPlayingHeaderContext';
import { useThemedSceneOverlaySetter } from '../../../context/themedSceneOverlayContext';
import { GameIntroHeaderBar, GameHeaderMuteButton } from '../styled';
import FitToSpace, { FIT_SCROLLER } from '../../FitToSpace';
import { correctAnswerCount, toggleCapped, triviaQuestionMax } from './triviaScoring';
import { fitSideBySide } from './answerLayout';
import {
  IntroContainer,
  IntroContent,
  IntroTitle,
  IntroDescStack,
  IntroDescCard,
  IntroDescText,
  IntroStartButton,
  IntroWelcomeMidSpacer,
  TriviaIntroFullScreenSceneBackdrop,
  TriviaPlayFullScreenSceneBackdrop,
  TriviaContainer,
  TopBar,
  TopBarItem,
  TopBarTimer,
  TriviaMainScroll,
  TriviaScrollArea,
  ScrollMoreHint,
  TriviaBottomBar,
  QuestionBox,
  QuestionContent,
  QuestionHintText,
  HintSpacer,
  HelperLifelineRow,
  HelperLifelineSpacer,
  HelperLifelineCaption,
  HelperLifelineButton,
  AnswerGrid,
  AnswerButton,
  ActionButton,
  FeedbackOverlayRoot,
  FeedbackOverlayCard,
  TriviaExplanationList,
  TriviaExplanation,
  NatureMediaContainer,
  NatureMediaImage,
  NatureMediaSpacer,
  MediaZoomBadge,
  MediaFullscreenOverlay,
  MediaFullscreenImg,
  MediaFullscreenClose,
  FinishContainer,
  FinishContent,
  FinishTitleBanner,
  FinishStumpStage,
  FinishStump,
  FinishScoreNumber,
  FinishScoreLabel,
  FinishContinueButton,
} from './styled';

interface TriviaAnswer {
  text: string;
  isCorrect: boolean;
  explanation?: string;
}

interface TriviaQuestion {
  text: string;
  hint?: string;
  media?: string;
  answers: TriviaAnswer[];
  successPopup?: SuccessPopupContent;
}


interface TriviaScoring {
  correctAnswerPoints: number;
  wrongAnswerPenalty: number;
  timeLimitSeconds?: number;
}

interface TriviaSettings {
  instructions?: string;
  hint?: HintConfig;
  questions: TriviaQuestion[];
  scoring: TriviaScoring;
  shuffleAnswers?: boolean;
  triviaMode?: 'classic' | 'stage';
  includeHelpers?: boolean;
  multiChoice?: boolean;
  multiChoiceMax?: number;
}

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

interface SavedTriviaProgress {
  nextIndex: number;
  totalScore: number;
  questionAnswers: QuestionAnswerRecord[];
  hintUsed: boolean;
  helperHalfUsed: boolean;
  helperThreeQuartersUsed: boolean;
  gameStartTime: number;
}

function loadTriviaProgress(gameId: string): SavedTriviaProgress | null {
  try {
    const raw = sessionStorage.getItem(getProgressKey(gameId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveTriviaProgress(gameId: string, data: SavedTriviaProgress) {
  try { sessionStorage.setItem(getProgressKey(gameId), JSON.stringify(data)); } catch {}
}

function clearTriviaProgress(gameId: string) {
  try { sessionStorage.removeItem(getProgressKey(gameId)); } catch {}
}

interface CompletedTriviaResult {
  score: number;
  maxPossibleScore: number;
  durationMs: number;
  hintUsed: boolean;
  questionAnswers: QuestionAnswerRecord[];
}

function getCompletedKey(gameId: string): string {
  try {
    const token = localStorage.getItem('yooz_token');
    if (token) {
      const payload = decodeJwtPayload<{ participantName?: string; activityCode?: string }>(token);
      const userId = `${payload.participantName || ''}_${payload.activityCode || ''}`;
      return PROGRESS_KEY_PREFIX + 'done_' + userId + '_' + gameId;
    }
  } catch {}
  return PROGRESS_KEY_PREFIX + 'done_' + gameId;
}

function saveCompletedResult(gameId: string, result: CompletedTriviaResult) {
  try { sessionStorage.setItem(getCompletedKey(gameId), JSON.stringify(result)); } catch {}
}

function loadCompletedResult(gameId: string): CompletedTriviaResult | null {
  try {
    const raw = sessionStorage.getItem(getCompletedKey(gameId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function clearCompletedResult(gameId: string) {
  try { sessionStorage.removeItem(getCompletedKey(gameId)); } catch {}
}

function canApplyLifeline(
  answers: TriviaAnswer[],
  alreadyEliminated: Set<number>,
  targetVisible: number
): boolean {
  const visibleIndices = answers.map((_, i) => i).filter((i) => !alreadyEliminated.has(i));
  const visibleCount = visibleIndices.length;
  if (visibleCount <= targetVisible) return false;
  const numCorrect = visibleIndices.filter((i) => answers[i].isCorrect).length;
  const numWrong = visibleCount - numCorrect;
  if (targetVisible < numCorrect) return false;
  const needRemove = visibleCount - targetVisible;
  return numWrong >= needRemove;
}

function pickWrongIndicesToEliminate(
  answers: TriviaAnswer[],
  alreadyEliminated: Set<number>,
  targetVisible: number
): number[] {
  const visibleIndices = answers.map((_, i) => i).filter((i) => !alreadyEliminated.has(i));
  const visibleCount = visibleIndices.length;
  if (visibleCount <= targetVisible) return [];
  const needRemove = visibleCount - targetVisible;
  const wrongVisible = visibleIndices.filter((i) => !answers[i].isCorrect);
  if (wrongVisible.length < needRemove) return [];
  const shuffled = shuffleArray([...wrongVisible]);
  return shuffled.slice(0, needRemove);
}

interface SceneDesign {
  backdrop: string | null;
  isRedesigned: boolean;
  stageColor: string | null;
  style: CSSProperties;
}

function sceneBackdrop({ backdrop, isRedesigned, stageColor, style }: SceneDesign, rays: string | null, intro: boolean) {
  if (rays) return <GameBackdrop background={rays} />;
  if (backdrop) return <GameBackdrop background={backdrop} />;
  if (isRedesigned) return <StageScene playing={!intro} color={stageColor} style={style} />;
  return intro ? <TriviaIntroFullScreenSceneBackdrop aria-hidden /> : <TriviaPlayFullScreenSceneBackdrop aria-hidden />;
}

export default function TriviaGame({ game, onComplete }: GameProps) {
  const [completedOnMount] = useState<CompletedTriviaResult | null>(() => {
    const r = loadCompletedResult(game._id);
    if (r) clearCompletedResult(game._id);
    return r;
  });

  useEffect(() => {
    if (completedOnMount) {
      onComplete(completedOnMount);
    }
  }, []);

  const settings = game.settings as unknown as TriviaSettings;
  const t = useTranslations(texts);
  const gameHint = useGameHint(settings.hint);
  const sounds = useGameSounds({
    correct: '/sounds/correct1.mp3',
    wrong: '/sounds/fail.wav',
    gameOver: '/sounds/success.wav',
    bgMusic: '/sounds/backgtound-music.mp3',
  });

  const gameStartTime = useRef(Date.now());
  const questionStartTime = useRef(Date.now());

  const allQuestions = settings.questions || [];
  const scoring = settings.scoring || {
    correctAnswerPoints: 10,
    wrongAnswerPenalty: 0,
    timeLimitSeconds: 10,
  };

  const questions = allQuestions;

  const savedProgress = useRef(loadTriviaProgress(game._id));
  const isResuming = savedProgress.current !== null && savedProgress.current.nextIndex < questions.length;

  const processedQuestions = useMemo(() => {
    return questions.map((q) => ({
      ...q,
      answers: settings.shuffleAnswers !== false ? shuffleArray(q.answers) : q.answers,
    }));
  }, [questions, settings.shuffleAnswers]);

  const [showInstructions, setShowInstructions] = useState(true);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Set<number>>(new Set());
  const [checked, setChecked] = useState(false);
  const [questionScore, setQuestionScore] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [gameComplete, setGameComplete] = useState(false);
  const [noContent, setNoContent] = useState(false);
  const [questionAnswers, setQuestionAnswers] = useState<QuestionAnswerRecord[]>([]);
  const [helperHalfUsed, setHelperHalfUsed] = useState(false);
  const [helperThreeQuartersUsed, setHelperThreeQuartersUsed] = useState(false);
  const [eliminatedIndices, setEliminatedIndices] = useState<Set<number>>(() => new Set());
  const earnedPopups = useMemo(() => questionAnswers.flatMap((answer): SuccessPopupContent[] => {
    const popup = processedQuestions[answer.questionIndex]?.successPopup;
    return hasSuccessPopupContent(popup) && (answer.isCorrect || popup.showWhen !== 'correct') ? [popup] : [];
  }), [questionAnswers, processedQuestions]);
  const endPopups = useEndScreenPopups(earnedPopups, gameComplete && !noContent);

  const [mediaFullscreen, setMediaFullscreen] = useState(false);
  const [mediaPanning, setMediaPanning] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const explanationsRef = useRef<HTMLDivElement | null>(null);

  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activityHeaderAudio = useActivityPlayingHeaderHostActive();
  const setThemedSceneOverlay = useThemedSceneOverlaySetter();
  const design = useActivityGameDesign(game.settings, 'trivia');
  const { backdrop, isRedesigned: stage, stageColor, style: designStyle } = design;
  const rayColor = stage ? null : rayColorOf(game.settings.design);
  const introRays = useRayBackdrop(TRIVIA_INTRO_SCENE, rayColor);
  const playRays = useRayBackdrop(RAYS_PLAY_SCENE, rayColor);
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

  useEffect(() => {
    if (!setThemedSceneOverlay) return;
    const scene = { backdrop, isRedesigned: stage, stageColor, style: designStyle };
    setThemedSceneOverlay(sceneBackdrop(scene, showInstructions ? introRays : playRays, showInstructions));
    return () => setThemedSceneOverlay(null);
  }, [setThemedSceneOverlay, showInstructions, backdrop, stageColor, designStyle, introRays, playRays, stage]);

  const initQuestion = useCallback((_qi: number) => {
    setSelectedAnswers(new Set());
    setChecked(false);
    setQuestionScore(0);
    setEliminatedIndices(new Set());
    questionStartTime.current = Date.now();
    if (scoring.timeLimitSeconds && scoring.timeLimitSeconds > 0) {
      setTimeLeft(scoring.timeLimitSeconds);
    } else {
      setTimeLeft(null);
    }
  }, [scoring]);

  const didInitRef = useRef(false);
  useEffect(() => {
    if (questions.length === 0) {
      setNoContent(true);
      setGameComplete(true);
      return;
    }
    if (showInstructions) return;
    if (didInitRef.current) return;
    didInitRef.current = true;
    initQuestion(0);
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

  useEffect(() => {
    setMediaFullscreen(false);
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [currentQuestion, showInstructions]);

  useEffect(() => {
    if (!mediaFullscreen) setMediaPanning(false);
  }, [mediaFullscreen]);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const update = () => {
      setCanScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [showInstructions, currentQuestion, checked, eliminatedIndices]);

  useEffect(() => {
    if (!checked) return;
    const id = window.setTimeout(() => {
      explanationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 1100);
    return () => clearTimeout(id);
  }, [checked, currentQuestion]);

  useEffect(() => {
    if (!mediaFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMediaFullscreen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mediaFullscreen]);

  const applyLifeline = (targetVisible: 2 | 3, kind: 'half' | 'threeQuarters') => {
    if (checked) return;
    if (kind === 'half' && helperHalfUsed) return;
    if (kind === 'threeQuarters' && helperThreeQuartersUsed) return;
    const q = processedQuestions[currentQuestion];
    if (!q || !canApplyLifeline(q.answers, eliminatedIndices, targetVisible)) return;
    const toEliminate = pickWrongIndicesToEliminate(q.answers, eliminatedIndices, targetVisible);
    if (toEliminate.length === 0) return;
    setEliminatedIndices((prev) => {
      const next = new Set(prev);
      toEliminate.forEach((i) => next.add(i));
      return next;
    });
    if (kind === 'half') setHelperHalfUsed(true);
    else setHelperThreeQuartersUsed(true);
    setSelectedAnswers((prev) => {
      const next = new Set(prev);
      toEliminate.forEach((i) => next.delete(i));
      return next;
    });
  };

  const isMultiChoice = settings.multiChoice === true;

  const toggleAnswer = (index: number) => {
    if (checked) return;
    if (eliminatedIndices.has(index)) return;
    if (!isMultiChoice) {
      if (stage) {
        if (timeLeft === 0) return;
        const selection = new Set([index]);
        setSelectedAnswers(selection);
        handleCheck(selection);
        return;
      }
      setSelectedAnswers((prev) => {
        if (prev.has(index)) return new Set<number>();
        return new Set<number>([index]);
      });
      return;
    }
    const cap = correctAnswerCount(processedQuestions[currentQuestion]?.answers ?? []);
    setSelectedAnswers((prev) => toggleCapped(prev, index, cap));
  };

  const handleCheck = (selection = selectedAnswers) => {
    if (checked) return;
    const question = processedQuestions[currentQuestion];
    if (!question) return;

    let points = 0;
    let selectedCorrectCount = 0;
    let selectedWrongCount = 0;

    question.answers.forEach((answer, i) => {
      const isSelected = selection.has(i);
      if (isSelected && answer.isCorrect) {
        points += scoring.correctAnswerPoints;
        selectedCorrectCount++;
      } else if (isSelected && !answer.isCorrect) {
        points -= scoring.wrongAnswerPenalty;
        selectedWrongCount++;
      }
    });

    const totalCorrectInQuestion = question.answers.filter((a) => a.isCorrect).length;

    points = Math.max(0, points);
    setQuestionScore(points);
    setTotalScore((prev) => prev + points);
    setChecked(true);
    if (timerRef.current) clearInterval(timerRef.current);

    const correctAnswerIndices = question.answers.map((a, i) => a.isCorrect ? i : -1).filter(i => i >= 0);
    setQuestionAnswers((prev) => [...prev, {
      questionIndex: currentQuestion,
      questionText: question.text,
      selectedAnswers: Array.from(selection),
      selectedInAuthoredOrder: Array.from(selection, (i) => questions[currentQuestion]?.answers.indexOf(question.answers[i]) ?? -1),
      correctAnswers: correctAnswerIndices,
      isCorrect: selectedCorrectCount === totalCorrectInQuestion && selectedWrongCount === 0,
      pointsEarned: points,
      timeSpentMs: Date.now() - questionStartTime.current,
    }]);

    const answeredRight = selectedCorrectCount === totalCorrectInQuestion && selectedWrongCount === 0;
    if (answeredRight) sounds.playCorrect();
    else sounds.playWrong();
  };

  const handleNext = useCallback(() => {
    const nextQ = currentQuestion + 1;
    if (nextQ >= questions.length) {
      setGameComplete(true);
    } else {
      setCurrentQuestion(nextQ);
      initQuestion(nextQ);
    }
  }, [currentQuestion, questions.length, initQuestion]);

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  const [toastVisible, setToastVisible] = useState(false);
  useEffect(() => {
    if (!checked) {
      setToastVisible(false);
      return;
    }
    setToastVisible(true);
    const id = window.setTimeout(() => setToastVisible(false), 1000);
    return () => clearTimeout(id);
  }, [checked, currentQuestion]);

  useEffect(() => {
    if (!checked) return;
    const id = window.setTimeout(() => handleNextRef.current(), 5000);
    return () => clearTimeout(id);
  }, [checked, currentQuestion]);

  useEffect(() => {
    if (gameComplete && !noContent) {
      sounds.playGameOver();
    }
  }, [gameComplete, noContent]);

  useEffect(() => {
    if (questionAnswers.length === 0 || gameComplete) return;
    saveTriviaProgress(game._id, {
      nextIndex: questionAnswers.length,
      totalScore,
      questionAnswers,
      hintUsed: gameHint.hintUsed,
      helperHalfUsed,
      helperThreeQuartersUsed,
      gameStartTime: gameStartTime.current,
    });
  }, [questionAnswers, totalScore, gameComplete]);

  useEffect(() => {
    if (!gameComplete) return;
    clearTriviaProgress(game._id);
    if (noContent) return;
    const maxPossible = questions.reduce((sum, q) => sum + triviaQuestionMax(q.answers, isMultiChoice, scoring.correctAnswerPoints), 0);
    saveCompletedResult(game._id, {
      score: gameHint.applyHintPenalty(totalScore),
      maxPossibleScore: maxPossible,
      durationMs: Date.now() - gameStartTime.current,
      hintUsed: gameHint.hintUsed,
      questionAnswers,
    });
  }, [gameComplete]);

  const handleFinish = () => {
    clearCompletedResult(game._id);
    const maxPossible = questions.reduce((sum, q) => sum + triviaQuestionMax(q.answers, isMultiChoice, scoring.correctAnswerPoints), 0);
    onComplete({
      score: gameHint.applyHintPenalty(totalScore),
      maxPossibleScore: maxPossible,
      durationMs: Date.now() - gameStartTime.current,
      hintUsed: gameHint.hintUsed,
      questionAnswers,
    });
  };

  if (showInstructions) {
    const instructions = settings.instructions?.trim() || ((scoring.timeLimitSeconds ?? 0) > 0 ? t.defaultInstructionsTimed : t.defaultInstructions);
    const start = () => {
      setShowInstructions(false);
      sounds.startBgMusic();
      const saved = savedProgress.current;
      if (saved && saved.nextIndex < questions.length) {
        setCurrentQuestion(saved.nextIndex);
        setTotalScore(saved.totalScore);
        setQuestionAnswers(saved.questionAnswers);
        setHelperHalfUsed(saved.helperHalfUsed);
        setHelperThreeQuartersUsed(saved.helperThreeQuartersUsed);
        gameStartTime.current = saved.gameStartTime;
        if (saved.hintUsed) gameHint.forceHintUsed();
        savedProgress.current = null;
      }
    };
    const label = isResuming ? t.continue : ((game.settings as Record<string, unknown>).startButtonText as string)?.trim() || t.start;
    const title = game.name?.trim() || t.triviaTitle;
    return (
      <>
        {!setThemedSceneOverlay && sceneBackdrop(design, introRays, true)}
        <IntroContainer className={design.className} style={design.style}>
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
          {stage ? (
            <StageWelcome archive={design.isArchive} color={stageColor} title={title} label={label} onClick={start}>
              <strong>{questions.length} {t.questionsLabel} {(scoring.timeLimitSeconds ?? 0) > 0 && <> · ⏱ {t.secondsPerQuestion(scoring.timeLimitSeconds ?? 0)}</>}</strong>
              <p dir="auto">{instructions}</p>
            </StageWelcome>
          ) : (
            <IntroContent>
              <IntroTitle dir="auto">{title}</IntroTitle>

              <IntroWelcomeMidSpacer aria-hidden />

              <IntroDescStack>
                <IntroDescCard>
                  <IntroDescText>
                    {instructions}
                  </IntroDescText>
                </IntroDescCard>
                <IntroStartButton onClick={start}>{label}</IntroStartButton>
              </IntroDescStack>

            </IntroContent>
          )}
        </IntroContainer>
      </>
    );
  }

  if (gameComplete) {
    if (noContent) return null;
    const score = gameHint.applyHintPenalty(totalScore);
    const title = ((game.settings as Record<string, unknown>).endTitle as string)?.trim() || t.gameComplete;
    const label = ((game.settings as Record<string, unknown>).endButtonText as string)?.trim() || t.continue;
    const proceed = endPopups.pending ? endPopups.showNow : handleFinish;
    return (
      <FinishContainer className={design.className} style={design.style}>
        {design.styles}
        {!setThemedSceneOverlay && sceneBackdrop(design, playRays, false)}
        {!activityHeaderAudio && (
          <GameIntroHeaderBar>
            <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
              {sounds.isMuted ? '🔇' : '🔊'}
            </GameHeaderMuteButton>
          </GameIntroHeaderBar>
        )}
        {stage ? (
          <StageWelcome archive={design.isArchive} color={stageColor} title={title} finished label={label} onClick={proceed}>
            <strong>⭐ {score} {t.pointsFull}</strong>
            <span>{t.correctAnswers} <bdi dir="ltr">{questionAnswers.filter(a => a.isCorrect).length}/{questions.length}</bdi></span>
          </StageWelcome>
        ) : (
          <FinishContent>
            <FinishTitleBanner>{title}</FinishTitleBanner>
            <FinishStumpStage aria-hidden>
              <FinishStump>
                <FinishScoreNumber>{score}</FinishScoreNumber>
                <FinishScoreLabel>{t.pointsFull}</FinishScoreLabel>
              </FinishStump>
            </FinishStumpStage>
            <FinishContinueButton onClick={proceed}>{label}</FinishContinueButton>
          </FinishContent>
        )}
        {endPopups.popup && <SuccessPopup popup={endPopups.popup} continueLabel={t.continue} onClose={endPopups.close} />}
      </FinishContainer>
    );
  }

  const question = processedQuestions[currentQuestion];
  if (!question) return null;

  let feedbackType: 'correct' | 'partial' | 'incorrect' | null = null;
  if (checked) {
    const totalCorrect = question.answers.filter((a) => a.isCorrect).length;
    const selectedCorrect = question.answers.filter((a, i) => selectedAnswers.has(i) && a.isCorrect).length;
    const selectedWrong = question.answers.filter((a, i) => selectedAnswers.has(i) && !a.isCorrect).length;
    if (selectedCorrect === totalCorrect && selectedWrong === 0) {
      feedbackType = 'correct';
    } else if (selectedCorrect > 0) {
      feedbackType = 'partial';
    } else {
      feedbackType = 'incorrect';
    }
  }

  const Container = stage ? StageContainer : TriviaContainer;
  const Scroll = stage ? StageScroll : TriviaMainScroll;
  const Prompt = stage ? StageQuestion : QuestionBox;
  const Answers = stage ? StageAnswers : AnswerGrid;
  const Submit = stage ? GoldButton : ActionButton;
  const visibleAnswers = question.answers.map((answer, index) => ({ answer, index }))
    .filter(({ index }) => checked || !eliminatedIndices.has(index));

  const helpersBelow = stage && !isMultiChoice;
  const helpersLeft = settings.includeHelpers !== false && question.answers.length >= 4 && (!helperHalfUsed || !helperThreeQuartersUsed);
  const helpers = (
    <>
      <HelperLifelineRow>
        <HelperLifelineButton
          className="archive-helper"
          type="button"
          kind="threeQuarters"
          disabled={helperThreeQuartersUsed || !canApplyLifeline(question.answers, eliminatedIndices, 3)}
          onClick={() => applyLifeline(3, 'threeQuarters')}
        >
          {t.helperThreeQuarters}
        </HelperLifelineButton>
        <HelperLifelineButton
          className="archive-helper"
          type="button"
          kind="half"
          disabled={helperHalfUsed || !canApplyLifeline(question.answers, eliminatedIndices, 2)}
          onClick={() => applyLifeline(2, 'half')}
        >
          {t.helperHalf}
        </HelperLifelineButton>
      </HelperLifelineRow>
      <HelperLifelineCaption className="archive-caption">{t.helperCaption}</HelperLifelineCaption>
    </>
  );

  return (
    <Container className={design.className} style={design.style}>
      {design.styles}
      {!setThemedSceneOverlay && sceneBackdrop(design, playRays, false)}

      {stage ? (
        <StageHud index={currentQuestion} count={questions.length} seconds={timeLeft}
          limit={scoring.timeLimitSeconds ?? 0} score={totalScore}>
          {!activityHeaderAudio && (
            <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
              {sounds.isMuted ? '🔇' : '🔊'}
            </GameHeaderMuteButton>
          )}
        </StageHud>
      ) : (
        <TopBar>
          <TopBarItem>{totalScore} {t.points}</TopBarItem>
          {timeLeft !== null && (
            <TopBarTimer critical={timeLeft <= GAME_CONSTANTS.TIMER_WARNING_SECONDS}>
              {timeLeft}s
            </TopBarTimer>
          )}
          <TopBarItem>{t.questionLabel} {currentQuestion + 1}/{questions.length}</TopBarItem>
          {!activityHeaderAudio && (
            <GameHeaderMuteButton onClick={sounds.toggleMute} aria-label={sounds.isMuted ? 'Unmute' : 'Mute'}>
              {sounds.isMuted ? '🔇' : '🔊'}
            </GameHeaderMuteButton>
          )}
        </TopBar>
      )}

      <TriviaScrollArea>
      <FitToSpace contentKey={currentQuestion} frozen={checked} whenTooLong="fullSize">
      <Scroll {...FIT_SCROLLER} ref={mainScrollRef} fadeBottom={canScrollDown} data-with-picture={Boolean(question.media)}>
      <Prompt className="archive-paper archive-question" key={currentQuestion}>
        <QuestionContent>{question.text}</QuestionContent>
        {question.hint && (
          <QuestionHintText style={stage ? undefined : { color: 'black' }}>{question.hint}</QuestionHintText>
        )}

        {isMultiChoice && <span>{t.selectUpTo} {correctAnswerCount(question.answers)}</span>}
      </Prompt>

      {question.media && (
        <NatureMediaContainer
          type="button"
          onClick={() => setMediaFullscreen(true)}
          aria-label={t.enlargeImage}
          title={t.enlargeImage}
        >
          <NatureMediaImage src={question.media} alt="" />
          <MediaZoomBadge aria-hidden>⤢</MediaZoomBadge>
        </NatureMediaContainer>
      )}
      {!stage && !question.media && <NatureMediaSpacer aria-hidden />}

      {settings.hint?.enabled && (settings.hint.text || settings.hint.imageUrl) && (
        checked ? (
          <HintSpacer aria-hidden="true" />
        ) : (
          <HintButton
            hintUsed={gameHint.hintUsed}
            useHintLabel={t.useHint}
            showHintLabel={t.showHint}
            onClick={gameHint.handleHintClick}
          />
        )
      )}

      <Answers answerCount={question.answers.length} data-side-by-side={Boolean(question.media) && fitSideBySide(question.answers.map((a) => a.text))}>
        {visibleAnswers.map(({ answer, index }, position) => {
          if (stage) {
            const selected = selectedAnswers.has(index);
            const result = !checked ? '' : answer.isCorrect ? (selected ? 'right' : 'missed') : selected ? 'wrong' : 'quiet';
            return (
              <Choice type="button" key={index} className={`archive-choice ${result}`}
                disabled={checked} aria-pressed={selected} onClick={() => toggleAnswer(index)}>
                <span aria-hidden>{position + 1}</span>
                <span dir="auto">{answer.text}</span>
              </Choice>
            );
          }
          return (
            <AnswerButton
              key={index}
              answerCount={question.answers.length}
              selected={selectedAnswers.has(index)}
              checked={checked}
              isCorrect={answer.isCorrect}
              isSelected={selectedAnswers.has(index)}
              onClick={() => toggleAnswer(index)}
              disabled={checked}
            >
              {answer.text}
            </AnswerButton>
          );
        })}
      </Answers>

      {checked &&
        question.answers.some(
          (a, i) => !!a.explanation && (selectedAnswers.has(i) || a.isCorrect)
        ) && (
          <TriviaExplanationList ref={explanationsRef}>
            {question.answers.map((answer, index) =>
              answer.explanation && (selectedAnswers.has(index) || answer.isCorrect) ? (
                <TriviaExplanation className="archive-paper" key={`exp-${index}`}>
                  {answer.explanation}
                </TriviaExplanation>
              ) : null
            )}
          </TriviaExplanationList>
        )}

      {!helpersBelow && helpersLeft && (checked ? <HelperLifelineSpacer aria-hidden /> : helpers)}

      </Scroll>
      {canScrollDown && (
        <ScrollMoreHint aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 9l7 7 7-7" />
          </svg>
        </ScrollMoreHint>
      )}
      </FitToSpace>
      </TriviaScrollArea>

      <TriviaBottomBar>
        {helpersBelow && helpersLeft && !checked && <HelpersInButtonPlace>{helpers}</HelpersInButtonPlace>}
        <Submit
          className="archive-action"
          style={helpersBelow && !checked ? { visibility: 'hidden' } : undefined}
          onClick={!checked ? () => handleCheck() : handleNext}
          disabled={!checked && (selectedAnswers.size === 0 || timeLeft === 0)}
        >
          {!checked
            ? t.checkAnswer
            : currentQuestion < questions.length - 1
            ? t.nextQuestion
            : t.continue}
        </Submit>
      </TriviaBottomBar>

      {toastVisible && feedbackType && createPortal(
        <FeedbackOverlayRoot className={design.className} aria-live="polite">
          <FeedbackOverlayCard className="archive-feedback" variant={feedbackType}>
            {feedbackType === 'correct'
              ? `${t.correct} +${questionScore} ${t.pointsFull}`
              : feedbackType === 'partial'
                ? `${t.partiallyCorrect} +${questionScore} ${t.pointsFull}`
                : t.incorrect}
          </FeedbackOverlayCard>
        </FeedbackOverlayRoot>,
        document.body,
      )}

      {mediaFullscreen && question.media && createPortal(
        <MediaFullscreenOverlay
          panning={mediaPanning}
          onClick={() => setMediaFullscreen(false)}
          role="dialog"
          aria-modal="true"
        >
          <MediaFullscreenClose
            type="button"
            aria-label={t.closeImage}
            onClick={(e) => {
              e.stopPropagation();
              setMediaFullscreen(false);
            }}
          >
            ×
          </MediaFullscreenClose>
          <MediaFullscreenImg
            src={question.media}
            alt=""
            panning={mediaPanning}
            onClick={(e) => {
              e.stopPropagation();
              setMediaPanning((prev) => !prev);
            }}
          />
        </MediaFullscreenOverlay>,
        document.body,
      )}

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
    </Container>
  );
}
