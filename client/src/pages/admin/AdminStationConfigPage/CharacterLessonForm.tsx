import { useState, type ReactNode } from 'react';
import { styled } from '@mui/material/styles';
import CharacterLesson from '../../../components/stations/CharacterLesson';
import FileUploadButton from '../../../components/FileUploadButton';
import { Input } from '../../../components/styled';
import { useTranslations } from '../../../context/LanguageContext';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { emptyQuestion, LESSON_POINTS, lessonWithSample, type CharacterLessonSettings, type LessonPoint, type LessonQuestion } from '../../../utils/characterLesson';
import LessonStylePicker from '../LessonStylePicker';
import PhonePreview from '../PhonePreview';
import { InlineRow, ItemPanel, ItemPanelHeader, ItemPanelTitle, SectionDescription, SectionLabelNoMargin, SmallOutlineButton, SubLabel, ToggleButton } from '../styled';
import { texts } from './CharacterLessonForm.i18n';

const TYPING_PAUSE_MS = 500;

const Layout = styled('div')({
  display: 'flex',
  gap: 32,
  alignItems: 'flex-start',
  '@media (max-width: 900px)': { flexDirection: 'column-reverse', alignItems: 'stretch' },
});

const Fields = styled('div')({ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 28 });

const Section = styled('section')({ display: 'flex', flexDirection: 'column', gap: 12 });

const Pair = styled('div')({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12 });

const LongText = styled('textarea')({
  display: 'block',
  width: '100%',
  minHeight: 84,
  padding: '14px 16px',
  border: '2px solid #e0e0e0',
  borderRadius: 12,
  outline: 'none',
  boxSizing: 'border-box',
  background: '#fafafa',
  fontFamily: 'inherit',
  fontSize: 16,
  lineHeight: 1.5,
  textAlign: 'start',
  resize: 'vertical',
  '&:focus': { borderColor: '#6c5ce7', background: '#fff' },
});

const Picture = styled('img')({ width: 60, height: 76, borderRadius: 10, objectFit: 'cover', objectPosition: '50% 0', background: '#e9e6f5' });

const AnswerRow = styled('label')({ display: 'flex', alignItems: 'center', gap: 10 });

const CorrectRadio = styled('input')({ flex: 'none', width: 20, height: 20, margin: 0, accentColor: '#23a55a', cursor: 'pointer' });

const PreviewColumn = styled('div')({
  position: 'sticky',
  top: 16,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  '@media (max-width: 900px)': { position: 'static' },
});

