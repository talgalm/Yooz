import type { AfterFail, TestResult } from '../../utils/testGrade';
import React, { useState } from 'react';
import ActivityLogoutButton from '../../components/ActivityLogoutButton';
import ClientLogo from '../../components/ClientLogo';
import { HelpChatHeaderButton } from '../../components/HelpChat';
import BoardButton from '../../components/EvidenceBoard/BoardButton';
import { styled, keyframes } from '@mui/material/styles';
import { HeaderBar, HeaderActions, AccentText } from '../../components/styled';
import type { ConfettiPiece } from './types';
import { paletteVariables, type ActivityPalette } from '../../utils/activityPalette';

const badgePop = keyframes`
  0% { transform: scale(0); opacity: 0; }
  60% { transform: scale(1.15); opacity: 1; }
  80% { transform: scale(0.95); }
  100% { transform: scale(1); opacity: 1; }
`;

const statSlideUp = keyframes`
  0% { transform: translateY(30px); opacity: 0; }
  100% { transform: translateY(0); opacity: 1; }
`;

const ribbonSlide = keyframes`
  0% { transform: scaleX(0); opacity: 0; }
  100% { transform: scaleX(1); opacity: 1; }
`;

const buttonPulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.03); }
`;

const confettiFall = keyframes`
  0% { transform: translateY(0) rotate(0deg); opacity: 1; }
  100% { transform: translateY(110vh) rotate(720deg); opacity: 0; }
`;

const sparkle = keyframes`
  0%, 100% { opacity: 0.3; transform: scale(1); }
  50%       { opacity: 0.8; transform: scale(1.4); }
`;

const CONFETTI_COLORS = ['#ffca28', '#ff7043', '#66bb6a', '#42a5f5', '#ab47bc', '#26c6da', '#ffa726', '#ec407a'];

function generateConfetti(count: number): ConfettiPiece[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    delay: Math.random() * 3,
    duration: 2.5 + Math.random() * 2,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    size: 6 + Math.random() * 8,
    rotation: Math.random() * 360,
  }));
}

const ConfettiContainer = styled('div')({
  position: 'fixed',
  inset: 0,
  pointerEvents: 'none',
  zIndex: 100,
  overflow: 'hidden',
});

const PageRoot = styled('div')({
  position: 'relative',
  minHeight: '100dvh',
  height: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  background: 'linear-gradient(180deg, var(--palette-page-top) 0%, var(--palette-page-bottom) 100%)',
});

const ConfettiPieceStyled = styled('div')<{
  x: number;
  pieceSize: number;
  color: string;
  rotation: number;
  duration: number;
  delay: number;
}>(({ x, pieceSize, color, rotation, duration, delay }) => ({
  position: 'absolute',
  left: `${x}%`,
  top: -20,
  width: pieceSize,
  height: pieceSize * 0.6,
  background: color,
  borderRadius: 2,
  opacity: 0.9,
  transform: `rotate(${rotation}deg)`,
  animation: `${confettiFall} ${duration}s ease-in ${delay}s both`,
}));

function ConfettiOverlay() {
  const [pieces] = useState(() => generateConfetti(60));

  return (
    <ConfettiContainer>
      {pieces.map((p) => (
        <ConfettiPieceStyled
          key={p.id}
          x={p.x}
          pieceSize={p.size}
          color={p.color}
          rotation={p.rotation}
          duration={p.duration}
          delay={p.delay}
        />
      ))}
    </ConfettiContainer>
  );
}

function SparklesBg() {
  const dots = [
    { x: '12%', y: '8%', s: 3, d: 0 },
    { x: '88%', y: '12%', s: 2, d: 0.4 },
    { x: '6%', y: '30%', s: 4, d: 0.8 },
    { x: '92%', y: '28%', s: 2, d: 1.2 },
    { x: '18%', y: '55%', s: 3, d: 0.6 },
    { x: '82%', y: '52%', s: 2, d: 1.0 },
    { x: '50%', y: '18%', s: 2, d: 0.3 },
    { x: '35%', y: '75%', s: 3, d: 0.9 },
    { x: '70%', y: '80%', s: 2, d: 0.2 },
    { x: '25%', y: '92%', s: 2, d: 1.4 },
    { x: '78%', y: '90%', s: 3, d: 0.7 },
  ];
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
      {dots.map((dot, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: dot.x,
            top: dot.y,
            width: dot.s,
            height: dot.s,
            borderRadius: '50%',
            background: '#fff',
            animation: `${sparkle} ${2 + dot.d}s ease-in-out ${dot.d}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

