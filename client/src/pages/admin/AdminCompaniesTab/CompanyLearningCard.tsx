import { useState } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import type { LearningChannel, RetestFormat } from '../../../utils/learning';
import { DELAY_PRESETS_MINUTES, delayAmount, delayPatch, delayTooShort, MAX_DELAY, MIN_RETEST_MINUTES, retestDelayMinutes, shownDelayUnit, type DelayUnit } from '../../../utils/retestDelay';
import type { CompanyLearning, Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, Disclosure, ErrorBox, Field, Hint, Row, Segment, Segments, SelectInput } from '../AdminAiAgentTab/styled';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { errorCodeOf, saveCompanyLearning } from './companyApi';
import { moreLearningOf, quietSendHour, sameLearning, type MoreLearning } from './companyLearning';
import { texts } from './CompanyLearningCard.i18n';
import { Switch } from './CompanySchedule';
import { CheckLine, LessonNote } from './CompanySchedule.styled';
import NumberCombo, { type NumberChoice } from './NumberCombo';
import { hourLabel } from './scheduleFormat';

const DEFAULT_LEARNING: CompanyLearning = { enabled: true, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 };
const PASS_MARKS = [50, 60, 70, 80, 90, 100];
const DELAY_PRESETS: Record<DelayUnit, number[]> = { days: [0, 1, 2, 3, 7, 14], hours: [1, 2, 4, 8, 12, 24, 48], minutes: DELAY_PRESETS_MINUTES };
const HOUR_MINUTES = 60;
const CHANNELS: LearningChannel[] = ['email', 'sms', 'both'];
const FORMATS: RetestFormat[] = ['mixed', 'trivia', 'trueFalse'];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const ROUNDS = [1, 2, 3];
const COMPLETE_DAYS = [1, 2, 3, 5, 7, 14];
const REMINDER_HOURS = [0, 6, 12, 24, 48];
const QUESTION_COUNTS = [3, 4, 5, 6, 7, 8];
const LESSON_WORDS = [80, 100, 150, 200, 300, 400];
const REFRESH_DAYS = [7, 14, 30, 60, 90, 180, 365];

const choices = (values: number[], label: (value: number) => string = String): NumberChoice[] => values.map((value) => ({ value, label: label(value) }));

export function LearningFields({ learning, onChange }: { learning: CompanyLearning; onChange: (next: CompanyLearning) => void }) {
  const t = useTranslations(texts);
  const [chosenUnit, setChosenUnit] = useState<DelayUnit | null>(null);
  const unit = shownDelayUnit(chosenUnit, learning);
  const delay = delayAmount(learning, unit);
  const change = (patch: Partial<CompanyLearning>) => onChange({ ...learning, ...patch });

  const commitDelay = (nextUnit: DelayUnit, amount: number) => {
    setChosenUnit(nextUnit);
    const patch = delayPatch(nextUnit, amount);
    if (patch.daysUntilRetest !== learning.daysUntilRetest || patch.hoursUntilRetest !== (learning.hoursUntilRetest ?? 0)) change(patch);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Row style={{ gap: 12 }}>
        <Switch checked={learning.enabled} label={t.learning} onChange={(enabled) => change({ enabled })} />
        <Hint>{t.passMark}</Hint>
        <Row style={{ gap: 6 }}>
          <NumberCombo label={t.passMark} value={learning.passMark} min={1} max={100} disabled={!learning.enabled} options={PASS_MARKS.map((mark) => ({ value: mark, label: `${mark}%` }))} onCommit={(passMark) => change({ passMark })} />
          <Hint>%</Hint>
        </Row>
        <Hint>{t.retestWhen}</Hint>
        <NumberCombo label={t.retestWhen} value={delay} min={0} max={MAX_DELAY[unit]} disabled={!learning.enabled} options={DELAY_PRESETS[unit].map((amount) => ({ value: amount, label: amount === 0 ? t.zeroOption : String(amount) }))} onCommit={(amount) => commitDelay(unit, amount)} />
        <SelectInput aria-label={t.retestUnit} value={unit} disabled={!learning.enabled} onChange={(event) => { const next = event.target.value as DelayUnit; commitDelay(next, Math.min(delay, MAX_DELAY[next])); }}>
          <option value="days">{t.days}</option>
          <option value="hours">{t.hours}</option>
          <option value="minutes">{t.minutes}</option>
        </SelectInput>
        {learning.enabled && delay === 0 && <Hint>{t.rightAfterLesson}</Hint>}
      </Row>
      {learning.enabled && (
        <LessonNote style={{ margin: 0 }}>
          <span className="icon" aria-hidden><CompanyIcon name="book" size={18} /></span>
          <span><strong>{t.lessonFirst}</strong> {t.lessonFirstHint}</span>
        </LessonNote>
      )}
    </div>
  );
}

