import type { WorkerHistoryItem, WorkerProcess, WorkerWeekly } from './learningAreaApi';
import type { texts } from './WorkerHome.i18n';
import { AwardIcon, CheckIcon, ChevronIcon, ClockIcon, PlayIcon } from './WorkerHome.icons';
import { dayLabel, dayMonth, timeLabel } from './workerFormat';
import { ActivityRow, Chip, DoneCard, DoneGrid, DoneLink, ErrorLine, List, NewChip, Section, TopicRow } from './WorkerHome.styled';

type Texts = typeof texts.he;

export function TopicsSection({ current, t }: { current: WorkerProcess; t: Texts }) {
  return (
    <Section>
      <h2>{t.topicsTitle}</h2>
      <p className="sub">{current.stage === 'not_passed' ? t.topicsStillWeak : t.topicsBeforeRetest}</p>
      <List>
        {current.topics.map((topic) => (
          <TopicRow key={topic.topic} weak={topic.weak} zero={topic.correct === 0}>
            <span className="name"><span dir="auto">{topic.topic}</span>{topic.weak && <Chip>{t.strengthen}</Chip>}</span>
            <span className="score num">{t.topicScore(topic.correct, topic.total)}</span>
            <span className="bar"><i style={{ width: `${topic.total ? (topic.correct / topic.total) * 100 : 0}%` }} /></span>
          </TopicRow>
        ))}
      </List>
    </Section>
  );
}

interface WeeklyProps {
  items: WorkerWeekly[];
  title: string;
  locale: string;
  rtl: boolean;
  t: Texts;
  starting: string | null;
  error: string | null;
  onStart: (id: string) => void;
}

export function WeeklySection({ items, title, locale, rtl, t, starting, error, onStart }: WeeklyProps) {
  return (
    <Section>
      <h2>{title}</h2>
      <List>
        {items.map((item) => {
          const until = item.dueAt ? { day: dayLabel(item.dueAt, locale, 'short'), time: timeLabel(item.dueAt, locale) } : null;
          const waiting = until ? t.weeklyOpenUntil(until.day, until.time) : t.weeklyWaiting(dayMonth(item.publishedAt, locale));
          const stopped = item.progress ? [t.weeklyStopped(item.progress.done, item.progress.total), until ? t.until(until.day, until.time) : ''].filter(Boolean).join(' · ') : '';
          const state = starting === item.id ? t.starting : stopped || waiting;
          return (
            <ActivityRow key={item.id} type="button" done={false} disabled={starting !== null} onClick={() => onStart(item.id)}>
              <span className="badge"><PlayIcon size={18} /></span>
              <span className="t">
                <b><span dir="auto">{item.name}</span>{!item.progress && <NewChip>{t.weeklyNew}</NewChip>}</b>
                <small className="num">{state}</small>
              </span>
              <span className="chev"><ChevronIcon flip={!rtl} /></span>
            </ActivityRow>
          );
        })}
      </List>
      {error && <ErrorLine role="alert">{error}</ErrorLine>}
    </Section>
  );
}

export interface PassedTest {
  id: string;
  testName: string;
  score: number;
}

export function DoneSection({ tests, weekly, basePath, locale, t }: { tests: (PassedTest | WorkerHistoryItem)[]; weekly: WorkerWeekly[]; basePath: string; locale: string; t: Texts }) {
  return (
    <Section>
      <h2>{weekly.some((item) => item.missed) ? t.pastTitle : t.doneTitle}</h2>
      <DoneGrid>
        {tests.map((test) => (
          <DoneLink key={test.id} to={`${basePath}/result/${test.id}`}>
            <span className="badge"><AwardIcon /></span>
            <b dir="auto">{test.testName}</b>
            <small className="pass num">{t.donePassed(test.score)}</small>
          </DoneLink>
        ))}
        {weekly.map((item) => (
          <DoneCard key={item.id} className={item.missed ? 'missed' : undefined}>
            <span className="badge">{item.missed ? <ClockIcon size={22} /> : <CheckIcon size={22} weight={2.5} />}</span>
            <b dir="auto">{item.name}</b>
            <small className="num">{item.missed ? t.weeklyMissed(dayMonth(item.dueAt ?? item.publishedAt, locale)) : dayMonth(item.publishedAt, locale)}</small>
          </DoneCard>
        ))}
      </DoneGrid>
    </Section>
  );
}
