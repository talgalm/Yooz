import { useState, forwardRef, useImperativeHandle, useEffect } from 'react';
import { styled } from '@mui/material/styles';
import FileUploadButton from '../../../components/FileUploadButton';
import {
  SectionLabel,
  SectionLabelNoMargin,
  SubLabel,
  ItemPanel,
  ItemPanelHeader,
  ItemPanelTitle,
  SectionSubHeaderRow,
  InlineRow,
  VerticalStackGap10,
  ScoringRow,
  ScoringLabel,
  ScoringInput,
  SmallOutlineButton,
  RemoveOutlineButton,
  TinyDangerButton,
  AddButton,
  ScoringToggleButton,
  AnswerPanel,
  AnswerPill,
  FlexInput,
  InputMb8,
  CardItemRow,
  AnswerInput,
  ExplanationInput,
} from '../styled';
import type { TriviaQuestion, TriviaAnswer, TriviaScoring, GameConfigHandle } from './types';
import SuccessPopupFields, { patchSuccessPopup, successPopupDraftFrom, successPopupToSave, type SuccessPopupDraft } from './SuccessPopupFields';

const MediaUploadRow = styled(InlineRow)({
  marginBottom: 12,
});

interface TriviaGameConfigProps {
  t: Record<string, string>;
  initialSettings?: Record<string, unknown>;
}

