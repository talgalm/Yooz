import { useState, useRef, useCallback } from 'react';
import { styled } from '@mui/material/styles';
import { DESKTOP_BREAKPOINT, DESKTOP_STATION_WIDTH } from '../games/styled';
import type { StationItemData } from '../../pages/StoryModulePage/types';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { texts } from './FeedbackStation.i18n';
import { combinedNotes, feedbackItemsFrom } from './feedbackItems';

interface FeedbackQuestion {
  text: string;
}

interface FeedbackSettings {
  title?: string;
  introText?: string;
  questions?: FeedbackQuestion[];
  notesEnabled?: boolean;
  notesPlaceholder?: string;
}

export interface FeedbackResult {
  answers: { questionIndex: number; questionText: string; value: number; label: string }[];
  notes: string;
  texts: { itemIndex: number; prompt: string; text: string }[];
}

const RATING_LEVELS = [
  { value: 1, emoji: '😞' },
  { value: 2, emoji: '😕' },
  { value: 3, emoji: '😐' },
  { value: 4, emoji: '🙂' },
  { value: 5, emoji: '😊' },
  { value: 6, emoji: '🤩' },
];

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

const FeedbackContainer = styled('div')({
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  padding: '20px 16px 32px',
  maxWidth: 540,
  width: '100%',
  margin: '0 auto',
  overflowY: 'auto',
  gap: 12,
  [DESKTOP_BREAKPOINT]: {
    maxWidth: DESKTOP_STATION_WIDTH,
    padding: '32px 24px 48px',
    gap: 16,
  },
});

const READABLE_ON_ANY_BACKGROUND = '0 1px 3px rgba(0,0,0,0.45)';

const Title = styled('h2')({
  fontSize: 24,
  fontWeight: 700,
  color: '#fff',
  textShadow: READABLE_ON_ANY_BACKGROUND,
  textAlign: 'center',
  margin: '0 0 4px',
  [DESKTOP_BREAKPOINT]: {
    fontSize: 32,
    marginBottom: 8,
  },
});

const IntroText = styled('p')({
  fontSize: 18,
  fontWeight: 500,
  color: 'rgba(255,255,255,0.92)',
  textShadow: READABLE_ON_ANY_BACKGROUND,
  textAlign: 'center',
  margin: '0 0 10px',
  lineHeight: 1.55,
});

const QuestionCard = styled('div')<{ answered: boolean }>(({ answered }) => ({
  background: '#fff',
  borderRadius: 14,
  padding: '18px 16px 14px',
  border: answered ? '2.5px solid var(--palette-accent, #6c5ce7)' : '2px solid #e8e4ef',
  boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
  transition: 'border-color 0.2s',
}));

const QuestionText = styled('div')({
  fontSize: 17,
  fontWeight: 600,
  color: '#333',
  textAlign: 'center',
  marginBottom: 16,
  lineHeight: 1.5,
});

const SliderContainer = styled('div')({
  position: 'relative',
  padding: '20px 14px 0',
  touchAction: 'none',
  userSelect: 'none',
});

const SliderTrack = styled('div')({
  position: 'relative',
  height: 4,
  background: '#e0dce8',
  borderRadius: 2,
});

const SliderFill = styled('div', noForward)<{ pct: number; $rtl: boolean }>(({ pct, $rtl }) => ({
  position: 'absolute',
  [$rtl ? 'right' : 'left']: 0,
  top: 0,
  height: '100%',
  width: `${pct}%`,
  background: `linear-gradient(${$rtl ? 90 : 270}deg, var(--palette-accent, #e74c8b), var(--palette-accent-edge, #6c5ce7))`,
  borderRadius: 2,
  transition: 'width 0.15s',
}));

const ThumbOuter = styled('div', noForward)<{ pct: number; $rtl: boolean }>(({ pct, $rtl }) => ({
  position: 'absolute',
  top: -14,
  [$rtl ? 'right' : 'left']: `${pct}%`,
  transform: `translateX(${$rtl ? 50 : -50}%)`,
  width: 32,
  height: 32,
  borderRadius: '50%',
  background: 'var(--palette-accent, #e74c8b)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--palette-accent-ink, #fff)',
  fontSize: 14,
  fontWeight: 700,
  boxShadow: '0 2px 8px var(--palette-accent-glow, rgba(231,76,139,0.35))',
  cursor: 'grab',
  transition: `${$rtl ? 'right' : 'left'} 0.15s`,
  zIndex: 2,
  '&:active': {
    cursor: 'grabbing',
    transform: `translateX(${$rtl ? 50 : -50}%) scale(1.1)`,
  },
}));

