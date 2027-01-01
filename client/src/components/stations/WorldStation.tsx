import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { styled, keyframes } from '@mui/material/styles';
import type { StationItemData } from '../../pages/StoryModulePage/types';
import type { GameResult } from '../games/types';
import { StationContinueButton, DESKTOP_BREAKPOINT, DesktopStationHeaderBand, fadeAboveFixedButton } from '../games/styled';
import { useTranslations } from '../../context/LanguageContext';
import { texts } from './WorldStation.i18n';
import { themedTitleInk } from '../../utils/themeInk';
import { participantSessionId } from '../../utils/participantActivity';
import { worldScore, worldSettingsFrom } from '../../utils/worldStation';
import { requestMotionAccess } from '../../utils/arSensors';
import { createSound, type Sound } from '../../utils/sound';
import type { WorldLabels } from './worldTextures';
import { reloadAfterFailedLoad, reloadIfOutdated } from '../../utils/freshCode';
import ConfettiOverlay from './ConfettiOverlay';
import SceneBoundary from './SceneBoundary';

const loadPlayfield = () => import('./WorldPlayfield');
const lazyPlayfield = () => lazy(loadPlayfield);
const MAX_CRASHES = 2;

const FOUND_SOUND = '/sounds/ar-suitcase.wav';
const INTRO_IMAGE = '/images/world-police-station.webp';
const FINISH_IMAGE = '/images/world-file-open.svg';

const calmMotion = { '@media (prefers-reduced-motion: reduce)': { animation: 'none' } };

