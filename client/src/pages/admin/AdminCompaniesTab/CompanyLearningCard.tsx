import { useState } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import type { CompanyLearning, Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Card, CardTitle, ErrorBox, Hint, Row, SelectInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { saveCompanyLearning } from './companyApi';
import { texts } from './CompanyLearningCard.i18n';
import { SavedNote } from './CompanyPeopleSettings';
import { Switch } from './CompanySchedule';
import { LessonNote } from './CompanySchedule.styled';
import NumberCombo from './NumberCombo';

type DelayUnit = 'days' | 'hours' | 'minutes';

const DEFAULT_LEARNING: CompanyLearning = { enabled: true, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 };
const MAX_DELAY: Record<DelayUnit, number> = { days: 14, hours: 336, minutes: 1440 };
const PASS_MARKS = [50, 60, 70, 80, 90, 100];
const DELAY_PRESETS: Record<DelayUnit, number[]> = { days: [0, 1, 2, 3, 7, 14], hours: [1, 2, 4, 8, 12, 24, 48], minutes: [5, 10, 15, 30, 45] };

const unitOf = (hours: number | undefined): DelayUnit => (!hours ? 'days' : Number.isInteger(hours) ? 'hours' : 'minutes');

export function LearningControls({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const [learning, setLearning] = useState<CompanyLearning>(company.learning ?? DEFAULT_LEARNING);
  const [unit, setUnit] = useState<DelayUnit>(unitOf(learning.hoursUntilRetest));
  const delay = unit === 'minutes' ? Math.round((learning.hoursUntilRetest ?? 0) * 60) : learning.hoursUntilRetest || learning.daysUntilRetest;
  const [updated, setUpdated] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const change = async (patch: Partial<CompanyLearning>) => {
    const previous = learning;
    const next = { ...learning, ...patch };
    setLearning(next);
    setUpdated(null);
    setFailed(false);
    try {
      const result = await saveCompanyLearning(company._id, next);
      setUpdated(result.processes);
      await onChanged();
    } catch {
      setLearning(previous);
      setFailed(true);
    }
  };

  const commitDelay = (nextUnit: DelayUnit, amount: number) => {
    setUnit(nextUnit);
    const patch = nextUnit === 'days' ? { daysUntilRetest: amount, hoursUntilRetest: 0 } : { hoursUntilRetest: nextUnit === 'minutes' ? amount / 60 : amount, daysUntilRetest: 0 };
    if (patch.daysUntilRetest !== learning.daysUntilRetest || patch.hoursUntilRetest !== (learning.hoursUntilRetest ?? 0)) void change(patch);
  };

  return (
    <>
      <Row style={{ gap: 12 }}>
        <Switch checked={learning.enabled} label={t.learning} onChange={(enabled) => void change({ enabled })} />
        <Hint>{t.passMark}</Hint>
        <Row style={{ gap: 6 }}>
          <NumberCombo label={t.passMark} value={learning.passMark} min={1} max={100} disabled={!learning.enabled} options={PASS_MARKS.map((mark) => ({ value: mark, label: `${mark}%` }))} onCommit={(passMark) => void change({ passMark })} />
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
        {updated !== null && <SavedNote text={updated > 0 ? t.savedLive(updated) : t.saved} />}
      </Row>
      {learning.enabled && (
        <LessonNote style={{ margin: 0 }}>
          <span className="icon" aria-hidden><CompanyIcon name="book" size={18} /></span>
          <span><strong>{t.lessonFirst}</strong> {t.lessonFirstHint}</span>
        </LessonNote>
      )}
      {failed && <ErrorBox>{t.failed}</ErrorBox>}
    </>
  );
}

export default function CompanyLearningCard({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  return (
    <Card style={{ padding: 24, gap: 14 }}>
      <div>
        <CardTitle>{t.title}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.hint}</Hint>
      </div>
      <LearningControls company={company} onChanged={onChanged} />
    </Card>
  );
}
