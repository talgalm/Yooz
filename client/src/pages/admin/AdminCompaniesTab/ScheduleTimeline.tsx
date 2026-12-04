import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { agentRequestUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, SelectInput, TextInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import type { texts } from './CompanySchedule.i18n';
import { Dot, EarlierItem, LinkButton, NodeCard, TimeEditor, Timeline, TimelineNode, TodayMark, TopicEditor, VisuallyHidden } from './CompanySchedule.styled';
import { dayMonthOf, daysUntil, hourLabel, israelDayOf, israelHourOf, timeOf, weekdayOf } from './scheduleFormat';
import { PAST_SHOWN, timelineEntries, type TimelineSide } from './timelineEntries';
import type { NextMaterial, PastWeek, UpcomingWeek, WeeklySchedule, WeeklySource } from './weeklyApi';

type Texts = typeof texts.he;
type WeekChange = { topic: string; skipped: boolean };
type WeekTime = { day: string; hour: number } | null;
type DotKind = 'done' | 'next' | 'plan' | 'skip' | 'live' | 'failed' | 'alert';

const TOPIC_MAX = 200;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

interface WeekTimeEditorProps {
  iso: string;
  t: Texts;
  disabled: boolean;
  canReset: boolean;
  onSave: (time: WeekTime) => void;
  onCancel: () => void;
}

function WeekTimeEditor({ iso, t, disabled, canReset, onSave, onCancel }: WeekTimeEditorProps) {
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
      <TextInput type="date" value={day} min={israelDayOf(new Date().toISOString())} autoFocus aria-label={t.publishDay} onChange={(event) => setDay(event.target.value)} />
      <SelectInput value={hour} aria-label={t.publishHour} onChange={(event) => setHour(Number(event.target.value))}>
        {HOURS.map((value) => <option key={value} value={value}>{hourLabel(value)}</option>)}
      </SelectInput>
      <Button type="submit" $small $variant="primary" disabled={disabled || !day}>{t.save}</Button>
      {canReset && <Button type="button" $small disabled={disabled} onClick={() => onSave(null)}>{t.publishReset}</Button>}
      <Button type="button" $small onClick={onCancel}>{t.cancel}</Button>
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

interface NodeProps {
  side: TimelineSide;
  dot: DotKind;
  status: string;
  tone?: 'next' | 'dim' | 'alert';
  cardRef?: (node: HTMLDivElement | null) => void;
  children: ReactNode;
}

function Node({ side, dot, status, tone, cardRef, children }: NodeProps) {
  return (
    <TimelineNode $side={side}>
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

function pastTitle(week: PastWeek, t: Texts): string {
  if (week.status === 'published') return week.activity?.name ?? t.notBuilt;
  if (week.status === 'failed') return t.notBuilt;
  if (week.status === 'skipped') return t.skippedTitle;
  return week.status === 'building' ? t.buildingTitle : t.queuedTitle;
}

function pastSub(week: PastWeek, t: Texts): string {
  if (week.status === 'failed') return errorText(week.error, t);
  const material = week.source ? describeMaterial(week.source, week.topics, week.documents, week.topic, t) : week.status === 'building' || week.status === 'planned' ? t.choosing : '';
  return [material, week.extra ? t.outOfPlan : ''].filter(Boolean).join(' · ');
}

interface PastProps {
  week: PastWeek;
  side: TimelineSide;
  workers: number;
  locale: string;
  t: Texts;
  disabled: boolean;
  onRetry: (weeklyId: string) => void;
  cardRef?: (node: HTMLDivElement | null) => void;
}

function PastNode({ week, side, workers, locale, t, disabled, onRetry, cardRef }: PastProps) {
  const navigate = useNavigate();
  const sub = pastSub(week, t);
  const { activity, requestId } = week;
  const foot = week.status === 'published' || (week.status === 'building' && requestId) || week.status === 'failed';
  return (
    <Node side={side} dot={PAST_DOT[week.status]} status={t.status[week.status === 'planned' ? 'queued' : week.status]} tone={week.status === 'skipped' ? 'dim' : week.status === 'failed' ? 'alert' : undefined} cardRef={cardRef}>
      <When iso={week.publishedAt ?? week.slot} locale={locale} t={t} />
      <p className="title"><bdi>{pastTitle(week, t)}</bdi></p>
      {sub && <span className="sub"><bdi>{sub}</bdi></span>}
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
  side: TimelineSide;
  first: boolean;
  next: NextMaterial | null;
  locale: string;
  t: Texts;
  disabled: boolean;
  editing: boolean;
  topic: string;
  onTopic: (value: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onSave: (event: FormEvent) => void;
  onSkip: (skipped: boolean) => void;
  onOpenFiles: () => void;
  opener: (node: HTMLButtonElement | null) => void;
  timeEditing: boolean;
  onTimeOpen: () => void;
  onTimeClose: () => void;
  onTime: (time: WeekTime) => void;
}

function UpcomingNode({ week, side, first, next, locale, t, disabled, editing, topic, onTopic, onOpen, onClose, onSave, onSkip, onOpenFiles, opener, timeEditing, onTimeOpen, onTimeClose, onTime }: UpcomingProps) {
  const date = dayMonthOf(week.slot, locale);
  const when = week.publishAt ?? week.slot;
  const automatic = !week.skipped && !week.topic && !week.activity;
  const empty = first && automatic && !next;
  const highlighted = first && !week.skipped && !empty;
  const after = first && !week.skipped ? t.inDays(daysUntil(when, new Date())) : undefined;
  const usual = `${weekdayOf(week.slot, locale)} ${dayMonthOf(week.slot, locale)} ${t.atHour} ${timeOf(week.slot, locale)}`;

  let title: string = t.auto;
  let sub: string = t.autoLater;
  if (week.skipped) {
    title = t.skippedPill;
    sub = t.skippedNote;
  } else if (week.activity) {
    title = week.activity.name;
    sub = t.seriesReady;
  } else if (week.topic) {
    title = week.topic;
    sub = t.setTopicPill;
  } else if (empty) {
    title = t.nothingPill;
    sub = t.nothingToBuild;
  } else if (first && next && next.source !== 'topic' && next.source !== 'series') {
    title = t.autoTitle(t.sourceTitle[next.source]);
    sub = materialList(next);
  }

  const escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
  };

  return (
    <Node
      side={side}
      dot={week.skipped ? 'skip' : empty ? 'alert' : highlighted ? 'next' : 'plan'}
      status={week.skipped ? t.status.skipped : first ? t.status.next : t.status.planned}
      tone={week.skipped ? 'dim' : empty ? 'alert' : highlighted ? 'next' : undefined}
    >
      <When iso={when} locale={locale} t={t} after={after} />
      <p className="title"><bdi>{title}</bdi></p>
      <span className="sub"><bdi>{sub}</bdi></span>
      {highlighted && automatic && <span className="note">{t.autoNote}</span>}
      {week.publishAt && <span className="note"><bdi>{t.movedFrom(usual)}</bdi></span>}
      {timeEditing && !week.skipped && (
        <WeekTimeEditor iso={when} t={t} disabled={disabled} canReset={Boolean(week.publishAt)} onSave={onTime} onCancel={onTimeClose} />
      )}
      {editing && !week.skipped && (
        <TopicEditor onSubmit={onSave} onKeyDown={escape}>
          <TextInput value={topic} maxLength={TOPIC_MAX} autoFocus aria-label={t.topicLabel(date)} onChange={(event) => onTopic(event.target.value)} />
          <Button type="submit" $small $variant="primary" disabled={disabled}>{t.save}</Button>
          <Button type="button" $small onClick={onClose}>{t.cancel}</Button>
        </TopicEditor>
      )}
      <span className="foot">
        {week.skipped ? (
          <LinkButton type="button" disabled={disabled} aria-label={t.unskipLabel(date)} onClick={() => onSkip(false)}>{t.unskip}</LinkButton>
        ) : (
          <>
            {empty && <LinkButton type="button" onClick={onOpenFiles}>{t.openFiles}</LinkButton>}
            {!editing && (
              <LinkButton type="button" ref={opener} aria-label={week.topic ? t.changeTopicLabel(date) : t.topicForWeekLabel(date)} onClick={onOpen}>
                {week.topic ? t.changeTopic : t.topicForWeek}
              </LinkButton>
            )}
            {!timeEditing && (
              <LinkButton type="button" aria-label={t.publishTimeLabel(date)} onClick={onTimeOpen}>{t.publishTime}</LinkButton>
            )}
            <LinkButton type="button" disabled={disabled} aria-label={t.skipLabel(date)} onClick={() => onSkip(true)}>{t.skip}</LinkButton>
          </>
        )}
      </span>
    </Node>
  );
}

interface TimelineProps {
  schedule: WeeklySchedule;
  locale: string;
  t: Texts;
  disabled: boolean;
  onPlan: (slot: string, change: WeekChange) => Promise<boolean>;
  onTime: (slot: string, time: WeekTime) => Promise<boolean>;
  onRetry: (weeklyId: string) => void;
  onOpenFiles: () => void;
}

export default function ScheduleTimeline({ schedule, locale, t, disabled, onPlan, onTime, onRetry, onOpenFiles }: TimelineProps) {
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [timeEditing, setTimeEditing] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const openers = useRef(new Map<string, HTMLButtonElement>());
  const firstCard = useRef<HTMLDivElement | null>(null);

  const { entries, hiddenPast } = timelineEntries(schedule, showAll ? schedule.past.length : PAST_SHOWN);
  if (entries.length === 0) return null;

  const close = (slot: string) => {
    setEditing(null);
    window.requestAnimationFrame(() => openers.current.get(slot)?.focus());
  };

  const save = async (event: FormEvent, week: UpcomingWeek) => {
    event.preventDefault();
    if (await onPlan(week.slot, { topic: topic.trim(), skipped: week.skipped })) close(week.slot);
  };

  const remember = (slot: string) => (node: HTMLButtonElement | null) => {
    if (node) openers.current.set(slot, node);
    else openers.current.delete(slot);
  };

  const today = new Date().toISOString();

  return (
    <Timeline aria-label={t.timelineLabel}>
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
              side={entry.side}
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
            side={entry.side}
            first={entry.first}
            next={schedule.next}
            locale={locale}
            t={t}
            disabled={disabled}
            editing={editing === week.slot}
            topic={topic}
            onTopic={setTopic}
            onOpen={() => {
              setTimeEditing(null);
              setEditing(week.slot);
              setTopic(week.topic);
            }}
            onClose={() => close(week.slot)}
            onSave={(event) => void save(event, week)}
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
            onTime={(time) => {
              void onTime(week.slot, time).then((saved) => {
                if (saved) setTimeEditing(null);
              });
            }}
          />
        );
      })}
    </Timeline>
  );
}
