import { useState, type ReactElement, type RefObject } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { KindGlyph, UiIcon } from './AdminAiAgentTab.icons';
import ContentEditor from './ContentEditor';
import { KIND_TONE, kindLabel } from './agentLabels';
import type { DraftStation } from './aiAgentApi';
import { ITEM_FIELD, PAGED_KINDS, asItems, asStrings, asText, stationItems, type Item } from './stationItems';
import {
  AnswerRow,
  Button,
  EditorCard,
  EditorHead,
  EditorTitleInput,
  ErrorBox,
  Field,
  FieldLabel,
  IconButton,
  ItemBlock,
  KindBadge,
  Pager,
  RadioDot,
  RewriteRow,
  Segment,
  Segments,
  TextArea,
  TextInput,
} from './styled';

type Texts = typeof texts.he;

interface StationEditorProps {
  station: DraftStation;
  index: number;
  item: number;
  onItem: (item: number) => void;
  readOnly: boolean;
  regenerating: boolean;
  rewriteLocked: boolean;
  onChange: (station: DraftStation) => void;
  onRegenerate: (instruction: string) => void;
  fromRef: RefObject<HTMLElement | null>;
}

interface BodyProps {
  station: DraftStation;
  item: number;
  onItem: (item: number) => void;
  readOnly: boolean;
  setContent: (content: Record<string, unknown>) => void;
  setItem: (index: number, patch: Item) => void;
  anchor: (el: HTMLElement | null) => void;
  t: Texts;
}

function QuestionBody({ station, item, readOnly, setItem, anchor, t }: BodyProps) {
  const question = stationItems(station)[item] ?? {};
  const answers = asStrings(question.answers);
  const correct = Number(question.correctIndex);
  return (
    <>
      <Field>
        <FieldLabel>{t.f_question}</FieldLabel>
        <TextArea ref={anchor} rows={2} value={asText(question.text)} disabled={readOnly} onChange={(e) => setItem(item, { text: e.target.value })} />
      </Field>
      <Field as="div">
        <FieldLabel>{t.f_answers}</FieldLabel>
        {answers.map((answer, ai) => (
          <AnswerRow key={ai} $correct={ai === correct}>
            <RadioDot type="button" $on={ai === correct} disabled={readOnly} aria-label={t.markCorrect} aria-pressed={ai === correct} onClick={() => setItem(item, { correctIndex: ai })}>
              {ai === correct && <UiIcon name="check" size={13} stroke={3} />}
            </RadioDot>
            <TextInput value={answer} disabled={readOnly} onChange={(e) => setItem(item, { answers: answers.map((a, i) => (i === ai ? e.target.value : a)) })} />
          </AnswerRow>
        ))}
      </Field>
      {typeof question.explanation === 'string' && (
        <Field>
          <FieldLabel>{t.f_explanation}</FieldLabel>
          <TextArea rows={2} value={question.explanation} disabled={readOnly} onChange={(e) => setItem(item, { explanation: e.target.value })} />
        </Field>
      )}
    </>
  );
}

function BallBody({ station, item, readOnly, setItem, anchor, t }: BodyProps) {
  const question = stationItems(station)[item] ?? {};
  const wrong = asStrings(question.wrong);
  return (
    <>
      <Field>
        <FieldLabel>{t.f_question}</FieldLabel>
        <TextArea ref={anchor} rows={2} value={asText(question.text)} disabled={readOnly} onChange={(e) => setItem(item, { text: e.target.value })} />
      </Field>
      <Field as="div">
        <FieldLabel>{t.f_correct}</FieldLabel>
        <AnswerRow $correct>
          <RadioDot as="span" $on><UiIcon name="check" size={13} stroke={3} /></RadioDot>
          <TextInput value={asText(question.correct)} disabled={readOnly} onChange={(e) => setItem(item, { correct: e.target.value })} />
        </AnswerRow>
      </Field>
      <Field as="div">
        <FieldLabel>{t.f_wrong}</FieldLabel>
        {wrong.map((answer, wi) => (
          <AnswerRow key={wi}>
            <RadioDot as="span" />
            <TextInput value={answer} disabled={readOnly} onChange={(e) => setItem(item, { wrong: wrong.map((w, i) => (i === wi ? e.target.value : w)) })} />
          </AnswerRow>
        ))}
      </Field>
    </>
  );
}

