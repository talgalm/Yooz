import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { agentRequestUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, SelectInput, TextInput } from '../AdminAiAgentTab/styled';
import WeekTopicPicker from './WeekTopicPicker';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import type { texts } from './CompanySchedule.i18n';
import { BuildBar, Dot, EarlierItem, LinkButton, NodeCard, StatusPill, TailItem, TimeEditor, Timeline, TimelineNode, TodayMark, VisuallyHidden } from './CompanySchedule.styled';
import { dayMonthOf, daysUntil, hourLabel, israelDayOf, israelHourOf, timeOf, weekdayOf } from './scheduleFormat';
import type { WeekDecision } from './agentPlan';
import { PAST_SHOWN, timelineEntries } from './timelineEntries';
import { WeekDeadline } from './WeeklyDeadlineFields';
import type { NextMaterial, PastWeek, UpcomingWeek, WeeklySchedule, WeeklySource } from './weeklyApi';

type Texts = typeof texts.he;
type WeekChange = { topic: string; skipped: boolean };
type WeekTime = { day: string; hour: number } | null;
type DotKind = 'done' | 'ready' | 'next' | 'plan' | 'skip' | 'live' | 'failed' | 'alert';
type Pill = { kind: 'ok' | 'live' | 'muted' | 'auto' | 'alert'; label: string };

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

interface WeekTimeEditorProps {
  iso: string;
  t: Texts;
  disabled: boolean;
  onSave: (time: WeekTime) => void;
  onCancel: () => void;
}

function WeekTimeEditor({ iso, t, disabled, onSave, onCancel }: WeekTimeEditorProps) {
  const [day, setDay] = useState(() => israelDayOf(iso));
  const [hour, setHour] = useState(() => israelHourOf(iso));
  return (
    <TimeEditor
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ day, hour });
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <TextInput type="date" value={day} autoFocus aria-label={t.publishDay} onChange={(event) => setDay(event.target.value)} />
      <SelectInput value={hour} aria-label={t.publishHour} onChange={(event) => setHour(Number(event.target.value))}>
        {HOURS.map((value) => <option key={value} value={value}>{hourLabel(value)}</option>)}
      </SelectInput>
      <span className="actions">
        <Button type="submit" $variant="primary" disabled={disabled || !day}>{t.save}</Button>
        <Button type="button" onClick={onCancel}>{t.cancel}</Button>
      </span>
    </TimeEditor>
  );
}

function describeMaterial(source: WeeklySource, topics: string[], documents: string[], topic: string, t: Texts): string {
  if (source === 'new_files') return t.fromNewFiles((documents.length > 0 ? documents : topics).join(', '));
  if (source === 'gaps') return t.fromGaps(topics.join(', '));
  if (source === 'bank') return t.fromBank(topics.join(', '));
  if (source === 'series') return t.fromSeries;
  return t.fromTopic(topic || topics[0] || '');
}

function errorText(error: string | null, t: Texts): string {
  const known = t.errors as Record<string, string>;
  return (error && known[error]) || t.errors.other;
}

function When({ iso, locale, t, after }: { iso: string; locale: string; t: Texts; after?: string }) {
  return (
    <span className="when">
      <bdi>{`${weekdayOf(iso, locale)} ${dayMonthOf(iso, locale)}`}</bdi> {t.atHour} <bdi>{timeOf(iso, locale)}</bdi>
      {after && ` · ${after}`}
    </span>
  );
}

function Top({ when, pill }: { when: ReactNode; pill: Pill }) {
  return (
    <span className="top">
      {when}
      <StatusPill $kind={pill.kind} aria-hidden>{pill.label}</StatusPill>
    </span>
  );
}

interface NodeProps {
  dot: DotKind;
  status: string;
  tone?: 'next' | 'dim' | 'alert';
  cardRef?: (node: HTMLDivElement | null) => void;
  children: ReactNode;
}

