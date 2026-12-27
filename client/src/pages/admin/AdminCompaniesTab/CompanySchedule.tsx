import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { DEFAULT_LESSON_STYLE } from '../../../utils/characterLesson';
import { LANGS, languageOf } from '../../../utils/languages';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, ErrorBox, SelectInput, TextArea } from '../AdminAiAgentTab/styled';
import { useBankDocuments } from '../AdminAiAgentTab/useBankDocuments';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import LessonStylePicker from '../LessonStylePicker';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { assigningTopics, departmentIdsOf, filesFor, reportRecipients, WHOLE_COMPANY } from './audiences';
import { texts } from './CompanySchedule.i18n';
import { CreateNote, DayChip, Gate, LanguageChip, LiveDot, PlanCard, PlanFoot, PlanHead, PlanIcon, PlanNote, ScheduleBody, ScheduleRoot, Segmented, SegmentOption, Step, StepRow, Steps, SwitchLine } from './CompanySchedule.styled';
import { LearningFields } from './CompanyLearningCard';
import { AgentSide, AgentSteps } from './ScheduleAgent';
import { agentPlan } from './agentPlan';
import { dayMonthOf, hourLabel, weekdayName, weekdayShort } from './scheduleFormat';
import ScheduleTimeline from './ScheduleTimeline';
import { Pill } from './styled';
import { PlanDeadline } from './WeeklyDeadlineFields';
import { DEFAULT_WEEKLY_DEADLINE } from './weeklyDeadlineApi';
import { buildWeekNow, fetchSchedule, moveWeekTime, planWeek, proposeWeekTopics, rebuildWeek, retryWeek, saveWeekTopics, saveWeeklyPlan, type WeeklyPlan, type WeeklySchedule } from './weeklyApi';

const POLL_MS = 5000;
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const STATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MAX_BRIEF = 1000;
const WEEK_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 26];

function inProgress(schedule: WeeklySchedule, now: number): boolean {
  return schedule.past.some((week) => week.status === 'building' || (week.status === 'planned' && new Date(week.slot).getTime() <= now))
    || schedule.upcoming.some((week) => week.publishAt !== null && new Date(week.publishAt).getTime() <= now);
}

function preparing(schedule: WeeklySchedule): boolean {
  return schedule.upcoming.some((week) => week.prep?.status === 'queued' || week.prep?.status === 'building');
}

type Texts = typeof texts.he;

function whenText(days: number[], locale: string, t: Texts): string {
  if (days.length === DAYS.length) return t.everyDay;
  const names = days.map((day) => weekdayName(day, locale));
  return names.length === 1 ? t.oneDay(names[0]) : t.someDays(names);
}

function toggledDays(days: number[], day: number): number[] {
  if (!days.includes(day)) return [...days, day].sort((a, b) => a - b);
  return days.length === 1 ? days : days.filter((d) => d !== day);
}

function topicsSource(audience: string, t: Texts): string {
  if (audience.startsWith('dept:')) return t.topicsFrom.department;
  return audience.startsWith('site:') ? t.topicsFrom.site : t.topicsFrom.company;
}

export function Switch({ checked, label, soft = false, onChange }: { checked: boolean; label: string; soft?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <SwitchLine className={soft ? 'soft' : undefined}>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="track" aria-hidden />
      {label}
    </SwitchLine>
  );
}