const floatY = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
`;

const sparkleTwinkle = keyframes`
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(0.6); opacity: 0.55; }
`;

const revealUp = keyframes`
  0% { transform: translateY(18px) scale(0.92); opacity: 0; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
`;

const Wrap = styled('div')({
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '26px 16px 140px',
  boxSizing: 'border-box',
  overflowY: 'auto',
  maskImage: fadeAboveFixedButton.maskImage,
  WebkitMaskImage: fadeAboveFixedButton.WebkitMaskImage,
  [DESKTOP_BREAKPOINT]: {
    ...fadeAboveFixedButton[DESKTOP_BREAKPOINT],
    width: '100%',
    padding: '32px 24px 180px',
  },
});

const Title = styled('h2')({
  margin: '0 0 16px',
  fontSize: 26,
  fontWeight: 800,
  color: '#fff',
  WebkitTextStroke: '1.5px #000',
  paintOrder: 'stroke fill',
  textAlign: 'center',
  paddingTop: 8,
  [DESKTOP_BREAKPOINT]: {
    margin: 0,
    paddingTop: 0,
    fontSize: 42,
    fontWeight: 700,
    color: '#111',
    WebkitTextStroke: '0',
  },
});

const Postcard = styled('img')({
  display: 'block',
  width: '100%',
  maxWidth: 300,
  aspectRatio: '16 / 10',
  objectFit: 'cover',
  borderRadius: 22,
  border: '4px solid #ffffff',
  boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
  boxSizing: 'border-box',
  flexShrink: 0,
  rotate: '-1.5deg',
  [DESKTOP_BREAKPOINT]: {
    maxWidth: 440,
  },
});

const Bubble = styled('div')({
  position: 'relative',
  width: '100%',
  maxWidth: 330,
  marginTop: 18,
  padding: '16px 18px 14px',
  boxSizing: 'border-box',
  background: '#ffffff',
  borderRadius: 22,
  boxShadow: '0 10px 28px rgba(20, 50, 10, 0.22)',
  textAlign: 'center',
  flexShrink: 0,
  '&::before': {
    content: '""',
    position: 'absolute',
    top: -9,
    left: '50%',
    width: 20,
    height: 20,
    marginLeft: -10,
    background: '#ffffff',
    borderRadius: 4,
    transform: 'rotate(45deg)',
  },
  [DESKTOP_BREAKPOINT]: {
    maxWidth: 440,
    padding: '20px 26px 18px',
  },
});

const BubbleText = styled('p')({
  position: 'relative',
  margin: 0,
  fontSize: 17,
  fontWeight: 800,
  lineHeight: 1.45,
  color: '#23301b',
  whiteSpace: 'pre-line',
  [DESKTOP_BREAKPOINT]: {
    fontSize: 21,
  },
});

const StepList = styled('ol')({
  position: 'relative',
  margin: '12px 0 0',
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 7,
  textAlign: 'right',
});

const StepItem = styled('li')({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 9,
  fontSize: 14.5,
  fontWeight: 700,
  lineHeight: 1.35,
  color: '#2c3a22',
});

const StepNumber = styled('span')({
  flex: 'none',
  width: 22,
  height: 22,
  borderRadius: '50%',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#ffcf33',
  color: '#3b2a0a',
  fontSize: 13,
  fontWeight: 900,
});

const MetaRow = styled('div')({
  marginTop: 10,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexWrap: 'wrap',
  gap: 7,
  fontSize: 14,
  fontWeight: 700,
  color: '#5b6b4e',
});

const MetaDivider = styled('span')({
  width: 4,
  height: 4,
  margin: '0 6px',
  borderRadius: '50%',
  background: '#b9c4ae',
});

const SafetyLine = styled('div')({
  marginTop: 8,
  fontSize: 12.5,
  fontWeight: 600,
  color: '#7a8a6e',
});

const Row = styled('div')({
  position: 'fixed',
  bottom: 24,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 40,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: '100%',
  maxWidth: 280,
  [DESKTOP_BREAKPOINT]: {
    maxWidth: 427,
    bottom: 32,
  },
});

const PrimaryActionButton = styled(StationContinueButton)({
  width: '100%',
  maxWidth: 280,
});

const ConfettiLayer = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 1450,
  pointerEvents: 'none',
});

const ResultOverlay = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 1400,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '20px 16px 120px',
  boxSizing: 'border-box',
  overflowY: 'auto',
  background: 'radial-gradient(ellipse at top, rgba(40, 52, 84, 0.92) 0%, rgba(11, 14, 21, 0.96) 70%)',
  '&::before, &::after': { content: '""', margin: 'auto' },
});

const CelebrationScene = styled('div')({
  position: 'relative',
  width: '100%',
  maxWidth: 340,
  height: 150,
  flexShrink: 0,
});

const CelebrationGlow = styled('div')({
  position: 'absolute',
  left: '50%',
  top: 70,
  width: 360,
  height: 360,
  margin: '-180px 0 0 -180px',
  borderRadius: '50%',
  background: 'radial-gradient(circle, rgba(255, 214, 90, 0.5) 0%, rgba(255, 214, 90, 0.12) 35%, rgba(255, 214, 90, 0) 60%)',
  pointerEvents: 'none',
});

const FileHero = styled('img')({
  position: 'absolute',
  left: '50%',
  top: 6,
  width: 170,
  height: 136,
  marginLeft: -85,
  animation: `${floatY} 3s ease-in-out infinite`,
  ...calmMotion,
});

const Sparkle = styled('div')({
  position: 'absolute',
  background: '#ffffff',
  clipPath: 'polygon(50% 0, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0 50%, 39% 39%)',
  animation: `${sparkleTwinkle} 2.2s ease-in-out infinite`,
  ...calmMotion,
});

const ResultHeadline = styled('h2')({
  margin: '6px 0 26px',
  fontSize: 36,
  fontWeight: 900,
  color: '#fff',
  WebkitTextStroke: '2px #1d0838',
  paintOrder: 'stroke fill',
  textShadow: '0 4px 0 #1d0838',
  textAlign: 'center',
});

const EndCard = styled('div')({
  position: 'relative',
  width: '100%',
  maxWidth: 330,
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  padding: '28px 18px 16px',
  background: '#fffaf0',
  border: '3px solid #ffcf33',
  borderRadius: 22,
  boxShadow: '0 12px 30px rgba(0, 0, 0, 0.4)',
  textAlign: 'center',
  flexShrink: 0,
  animation: `${revealUp} 0.5s cubic-bezier(0.2, 0.8, 0.3, 1) 0.25s both`,
  ...calmMotion,
  [DESKTOP_BREAKPOINT]: {
    maxWidth: 440,
  },
});

const EndTab = styled('div')({
  position: 'absolute',
  top: -16,
  left: '50%',
  transform: 'translateX(-50%)',
  padding: '5px 16px',
  borderRadius: 999,
  background: '#ffcf33',
  color: '#3b2a0a',
  fontSize: 14,
  fontWeight: 900,
  whiteSpace: 'nowrap',
  boxShadow: '0 3px 0 #d98a00',
});

const EndImage = styled('img')({
  display: 'block',
  width: '100%',
  maxHeight: 190,
  objectFit: 'contain',
  borderRadius: 12,
  marginBottom: 12,
});

const EndText = styled('p')({
  margin: 0,
  fontSize: 17,
  fontWeight: 700,
  lineHeight: 1.5,
  color: '#23301b',
  whiteSpace: 'pre-line',
});

const EndScore = styled('div')({
  marginTop: 14,
  paddingTop: 10,
  borderTop: '1px dashed #e7dcc0',
  fontSize: 24,
  fontWeight: 900,
  color: '#e09a00',
});

const SignedNumber = styled('span')({
  direction: 'ltr',
  unicodeBidi: 'isolate',
});

const ResultActions = styled('div')({
  position: 'fixed',
  zIndex: 1401,
  bottom: 24,
  left: '50%',
  transform: 'translateX(-50%)',
  width: '100%',
  maxWidth: 280,
  display: 'flex',
  justifyContent: 'center',
  [DESKTOP_BREAKPOINT]: {
    maxWidth: 427,
    bottom: 32,
  },
});

type Outcome = 'found' | 'skipped';

function readOutcome(key: string | undefined): Outcome | null {
  if (!key) return null;
  try {
    const stored = window.sessionStorage.getItem(key);
    return stored === 'found' || stored === 'skipped' ? stored : null;
  } catch {
    return null;
  }
}

function writeOutcome(key: string | undefined, outcome: Outcome | null) {
  if (!key) return;
  try {
    if (outcome) window.sessionStorage.setItem(key, outcome);
    else window.sessionStorage.removeItem(key);
  } catch {
    return;
  }
}

type StationPhase = 'intro' | 'playing' | 'done';

interface WorldStationProps {
  station: StationItemData;
  onComplete: (result: GameResult) => void;
  code?: string;
  textColor?: string;
}

export default function WorldStation({ station, onComplete, code, textColor }: WorldStationProps) {
  const t = useTranslations(texts);
  const settings = useMemo(() => worldSettingsFrom(station.settings), [station.settings]);
  const resultKey = code ? `yooz_world_${code}_${station._id}_${participantSessionId()}` : undefined;
  const [leaving, setLeaving] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(() => readOutcome(resultKey));
  const [phase, setPhase] = useState<StationPhase>(() => (outcome ? 'done' : 'intro'));
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const [sound, setSound] = useState<Sound | null>(null);
  const [WorldPlayfield, setWorldPlayfield] = useState(lazyPlayfield);
  const crashesRef = useRef(0);
  const startedAtRef = useRef(0);

  useEffect(() => {
    loadPlayfield().catch(reloadAfterFailedLoad);
  }, []);
  useEffect(() => () => overlay?.remove(), [overlay]);
  useEffect(() => () => sound?.close(), [sound]);

  const labels = useMemo<WorldLabels>(() => ({
    sign: settings.sign || t.sign,
    wanted: t.wanted,
    secret: t.secretStamp,
    found: t.foundStamp,
    documentLabel: settings.documentLabel || t.defaultDocumentLabel,
    fontFamily: getComputedStyle(document.body).fontFamily || 'sans-serif',
  }), [t, settings.documentLabel, settings.sign]);

  const start = () => {
    void requestMotionAccess();
    setOverlay(overlay ?? document.body.appendChild(document.createElement('div')));
    if (!sound) setSound(createSound(FOUND_SOUND));
    startedAtRef.current = Date.now();
    setPhase('playing');
  };

  const finishWith = (next: Outcome) => {
    writeOutcome(resultKey, next);
    setOutcome(next);
    setPhase('done');
  };

  const handleCrash = () => {
    crashesRef.current += 1;
    setWorldPlayfield(lazyPlayfield);
    if (crashesRef.current < MAX_CRASHES) setPhase('intro');
    else finishWith('found');
    void reloadIfOutdated();
  };

  const found = outcome === 'found';

  const handleContinue = () => {
    const { score, maxPossibleScore } = worldScore(found, settings);
    writeOutcome(resultKey, null);
    setLeaving(true);
    onComplete({
      score,
      maxPossibleScore,
      durationMs: startedAtRef.current ? Date.now() - startedAtRef.current : 0,
      hintUsed: false,
      metadata: { found, skipped: outcome === 'skipped', scene: 'policeStation' },
    });
  };

  const { score } = worldScore(found, settings);

  return (
    <>
      <Wrap>
        <DesktopStationHeaderBand>
          <Title style={themedTitleInk(textColor)}>{settings.title || t.title}</Title>
        </DesktopStationHeaderBand>
        <Postcard src={INTRO_IMAGE} alt="" />
        <Bubble>
          <BubbleText>{settings.instructions || t.howToPlay}</BubbleText>
          <StepList>
            {t.steps.map((step, index) => (
              <StepItem key={step}>
                <StepNumber>{index + 1}</StepNumber>
                <span>{step}</span>
              </StepItem>
            ))}
          </StepList>
          <MetaRow>
            <span>{t.walkMeta(settings.walkMeters)}</span>
            <MetaDivider />
            <span>{t.flashlightMeta}</span>
          </MetaRow>
          <SafetyLine>{t.safety}</SafetyLine>
        </Bubble>
      </Wrap>
      <Row>
        <PrimaryActionButton type="button" onClick={start} disabled={leaving}>{t.start}</PrimaryActionButton>
      </Row>
      {phase === 'playing' && overlay && (
        <SceneBoundary onCrash={handleCrash}>
          <Suspense fallback={null}>
            <WorldPlayfield labels={labels} walkMeters={settings.walkMeters} overlayRoot={overlay} sound={sound} skipAfterSeconds={settings.skipAfterSeconds} onFound={() => finishWith('found')} onSkip={() => finishWith('skipped')} />
          </Suspense>
        </SceneBoundary>
      )}
      {phase === 'done' && !leaving && createPortal(
        <>
          {found && (
            <ConfettiLayer>
              <ConfettiOverlay />
            </ConfettiLayer>
          )}
          <ResultOverlay>
            <CelebrationScene aria-hidden="true">
              <CelebrationGlow />
              <FileHero src={FINISH_IMAGE} alt="" />
              {found && (
                <>
                  <Sparkle style={{ left: '18%', top: 24, width: 20, height: 20 }} />
                  <Sparkle style={{ right: '16%', top: 34, width: 15, height: 15, background: '#fff2a8', animationDelay: '-0.8s' }} />
                  <Sparkle style={{ left: '9%', top: 96, width: 11, height: 11, background: '#fff2a8', animationDelay: '-0.4s' }} />
                  <Sparkle style={{ right: '8%', top: 110, width: 12, height: 12, animationDelay: '-1.4s' }} />
                </>
              )}
            </CelebrationScene>
            <ResultHeadline>{settings.finishTitle || t.finishTitle}</ResultHeadline>
            <EndCard>
              <EndTab>{t.finishTab}</EndTab>
              {settings.finishImageUrl && <EndImage src={settings.finishImageUrl} alt="" />}
              <EndText>{settings.finishText || (found ? t.finishText : t.skippedText)}</EndText>
              {score > 0 && (
                <EndScore>
                  <SignedNumber>+{score}</SignedNumber> {t.pointsWord}
                </EndScore>
              )}
            </EndCard>
          </ResultOverlay>
          <ResultActions>
            <PrimaryActionButton type="button" onClick={handleContinue}>{t.finish}</PrimaryActionButton>
          </ResultActions>
        </>,
        document.body,
      )}
    </>
  );
}