function Node({ dot, status, tone, cardRef, children }: NodeProps) {
  return (
    <TimelineNode>
      <Dot $kind={dot} aria-hidden>
        {dot === 'done' && <CompanyIcon name="check" size={13} stroke={3} />}
        {dot === 'failed' && <CompanyIcon name="alert" size={13} stroke={3} />}
      </Dot>
      <NodeCard $tone={tone} ref={cardRef} tabIndex={cardRef ? -1 : undefined}>
        <VisuallyHidden>{status}</VisuallyHidden>
        {children}
      </NodeCard>
    </TimelineNode>
  );
}

const PAST_DOT: Record<PastWeek['status'], DotKind> = { published: 'done', failed: 'failed', skipped: 'skip', building: 'live', planned: 'live' };

function pastPill(status: PastWeek['status'], t: Texts): Pill {
  if (status === 'published') return { kind: 'ok', label: t.pill.published };
  if (status === 'failed') return { kind: 'alert', label: t.pill.failed };
  if (status === 'skipped') return { kind: 'muted', label: t.pill.skipped };
  return status === 'building' ? { kind: 'live', label: t.pill.building } : { kind: 'muted', label: t.pill.queued };
}

function pastTitle(week: PastWeek, t: Texts): string {
  if (week.status === 'published') return week.activity?.name ?? t.notBuilt;
  if (week.status === 'failed') return t.notBuilt;
  if (week.status === 'skipped') return t.skippedTitle;
  return week.status === 'building' ? t.buildingTitle : t.queuedTitle;
}

function failedNote(week: PastWeek, locale: string, t: Texts): string {
  if (week.retryAt) return t.retryingAt(timeOf(week.retryAt, locale));
  return week.alerted ? t.alertSent(week.attempts) : '';
}

function pastSub(week: PastWeek, locale: string, t: Texts): string {
  if (week.status === 'failed') return [errorText(week.error, t), failedNote(week, locale, t)].filter(Boolean).join(' ');
  if (week.status === 'skipped' && week.error === 'no_workers') return t.skippedNoWorkers;
  const material = week.source ? describeMaterial(week.source, week.topics, week.documents, week.topic, t) : week.status === 'building' || week.status === 'planned' ? t.choosing : '';
  return [material, week.extra ? t.outOfPlan : ''].filter(Boolean).join(' · ');
}

interface PastProps {
  week: PastWeek;
  workers: number;
  locale: string;
  t: Texts;
  disabled: boolean;
  onRetry: (weeklyId: string) => void;
  cardRef?: (node: HTMLDivElement | null) => void;
}

function PastNode({ week, workers, locale, t, disabled, onRetry, cardRef }: PastProps) {
  const navigate = useNavigate();
  const sub = pastSub(week, locale, t);
  const { activity, requestId } = week;
  const foot = week.status === 'published' || (week.status === 'building' && requestId) || week.status === 'failed';
  return (
    <Node dot={PAST_DOT[week.status]} status={t.status[week.status === 'planned' ? 'queued' : week.status]} tone={week.status === 'skipped' ? 'dim' : week.status === 'failed' ? 'alert' : undefined} cardRef={cardRef}>
      <Top when={<When iso={week.publishedAt ?? week.slot} locale={locale} t={t} />} pill={pastPill(week.status, t)} />
      <p className="title"><bdi>{pastTitle(week, t)}</bdi></p>
      {sub && <span className="sub"><bdi>{sub}</bdi></span>}
      <WeekDeadline week={week} locale={locale} />
      {week.status === 'building' && <BuildBar aria-hidden />}
      {foot && (
        <span className="foot">
          {week.status === 'published' && (workers > 0 ? <span className="done">{t.doneOf(week.done, workers)}</span> : <span className="quiet">{t.noWorkersYet}</span>)}
          {week.status === 'published' && activity && (
            <LinkButton type="button" aria-label={t.openActivityLabel(activity.name)} onClick={() => navigate(`/admin/activities/${activity.id}`)}>
              {t.openActivity}
              <CompanyIcon name="external" size={14} />
            </LinkButton>
          )}
          {week.status === 'building' && requestId && <LinkButton type="button" onClick={() => navigate(agentRequestUrl(requestId))}>{t.watchAgent}</LinkButton>}
          {week.status === 'failed' && <LinkButton type="button" disabled={disabled} aria-label={t.retryLabel(dayMonthOf(week.slot, locale))} onClick={() => onRetry(week.id)}>{t.retry}</LinkButton>}
        </span>
      )}
    </Node>
  );
}