const Content = styled('div')({
  position: 'relative',
  zIndex: 1,
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'flex-start',
  '& > *': { flexShrink: 0 },
  '& > :first-child': { marginTop: 'auto' },
  '& > :last-child': { marginBottom: 'auto' },
  padding: '24px 20px',
  textAlign: 'center',
  '@media (min-width: 768px)': {
    width: '100%',
    maxWidth: 560,
    marginInline: 'auto',
    padding: '40px 24px',
  },
});

const RibbonTitle = styled('div')({
  position: 'relative',
  background: 'var(--palette-accent)',
  color: 'var(--palette-accent-ink)',
  fontSize: 18,
  fontWeight: 900,
  textTransform: 'uppercase',
  letterSpacing: 2,
  padding: '12px 36px',
  borderRadius: 4,
  textAlign: 'center',
  marginBottom: 28,
  boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
  animation: `${ribbonSlide} 0.5s ease-out 0.2s both`,
  '&::before, &::after': {
    content: '""',
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
    width: 0,
    height: 0,
    borderStyle: 'solid',
  },
  '&::before': {
    left: -12,
    borderWidth: '16px 12px 16px 0',
    borderColor: 'transparent var(--palette-accent) transparent transparent',
  },
  '&::after': {
    right: -12,
    borderWidth: '16px 0 16px 12px',
    borderColor: 'transparent transparent transparent var(--palette-accent)',
  },
});

const Badge = styled('div')({
  width: 120,
  height: 120,
  borderRadius: '50%',
  background: 'var(--palette-star)',
  border: '4px solid var(--palette-accent-deep)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: 24,
  boxShadow: `0 6px 20px rgba(0,0,0,0.25), inset 0 -3px 8px rgba(0,0,0,0.15)`,
  animation: `${badgePop} 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.4s both`,
});

const ScoreInBadge = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
});

const ScoreNumber = styled('div')({
  fontSize: 36,
  fontWeight: 900,
  color: 'var(--palette-accent-deep)',
  lineHeight: 1,
});

const ScoreLabel = styled('div')({
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--palette-accent-deep)',
  textTransform: 'uppercase',
  letterSpacing: 1,
  marginTop: 2,
});

const StatCardsRow = styled('div')({
  display: 'flex',
  gap: 12,
  justifyContent: 'center',
  marginBottom: 28,
  width: '100%',
  maxWidth: 340,
});

const StatCard = styled('div')<{ delay?: number }>(({ delay = 0 }) => ({
  flex: 1,
  background: 'rgba(255,255,255,0.92)',
  borderRadius: 16,
  padding: '14px 8px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 4,
  boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
  animation: `${statSlideUp} 0.4s ease-out ${0.6 + delay * 0.15}s both`,
}));

const StatIcon = styled('div')({
  fontSize: 24,
  lineHeight: 1,
  marginBottom: 2,
});

const StatValue = styled('div')({
  fontSize: 20,
  fontWeight: 800,
  color: 'var(--palette-accent-deep)',
  lineHeight: 1,
});

const StatLabel = styled('div')({
  fontSize: 10,
  fontWeight: 600,
  color: '#777',
  textTransform: 'uppercase',
  letterSpacing: 0.5,
});

