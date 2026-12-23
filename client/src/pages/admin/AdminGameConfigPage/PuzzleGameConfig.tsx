import { useState, forwardRef, useImperativeHandle, useEffect, useRef } from 'react';
import { styled } from '@mui/material/styles';
import { Select, SelectionButton, SelectionGroup } from '../../../components/styled';
import {
  harborImage, illustrationNumber, illustrationPrefix, jigsawGrid, jigsawLayout, jigsawRoot, pieceCounts, validJigsawQuestion,
} from '../../../components/games/PuzzleGame/jigsaw';
import { embeddedTheme, embeddedDesignToSave, type EmbeddedTheme } from '../../../utils/embeddedGameDesign';
import { parseGameDesign, type GameDesign } from '../../../utils/gameDesign';
import GameDesignSection from './GameDesignSection';
import JigsawGame from '../../../components/games/PuzzleGame/JigsawGame';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import banks from './jigsawBanks.json';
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
  InlineRowGap6,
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
  CorrectToggleButton,
  FlexInput,
  InputMb8,
  AnswerInput,
  FullWidthInput,
  GridConfigRow,
  GridConfigField,
  GridConfigFieldWide,
  PuzzlePreview,
  PuzzlePreviewImage,
} from '../styled';
import type { PuzzleQuestion, PuzzleScoring, GameConfigHandle } from './types';

const MediaUploadRow = styled(InlineRow)({
  marginBottom: 12,
});

const Illustration = styled('span')({
  width: 60,
  height: 60,
  flexShrink: 0,
  borderRadius: 6,
  backgroundImage: 'url(' + jigsawRoot + '/clues.webp)',
  backgroundSize: '300% 400%',
});

function QuestionIllustration({ media }: { media: string }) {
  const index = illustrationNumber(media) - 1;
  if (index < 0) return null;
  const backgroundPosition = (index % 3 * 50) + '% ' + (Math.floor(index / 3) * 100 / 3) + '%';
  return <Illustration style={{ backgroundPosition }} />;
}

function sampleQuestions(bank: keyof typeof banks): PuzzleQuestion[] {
  return banks[bank].map((q, i) => ({
    text: q.text,
    media: bank === 'harbor' ? illustrationPrefix + (i + 1) : '',
    answers: q.options.map((text, index) => ({ text, isCorrect: q.correct === index })),
    timeLimitSeconds: q.timeLimitSeconds,
  }));
}

function hasContent(q: PuzzleQuestion) {
  return q.text.trim() || q.media || q.answers.some(a => a.text.trim());
}

interface PuzzleGameConfigProps {
  jigsaw: boolean;
  preview: { name: string; instructions: string; startButtonText: string };
  t: Record<string, string>;
  initialSettings?: Record<string, unknown>;
}