function materialList(next: NextMaterial): string {
  return (next.source === 'new_files' && next.documents.length > 0 ? next.documents : next.topics).join(', ');
}

interface UpcomingProps {
  week: UpcomingWeek;
  first: boolean;
  next: NextMaterial | null;
  decision: WeekDecision | undefined;
  locale: string;
  t: Texts;
  disabled: boolean;
  editing: boolean;
  topics: string[];
  onOpen: () => void;
  onClose: () => void;
  onSave: (topic: string) => void;
  onSkip: (skipped: boolean) => void;
  onOpenFiles: () => void;
  opener: (node: HTMLButtonElement | null) => void;
  timeEditing: boolean;
  onTimeOpen: () => void;
  onTimeClose: () => void;
  onTime: (time: WeekTime) => void;
  onRebuild: () => void;
}

function upcomingView(week: UpcomingWeek, empty: boolean, first: boolean, next: NextMaterial | null, decision: WeekDecision | undefined, t: Texts): { pill: Pill; title: string; sub: string } {
  const why = decision ? t.reason[decision.reason] : '';
  const prep = week.skipped ? undefined : week.prep;
  if (week.skipped) return { pill: { kind: 'muted', label: t.pill.skipped }, title: week.topic || t.skippedTitle, sub: t.skippedNote };
  if (prep?.status === 'ready' && week.activity) return { pill: { kind: 'ok', label: t.pill.ready(week.activity.stations) }, title: week.topic, sub: why };
  if (prep?.status === 'failed') return { pill: { kind: 'alert', label: t.pill.failed }, title: week.topic, sub: (t.errors as Record<string, string>)[prep.error ?? ''] ?? why };
  if (prep) return { pill: prep.status === 'building' ? { kind: 'live', label: t.pill.building } : { kind: 'muted', label: t.pill.queued }, title: week.topic, sub: why };
  if (week.activity) return { pill: { kind: 'ok', label: t.pill.series }, title: week.activity.name, sub: t.seriesReady };
  if (week.topic) return { pill: { kind: 'muted', label: t.pill.topic }, title: week.topic, sub: why };
  if (empty) return { pill: { kind: 'alert', label: t.pill.nothing }, title: t.nothingToBuild, sub: '' };
  const auto = { kind: 'auto' as const, label: t.pill.auto };
  if (first && next && next.source !== 'topic' && next.source !== 'series') return { pill: auto, title: t.sourceTitle[next.source], sub: materialList(next) };
  return { pill: auto, title: t.autoLaterTitle, sub: t.autoLater };
}