function PlanSteps({ value, locale, recipients, t, onChange }: { value: WeeklyPlan; locale: string; recipients: string[] | null; t: Texts; onChange: (patch: Partial<WeeklyPlan>) => void }) {
  const { languages } = value;
  const toggleLanguage = (code: string) => {
    if (!languages.includes(code)) onChange({ languages: LANGS.map((lang) => lang.code).filter((c) => c === code || languages.includes(c)) });
    else if (languages.length > 1) onChange({ languages: languages.filter((c) => c !== code) });
  };
  return (
    <Steps>
      <Step>
        <span className="num" aria-hidden>1</span>
        <div className="body">
          <h4 id="plan-when">{t.stepWhen}</h4>
          <StepRow>
            <StepRow role="group" aria-labelledby="plan-when" style={{ gap: 6 }}>
              {DAYS.map((day) => {
                const on = value.daysOfWeek.includes(day);
                return (
                  <DayChip key={day} type="button" aria-pressed={on} aria-label={weekdayName(day, locale)} $active={on} onClick={() => onChange({ daysOfWeek: toggledDays(value.daysOfWeek, day) })}>
                    {weekdayShort(day, locale)}
                  </DayChip>
                );
              })}
            </StepRow>
            <span className="word">{t.atHour}</span>
            <SelectInput aria-label={t.hour} value={value.hour} onChange={(event) => onChange({ hour: Number(event.target.value) })}>
              {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
            </SelectInput>
            <span className="divider" />
            <span className="word">{t.forWeeks}</span>
            <SelectInput aria-label={t.weeksLabel} value={value.weeks} onChange={(event) => onChange({ weeks: Number(event.target.value) })}>
              {WEEK_OPTIONS.map((weeks) => <option key={weeks} value={weeks}>{t.weeksCount(weeks)}</option>)}
            </SelectInput>
          </StepRow>
          <PlanDeadline own={value.deadline ?? null} company={value.companyDeadline ?? DEFAULT_WEEKLY_DEADLINE} recipients={recipients} onChange={(deadline) => onChange({ deadline })} />
        </div>
      </Step>
      <Step>
        <span className="num" aria-hidden>2</span>
        <div className="body">
          <h4>{t.stepSize}</h4>
          <StepRow>
            <Segmented role="radiogroup" aria-label={t.stations}>
              {STATIONS.map((count) => (
                <SegmentOption key={count} type="button" role="radio" aria-checked={value.stationCount === count} $active={value.stationCount === count} onClick={() => onChange({ stationCount: count })}>{count}</SegmentOption>
              ))}
            </Segmented>
            <span className="word">{t.stationsWord(value.stationCount)}</span>
            <span className="divider" />
            <span className="word">{t.languagesWord}</span>
            {LANGS.map((lang) => {
              const on = languages.includes(lang.code);
              return (
                <LanguageChip key={lang.code} type="button" aria-pressed={on} disabled={on && languages.length === 1} $active={on} onClick={() => toggleLanguage(lang.code)}>
                  {on && <CompanyIcon name="check" size={14} stroke={2.6} />}
                  {lang.label}
                </LanguageChip>
              );
            })}
          </StepRow>
        </div>
      </Step>
      <Step>
        <span className="num" aria-hidden>3</span>
        <div className="body">
          <h4>{t.stepLesson}</h4>
          <Switch checked={Boolean(value.openingLesson)} label={t.openingLesson} onChange={(on) => onChange({ openingLesson: on ? DEFAULT_LESSON_STYLE : null })} />
          <p className="hint">{t.openingLessonHint}</p>
          {value.openingLesson && <LessonStylePicker value={value.openingLesson} onChange={(openingLesson) => onChange({ openingLesson })} />}
        </div>
      </Step>
      <Step>
        <span className="num" aria-hidden>4</span>
        <div className="body">
          <h4>{t.stepFail}</h4>
          <LearningFields learning={value.learning} onChange={(learning) => onChange({ learning })} />
        </div>
      </Step>
      <Step>
        <span className="num optional" aria-hidden>5</span>
        <div className="body">
          <h4 id="plan-brief">
            {t.stepBrief}
            <span className="optional">{t.optional}</span>
          </h4>
          <TextArea aria-labelledby="plan-brief" aria-describedby="plan-brief-hint" rows={3} maxLength={MAX_BRIEF} placeholder={t.briefPlaceholder} value={value.brief ?? ''} onChange={(event) => onChange({ brief: event.target.value })} />
          <p id="plan-brief-hint" className="hint"><strong>{t.briefSkip}</strong> {t.briefHint}</p>
        </div>
      </Step>
    </Steps>
  );
}

function NoFiles({ processing, siteWide, t, onOpenFiles }: { processing: boolean; siteWide: boolean; t: Texts; onOpenFiles: () => void }) {
  return (
    <Gate aria-labelledby="schedule-gate-title">
      <span className="icon" aria-hidden><CompanyIcon name="file" size={30} stroke={1.6} /></span>
      <h3 id="schedule-gate-title">{processing ? t.gateProcessingTitle : siteWide ? t.gateTitleSite : t.gateTitle}</h3>
      <p>{processing ? t.gateProcessingBody : siteWide ? t.gateBodySite : t.gateBody}</p>
      {!processing && (
        <Button type="button" $variant="primary" onClick={onOpenFiles}>
          <CompanyIcon name="upload" size={16} />
          {siteWide ? t.gateButtonSite : t.gateButton}
        </Button>
      )}
    </Gate>
  );
}

export default function CompanySchedule({ company, audience, onOpenFiles, onChanged }: { company: Organization; audience: string; onOpenFiles: () => void; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draft, setDraft] = useState<WeeklyPlan | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const departmentIds = useMemo(() => departmentIdsOf(company, audience) ?? [], [company, audience]);
  const siteWide = audience.startsWith('site:');
  const materialAudience = siteWide && departmentIds.length === 0 ? WHOLE_COMPANY : audience;
  const bank = useBankDocuments(company._id, (documents) => assigningTopics(documents, departmentIds));
  const scope = useMemo(() => ({ companyId: company._id, audience }), [company._id, audience]);
  const files = useMemo(() => filesFor(bank.documents ?? [], company, materialAudience), [bank.documents, company, materialAudience]);
  const readyFiles = useMemo(() => files.filter((doc) => doc.status === 'ready'), [files]);
  const agent = useMemo(() => agentPlan(readyFiles, schedule?.upcoming ?? []), [readyFiles, schedule]);
  const bankTopics = useMemo(() => [...new Set(readyFiles.flatMap((doc) => doc.topics))], [readyFiles]);

  const load = useCallback(() => fetchSchedule(scope).then(setSchedule), [scope]);

  useEffect(() => {
    load().catch(() => setLoadFailed(true));
  }, [load]);

  const building = schedule ? inProgress(schedule, Date.now()) : false;
  const polling = building || (schedule ? preparing(schedule) : false);

  useEffect(() => {
    if (!polling) return undefined;
    const timer = window.setInterval(() => {
      load().catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [polling, load]);

  const run = async (action: () => Promise<WeeklySchedule>): Promise<boolean> => {
    setWorking(true);
    setError(null);
    try {
      setSchedule(await action());
      return true;
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setError(code === 'busy' ? t.busy : code === 'invalid_time' ? t.timeInvalid : t.actionFailed);
      return false;
    } finally {
      setWorking(false);
    }
  };

  if (loadFailed && !schedule) return <ErrorBox>{t.loadFailed}</ErrorBox>;
  if (!schedule || (bank.documents === null && !bank.failed)) return null;

  const { plan } = schedule;
  const value = draft ?? plan;
  const paused = !plan.enabled && schedule.configured;
  const creating = !plan.enabled && !paused;
  const showForm = draft !== null || creating;
  const change = (patch: Partial<WeeklyPlan>) => setDraft({ ...value, ...patch });

  if (creating && readyFiles.length === 0) return <NoFiles processing={(bank.documents ?? []).some((doc) => doc.status === 'processing') || (bank.assigning && assigningTopics(bank.documents ?? [], departmentIds))} siteWide={siteWide} t={t} onOpenFiles={onOpenFiles} />;

  const planFromFiles = async () => {
    try {
      const { weeks } = await proposeWeekTopics(scope);
      return await saveWeekTopics(scope, weeks.map(({ slot, topic }) => ({ slot, topic })));
    } catch (err) {
      if (err instanceof Error && err.message === 'no_topics') return fetchSchedule(scope);
      throw err;
    }
  };

  const turnOn = async (next: WeeklyPlan) => {
    if (!(await run(() => saveWeeklyPlan(scope, { ...next, enabled: true })))) return;
    setDraft(null);
    void onChanged();
    if (plan.enabled) return;
    if (creating) setFresh(true);
    await run(planFromFiles);
  };

  const savePlan = () => void turnOn(value);

  const pause = async () => {
    if (await run(() => saveWeeklyPlan(scope, { ...plan, enabled: false }))) void onChanged();
  };

  const buildNow = async () => {
    if (await confirm({ title: t.buildNow, message: t.buildNowConfirm, confirmLabel: t.buildNow })) void run(() => buildWeekNow(scope));
  };

  const rebuild = async (slot: string) => {
    if (await confirm({ title: t.rebuild, message: t.rebuildConfirm, confirmLabel: t.rebuild, danger: true })) void run(() => rebuildWeek(scope, slot));
  };

  const ended = Boolean(plan.enabled && plan.endsAt && new Date(plan.endsAt) < new Date());
  const facts = [t.stationCount(plan.stationCount), plan.openingLesson ? t.withLesson : '', plan.endsAt ? t.weeksUntil(plan.weeks, dayMonthOf(plan.endsAt, locale)) : t.weeksCount(plan.weeks), plan.languages.length === 1 && plan.languages[0] === 'he' ? '' : t.inLanguages(plan.languages.map((code) => languageOf(code).label).join(', ')), plan.notifyWorkers ? t.emailsOn : t.emailsOff].filter(Boolean).join(' · ');
  const fileTopics = agent.files.reduce((sum, file) => sum + file.topics, 0);
  const plannedActivities = value.weeks * value.daysOfWeek.length;

  return (
    <ScheduleRoot>
      {dialog}
      <PlanCard>
        <PlanHead>
          <PlanIcon><CompanyIcon name="calendar" size={22} /></PlanIcon>
          <div className="text">
            {plan.enabled || paused ? (
              <>
                <h3>
                  {t.summary(whenText(plan.daysOfWeek, locale, t), hourLabel(plan.hour))}
                  {ended ? <Pill>{t.ended}</Pill> : plan.enabled ? <LiveDot>{t.active}</LiveDot> : <Pill>{t.paused}</Pill>}
                </h3>
                <p>{paused ? t.pausedNote : facts}</p>
                {plan.enabled && building && <PlanNote role="status">{t.buildingNow}</PlanNote>}
                {plan.enabled && !ended && schedule.noWorkers && <PlanNote role="status">{t.noWorkersNote}</PlanNote>}
              </>
            ) : (
              <>
                <h3>{t.introTitle}</h3>
                <p>{t.introBody}</p>
                {creating && <PlanNote>{topicsSource(audience, t)}</PlanNote>}
              </>
            )}
            {siteWide && <PlanNote>{t.siteReach}</PlanNote>}
          </div>
          {paused && draft === null && (
            <div className="actions">
              <Button type="button" onClick={() => setDraft(plan)}><CompanyIcon name="pencil" size={15} />{t.edit}</Button>
              <Button type="button" $variant="primary" disabled={working} onClick={() => void turnOn(plan)}>{t.resume}</Button>
            </div>
          )}
          {plan.enabled && draft === null && (
            <div className="actions">
              <Button type="button" onClick={() => setDraft(plan)}><CompanyIcon name="pencil" size={15} />{t.edit}</Button>
              <Button type="button" disabled={working} onClick={() => void pause()}>
                <CompanyIcon name="pause" size={15} />
                {t.pause}
              </Button>
              <Button type="button" $variant="primary" disabled={working || building} onClick={() => void buildNow()}>
                <CompanyIcon name="spark" size={16} />
                {t.buildNow}
              </Button>
            </div>
          )}
        </PlanHead>
        {showForm && (
          <>
            <PlanSteps value={value} locale={locale} recipients={reportRecipients(company, audience)} t={t} onChange={change} />
            <PlanFoot>
              <Switch soft checked={value.notifyWorkers} label={t.notify} onChange={(notifyWorkers) => change({ notifyWorkers })} />
              <span className="grow" />
              {creating && <CreateNote>{plannedActivities < fileTopics ? t.createNoteFewer(plannedActivities, fileTopics) : t.createNote(fileTopics)}</CreateNote>}
              {!creating && <Button type="button" onClick={() => setDraft(null)}>{t.cancel}</Button>}
              <Button type="button" $variant="primary" disabled={working} onClick={savePlan}>
                {creating && <CompanyIcon name="spark" size={16} />}
                {creating ? (working ? t.creating : t.create) : working ? t.saving : plan.enabled ? t.save : t.resume}
              </Button>
            </PlanFoot>
          </>
        )}
      </PlanCard>

      {error && <ErrorBox role="alert">{error}</ErrorBox>}

      {!creating && (
        <>
          {agent.topicWeeks.length > 0 && <AgentSteps plan={agent} locale={locale} t={t} />}
          <ScheduleBody>
            <ScheduleTimeline
              schedule={schedule}
              decisions={agent.decisions}
              fresh={fresh}
              locale={locale}
              t={t}
              disabled={working}
              topics={bankTopics}
              onPlan={(slot, weekChange) => run(() => planWeek(scope, slot, weekChange))}
              onTime={(slot, time) => run(() => moveWeekTime(scope, slot, time))}
              onRetry={(weeklyId) => void run(() => retryWeek(scope, weeklyId))}
              onRebuild={(slot) => void rebuild(slot)}
              onOpenFiles={onOpenFiles}
            />
            {agent.files.length > 0 && <AgentSide plan={agent} t={t} />}
          </ScheduleBody>
        </>
      )}
    </ScheduleRoot>
  );
}