const ActionsColumn = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  width: '100%',
  maxWidth: 280,
  animation: `${statSlideUp} 0.4s ease-out 1.1s both`,
});

const ContinueButton = styled('button')({
  width: '100%',
  padding: '15px 28px',
  background: 'var(--palette-accent)',
  color: 'var(--palette-accent-ink)',
  border: 'none',
  borderRadius: 50,
  fontSize: 16,
  fontWeight: 800,
  fontFamily: 'inherit',
  cursor: 'pointer',
  textTransform: 'uppercase',
  letterSpacing: 1.5,
  boxShadow: '0 5px 0 var(--palette-accent-deep), 0 8px 20px rgba(0,0,0,0.2)',
  transition: 'transform 0.1s, box-shadow 0.1s',
  animation: `${buttonPulse} 2s ease-in-out 2s infinite`,
  '&:active': {
    transform: 'translateY(5px)',
    boxShadow: '0 0 0 var(--palette-accent-deep), 0 2px 8px rgba(0,0,0,0.2)',
  },
});

const SecondaryButton = styled('button')({
  width: '100%',
  padding: '12px 24px',
  background: 'rgba(255,255,255,0.85)',
  color: 'var(--palette-accent-deep)',
  border: '2px solid var(--palette-accent-edge)',
  borderRadius: 50,
  fontSize: 14,
  fontWeight: 700,
  fontFamily: 'inherit',
  cursor: 'pointer',
  transition: 'background 0.15s',
  '&:hover': {
    background: 'rgba(255,255,255,1)',
  },
});

const ExitButton = styled('button')({
  width: '100%',
  padding: '12px 24px',
  background: 'transparent',
  color: 'rgba(255,255,255,0.75)',
  border: '2px solid rgba(255,255,255,0.35)',
  borderRadius: 50,
  fontSize: 14,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
  transition: 'color 0.15s, border-color 0.15s',
  '&:hover': {
    color: '#fff',
    borderColor: 'rgba(255,255,255,0.6)',
  },
});

const Countdown = styled('div')({
  marginTop: 20,
  fontSize: 12,
  color: 'rgba(255,255,255,0.6)',
  fontWeight: 500,
});

const SaveStatusBanner = styled('div')<{ warning?: boolean }>(({ warning }) => ({
  width: '100%',
  maxWidth: 360,
  marginBottom: 16,
  padding: '12px 16px',
  borderRadius: 12,
  background: warning ? 'rgba(255, 193, 7, 0.2)' : 'rgba(255,255,255,0.12)',
  border: warning ? '1px solid rgba(255, 193, 7, 0.5)' : '1px solid rgba(255,255,255,0.2)',
  color: '#fff',
  fontSize: 14,
  textAlign: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  alignItems: 'center',
}));

const TestNote = styled('div')({
  width: '100%',
  maxWidth: 340,
  marginBottom: 24,
  padding: '12px 16px',
  borderRadius: 12,
  background: 'rgba(255,255,255,0.12)',
  border: '1px solid rgba(255,255,255,0.25)',
  color: '#fff',
  fontSize: 15,
  fontWeight: 600,
  lineHeight: 1.5,
  textAlign: 'center',
  animation: `${statSlideUp} 0.5s ease-out 0.6s both`,
});

const FAIL_NOTE_KEYS: Record<AfterFail, string> = { lesson: 'finishFailLesson', new_lesson: 'finishFailNewLesson', none: 'finishFailNone' };

const SaveRetryButton = styled('button')({
  padding: '8px 20px',
  background: '#fff',
  color: 'var(--palette-accent-deep)',
  border: 'none',
  borderRadius: 50,
  fontSize: 14,
  fontWeight: 700,
  fontFamily: 'inherit',
  cursor: 'pointer',
});