function UpcomingNode({ week, first, next, decision, locale, t, disabled, editing, topics, onOpen, onClose, onSave, onSkip, onOpenFiles, opener, timeEditing, onTimeOpen, onTimeClose, onTime, onRebuild }: UpcomingProps) {
  const navigate = useNavigate();
  const date = dayMonthOf(week.slot, locale);
  const when = week.publishAt ?? week.slot;
  const automatic = !week.skipped && !week.topic && !week.activity;
  const empty = first && automatic && !next;
  const highlighted = first && !week.skipped && !empty;
  const after = first && !week.skipped ? t.inDays(daysUntil(when, new Date())) : undefined;
  const usual = `${weekdayOf(week.slot, locale)} ${dayMonthOf(week.slot, locale)} ${t.atHour} ${timeOf(week.slot, locale)}`;
  const prep = week.skipped ? undefined : week.prep;
  const failed = prep?.status === 'failed';
  const { pill, title, sub } = upcomingView(week, empty, first, next, decision, t);
  let dot: DotKind = highlighted ? 'next' : 'plan';
  if (week.skipped) dot = 'skip';
  else if (empty || failed) dot = 'alert';
  else if (prep?.status === 'building') dot = 'live';
  else if (prep?.status === 'ready') dot = 'ready';

  return (
    <Node dot={dot} status={week.skipped ? t.status.skipped : first ? t.status.next : t.status.planned} tone={week.skipped ? 'dim' : empty || failed ? 'alert' : highlighted ? 'next' : undefined}>
      <Top when={<When iso={when} locale={locale} t={t} after={after} />} pill={pill} />
      <p className="title"><bdi>{title}</bdi></p>
      {sub && <span className="sub"><bdi>{sub}</bdi></span>}
      {prep?.status === 'building' && <BuildBar aria-hidden />}
      {prep?.status === 'ready' && week.activity && (
        <button type="button" className="activity" disabled={!prep.requestId} aria-label={t.viewActivityLabel(week.activity.name)} onClick={() => navigate(agentRequestUrl(prep.requestId as string))}>
          <CompanyIcon name="grid" size={16} />
          <bdi>{week.activity.name}</bdi>
          {prep.requestId && <CompanyIcon name="chevron" size={16} stroke={2.2} />}
        </button>
      )}
      {highlighted && automatic && <span className="note">{t.autoNote}</span>}
      {week.publishAt && <span className="note"><bdi>{t.movedFrom(usual)}</bdi></span>}
      {timeEditing && !week.skipped && (
        <WeekTimeEditor iso={when} t={t} disabled={disabled} onSave={onTime} onCancel={onTimeClose} />
      )}
      {editing && !week.skipped && (
        <WeekTopicPicker initial={week.topic} topics={topics} label={t.topicLabel(date)} t={t} disabled={disabled} onSave={onSave} onCancel={onClose} />
      )}
      <span className="foot">
        {week.skipped ? (
          <LinkButton type="button" disabled={disabled} aria-label={t.unskipLabel(date)} onClick={() => onSkip(false)}>{t.unskip}</LinkButton>
        ) : (
          <>
            {prep?.status === 'building' && prep.requestId && <LinkButton type="button" onClick={() => navigate(agentRequestUrl(prep.requestId as string))}>{t.watchAgent}</LinkButton>}
            {(prep?.status === 'ready' || prep?.status === 'failed') && (
              <LinkButton type="button" disabled={disabled} aria-label={t.rebuildLabel(date)} onClick={onRebuild}>{t.rebuild}</LinkButton>
            )}
            {empty && <LinkButton type="button" onClick={onOpenFiles}>{t.openFiles}</LinkButton>}
            {!editing && (
              <LinkButton type="button" ref={opener} aria-label={week.topic ? t.changeTopicLabel(date) : t.topicForWeekLabel(date)} onClick={onOpen}>
                {week.topic ? t.changeTopic : t.topicForWeek}
              </LinkButton>
            )}
            <span className="end">
              {timeEditing ? (
                <>
                  <LinkButton type="button" disabled={disabled} onClick={() => {
                    const now = new Date().toISOString();
                    onTime({ day: israelDayOf(now), hour: israelHourOf(now) });
                  }}>{t.publishNow}</LinkButton>
                  {week.publishAt && <LinkButton type="button" disabled={disabled} onClick={() => onTime(null)}>{t.publishReset}</LinkButton>}
                </>
              ) : (
                <LinkButton type="button" aria-label={t.publishTimeLabel(date)} onClick={onTimeOpen}>{t.publishTime}</LinkButton>
              )}
              <LinkButton type="button" disabled={disabled} aria-label={t.skipLabel(date)} onClick={() => onSkip(true)}>{t.skip}</LinkButton>
            </span>
          </>
        )}
      </span>
    </Node>
  );
}

interface TimelineProps {
  schedule: WeeklySchedule;
  decisions: Record<string, WeekDecision>;
  fresh: boolean;
  locale: string;
  t: Texts;
  disabled: boolean;
  onPlan: (slot: string, change: WeekChange) => Promise<boolean>;
  onTime: (slot: string, time: WeekTime) => Promise<boolean>;
  onRetry: (weeklyId: string) => void;
  onRebuild: (slot: string) => void;
  onOpenFiles: () => void;
  topics: string[];
}

