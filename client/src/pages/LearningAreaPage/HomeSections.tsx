import type { WorkerHistoryItem, WorkerProcess, WorkerWeekly } from './learningAreaApi';
import type { texts } from './WorkerHome.i18n';
import { CheckIcon, ChevronIcon, PlayIcon } from './WorkerHome.icons';
import { dayMonth } from './workerFormat';
import { ActivityRow, Chip, DoneRow, ErrorLine, HowRow, List, NewChip, Section, TopicRow } from './WorkerHome.styled';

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
        {items.map((item, index) => (
          <ActivityRow key={item.id} type="button" done={item.done} disabled={starting !== null} onClick={() => onStart(item.id)}>
            <span className="badge">{item.done ? <CheckIcon size={20} weight={2.5} /> : <PlayIcon size={18} />}</span>
            <span className="t">
              <b><span dir="auto">{item.name}</span>{index === 0 && !item.done && <NewChip>{t.weeklyNew}</NewChip>}</b>
              <small className="num">{starting === item.id ? t.starting : item.done ? t.weeklyDone(dayMonth(item.publishedAt, locale)) : t.weeklyWaiting(dayMonth(item.publishedAt, locale))}</small>
            </span>
            <span className="chev"><ChevronIcon flip={!rtl} /></span>
          </ActivityRow>
        ))}
      </List>
      {error && <ErrorLine role="alert">{error}</ErrorLine>}
    </Section>
  );
}

export function HowSection({ t }: { t: Texts }) {
  return (
    <Section>
      <h2>{t.howTitle}</h2>
      <List>
        {t.howSteps.map((step, index) => (
          <HowRow key={step.title}>
            <span className="n num">{index + 1}</span>
            <span className="t">
              <b>{step.title}</b>
              <small>{step.body}</small>
            </span>
          </HowRow>
        ))}
      </List>
    </Section>
  );
}

export function HistorySection({ items, basePath, locale, rtl, t }: { items: WorkerHistoryItem[]; basePath: string; locale: string; rtl: boolean; t: Texts }) {
  return (
    <Section>
      <h2>{t.historyTitle}</h2>
      <List>
        {items.map((item) => (
          <DoneRow key={item.id} to={`${basePath}/result/${item.id}`}>
            <span className="badge"><CheckIcon size={20} weight={2.5} /></span>
            <span className="t">
              <b dir="auto">{item.testName}</b>
              <small className="num">{`${item.score}% · ${dayMonth(item.date, locale)}`}</small>
            </span>
            <span className="chev"><ChevronIcon flip={!rtl} /></span>
          </DoneRow>
        ))}
      </List>
    </Section>
  );
}