const TicksRow = styled('div')({
  display: 'flex',
  justifyContent: 'space-between',
  marginTop: 8,
  padding: '0 1px',
});

const Tick = styled('button')<{ active: boolean }>(({ active }) => ({
  background: 'none',
  border: 'none',
  padding: '4px 0',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: active ? 700 : 500,
  color: active ? 'var(--palette-accent-deep, #6c5ce7)' : '#999',
  fontFamily: 'inherit',
  width: 14,
  textAlign: 'center',
}));

const AnswerLabel = styled('div')({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  gap: 6,
  marginTop: 10,
  fontSize: 15,
  fontWeight: 600,
  color: 'var(--palette-accent-deep, #6c5ce7)',
  minHeight: 20,
});

const NotesCard = styled('div')({
  background: '#fff',
  borderRadius: 14,
  padding: '14px 16px',
  border: '2px solid #e8e4ef',
});

const NotesPrompt = styled('div')({
  fontSize: 17,
  fontWeight: 600,
  color: '#333',
  textAlign: 'center',
  marginBottom: 10,
  lineHeight: 1.5,
});

const NotesArea = styled('textarea')({
  width: '100%',
  minHeight: 60,
  padding: '10px 14px',
  borderRadius: 10,
  border: '1.5px solid #e0dce8',
  background: 'var(--palette-paper, #faf8fe)',
  color: '#333',
  fontSize: 16,
  fontFamily: 'inherit',
  resize: 'vertical',
  outline: 'none',
  '&::placeholder': {
    color: '#aaa',
  },
  '&:focus': {
    borderColor: 'var(--palette-accent, #6c5ce7)',
  },
});

const SubmitButton = styled('button')<{ disabled?: boolean }>(({ disabled }) => ({
  width: '100%',
  padding: '16px',
  borderRadius: 12,
  border: 'none',
  background: disabled ? 'var(--palette-accent-edge, #b8b0e8)' : 'var(--palette-accent, #6c5ce7)',
  color: disabled ? 'var(--palette-accent-deep, #fff)' : 'var(--palette-accent-ink, #fff)',
  fontSize: 18,
  fontWeight: 700,
  cursor: disabled ? 'default' : 'pointer',
  fontFamily: 'inherit',
  transition: 'background 0.2s, transform 0.1s',
  marginTop: 4,
  boxShadow: disabled ? 'none' : '0 4px 14px var(--palette-accent-glow, rgba(108,92,231,0.35))',
  ...(!disabled && {
    '&:active': {
      transform: 'scale(0.98)',
    },
  }),
}));