export default forwardRef<GameConfigHandle, TriviaGameConfigProps>(
  function TriviaGameConfig({ t, initialSettings }, ref) {
    const [questions, setQuestions] = useState<TriviaQuestion[]>([
      { text: '', hint: '', media: '', answers: [{ text: '', isCorrect: true, explanation: '' }, { text: '', isCorrect: false, explanation: '' }] },
    ]);
    const [triviaScoring, setTriviaScoring] = useState<TriviaScoring>({
      correctAnswerPoints: 10,
      wrongAnswerPenalty: 0,
      timeLimitSeconds: 10,
    });
    const [shuffleAnswers, setShuffleAnswers] = useState(true);
    const [archiveMode, setArchiveMode] = useState(!initialSettings);
    const [stageTrivia, setStageTrivia] = useState(false);
    const [includeHelpers, setIncludeHelpers] = useState(true);
    const [multiChoice, setMultiChoice] = useState(false);

    useEffect(() => {
      if (!initialSettings) return;
      const s = initialSettings;
      setArchiveMode(s.archiveMode === true);
      if (Array.isArray(s.questions)) {
        setQuestions(
          (s.questions as { text: string; topic?: string; hint?: string; media?: string; successPopup?: unknown; answers: { text: string; isCorrect: boolean; explanation?: string }[] }[]).map((q) => ({
            text: q.text || '',
            topic: q.topic || '',
            hint: q.hint || '',
            media: q.media || '',
            successPopup: successPopupDraftFrom(q.successPopup),
            answers: (q.answers || []).map((a) => ({
              text: a.text || '',
              isCorrect: a.isCorrect || false,
              explanation: a.explanation || '',
            })),
          }))
        );
      }
      if (s.scoring && typeof s.scoring === 'object') {
        const sc = s.scoring as Record<string, unknown>;
        const hasTimeKey = Object.prototype.hasOwnProperty.call(sc, 'timeLimitSeconds');
        const rawTime = sc.timeLimitSeconds;
        const timeLimitSeconds = hasTimeKey
          ? Math.max(0, Number(rawTime) || 0)
          : 0;
        setTriviaScoring({
          correctAnswerPoints: (sc.correctAnswerPoints as number) ?? 10,
          wrongAnswerPenalty: (sc.wrongAnswerPenalty as number) ?? 0,
          timeLimitSeconds,
        });
      }
      if (typeof s.shuffleAnswers === 'boolean') {
        setShuffleAnswers(s.shuffleAnswers);
      }
      setStageTrivia(s.triviaMode === 'stage');
      setIncludeHelpers(typeof s.includeHelpers === 'boolean' ? s.includeHelpers : true);
      if (typeof s.multiChoice === 'boolean') setMultiChoice(s.multiChoice);
    }, [initialSettings]);

    useImperativeHandle(ref, () => ({
      validate() {
        const validQuestions = questions.filter(
          (q) => q.text.trim() && q.answers.filter((a) => a.text.trim()).length >= 2
        );
        if (validQuestions.length === 0) return t.noQuestions;
        return null;
      },
      getSettings() {
        return {
          questions: questions
            .filter((q) => q.text.trim() && q.answers.filter((a) => a.text.trim()).length >= 2)
            .map((q) => ({
              text: q.text.trim(),
              topic: q.topic?.trim() || undefined,
              hint: q.hint.trim() || undefined,
              media: q.media.trim() || undefined,
              ...(successPopupToSave(q.successPopup) && { successPopup: successPopupToSave(q.successPopup) }),
              answers: q.answers
                .filter((a) => a.text.trim())
                .map((a) => ({
                  text: a.text.trim(),
                  isCorrect: a.isCorrect,
                  explanation: a.explanation.trim() || undefined,
                })),
            })),
          scoring: {
            correctAnswerPoints: triviaScoring.correctAnswerPoints,
            wrongAnswerPenalty: triviaScoring.wrongAnswerPenalty,
            timeLimitSeconds: triviaScoring.timeLimitSeconds || undefined,
          },
          shuffleAnswers,
          archiveMode,
          triviaMode: archiveMode || stageTrivia ? 'stage' : 'classic',
          includeHelpers,
          multiChoice,
        };
      },
      fillRandom() {
        setQuestions([
          {
            text: 'מהי בירת ישראל?',
            hint: 'עיר קדושה',
            media: '',
            answers: [
              { text: 'ירושלים', isCorrect: true, explanation: 'ירושלים היא בירת ישראל' },
              { text: 'תל אביב', isCorrect: false, explanation: '' },
              { text: 'חיפה', isCorrect: false, explanation: '' },
              { text: 'באר שבע', isCorrect: false, explanation: '' },
            ],
          },
          {
            text: 'כמה צבעים יש בקשת?',
            hint: '',
            media: '',
            answers: [
              { text: '5', isCorrect: false, explanation: '' },
              { text: '7', isCorrect: true, explanation: 'יש 7 צבעים בקשת' },
              { text: '6', isCorrect: false, explanation: '' },
              { text: '8', isCorrect: false, explanation: '' },
            ],
          },
          {
            text: 'מי כתב את "הנסיך הקטן"?',
            hint: '',
            media: '',
            answers: [
              { text: 'סנט-אכזופרי', isCorrect: true, explanation: '' },
              { text: 'ויקטור הוגו', isCorrect: false, explanation: '' },
              { text: 'מארק טוויין', isCorrect: false, explanation: '' },
              { text: 'שייקספיר', isCorrect: false, explanation: '' },
            ],
          },
          {
            text: 'באיזו שנה הוקמה מדינת ישראל?',
            hint: '',
            media: '',
            answers: [
              { text: '1948', isCorrect: true, explanation: '' },
              { text: '1947', isCorrect: false, explanation: '' },
              { text: '1950', isCorrect: false, explanation: '' },
              { text: '1945', isCorrect: false, explanation: '' },
            ],
          },
        ]);
        setTriviaScoring({ correctAnswerPoints: 10, wrongAnswerPenalty: 0, timeLimitSeconds: 10 });
        setShuffleAnswers(true);
        setStageTrivia(false);
        setIncludeHelpers(true);
        setMultiChoice(false);
      },
    }));

    const addQuestion = () => {
      setQuestions((prev) => [
        ...prev,
        { text: '', hint: '', media: '', answers: [{ text: '', isCorrect: true, explanation: '' }, { text: '', isCorrect: false, explanation: '' }] },
      ]);
    };

    const removeQuestion = (qi: number) => {
      setQuestions((prev) => prev.filter((_, i) => i !== qi));
    };

    const updateSuccessPopup = (qi: number, patch: Partial<SuccessPopupDraft> | null) => {
      setQuestions((prev) => prev.map((q, i) => (i === qi ? { ...q, successPopup: patchSuccessPopup(q.successPopup, patch) } : q)));
    };

    const updateQuestion = (qi: number, field: keyof TriviaQuestion, value: string) => {
      setQuestions((prev) => prev.map((q, i) => (i === qi ? { ...q, [field]: value } : q)));
    };

    const addAnswer = (qi: number) => {
      setQuestions((prev) =>
        prev.map((q, i) =>
          i === qi ? { ...q, answers: [...q.answers, { text: '', isCorrect: false, explanation: '' }] } : q
        )
      );
    };

    const removeAnswer = (qi: number, ai: number) => {
      setQuestions((prev) =>
        prev.map((q, i) =>
          i === qi ? { ...q, answers: q.answers.filter((_, j) => j !== ai) } : q
        )
      );
    };

    const updateAnswer = (qi: number, ai: number, field: keyof TriviaAnswer, value: string | boolean) => {
      setQuestions((prev) =>
        prev.map((q, i) =>
          i === qi
            ? { ...q, answers: q.answers.map((a, j) => (j === ai ? { ...a, [field]: value } : a)) }
            : q
        )
      );
    };

    const setAnswerCorrect = (qi: number, ai: number, isCorrect: boolean) => {
      setQuestions((prev) =>
        prev.map((q, i) => {
          if (i !== qi) return q;
          return {
            ...q,
            answers: q.answers.map((a, j) => {
              if (j === ai) return { ...a, isCorrect };
              if (isCorrect && !multiChoice) return { ...a, isCorrect: false };
              return a;
            }),
          };
        })
      );
    };

    return (
      <>
        <div>
          <ScoringRow>
            <ScoringLabel>{t.archiveMode}</ScoringLabel>
            <ScoringToggleButton type="button" selected={archiveMode} aria-pressed={archiveMode}
              aria-label={t.archiveMode} onClick={() => setArchiveMode((active) => !active)}>
              {archiveMode ? 'ON' : 'OFF'}
            </ScoringToggleButton>
          </ScoringRow>
          <SectionSubHeaderRow>
            <SectionLabelNoMargin>{t.questions}</SectionLabelNoMargin>
            <SmallOutlineButton type="button" onClick={addQuestion}>
              + {t.addQuestion}
            </SmallOutlineButton>
          </SectionSubHeaderRow>

          {questions.map((question, qi) => (
            <ItemPanel key={qi}>
              <ItemPanelHeader>
                <ItemPanelTitle>
                  {t.question} {qi + 1}
                </ItemPanelTitle>
                {questions.length > 1 && (
                  <TinyDangerButton
                    type="button"
                    onClick={() => removeQuestion(qi)}
                  >
                    {t.removeQuestion}
                  </TinyDangerButton>
                )}
              </ItemPanelHeader>

              <InputMb8
                placeholder={t.questionText}
                value={question.text}
                onChange={(e) => updateQuestion(qi, 'text', e.target.value)}
              />
              <InputMb8
                placeholder={t.questionHint}
                value={question.hint}
                onChange={(e) => updateQuestion(qi, 'hint', e.target.value)}
              />
              <InputMb8
                placeholder={t.questionTopic}
                value={question.topic ?? ''}
                onChange={(e) => updateQuestion(qi, 'topic', e.target.value)}
              />
              <MediaUploadRow>
                <FileUploadButton
                  accept="image/*"
                  onUploaded={(url) => updateQuestion(qi, 'media', url)}
                />
                <FlexInput
                  placeholder={t.questionMedia}
                  value={question.media}
                  onChange={(e) => updateQuestion(qi, 'media', e.target.value)}
                />
              </MediaUploadRow>

              <SubLabel>
                {t.answers}
              </SubLabel>

              {question.answers.map((answer, ai) => (
                <AnswerPanel key={ai} correct={answer.isCorrect}>
                  <CardItemRow>
                    <AnswerInput
                      placeholder={t.answerText}
                      value={answer.text}
                      onChange={(e) => updateAnswer(qi, ai, 'text', e.target.value)}
                    />
                    <AnswerPill
                      type="button"
                      active={answer.isCorrect}
                      variant="correct"
                      onClick={() => setAnswerCorrect(qi, ai, true)}
                    >
                      {t.answerCorrect}
                    </AnswerPill>
                    <AnswerPill
                      type="button"
                      active={!answer.isCorrect}
                      variant="incorrect"
                      onClick={() => setAnswerCorrect(qi, ai, false)}
                    >
                      {t.answerIncorrect}
                    </AnswerPill>
                    {question.answers.length > 2 && (
                      <RemoveOutlineButton
                        type="button"
                        onClick={() => removeAnswer(qi, ai)}
                      >
                        {t.removeAnswer}
                      </RemoveOutlineButton>
                    )}
                  </CardItemRow>
                  <ExplanationInput
                    placeholder={t.answerExplanation}
                    value={answer.explanation}
                    onChange={(e) => updateAnswer(qi, ai, 'explanation', e.target.value)}
                  />
                </AnswerPanel>
              ))}

              <AddButton
                type="button"
                onClick={() => addAnswer(qi)}
              >
                + {t.addAnswer}
              </AddButton>

              <SuccessPopupFields popup={question.successPopup} after="question" onChange={(patch) => updateSuccessPopup(qi, patch)} />
            </ItemPanel>
          ))}
        </div>

        <div>
          <SectionLabel>{t.scoring}</SectionLabel>
          <VerticalStackGap10>
            <ScoringRow>
              <ScoringLabel>{t.correctAnswerPoints}</ScoringLabel>
              <ScoringInput
                type="number"
                value={triviaScoring.correctAnswerPoints}
                onChange={(e) => setTriviaScoring((s) => ({ ...s, correctAnswerPoints: Number(e.target.value) }))}
                min={0}
              />
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.wrongAnswerPenalty}</ScoringLabel>
              <ScoringInput
                type="number"
                value={triviaScoring.wrongAnswerPenalty}
                onChange={(e) => setTriviaScoring((s) => ({ ...s, wrongAnswerPenalty: Number(e.target.value) }))}
                min={0}
              />
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.triviaTimeLimitSeconds}</ScoringLabel>
              <ScoringInput
                type="number"
                value={triviaScoring.timeLimitSeconds}
                onChange={(e) => setTriviaScoring((s) => ({ ...s, timeLimitSeconds: Number(e.target.value) }))}
                min={0}
              />
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.stageTrivia}<br /><small>{t.stageTriviaHelp}</small></ScoringLabel>
              <ScoringToggleButton
                type="button"
                aria-label={t.stageTrivia}
                aria-pressed={archiveMode || stageTrivia}
                disabled={archiveMode}
                selected={archiveMode || stageTrivia}
                onClick={() => setStageTrivia((v) => !v)}
              >
                {archiveMode || stageTrivia ? 'ON' : 'OFF'}
              </ScoringToggleButton>
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.shuffleAnswers}</ScoringLabel>
              <ScoringToggleButton
                type="button"
                selected={shuffleAnswers}
                onClick={() => setShuffleAnswers((v) => !v)}
              >
                {shuffleAnswers ? 'ON' : 'OFF'}
              </ScoringToggleButton>
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.includeHelpers}</ScoringLabel>
              <ScoringToggleButton
                type="button"
                selected={includeHelpers}
                onClick={() => setIncludeHelpers((v) => !v)}
              >
                {includeHelpers ? 'ON' : 'OFF'}
              </ScoringToggleButton>
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.multiChoice}</ScoringLabel>
              <ScoringToggleButton
                type="button"
                selected={multiChoice}
                onClick={() => setMultiChoice((v) => !v)}
              >
                {multiChoice ? 'ON' : 'OFF'}
              </ScoringToggleButton>
            </ScoringRow>
          </VerticalStackGap10>
        </div>
      </>
    );
  }
);