function CheckmarkIcon({ ink }: { ink: string }) {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48">
      <path
        d="M14 24l8 8 14-16"
        fill="none"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrophyIcon({ fill, ink }: { fill: string; ink: string }) {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48">
      <path d="M16 8h16v14c0 4.4-3.6 8-8 8s-8-3.6-8-8V8z" fill={fill} stroke={ink} strokeWidth="2" />
      <path d="M16 12H8c0 6 4 10 8 10" fill="none" stroke={ink} strokeWidth="2" />
      <path d="M32 12h8c0 6-4 10-8 10" fill="none" stroke={ink} strokeWidth="2" />
      <rect x="20" y="30" width="8" height="6" rx="1" fill={ink} />
      <rect x="16" y="36" width="16" height="4" rx="2" fill={ink} />
    </svg>
  );
}

interface FinishScreenProps {
  activityName: string;
  clientLogoUrl?: string;
  totalScore: number;
  hasScores: boolean;
  itemCount: number;
  completedItems: number;
  countdown: number | null;
  countdownSeconds: number;
  bgStyle: React.CSSProperties;
  leaderboardMode?: 'points' | 'time' | 'both';
  hideLeaderboardInHeader?: boolean;
  learningTest?: boolean;
  testResult?: TestResult | null;
  failedNext?: AfterFail | null;
  finalDurationMs?: number | null;
  scoresSaveStatus?: 'pending' | 'saved' | 'queued';
  onRetrySaveScores?: () => void;
  onStay: () => void;
  onViewLeaderboard: () => void;
  onExit: () => void;
  popupModal: React.ReactNode;
  palette: ActivityPalette;
  t: Record<string, string>;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function FinishScreen({
  activityName,
  clientLogoUrl,
  totalScore,
  hasScores,
  itemCount,
  completedItems,
  countdown,
  leaderboardMode,
  hideLeaderboardInHeader,
  learningTest,
  testResult,
  failedNext,
  finalDurationMs,
  scoresSaveStatus = 'saved',
  onRetrySaveScores,
  onStay,
  onViewLeaderboard,
  onExit,
  popupModal,
  palette,
  t,
}: FinishScreenProps) {
  const isTimeMode = leaderboardMode === 'time';
  const isBothMode = leaderboardMode === 'both';
  const timeDisplay = (isTimeMode || isBothMode) && finalDurationMs != null ? formatDuration(finalDurationMs) : null;
  const badgeShowsTime = isTimeMode && timeDisplay !== null;
  const grade = learningTest && !badgeShowsTime ? testResult ?? null : null;
  const pointsValue = grade ? `${grade.correct}/${grade.answered}` : totalScore;
  const pointsLabel = grade ? t.finishCorrect : t.finishStars;
  return (
    <PageRoot style={paletteVariables(palette) as React.CSSProperties}>
      <SparklesBg />
      {!failedNext && <ConfettiOverlay />}
      <HeaderBar style={{ position: 'relative', zIndex: 1, background: 'rgba(0,0,0,0.1)', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
        <AccentText style={{ color: '#fff' }}>{activityName}</AccentText>
        <HeaderActions>
          <BoardButton />
          <HelpChatHeaderButton />
          <ActivityLogoutButton onClick={onExit} ariaLabel={t.exitActivity} />
        </HeaderActions>
      </HeaderBar>

      <Content>
        <ClientLogo url={clientLogoUrl} placement="finish" style={{ marginBottom: 14 }} />
        <RibbonTitle>{learningTest ? t.finishTestTitle : t.finishTitle}</RibbonTitle>

        {badgeShowsTime ? (
          <Badge>
            <ScoreInBadge>
              <ScoreNumber>{timeDisplay}</ScoreNumber>
              <ScoreLabel>{t.finishTime || 'Time'}</ScoreLabel>
            </ScoreInBadge>
          </Badge>
        ) : grade ? (
          <Badge>
            <ScoreInBadge>
              <ScoreNumber>{grade.grade}</ScoreNumber>
              <ScoreLabel>{t.finishGrade}</ScoreLabel>
            </ScoreInBadge>
          </Badge>
        ) : hasScores ? (
          <Badge>
            <ScoreInBadge>
              <ScoreNumber>{totalScore}</ScoreNumber>
              <ScoreLabel>{t.finishStars}</ScoreLabel>
            </ScoreInBadge>
          </Badge>
        ) : (
          <Badge>
            <CheckmarkIcon ink={palette.accentDeep} />
          </Badge>
        )}

        {failedNext && <TestNote role="status">{t[FAIL_NOTE_KEYS[failedNext]]}</TestNote>}

        <StatCardsRow>
          <StatCard delay={0}>
            <StatIcon>
              <svg width="24" height="24" viewBox="0 0 24 24" fill={palette.accent}>
                <path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z" />
              </svg>
            </StatIcon>
            <StatValue>{completedItems}/{itemCount}</StatValue>
            <StatLabel>{t.finishItems}</StatLabel>
          </StatCard>

          {isBothMode ? (
            <>
              {hasScores && (
                <StatCard delay={1}>
                  <StatIcon>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill={palette.star}>
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </StatIcon>
                  <StatValue>{pointsValue}</StatValue>
                  <StatLabel>{pointsLabel}</StatLabel>
                </StatCard>
              )}
              {timeDisplay !== null && (
                <StatCard delay={hasScores ? 2 : 1}>
                  <StatIcon>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill={palette.accent}>
                      <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 110-16 8 8 0 010 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z" />
                    </svg>
                  </StatIcon>
                  <StatValue>{timeDisplay}</StatValue>
                  <StatLabel>{t.finishTime || 'Time'}</StatLabel>
                </StatCard>
              )}
            </>
          ) : badgeShowsTime ? (
            <StatCard delay={1}>
              <StatIcon>
                <svg width="24" height="24" viewBox="0 0 24 24" fill={palette.accent}>
                  <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 110-16 8 8 0 010 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z" />
                </svg>
              </StatIcon>
              <StatValue>{timeDisplay}</StatValue>
              <StatLabel>{t.finishTime || 'Time'}</StatLabel>
            </StatCard>
          ) : hasScores && (
            <StatCard delay={1}>
              <StatIcon>
                <svg width="24" height="24" viewBox="0 0 24 24" fill={palette.star}>
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
              </StatIcon>
              <StatValue>{pointsValue}</StatValue>
              <StatLabel>{pointsLabel}</StatLabel>
            </StatCard>
          )}

          <StatCard delay={2}>
            <StatIcon>
              <TrophyIcon fill={palette.star} ink={palette.accentDeep} />
            </StatIcon>
            <StatValue style={{ fontSize: 16 }}>{t.finishComplete}</StatValue>
            <StatLabel>{t.finishStatus}</StatLabel>
          </StatCard>
        </StatCardsRow>

        {scoresSaveStatus === 'pending' && (
          <SaveStatusBanner>{t.finishSavePending}</SaveStatusBanner>
        )}
        {scoresSaveStatus === 'queued' && (
          <SaveStatusBanner warning>
            <span>{t.finishSaveFailed}</span>
            {onRetrySaveScores && (
              <SaveRetryButton type="button" onClick={onRetrySaveScores}>
                {t.mediaRetry}
              </SaveRetryButton>
            )}
          </SaveStatusBanner>
        )}

        <ActionsColumn>
          {!hideLeaderboardInHeader && (
            <ContinueButton onClick={onViewLeaderboard}>
              {t.viewLeaderboard}
            </ContinueButton>
          )}
          <SecondaryButton onClick={onStay}>
            {t.stayHere}
          </SecondaryButton>
          <ExitButton onClick={onExit}>
            {t.exitActivity}
          </ExitButton>
        </ActionsColumn>

        {countdown !== null && (
          <Countdown>
            {t.autoExitIn} {countdown}{t.seconds}
          </Countdown>
        )}
      </Content>
      {popupModal}
    </PageRoot>
  );
}