function StatementsBody({ station, item, onItem, readOnly, setItem, anchor, t }: BodyProps) {
  return (
    <>
      {stationItems(station).map((statement, si) => (
        <ItemBlock key={si}>
          <FieldLabel>{t.statementN.replace('{n}', String(si + 1))}</FieldLabel>
          <div ref={si === item ? anchor : undefined} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextArea
              rows={2}
              style={{ flex: '1 1 240px', minHeight: 0, resize: 'none' }}
              value={asText(statement.text)}
              disabled={readOnly}
              onFocus={() => onItem(si)}
              onChange={(e) => setItem(si, { text: e.target.value })}
            />
            <Segments>
              <Segment type="button" $active={statement.isTrue === true} $correct disabled={readOnly} onClick={() => { onItem(si); setItem(si, { isTrue: true }); }}>{t.valueTrue}</Segment>
              <Segment type="button" $active={statement.isTrue !== true} $correct disabled={readOnly} onClick={() => { onItem(si); setItem(si, { isTrue: false }); }}>{t.valueFalse}</Segment>
            </Segments>
          </div>
        </ItemBlock>
      ))}
    </>
  );
}

function RoundsBody({ station, item, onItem, readOnly, setItem, anchor, t }: BodyProps) {
  return (
    <>
      {stationItems(station).map((round, ri) => {
        const cards = asStrings(round.cards);
        return (
          <ItemBlock key={ri}>
            <FieldLabel>{t.roundN.replace('{n}', String(ri + 1))}</FieldLabel>
            <TextInput
              ref={ri === item ? anchor : undefined}
              value={asText(round.title)}
              disabled={readOnly}
              onFocus={() => onItem(ri)}
              onChange={(e) => setItem(ri, { title: e.target.value })}
              style={{ fontWeight: 600 }}
            />
            <FieldLabel>{t.f_cards}</FieldLabel>
            {cards.map((card, ci) => (
              <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 18, fontSize: 13, fontWeight: 700, color: '#b4aec6', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{ci + 1}</span>
                <TextInput
                  style={{ flex: 1 }}
                  value={card}
                  disabled={readOnly}
                  onFocus={() => onItem(ri)}
                  onChange={(e) => setItem(ri, { cards: cards.map((c, i) => (i === ci ? e.target.value : c)) })}
                />
              </div>
            ))}
          </ItemBlock>
        );
      })}
    </>
  );
}

function TextBody({ station, readOnly, setContent, anchor, t }: BodyProps) {
  return (
    <Field>
      <FieldLabel>{t.f_content}</FieldLabel>
      <TextArea ref={anchor} rows={9} value={asText(station.content.content)} disabled={readOnly} onChange={(e) => setContent({ ...station.content, content: e.target.value })} />
    </Field>
  );
}

function RiddleBody({ station, readOnly, setContent, anchor, t }: BodyProps) {
  const c = station.content;
  return (
    <>
      <Field>
        <FieldLabel>{t.f_clue}</FieldLabel>
        <TextArea ref={anchor} rows={3} value={asText(c.clue)} disabled={readOnly} onChange={(e) => setContent({ ...c, clue: e.target.value })} />
      </Field>
      <Field as="div">
        <FieldLabel>{t.f_answer}</FieldLabel>
        <AnswerRow $correct>
          <RadioDot as="span" $on><UiIcon name="check" size={13} stroke={3} /></RadioDot>
          <TextInput value={asText(c.answer)} disabled={readOnly} onChange={(e) => setContent({ ...c, answer: e.target.value })} />
        </AnswerRow>
      </Field>
      {typeof c.successMessage === 'string' && (
        <Field>
          <FieldLabel>{t.f_successMessage}</FieldLabel>
          <TextArea rows={2} value={c.successMessage} disabled={readOnly} onChange={(e) => setContent({ ...c, successMessage: e.target.value })} />
        </Field>
      )}
    </>
  );
}

