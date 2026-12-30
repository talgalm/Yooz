import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { Input, SelectionButton } from '../../../components/styled';
import {
  InlineRow,
  ItemPanel,
  ItemPanelHeader,
  ItemPanelTitle,
  RemoveOutlineButton,
  SectionDescription,
  SectionLabel,
  SmallOutlineButton,
} from '../styled';
import { NEW_READY_ANSWER, type AnswerMode, type CharacterAnswers, type ReadyAnswer } from '../../../utils/readyAnswers';
import AnswerRecording from './AnswerRecording';
import { texts } from './CharacterAnswersForm.i18n';

const Section = styled('div')({
  margin: '8px 0 16px',
});

const Help = styled(SectionDescription)({
  margin: '6px 0 12px',
  fontSize: 13,
  color: '#666',
});

const AnswerText = styled('textarea')({
  width: '100%',
  marginTop: 8,
  padding: '12px 14px',
  fontSize: 14,
  lineHeight: 1.5,
  border: '1px solid #d8dce5',
  borderRadius: 10,
  outline: 'none',
  background: '#ffffff',
  color: '#1a1a2e',
  fontFamily: 'inherit',
  resize: 'vertical',
  minHeight: 72,
  boxSizing: 'border-box',
  '&:focus': { borderColor: '#6c5ce7' },
});

interface CharacterAnswersFormProps {
  value: CharacterAnswers;
  onChange: (next: CharacterAnswers) => void;
  suggestAnswers: () => ReadyAnswer[];
}

export default function CharacterAnswersForm({ value, onChange, suggestAnswers }: CharacterAnswersFormProps) {
  const t = useTranslations(texts);
  const { answerMode, readyAnswers } = value;
  const setAnswers = (next: ReadyAnswer[]) => onChange({ ...value, readyAnswers: next });
  const updateAnswer = (index: number, patch: Partial<ReadyAnswer>) =>
    setAnswers(readyAnswers.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const choose = (mode: AnswerMode) => {
    if (mode === 'ai' || readyAnswers.length > 0) {
      onChange({ ...value, answerMode: mode });
      return;
    }
    const suggested = suggestAnswers();
    onChange({ answerMode: mode, readyAnswers: suggested.length > 0 ? suggested : [NEW_READY_ANSWER] });
  };

  return (
    <Section>
      <SectionLabel>{t.howItAnswers}</SectionLabel>
      <InlineRow>
        <SelectionButton type="button" selected={answerMode === 'ai'} aria-pressed={answerMode === 'ai'} onClick={() => choose('ai')}>{t.withAi}</SelectionButton>
        <SelectionButton type="button" selected={answerMode === 'ready'} aria-pressed={answerMode === 'ready'} onClick={() => choose('ready')}>{t.withReady}</SelectionButton>
      </InlineRow>
      <Help>{answerMode === 'ready' ? t.withReadyHelp : t.withAiHelp}</Help>

      {answerMode === 'ready' && (
        <>
          {readyAnswers.map((item, i) => (
            <ItemPanel key={i}>
              <ItemPanelHeader>
                <ItemPanelTitle>{t.pair(i + 1)}</ItemPanelTitle>
                <RemoveOutlineButton type="button" onClick={() => setAnswers(readyAnswers.filter((_, j) => j !== i))}>{t.remove}</RemoveOutlineButton>
              </ItemPanelHeader>
              <Input aria-label={t.question} placeholder={t.questionPlaceholder} value={item.question} onChange={(e) => updateAnswer(i, { question: e.target.value })} />
              <AnswerText aria-label={t.answer} placeholder={t.answerPlaceholder} value={item.answer} onChange={(e) => updateAnswer(i, { answer: e.target.value })} />
              <AnswerRecording key={item.audioUrl ?? 'none'} answer={item.answer} audioUrl={item.audioUrl} onChange={(audioUrl) => updateAnswer(i, { audioUrl })} />
            </ItemPanel>
          ))}
          <SmallOutlineButton type="button" onClick={() => setAnswers([...readyAnswers, NEW_READY_ANSWER])}>+ {t.add}</SmallOutlineButton>
        </>
      )}
    </Section>
  );
}