export default function ScheduleTimeline({ schedule, decisions, fresh, locale, t, disabled, topics, onPlan, onTime, onRetry, onRebuild, onOpenFiles }: TimelineProps) {
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [timeEditing, setTimeEditing] = useState<string | null>(null);
  const openers = useRef(new Map<string, HTMLButtonElement>());
  const firstCard = useRef<HTMLDivElement | null>(null);

  const { entries, hiddenPast } = timelineEntries(schedule, showAll ? schedule.past.length : PAST_SHOWN);
  if (entries.length === 0) return null;

  const close = (slot: string) => {
    setEditing(null);
    window.requestAnimationFrame(() => openers.current.get(slot)?.focus());
  };

  const save = async (week: UpcomingWeek, topic: string) => {
    if (await onPlan(week.slot, { topic: topic.trim(), skipped: week.skipped })) close(week.slot);
  };

  const remember = (slot: string) => (node: HTMLButtonElement | null) => {
    if (node) openers.current.set(slot, node);
    else openers.current.delete(slot);
  };

  const today = new Date().toISOString();
  const last = schedule.upcoming[schedule.upcoming.length - 1];
  const plannedToTheEnd = Boolean(last && !last.skipped && (last.topic || last.activity));

  return (
    <Timeline aria-label={t.timelineLabel} className={fresh ? 'fresh' : undefined}>
      {hiddenPast > 0 && (
        <EarlierItem>
          <button
            type="button"
            onClick={() => {
              setShowAll(true);
              window.requestAnimationFrame(() => firstCard.current?.focus());
            }}
          >
            {t.earlier(hiddenPast)}
          </button>
        </EarlierItem>
      )}
      {entries.map((entry, position) => {
        if (entry.kind === 'today') {
          return (
            <TodayMark key="today">
              <span>{t.todayWord} · <bdi>{`${weekdayOf(today, locale)} ${dayMonthOf(today, locale)}`}</bdi></span>
            </TodayMark>
          );
        }
        if (entry.kind === 'past') {
          return (
            <PastNode
              key={entry.week.id}
              week={entry.week}
              workers={schedule.workers}
              locale={locale}
              t={t}
              disabled={disabled}
              onRetry={onRetry}
              cardRef={position === 0 && showAll ? (node) => { firstCard.current = node; } : undefined}
            />
          );
        }
        const { week } = entry;
        return (
          <UpcomingNode
            key={week.slot}
            week={week}
            first={entry.first}
            next={schedule.next}
            decision={decisions[week.slot]}
            locale={locale}
            t={t}
            disabled={disabled}
            editing={editing === week.slot}
            topics={topics}
            onOpen={() => {
              setTimeEditing(null);
              setEditing(week.slot);
            }}
            onClose={() => close(week.slot)}
            onSave={(topic) => void save(week, topic)}
            onSkip={(skipped) => {
              setEditing(null);
              void onPlan(week.slot, { topic: week.topic, skipped });
            }}
            onOpenFiles={onOpenFiles}
            opener={remember(week.slot)}
            timeEditing={timeEditing === week.slot}
            onTimeOpen={() => {
              setEditing(null);
              setTimeEditing(week.slot);
            }}
            onTimeClose={() => setTimeEditing(null)}
            onRebuild={() => onRebuild(week.slot)}
            onTime={(time) => {
              void onTime(week.slot, time).then((saved) => {
                if (saved) setTimeEditing(null);
              });
            }}
          />
        );
      })}
      {schedule.plan.endsAt ? (
        <TailItem>
          <CompanyIcon name="check" size={16} />
          {t.endTail(dayMonthOf(schedule.plan.endsAt, locale))}
        </TailItem>
      ) : plannedToTheEnd && (
        <TailItem>
          <CompanyIcon name="refresh" size={16} />
          {t.tail}
        </TailItem>
      )}
    </Timeline>
  );
}