function GenericBody({ station, readOnly, setContent, anchor }: BodyProps) {
  return (
    <div ref={anchor} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <ContentEditor value={station.content} onChange={setContent} />
      </fieldset>
    </div>
  );
}

const BODIES: Partial<Record<DraftStation['kind'], (props: BodyProps) => ReactElement>> = {
  trivia: QuestionBody,
  ballGame: BallBody,
  trueFalse: StatementsBody,
  order: RoundsBody,
  text: TextBody,
  riddle: RiddleBody,
};

export default function StationEditor({ station, index, item, onItem, readOnly, regenerating, rewriteLocked, onChange, onRegenerate, fromRef }: StationEditorProps) {
  const t = useTranslations(texts);
  const [instruction, setInstruction] = useState('');
  const tone = KIND_TONE[station.kind];
  const items = stationItems(station);
  const paged = PAGED_KINDS.includes(station.kind) && items.length > 1;
  const field = ITEM_FIELD[station.kind];

  const setContent = (content: Record<string, unknown>) => onChange({ ...station, content });
  const setItem = (target: number, patch: Item) => {
    if (!field) return;
    const list = asItems(station.content[field]).map((it, i) => (i === target ? { ...it, ...patch } : it));
    setContent({ ...station.content, [field]: list });
  };
  const anchor = (el: HTMLElement | null) => {
    fromRef.current = el;
  };

  const Body = BODIES[station.kind] ?? GenericBody;

  return (
    <EditorCard $busy={regenerating} aria-busy={regenerating}>
      <EditorHead>
        <KindBadge $ink={tone.ink} $bg={tone.bg} $size={38}>
          <KindGlyph kind={station.kind} size={20} />
        </KindBadge>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <EditorTitleInput value={station.title} disabled={readOnly} aria-label={t.stationName} onChange={(e) => onChange({ ...station, title: e.target.value })} />
          <div style={{ fontSize: 13, color: '#6f6886', marginTop: 2 }}>
            {kindLabel(t, station.kind)} · {t.stationNumber.replace('{n}', String(index + 1))}
          </div>
        </div>
        {paged && (
          <Pager>
            <IconButton type="button" aria-label={t.previous} disabled={item === 0} onClick={() => onItem(item - 1)}>
              <UiIcon name="prev" size={15} />
            </IconButton>
            {t.questionOf.replace('{current}', String(item + 1)).replace('{total}', String(items.length))}
            <IconButton type="button" aria-label={t.next} disabled={item >= items.length - 1} onClick={() => onItem(item + 1)}>
              <UiIcon name="next" size={15} />
            </IconButton>
          </Pager>
        )}
      </EditorHead>

      {station.problems.length > 0 && <ErrorBox style={{ fontWeight: 500 }}>{t.problems}: {station.problems.join(' · ')}</ErrorBox>}

      <Body station={station} item={item} onItem={onItem} readOnly={readOnly} setContent={setContent} setItem={setItem} anchor={anchor} t={t} />

      {!readOnly && (
        <RewriteRow>
          <TextInput
            placeholder={t.instructionPlaceholder}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !rewriteLocked) onRegenerate(instruction); }}
          />
          <Button type="button" disabled={rewriteLocked} onClick={() => onRegenerate(instruction)}>
            <UiIcon name="refresh" size={16} />
            {regenerating ? t.regenerating : t.regenerate}
          </Button>
        </RewriteRow>
      )}
    </EditorCard>
  );
}
