import { styled } from '@mui/material/styles';
import OrderGame from '../../../components/games/OrderGame';
import TriviaGame from '../../../components/games/TriviaGame';
import PuzzleGame from '../../../components/games/PuzzleGame';
import TrueFalseGame from '../../../components/games/TrueFalseGame';
import AvatarStation from '../../../components/stations/AvatarStation';
import ThemedBackground from '../../../components/ThemedBackground';
import InvestigationStation from '../../../components/stations/InvestigationStation';
import { ActivityPlayingHeaderProvider } from '../../../context/activityPlayingHeaderContext';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { texts } from './GameLookSection.i18n';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { embeddedThemeOf, gameLookToSave, lookOf, type GameLookChoice } from '../../../utils/gameLook';

const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 780;
const PREVIEW_SCALE = 0.5;
const TYPING_PAUSE_MS = 500;

const Phone = styled('div')({
  width: PHONE_WIDTH * PREVIEW_SCALE,
  height: PHONE_HEIGHT * PREVIEW_SCALE,
  boxSizing: 'content-box',
  overflow: 'hidden',
  border: '6px solid #222',
  borderRadius: 24,
  boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
  direction: 'ltr',
});

const Screen = styled('div')({
  position: 'relative',
  boxSizing: 'border-box',
  width: PHONE_WIDTH,
  height: PHONE_HEIGHT,
  display: 'flex',
  flexDirection: 'column',
  '& > *': { minWidth: '100%' },
  transform: `scale(${PREVIEW_SCALE})`,
  transformOrigin: 'top left',
});

const StationFrame = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  height: PHONE_HEIGHT,
  '&& > *': { width: '100%', boxSizing: 'border-box' },
  '&& h2': { color: '#fff', fontSize: 27, letterSpacing: 'normal' },
});

const BLEEDS_PAST_PAGE_MARGINS = { paddingInlineEnd: 32 } as const;

function sampleContent(question: string): Record<string, unknown> {
  const answers = ['1', '2', '3', '4'].map((text, i) => ({ text, isCorrect: i === 0, explanation: '' }));
  return {
    statements: [{ text: question, isTrue: true }],
    rounds: [{ title: question, cards: ['1', '2', '3'] }],
    questions: [{ text: question, answers }],
    puzzleImage: '/assets/games/jigsaw/harbor.webp',
  };
}

const LOOK_FIELDS = ['design', 'investigationTheme', 'gameStyle', 'triviaMode', 'jigsawTheme', 'puzzleVariant', 'archiveMode', 'machineMode', 'hint'];

function isBlank(value: unknown) {
  return value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

function shownContent(content: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(content).filter(([field, value]) => !LOOK_FIELDS.includes(field) && !isBlank(value)));
}

function firstFloorOnly(rounds: unknown, question: string) {
  const floor = Array.isArray(rounds) ? rounds[0] : {};
  return [{ ...floor, question, options: floor?.options?.length === 3 ? ['1', '2', '3'] : ['1', '2'], correct: 0 }];
}

function briefOf({ description, descriptionAsPopup }: Record<string, unknown>) {
  return typeof description === 'string' && !descriptionAsPopup ? description : undefined;
}

const stayOnIntro = () => {};

interface GameLookPreviewProps {
  type: string;
  choice: GameLookChoice;
  name: string;
  content: Record<string, unknown>;
  sampleQuestion: string;
}

export default function GameLookPreview({ type, choice, name, content, sampleQuestion }: GameLookPreviewProps) {
  const { dir } = useLang();
  const t = useTranslations(texts);
  const shown = shownContent(content);
  const contentKey = useDebouncedValue(JSON.stringify([type, name, shown]), TYPING_PAUSE_MS);
  const key = lookOf(choice) + contentKey;
  const settings: Record<string, unknown> = type === 'investigation'
    ? {
      ...shown,
      rounds: firstFloorOnly(content.rounds, sampleQuestion),
      investigationTheme: embeddedThemeOf(choice),
      design: choice.ownColors ? choice.design : {},
    }
    : { ...sampleContent(sampleQuestion), ...shown, ...gameLookToSave(type, choice) };
  const game = { _id: 'preview', type, name, settings };

  return (
    <Phone inert>
      <Screen dir={dir} style={type === 'trueFalse' && choice.style === 'classic' ? BLEEDS_PAST_PAGE_MARGINS : undefined}>
        <ActivityPlayingHeaderProvider>
          {type === 'trueFalse' && <TrueFalseGame key={key} game={game} onComplete={stayOnIntro} />}
          {type === 'order' && <OrderGame key={key} game={game} onComplete={stayOnIntro} />}
          {type === 'trivia' && <TriviaGame key={key} game={game} onComplete={stayOnIntro} />}
          {type === 'puzzle' && <PuzzleGame key={key} game={game} onComplete={stayOnIntro} />}
          {type === 'avatar' && (
            <ThemedBackground>
              <StationFrame>
                <AvatarStation
                  key={key}
                  station={{ _id: 'preview', type: 'station', stationType: 'avatar', name, description: briefOf(shown), settings: { ...settings, descriptionAsPopup: false } }}
                  onContinue={stayOnIntro}
                  continueLabel={t.continueLabel}
                />
              </StationFrame>
            </ThemedBackground>
          )}
          {type === 'investigation' && <InvestigationStation key={key} name={name} settings={settings} onComplete={stayOnIntro} />}
        </ActivityPlayingHeaderProvider>
      </Screen>
    </Phone>
  );
}