const Note = styled('p')({ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#6b6880' });

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return <label><SubLabel>{label}</SubLabel>{children}</label>;
}

function LessonPreview({ lesson, sample }: { lesson: CharacterLessonSettings; sample: Partial<CharacterLessonSettings> }) {
  const [round, setRound] = useState(0);
  const shown = useDebouncedValue(JSON.stringify(lessonWithSample(lesson, sample)), TYPING_PAUSE_MS);
  return (
    <PhonePreview>
      <CharacterLesson key={round + shown} settings={JSON.parse(shown)} onDone={() => setRound(round + 1)} />
    </PhonePreview>
  );
}

interface CharacterLessonFormProps {
  value: CharacterLessonSettings;
  onChange: (next: CharacterLessonSettings) => void;
}

export default function CharacterLessonForm({ value, onChange }: CharacterLessonFormProps) {
  const t = useTranslations(texts);
  const { points, question } = value;
  const update = (patch: Partial<CharacterLessonSettings>) => onChange({ ...value, ...patch });
  const editPoint = (index: number, patch: Partial<LessonPoint>) => update({ points: points.map((point, i) => (i === index ? { ...point, ...patch } : point)) });
  const editQuestion = (patch: Partial<LessonQuestion>) => update({ question: { ...(question ?? emptyQuestion()), ...patch } });

  return (
    <Layout>
      <Fields>
        <Section>
          <div>
            <SectionLabelNoMargin>{t.designSection}</SectionLabelNoMargin>
            <Note>{t.designHelp}</Note>
            <LessonStylePicker value={value.style} onChange={(style) => update({ style })} />
          </div>
        </Section>

        <Section>
          <SectionLabelNoMargin>{t.characterSection}</SectionLabelNoMargin>
          <Pair>
            <Labeled label={t.characterName}><Input value={value.characterName} onChange={(e) => update({ characterName: e.target.value })} /></Labeled>
            <Labeled label={t.characterRole}><Input value={value.characterRole} onChange={(e) => update({ characterRole: e.target.value })} /></Labeled>
          </Pair>
          <div>
            <SubLabel>{t.characterImage}</SubLabel>
            <InlineRow>
              {value.characterImage && <Picture src={value.characterImage} alt={value.characterName} />}
              <FileUploadButton accept="image/*" onUploaded={(characterImage) => update({ characterImage })} />
              {value.characterImage && <SmallOutlineButton type="button" onClick={() => update({ characterImage: '' })}>{t.remove}</SmallOutlineButton>}
            </InlineRow>
            <SectionDescription style={{ margin: '8px 0 0' }}>{t.characterImageHelp}</SectionDescription>
          </div>
        </Section>

        <Section>
          <SectionLabelNoMargin>{t.contentSection}</SectionLabelNoMargin>
          <Labeled label={t.title}><Input value={value.title} onChange={(e) => update({ title: e.target.value })} /></Labeled>
          <Labeled label={t.intro}><Input value={value.intro} onChange={(e) => update({ intro: e.target.value })} /></Labeled>
          <Note>{t.pointsHelp}</Note>
          <div>
            {points.map((point, index) => (
              <ItemPanel key={index}>
                <ItemPanelHeader>
                  <ItemPanelTitle>{t.point} {index + 1}</ItemPanelTitle>
                  {points.length > LESSON_POINTS.min && (
                    <SmallOutlineButton type="button" onClick={() => update({ points: points.filter((_, i) => i !== index) })}>{t.remove}</SmallOutlineButton>
                  )}
                </ItemPanelHeader>
                <Section>
                  <Labeled label={t.pointTitle}><Input value={point.title} onChange={(e) => editPoint(index, { title: e.target.value })} /></Labeled>
                  <Labeled label={t.pointText}><LongText value={point.text} onChange={(e) => editPoint(index, { text: e.target.value })} /></Labeled>
                </Section>
              </ItemPanel>
            ))}
            {points.length < LESSON_POINTS.max && (
              <SmallOutlineButton type="button" onClick={() => update({ points: [...points, { title: '', text: '' }] })}>{t.addPoint}</SmallOutlineButton>
            )}
          </div>
          <Labeled label={t.takeaway}><Input value={value.takeaway} onChange={(e) => update({ takeaway: e.target.value })} /></Labeled>
        </Section>

        <Section>
          <InlineRow>
            <SectionLabelNoMargin>{t.questionSection}</SectionLabelNoMargin>
            <ToggleButton type="button" aria-label={t.questionSection} aria-pressed={question !== null} selected={question !== null} onClick={() => update({ question: question ? null : emptyQuestion() })}>
              {question ? 'ON' : 'OFF'}
            </ToggleButton>
          </InlineRow>
          <Note>{t.questionHelp}</Note>
          {question && (
            <>
              <Labeled label={t.questionText}><Input value={question.text} onChange={(e) => editQuestion({ text: e.target.value })} /></Labeled>
              <SubLabel style={{ margin: 0 }}>{t.answersHelp}</SubLabel>
              {question.answers.map((answer, index) => (
                <AnswerRow key={index}>
                  <CorrectRadio type="radio" name="lesson-correct" aria-label={`${t.answersHelp}: ${index + 1}`} checked={question.correct === index} onChange={() => editQuestion({ correct: index })} />
                  <Input aria-label={`${t.answer} ${index + 1}`} value={answer} onChange={(e) => editQuestion({ answers: question.answers.map((old, i) => (i === index ? e.target.value : old)) })} />
                </AnswerRow>
              ))}
              <Labeled label={t.explanation}><Input value={question.explanation} onChange={(e) => editQuestion({ explanation: e.target.value })} /></Labeled>
            </>
          )}
        </Section>
      </Fields>

      <PreviewColumn>
        <SubLabel>{t.preview}</SubLabel>
        <LessonPreview lesson={value} sample={t.sample} />
        <Note>{t.previewHint}</Note>
      </PreviewColumn>
    </Layout>
  );
}