export default forwardRef<GameConfigHandle, PuzzleGameConfigProps>(
  function PuzzleGameConfig({ t, initialSettings, jigsaw, preview }, ref) {
    const makeEmptyQuestion = (): PuzzleQuestion => ({
      text: '',
      media: '',
      answers: [{ text: '', isCorrect: true }, { text: '', isCorrect: false }],
      timeLimitSeconds: 10,
    });

    const [puzzleImage, setPuzzleImage] = useState('');
    const [jigsawTheme, setJigsawTheme] = useState<EmbeddedTheme>('activity');
    const [design, setDesign] = useState<GameDesign>({});
    const [showCaption, setShowCaption] = useState(true);
    const [mode, setMode] = useState<'trivia' | 'puzzle'>('trivia');
    const [pieceCount, setPieceCount] = useState<number>(12);
    const withTrivia = !jigsaw || mode === 'trivia';
    const [gridCols, setGridCols] = useState(3);
    const [gridRows, setGridRows] = useState(3);
    const [chosenGap, setRetryGap] = useState<number>();
    const retryGap = chosenGap ?? (jigsaw ? 0 : 3);
    const [puzzleQuestions, setPuzzleQuestions] = useState<PuzzleQuestion[]>(
      () => Array.from({ length: jigsaw ? 1 : 9 }, () => makeEmptyQuestion())
    );
    const [puzzleScoring, setPuzzleScoring] = useState<PuzzleScoring>({
      basePoints: 100,
      speedBonusMax: 50,
      timeLimitSeconds: 300,
    });
    const [puzzleShuffleAnswers, setPuzzleShuffleAnswers] = useState(true);
    const previewKey = useDebouncedValue(JSON.stringify([puzzleImage, pieceCount, showCaption, preview]), 500);

    const gridInitRef = useRef(false);
    useEffect(() => {
      if (!gridInitRef.current) {
        gridInitRef.current = true;
        return;
      }
      if (jigsaw) return;
      const targetCount = gridCols * gridRows;
      setPuzzleQuestions((prev) => {
        if (prev.length >= targetCount) return prev;
        const toAdd = targetCount - prev.length;
        return [...prev, ...Array.from({ length: toAdd }, () => makeEmptyQuestion())];
      });
    }, [gridCols, gridRows, jigsaw]);

    useEffect(() => {
      if (!initialSettings) return;
      const s = initialSettings;
      setPuzzleImage((s.puzzleImage as string) || '');
      const cols = (s.gridCols as number) || 3;
      const rows = (s.gridRows as number) || 3;
      setGridCols(cols);
      setGridRows(rows);
      setPieceCount(jigsawLayout(s).pieceCount);
      setJigsawTheme(embeddedTheme(s.jigsawTheme, 'activity'));
      setDesign(parseGameDesign(s.design));
      setShowCaption(s.showCaption !== false);
      setMode(s.mode === 'puzzle' ? 'puzzle' : 'trivia');
      setRetryGap(s.retryGap as number | undefined);
      if (Array.isArray(s.questions)) {
        const loaded: PuzzleQuestion[] = (s.questions as PuzzleQuestion[]).map((q) => ({
          text: q.text || '',
          enabled: q.enabled !== false,
          media: q.media || '',
          answers: (q.answers || []).map((a) => ({
            text: a.text || '',
            isCorrect: a.isCorrect || false,
          })),
          timeLimitSeconds: typeof q.timeLimitSeconds === 'number' ? q.timeLimitSeconds : 10,
        }));
        const target = s.puzzleVariant === 'jigsaw' ? 1 : cols * rows;
        if (loaded.length < target) {
          const toAdd = target - loaded.length;
          loaded.push(...Array.from({ length: toAdd }, () => makeEmptyQuestion()));
        }
        setPuzzleQuestions(loaded);
      }
      if (s.scoring && typeof s.scoring === 'object') {
        const sc = s.scoring as Record<string, unknown>;
        setPuzzleScoring({
          basePoints: (sc.basePoints as number) ?? 100,
          speedBonusMax: (sc.speedBonusMax as number) ?? 50,
          timeLimitSeconds: (sc.timeLimitSeconds as number) || 300,
        });
      }
      if (typeof s.shuffleAnswers === 'boolean') {
        setPuzzleShuffleAnswers(s.shuffleAnswers);
      }
    }, [initialSettings]);

    useImperativeHandle(ref, () => ({
      validate() {
        if (!puzzleImage.trim()) return t.noPuzzleImage;
        if (jigsaw) {
          if (!withTrivia) return null;
          const active = puzzleQuestions.filter(q => q.enabled !== false && hasContent(q));
          if (!active.length) return t.missingActiveQuestion;
          const invalid = active.find(q => !validJigsawQuestion(q));
          return invalid ? t.puzzleQuestion + ' ' + (puzzleQuestions.indexOf(invalid) + 1) + '. ' + t.invalidJigsawQuestion : null;
        }
        const validPuzzleQuestions = puzzleQuestions.filter(
          (q) => q.text.trim() && q.answers.filter((a) => a.text.trim()).length >= 2
        );
        if (validPuzzleQuestions.length === 0) return t.noPuzzleQuestions;
        return null;
      },
      getSettings() {
        return {
          puzzleImage: puzzleImage.trim(),
          ...(jigsaw ? {
            puzzleVariant: 'jigsaw', mode, jigsawTheme, showCaption, ...jigsawGrid(pieceCount),
            design: embeddedDesignToSave(jigsawTheme, design),
          } : { gridCols, gridRows }),
          retryGap: jigsaw ? retryGap : Math.max(1, retryGap),
          questions: puzzleQuestions
            .filter((q) => jigsaw ? hasContent(q) : q.text.trim() && q.answers.filter((a) => a.text.trim()).length >= 2)
            .map((q) => ({
              text: q.text.trim(),
              ...(jigsaw ? { enabled: q.enabled !== false } : {}),
              media: q.media.trim() || undefined,
              answers: q.answers
                .filter((a) => a.text.trim())
                .map((a) => ({
                  text: a.text.trim(),
                  isCorrect: a.isCorrect,
                })),
              timeLimitSeconds: q.timeLimitSeconds ?? 10,
            })),
          scoring: {
            basePoints: puzzleScoring.basePoints,
            speedBonusMax: puzzleScoring.speedBonusMax,
            timeLimitSeconds: puzzleScoring.timeLimitSeconds || 300,
          },
          shuffleAnswers: puzzleShuffleAnswers,
        };
      },
      fillRandom() {
        if (jigsaw) {
          setPuzzleImage(harborImage);
          setJigsawTheme('case47');
          setShowCaption(true);
          setPieceCount(12);
          setMode('trivia');
          setRetryGap(0);
          setPuzzleQuestions(sampleQuestions('harbor'));
          setPuzzleScoring({ basePoints: 100, speedBonusMax: 50, timeLimitSeconds: 300 });
          setPuzzleShuffleAnswers(true);
          return;
        }
        setPuzzleImage('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Israel_-_Pair_of_Goldfinches.jpg/640px-Israel_-_Pair_of_Goldfinches.jpg');
        setGridCols(3);
        setGridRows(3);
        setRetryGap(2);
        const qTexts = [
          ['איפה נמצא הר הצופים?', 'ירושלים', 'תל אביב'],
          ['מהו הנהר הארוך בישראל?', 'הירדן', 'הירקון'],
          ['כמה ימים יש בשנה מעוברת?', '366', '365'],
          ['מהו הים הנמוך בעולם?', 'ים המלח', 'ים כנרת'],
          ['באיזו עיר נמצא מגדל דוד?', 'ירושלים', 'עכו'],
          ['מהו החג הראשון בשנה העברית?', 'ראש השנה', 'פסח'],
          ['כמה שבטים היו בישראל?', '12', '10'],
          ['מהו הפרח הלאומי של ישראל?', 'כלנית', 'רקפת'],
          ['באיזו שנה הוקמה מדינת ישראל?', '1948', '1947'],
        ];
        setPuzzleQuestions(
          qTexts.map(([text, correct, wrong]) => ({
            text,
            media: '',
            timeLimitSeconds: 10,
            answers: [
              { text: correct, isCorrect: true },
              { text: wrong, isCorrect: false },
            ],
          }))
        );
        setPuzzleScoring({ basePoints: 100, speedBonusMax: 50, timeLimitSeconds: 300 });
        setPuzzleShuffleAnswers(true);
      },
    }));

    const loadBank = (bank: keyof typeof banks) => {
      if (puzzleQuestions.some(hasContent) && !window.confirm(t.replaceBank)) return;
      setPuzzleQuestions(sampleQuestions(bank));
    };

    const addPuzzleQuestion = () => {
      setPuzzleQuestions((prev) => [...prev, makeEmptyQuestion()]);
    };

    const removePuzzleQuestion = (qi: number) => {
      setPuzzleQuestions((prev) => prev.filter((_, i) => i !== qi));
    };

    const updatePuzzleQuestion = (qi: number, field: 'text' | 'media', value: string) => {
      setPuzzleQuestions((prev) => prev.map((q, i) => (i === qi ? { ...q, [field]: value } : q)));
    };

    const updatePuzzleQuestionTimeLimit = (qi: number, value: number) => {
      setPuzzleQuestions((prev) =>
        prev.map((q, i) => (i === qi ? { ...q, timeLimitSeconds: Number.isFinite(value) ? value : 10 } : q))
      );
    };

    const addPuzzleAnswer = (qi: number) => {
      setPuzzleQuestions((prev) =>
        prev.map((q, i) =>
          i === qi ? { ...q, answers: [...q.answers, { text: '', isCorrect: false }] } : q
        )
      );
    };

    const removePuzzleAnswer = (qi: number, ai: number) => {
      setPuzzleQuestions((prev) =>
        prev.map((q, i) =>
          i === qi ? { ...q, answers: q.answers.filter((_, j) => j !== ai) } : q
        )
      );
    };

    const updatePuzzleAnswer = (qi: number, ai: number, field: 'text' | 'isCorrect', value: string | boolean) => {
      setPuzzleQuestions((prev) =>
        prev.map((q, i) =>
          i === qi
            ? { ...q, answers: q.answers.map((a, j) => {
                if (jigsaw && field === 'isCorrect') return { ...a, isCorrect: j === ai };
                return j === ai ? { ...a, [field]: value } : a;
              }) }
            : q
        )
      );
    };

    return (
      <>
        <div>
          <SectionLabel>{t.puzzleImage}</SectionLabel>
          <InlineRow>
            <FileUploadButton
              accept="image/*"
              onUploaded={(url) => setPuzzleImage(url)}
            />
            <FlexInput
              placeholder={t.puzzleImagePlaceholder}
              value={puzzleImage}
              onChange={(e) => setPuzzleImage(e.target.value)}
            />
          </InlineRow>
          {puzzleImage && (
            <PuzzlePreview>
              <PuzzlePreviewImage
                style={jigsaw ? { width: 'min(100%, 266px)', aspectRatio: '4 / 3', objectFit: 'cover' } : undefined}
                src={puzzleImage} alt="Puzzle preview" />
            </PuzzlePreview>
          )}
        </div>

        {jigsaw && (
          <GameDesignSection value={design} onChange={setDesign} gameType="jigsaw" embedded={{
            theme: jigsawTheme, select: setJigsawTheme,
            preview: <JigsawGame key={previewKey}
              game={{ _id: 'preview', type: 'puzzle', name: preview.name,
                settings: { mode: 'puzzle', puzzleImage, jigsawTheme, design: jigsawTheme === 'custom' ? design : undefined, showCaption,
                  instructions: preview.instructions, startButtonText: preview.startButtonText, ...jigsawGrid(pieceCount) } }}
              onComplete={() => {}} />,
          }} />
        )}
        <GridConfigRow>
          {jigsaw ? (
            <>
              <GridConfigFieldWide>
                <SubLabel>{t.puzzleMode}</SubLabel>
                <SelectionGroup>
                  {(['trivia', 'puzzle'] as const).map(value => (
                    <SelectionButton type="button" key={value} selected={mode === value}
                      aria-pressed={mode === value} onClick={() => setMode(value)}>
                      {value === 'trivia' ? t.withTrivia : t.withoutTrivia}
                    </SelectionButton>
                  ))}
                </SelectionGroup>
              </GridConfigFieldWide>
              <GridConfigFieldWide>
                <SubLabel>{t.pieceCount}</SubLabel>
                <Select aria-label={t.pieceCount} value={pieceCount} onChange={e => setPieceCount(Number(e.target.value))}>
                  {pieceCounts.map(size => <option key={size} value={size}>{size}</option>)}
                </Select>
              </GridConfigFieldWide>
              <GridConfigFieldWide>
                <label style={{ display: 'flex', gap: 6, marginTop: 12, alignItems: 'center' }}>
                  <input type="checkbox" checked={showCaption} onChange={e => setShowCaption(e.target.checked)} />
                  {t.showCaption}
                </label>
              </GridConfigFieldWide>
            </>
          ) : (
            <>
              <GridConfigField>
                <SubLabel>{t.gridCols}</SubLabel>
                <FullWidthInput
                  type="number"
                  value={gridCols}
                  onChange={(e) => setGridCols(Math.max(1, Number(e.target.value)))}
                  min={1}
                  max={8}
                />
              </GridConfigField>
              <GridConfigField>
                <SubLabel>{t.gridRows}</SubLabel>
                <FullWidthInput
                  type="number"
                  value={gridRows}
                  onChange={(e) => setGridRows(Math.max(1, Number(e.target.value)))}
                  min={1}
                  max={8}
                />
              </GridConfigField>
            </>
          )}
          {withTrivia && (
            <GridConfigFieldWide>
              <SubLabel>{jigsaw ? t.jigsawRetry : t.retryGap}</SubLabel>
              <FullWidthInput
                type="number"
                value={jigsaw ? retryGap : Math.max(1, retryGap)}
                onChange={(e) => setRetryGap(Math.max(jigsaw ? 0 : 1, Number(e.target.value)))}
                min={jigsaw ? 0 : 1}
                max={10}
              />
            </GridConfigFieldWide>
          )}
        </GridConfigRow>

        {withTrivia && <div>
          <SectionSubHeaderRow>
            <SectionLabelNoMargin>{t.puzzleQuestions}</SectionLabelNoMargin>
            <SmallOutlineButton type="button" onClick={addPuzzleQuestion}>
              + {t.addPuzzleQuestion}
            </SmallOutlineButton>
          </SectionSubHeaderRow>

          {jigsaw && (
            <VerticalStackGap10>
              <InlineRowGap6>
                <SmallOutlineButton type="button" onClick={() => loadBank('harbor')}>{t.harborBank}</SmallOutlineButton>
                <SmallOutlineButton type="button" onClick={() => loadBank('general')}>{t.generalBank}</SmallOutlineButton>
              </InlineRowGap6>
              <SubLabel>{t.jigsawBankHelp}</SubLabel>
            </VerticalStackGap10>
          )}

          {puzzleQuestions.map((pq, qi) => (
            <ItemPanel key={qi}>
              <ItemPanelHeader>
                <ItemPanelTitle>
                  {t.puzzleQuestion} {qi + 1}
                </ItemPanelTitle>
                {jigsaw && (
                  <label>
                    <input type="checkbox" checked={pq.enabled !== false}
                      onChange={() => setPuzzleQuestions(prev => prev.map((q, i) =>
                        i === qi ? { ...q, enabled: q.enabled === false } : q))} />
                    {t.useQuestion}
                  </label>
                )}
                {puzzleQuestions.length > 1 && (
                  <TinyDangerButton
                    type="button"
                    onClick={() => removePuzzleQuestion(qi)}
                  >
                    {t.removePuzzleQuestion}
                  </TinyDangerButton>
                )}
              </ItemPanelHeader>

              <InputMb8
                placeholder={t.puzzleQuestionText}
                value={pq.text}
                onChange={(e) => updatePuzzleQuestion(qi, 'text', e.target.value)}
              />
              <MediaUploadRow>
                <FileUploadButton
                  accept="image/*"
                  onUploaded={(url) => updatePuzzleQuestion(qi, 'media', url)}
                />
                {jigsaw && <QuestionIllustration media={pq.media} />}
                {jigsaw && pq.media && (
                  <TinyDangerButton type="button" onClick={() => updatePuzzleQuestion(qi, 'media', '')}>
                    {t.removeQuestionImage}
                  </TinyDangerButton>
                )}
                <FlexInput
                  placeholder={t.puzzleQuestionMedia}
                  value={jigsaw && illustrationNumber(pq.media) ? '' : pq.media}
                  onChange={(e) => updatePuzzleQuestion(qi, 'media', e.target.value)}
                />
              </MediaUploadRow>

              <ScoringRow>
                <ScoringLabel>{t.puzzleQuestionTimeLimitSeconds}</ScoringLabel>
                <ScoringInput
                  type="number"
                  value={pq.timeLimitSeconds ?? 10}
                  onChange={(e) => updatePuzzleQuestionTimeLimit(qi, Number(e.target.value))}
                  min={0}
                />
              </ScoringRow>

              <SubLabel>
                {t.puzzleAnswers}
              </SubLabel>

              {pq.answers.map((answer, ai) => (
                <AnswerPanel key={ai} correct={answer.isCorrect}>
                  <InlineRowGap6>
                    <AnswerInput
                      placeholder={t.puzzleAnswerText}
                      value={answer.text}
                      onChange={(e) => updatePuzzleAnswer(qi, ai, 'text', e.target.value)}
                    />
                    <CorrectToggleButton
                      type="button"
                      selected={answer.isCorrect}
                      correct={answer.isCorrect}
                      onClick={() => updatePuzzleAnswer(qi, ai, 'isCorrect', !answer.isCorrect)}
                    >
                      {t.puzzleMarkCorrect}
                    </CorrectToggleButton>
                    {pq.answers.length > 2 && (
                      <RemoveOutlineButton
                        type="button"
                        onClick={() => removePuzzleAnswer(qi, ai)}
                      >
                        {t.removePuzzleAnswer}
                      </RemoveOutlineButton>
                    )}
                  </InlineRowGap6>
                </AnswerPanel>
              ))}

              {(!jigsaw || pq.answers.length < 4) && <AddButton
                type="button"
                onClick={() => addPuzzleAnswer(qi)}
              >
                + {t.addPuzzleAnswer}
              </AddButton>}
            </ItemPanel>
          ))}
        </div>}

        <div>
          <SectionLabel>{t.scoring}</SectionLabel>
          <VerticalStackGap10>
            <ScoringRow>
              <ScoringLabel>{t.basePoints}</ScoringLabel>
              <ScoringInput
                type="number"
                value={puzzleScoring.basePoints}
                onChange={(e) => setPuzzleScoring((s) => ({ ...s, basePoints: Number(e.target.value) }))}
                min={0}
              />
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.speedBonusMax}</ScoringLabel>
              <ScoringInput
                type="number"
                value={puzzleScoring.speedBonusMax}
                onChange={(e) => setPuzzleScoring((s) => ({ ...s, speedBonusMax: Number(e.target.value) }))}
                min={0}
              />
            </ScoringRow>
            <ScoringRow>
              <ScoringLabel>{t.puzzleTimeLimitSeconds}</ScoringLabel>
              <ScoringInput
                type="number"
                value={puzzleScoring.timeLimitSeconds}
                onChange={(e) => setPuzzleScoring((s) => ({ ...s, timeLimitSeconds: Number(e.target.value) }))}
                min={jigsaw ? 1 : 0}
              />
            </ScoringRow>
            {withTrivia && <ScoringRow>
              <ScoringLabel>{t.puzzleShuffleAnswers}</ScoringLabel>
              <ScoringToggleButton
                type="button"
                selected={puzzleShuffleAnswers}
                onClick={() => setPuzzleShuffleAnswers((v) => !v)}
              >
                {puzzleShuffleAnswers ? 'ON' : 'OFF'}
              </ScoringToggleButton>
            </ScoringRow>}
          </VerticalStackGap10>
        </div>
      </>
    );
  }
);
