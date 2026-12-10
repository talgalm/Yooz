import { useCallback, useEffect, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { Button, ErrorBox, Field, InfoBox, SelectInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { texts } from './CompanySchedule.i18n';
import { CheckLine, FormFoot, LiveDot, OrderList, OrderTitle, PlanCard, PlanForm, PlanHead, PlanIcon, PlanNote, ScheduleRoot } from './CompanySchedule.styled';
import { hourLabel, weekdayName } from './scheduleFormat';
import ScheduleTimeline from './ScheduleTimeline';
import { Pill } from './styled';
import { buildWeekNow, fetchSchedule, moveWeekTime, planWeek, planWeekTopics, retryWeek, saveWeeklyPlan, type WeeklyPlan, type WeeklySchedule } from './weeklyApi';

const POLL_MS = 5000;
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const STATIONS = [3, 4, 5, 6, 7, 8, 9, 10];
const PASS_MARKS = [50, 60, 70, 80, 90, 100];

function inProgress(schedule: WeeklySchedule, now: number): boolean {
  return schedule.past.some((week) => week.status === 'building' || (week.status === 'planned' && new Date(week.slot).getTime() <= now));
}

type Texts = typeof texts.he;

function PlanFields({ value, locale, t, onChange }: { value: WeeklyPlan; locale: string; t: Texts; onChange: (patch: Partial<WeeklyPlan>) => void }) {
  return (
    <PlanForm>
      <Field>
        {t.day}
        <SelectInput value={value.dayOfWeek} onChange={(event) => onChange({ dayOfWeek: Number(event.target.value) })}>
          {DAYS.map((day) => <option key={day} value={day}>{weekdayName(day, locale)}</option>)}
        </SelectInput>
      </Field>
      <Field>
        {t.hour}
        <SelectInput value={value.hour} onChange={(event) => onChange({ hour: Number(event.target.value) })}>
          {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
        </SelectInput>
      </Field>
      <Field>
        {t.stations}
        <SelectInput value={value.stationCount} onChange={(event) => onChange({ stationCount: Number(event.target.value) })}>
          {STATIONS.map((count) => <option key={count} value={count}>{count}</option>)}
        </SelectInput>
      </Field>
      <Field>
        {t.language}
        <SelectInput value={value.language} onChange={(event) => onChange({ language: event.target.value === 'en' ? 'en' : 'he' })}>
          <option value="he">{t.hebrew}</option>
          <option value="en">{t.english}</option>
        </SelectInput>
      </Field>
      <Field>
        {t.passMark}
        <SelectInput value={value.learning.passMark} disabled={!value.learning.enabled} onChange={(event) => onChange({ learning: { ...value.learning, passMark: Number(event.target.value) } })}>
          {PASS_MARKS.map((mark) => <option key={mark} value={mark}>{mark}</option>)}
        </SelectInput>
      </Field>
    </PlanForm>
  );
}

export default function CompanySchedule({ companyId, onOpenFiles }: { companyId: string; onOpenFiles: () => void }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draft, setDraft] = useState<WeeklyPlan | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => fetchSchedule(companyId).then(setSchedule), [companyId]);

  useEffect(() => {
    load().catch(() => setLoadFailed(true));
  }, [load]);

  const building = schedule ? inProgress(schedule, Date.now()) : false;

  useEffect(() => {
    if (!building) return undefined;
    const timer = window.setInterval(() => {
      load().catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [building, load]);

  const run = async (action: () => Promise<WeeklySchedule>): Promise<boolean> => {
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      setSchedule(await action());
      return true;
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'no_topics') setNotice(t.noTopics);
      else setError(code === 'busy' ? t.busy : code === 'invalid_time' ? t.timeInvalid : t.actionFailed);
      return false;
    } finally {
      setWorking(false);
    }
  };

  if (loadFailed && !schedule) return <ErrorBox>{t.loadFailed}</ErrorBox>;
  if (!schedule) return null;

  const { plan } = schedule;
  const value = draft ?? plan;
  const paused = !plan.enabled && schedule.configured;
  const showForm = draft !== null || (!plan.enabled && !paused);
  const change = (patch: Partial<WeeklyPlan>) => setDraft({ ...value, ...patch });

  const savePlan = async () => {
    if (await run(() => saveWeeklyPlan(companyId, { ...value, enabled: true }))) setDraft(null);
  };

  const buildNow = () => {
    if (window.confirm(t.buildNowConfirm)) void run(() => buildWeekNow(companyId));
  };

  const planTopics = () =>
    void run(async () => {
      const result = await planWeekTopics(companyId);
      setNotice(t.topicsPlanned(result.planned));
      return result;
    });

  const learningFact = plan.learning.enabled ? t.learningOn(plan.learning.passMark) : t.learningOff;
  const facts = [t.stationCount(plan.stationCount), plan.language === 'en' ? t.inEnglish : '', t.noApproval, learningFact, plan.notifyWorkers ? t.emailsOn : t.emailsOff].filter(Boolean).join(' · ');

  return (
    <ScheduleRoot>
      <PlanCard>
        <PlanHead>
          <PlanIcon><CompanyIcon name="calendar" size={22} /></PlanIcon>
          <div className="text">
            {plan.enabled || paused ? (
              <>
                <h3>
                  {t.summary(weekdayName(plan.dayOfWeek, locale), hourLabel(plan.hour))}
                  {plan.enabled ? <LiveDot>{t.active}</LiveDot> : <Pill>{t.paused}</Pill>}
                </h3>
                <p>{paused ? t.pausedNote : facts}</p>
                {plan.enabled && building && <PlanNote role="status">{t.buildingNow}</PlanNote>}
              </>
            ) : (
              <>
                <h3>{t.introTitle}</h3>
                <p>{t.introBody}</p>
              </>
            )}
          </div>
          {paused && draft === null && (
            <div className="actions">
              <Button type="button" onClick={() => setDraft(plan)}><CompanyIcon name="pencil" size={15} />{t.edit}</Button>
              <Button type="button" $variant="primary" disabled={working} onClick={() => void run(() => saveWeeklyPlan(companyId, { ...plan, enabled: true }))}>{t.resume}</Button>
            </div>
          )}
          {plan.enabled && draft === null && (
            <div className="actions">
              <Button type="button" onClick={() => setDraft(plan)}><CompanyIcon name="pencil" size={15} />{t.edit}</Button>
              <Button type="button" disabled={working} onClick={() => void run(() => saveWeeklyPlan(companyId, { ...plan, enabled: false }))}>
                <CompanyIcon name="pause" size={15} />
                {t.pause}
              </Button>
              <Button type="button" disabled={working} onClick={planTopics}>
                <CompanyIcon name="calendar" size={15} />
                {t.planTopics}
              </Button>
              <Button type="button" $variant="primary" disabled={working || building} onClick={buildNow}>
                <CompanyIcon name="spark" size={16} />
                {t.buildNow}
              </Button>
            </div>
          )}
        </PlanHead>
        {showForm && (
          <>
            <PlanFields value={value} locale={locale} t={t} onChange={change} />
            <OrderTitle id="weekly-order">{t.orderTitle}</OrderTitle>
            <OrderList aria-labelledby="weekly-order">
              {t.order.map((step) => <li key={step}>{step}</li>)}
            </OrderList>
            <FormFoot>
              <CheckLine>
                <input type="checkbox" checked={value.learning.enabled} onChange={(event) => change({ learning: { ...value.learning, enabled: event.target.checked } })} />
                {t.learning}
              </CheckLine>
              <CheckLine>
                <input type="checkbox" checked={value.notifyWorkers} onChange={(event) => change({ notifyWorkers: event.target.checked })} />
                {t.notify}
              </CheckLine>
              <span className="grow" />
              {(plan.enabled || paused) && <Button type="button" onClick={() => setDraft(null)}>{t.cancel}</Button>}
              <Button type="button" $variant="primary" disabled={working} onClick={() => void savePlan()}>
                {working ? t.saving : plan.enabled ? t.save : paused ? t.resume : t.turnOn}
              </Button>
            </FormFoot>
          </>
        )}
      </PlanCard>

      {error && <ErrorBox role="alert">{error}</ErrorBox>}
      {notice && <InfoBox role="status">{notice}</InfoBox>}
      {plan.enabled && schedule.workers === 0 && <InfoBox>{t.noWorkers}</InfoBox>}

      <ScheduleTimeline
        schedule={schedule}
        locale={locale}
        t={t}
        disabled={working}
        onPlan={(slot, weekChange) => run(() => planWeek(companyId, slot, weekChange))}
        onTime={(slot, time) => run(() => moveWeekTime(companyId, slot, time))}
        onRetry={(weeklyId) => void run(() => retryWeek(companyId, weeklyId))}
        onOpenFiles={onOpenFiles}
      />
    </ScheduleRoot>
  );
}