export function LearningMoreFields({ learning, onChange }: { learning: CompanyLearning; onChange: (next: CompanyLearning) => void }) {
  const t = useTranslations(texts);
  const more = moreLearningOf(learning);
  const change = (patch: Partial<MoreLearning>) => onChange({ ...learning, ...patch });
  const changeRefresh = (patch: Partial<MoreLearning['refresh']>) => change({ refresh: { ...more.refresh, ...patch } });
  const channels: LearningChannel[] = more.channel === 'whatsapp' ? [...CHANNELS, 'whatsapp'] : CHANNELS;

  return (
    <Disclosure>
      <summary>{t.more}</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <Row style={{ alignItems: 'flex-end', gap: 14 }}>
            <Field as="div">
              {t.channel}
              <Segments role="radiogroup" aria-label={t.channel}>
                {channels.map((channel) => (
                  <Segment key={channel} type="button" role="radio" aria-checked={more.channel === channel} $active={more.channel === channel} onClick={() => change({ channel })}>
                    {t[`channel_${channel}`]}
                  </Segment>
                ))}
              </Segments>
            </Field>
            <Field>
              {t.sendHour}
              <SelectInput value={more.sendHour} style={{ width: 'auto' }} onChange={(event) => change({ sendHour: Number(event.target.value) })}>
                {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
              </SelectInput>
            </Field>
            <Field as="div">
              {t.daysToComplete}
              <NumberCombo label={t.daysToComplete} value={more.daysToComplete} min={1} max={14} options={choices(COMPLETE_DAYS)} onCommit={(daysToComplete) => change({ daysToComplete })} />
            </Field>
            <Field as="div">
              {t.reminder}
              <NumberCombo label={t.reminder} value={more.reminderHoursBefore} min={0} max={72} options={choices(REMINDER_HOURS, (hours) => (hours === 0 ? t.noReminder : String(hours)))} onCommit={(reminderHoursBefore) => change({ reminderHoursBefore })} />
            </Field>
          </Row>
          <Hint style={{ display: 'block', marginTop: 6 }}>{quietSendHour(more.sendHour) ? t.quietHour : t.sendHourHint}</Hint>
        </div>
        <div>
          <Row style={{ alignItems: 'flex-end', gap: 14 }}>
            <Field as="div">
              {t.format}
              <Segments role="radiogroup" aria-label={t.format}>
                {FORMATS.map((format) => (
                  <Segment key={format} type="button" role="radio" aria-checked={more.retestFormat === format} $active={more.retestFormat === format} onClick={() => change({ retestFormat: format })}>
                    {t[`format_${format}`]}
                  </Segment>
                ))}
              </Segments>
            </Field>
            <Field as="div">
              {t.retestQuestions}
              <NumberCombo label={t.retestQuestions} value={more.retestQuestions} min={3} max={8} options={choices(QUESTION_COUNTS)} onCommit={(retestQuestions) => change({ retestQuestions })} />
            </Field>
            <Field>
              {t.rounds}
              <SelectInput value={more.rounds} style={{ width: 'auto' }} onChange={(event) => change({ rounds: Number(event.target.value) })}>
                {ROUNDS.map((count) => <option key={count} value={count}>{t.roundsOption(count)}</option>)}
              </SelectInput>
            </Field>
            <Field as="div">
              {t.lessonWords}
              <NumberCombo label={t.lessonWords} value={more.lessonMaxWords} min={60} max={400} options={choices(LESSON_WORDS)} onCommit={(lessonMaxWords) => change({ lessonMaxWords })} />
            </Field>
          </Row>
          {more.retestFormat === 'mixed' && <Hint style={{ display: 'block', marginTop: 6 }}>{t.formatHint}</Hint>}
          {more.rounds > 1 && <Hint style={{ display: 'block', marginTop: 6 }}>{t.roundsHint}</Hint>}
        </div>
        <div>
          <CheckLine>
            <input type="checkbox" checked={more.requireApproval} onChange={(event) => change({ requireApproval: event.target.checked })} />
            {t.requireApproval}
          </CheckLine>
          <Hint style={{ display: 'block', marginTop: 4 }}>{t.requireApprovalHint}</Hint>
        </div>
        <div>
          <Row style={{ gap: 8 }}>
            <CheckLine>
              <input type="checkbox" checked={more.refresh.enabled} onChange={(event) => changeRefresh({ enabled: event.target.checked })} />
              {t.refresh}
            </CheckLine>
            {more.refresh.enabled && (
              <>
                <Hint>{t.refreshAfter}</Hint>
                <NumberCombo label={t.refreshDaysLabel} value={more.refresh.afterDays} min={7} max={365} options={choices(REFRESH_DAYS)} onCommit={(afterDays) => changeRefresh({ afterDays })} />
                <Hint>{t.refreshDays}</Hint>
                <NumberCombo label={t.refreshQuestionsLabel} value={more.refresh.questions} min={3} max={8} options={choices(QUESTION_COUNTS)} onCommit={(questions) => changeRefresh({ questions })} />
                <Hint>{t.refreshQuestions}</Hint>
              </>
            )}
          </Row>
          <Hint style={{ display: 'block', marginTop: 4 }}>{t.refreshHint}</Hint>
        </div>
      </div>
    </Disclosure>
  );
}

export default function CompanyLearningCard({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const stored = company.learning ?? DEFAULT_LEARNING;
  const [draft, setDraft] = useState<CompanyLearning>(stored);
  const [fieldsKey, setFieldsKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = !sameLearning(draft, stored);

  const change = (next: CompanyLearning) => {
    setDraft(next);
    setSaved(false);
    setError(null);
  };

  const discard = () => {
    setDraft(stored);
    setFieldsKey((key) => key + 1);
    setError(null);
  };

  const save = async () => {
    if (draft.enabled && delayTooShort(draft)) {
      setError(t.tooShort(MIN_RETEST_MINUTES));
      return;
    }
    const minutes = retestDelayMinutes(draft);
    const shorter = draft.enabled && minutes < HOUR_MINUTES && minutes !== retestDelayMinutes(stored);
    if (shorter && !(await confirm({ title: t.shortTitle, message: t.shortMessage(minutes), confirmLabel: t.save }))) return;
    setBusy(true);
    setError(null);
    try {
      await saveCompanyLearning(company._id, draft);
      await onChanged();
      setSaved(true);
    } catch (err) {
      const code = errorCodeOf(err);
      setError(code === 'delay_too_short' ? t.tooShort(MIN_RETEST_MINUTES) : code === 'invalid_setting' ? t.invalidSetting : t.failed);
    }
    setBusy(false);
  };

  return (
    <Card style={{ padding: 24, gap: 14 }}>
      <div>
        <CardTitle>{t.title}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.hint}</Hint>
      </div>
      <LearningFields key={fieldsKey} learning={draft} onChange={change} />
      {draft.enabled && <LearningMoreFields learning={draft} onChange={change} />}
      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="button" $variant="primary" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? t.saving : t.save}
        </Button>
        {dirty && !busy && <Button type="button" $variant="quiet" onClick={discard}>{t.discard}</Button>}
        {dirty && <Hint>{t.unsaved}</Hint>}
        {saved && !dirty && (
          <Hint role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1f6f47', fontWeight: 600 }}>
            <CompanyIcon name="check" size={16} stroke={2.4} />
            {t.saved}
          </Hint>
        )}
      </Row>
      {dialog}
    </Card>
  );
}