function SliderQuestion({
  question,
  index,
  value,
  onSelect,
}: {
  question: FeedbackQuestion;
  index: number;
  value: number | undefined;
  onSelect: (qIndex: number, value: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const rtl = useLang().dir === 'rtl';

  const valueToPercent = (v: number) => ((v - 1) / 5) * 100;

  const percentToValue = useCallback((clientX: number) => {
    if (!trackRef.current) return 1;
    const rect = trackRef.current.getBoundingClientRect();
    const fromLeft = (clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, rtl ? 1 - fromLeft : fromLeft));
    return Math.round(clamped * 5) + 1;
  }, [rtl]);

  const handleTrackClick = (e: React.MouseEvent) => {
    const val = percentToValue(e.clientX);
    onSelect(index, val);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const val = percentToValue(e.clientX);
    onSelect(index, val);
  };

  const handlePointerUp = () => {
    dragging.current = false;
  };

  const t = useTranslations(texts);
  const currentValue = value ?? 0;
  const hasValue = value !== undefined;
  const pct = hasValue ? valueToPercent(currentValue) : 0;
  const level = hasValue ? RATING_LEVELS.find((l) => l.value === currentValue) : null;

  return (
    <QuestionCard answered={hasValue}>
      <QuestionText>{question.text}</QuestionText>

      <SliderContainer>
        <SliderTrack ref={trackRef} onClick={handleTrackClick}>
          {hasValue && <SliderFill pct={pct} $rtl={rtl} />}
          {hasValue && (
            <ThumbOuter
              pct={pct}
              $rtl={rtl}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              {currentValue}
            </ThumbOuter>
          )}
        </SliderTrack>
        <TicksRow>
          {RATING_LEVELS.map((l) => (
            <Tick
              key={l.value}
              type="button"
              active={currentValue === l.value}
              onClick={() => onSelect(index, l.value)}
            >
              {l.value}
            </Tick>
          ))}
        </TicksRow>
      </SliderContainer>

      <AnswerLabel>
        {level ? (
          <>
            <span>{t.levels[level.value - 1]}</span>
            <span>{level.emoji}</span>
          </>
        ) : (
          <span style={{ color: '#bbb', fontWeight: 400 }}>{t.tapToChoose}</span>
        )}
      </AnswerLabel>
    </QuestionCard>
  );
}

interface FeedbackStationProps {
  station: StationItemData;
  onContinue: (feedbackResult: FeedbackResult) => void;
  textColor?: string;
}

export default function FeedbackStation({ station, onContinue, textColor }: FeedbackStationProps) {
  const t = useTranslations(texts);
  const settings = (station.settings || {}) as FeedbackSettings;
  const items = feedbackItemsFrom((station.settings || {}) as Record<string, unknown>);
  const sliderNumber = new Map<number, number>();
  items.forEach((item, i) => { if (item.type === 'slider') sliderNumber.set(i, sliderNumber.size); });
  const sliderCount = sliderNumber.size;
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [textAnswers, setTextAnswers] = useState<Record<number, string>>({});

  const allAnswered = Array.from({ length: sliderCount }, (_, i) => answers[i] !== undefined).every(Boolean);
  const answeredCount = Object.keys(answers).length;

  const handleSelect = (qIndex: number, value: number) => {
    setAnswers((prev) => ({ ...prev, [qIndex]: value }));
  };

  const handleSubmit = () => {
    if (!allAnswered) return;

    const texts = items.flatMap((item, itemIndex) => (item.type === 'text'
      ? [{ itemIndex, prompt: item.text, text: (textAnswers[itemIndex] ?? '').trim() }]
      : []));
    const result: FeedbackResult = {
      answers: items.flatMap((item, itemIndex) => {
        if (item.type !== 'slider') return [];
        const questionIndex = sliderNumber.get(itemIndex) as number;
        const val = answers[questionIndex];
        return [{
          questionIndex,
          questionText: item.text,
          value: val,
          label: t.levels[val - 1] || '',
        }];
      }),
      notes: combinedNotes(texts),
      texts: texts.filter((entry) => entry.text),
    };

    onContinue(result);
  };

  return (
    <FeedbackContainer>
      {settings.title && (
        <Title style={textColor ? { color: textColor } : undefined}>{settings.title}</Title>
      )}
      {settings.introText && (
        <IntroText style={textColor ? { color: textColor, opacity: 0.85 } : undefined}>
          {settings.introText}
        </IntroText>
      )}

      {items.map((item, itemIndex) => (item.type === 'slider' ? (
        <SliderQuestion
          key={itemIndex}
          question={{ text: item.text }}
          index={sliderNumber.get(itemIndex) as number}
          value={answers[sliderNumber.get(itemIndex) as number]}
          onSelect={handleSelect}
        />
      ) : (
        <NotesCard key={itemIndex}>
          {item.text && <NotesPrompt>{item.text}</NotesPrompt>}
          <NotesArea
            placeholder={item.placeholder || (item.text ? t.writeHere : t.notesPlaceholder)}
            value={textAnswers[itemIndex] ?? ''}
            onChange={(e) => setTextAnswers((prev) => ({ ...prev, [itemIndex]: e.target.value }))}
          />
        </NotesCard>
      )))}

      <SubmitButton
        disabled={!allAnswered}
        onClick={handleSubmit}
      >
        {allAnswered ? t.finish : t.answerAll(answeredCount, sliderCount)}
      </SubmitButton>
    </FeedbackContainer>
  );
}
