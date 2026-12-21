import { useMemo, useState } from 'react';
import ScoreHistogram from '../../../components/ScoreHistogram';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { Segment, Segments } from '../AdminAiAgentTab/styled';
import { texts } from './CompanyKnowledge.i18n';
import { EmptyBox, Panel } from './CompanyKnowledge.styled';
import type { CompanyKnowledgeData, QuestionStat, TopicSnapshot } from './knowledgeApi';
import { hardAndEasy, percent, shortList, toneOf, weakestTopics, type LevelTone } from './knowledgeFormat';
import { ScoreGauge } from './KnowledgeSummary.icons';
import { DOTS, GaugeBox, Headline, Hero, HistogramStrip, Kicker, ListsHead, Measure, Note, Row, RowText, Stats, TONE_FILL, TONE_INK } from './KnowledgeSummary.styled';

type Texts = typeof texts.he;
type Tab = 'hard' | 'easy' | 'topics';

const DEFAULT_PASS_MARK = 60;
const SHOWN = 5;
const MIN_ANSWERS = 5;
const NAMES_SHOWN = 3;

function Overview({ data, scopeName, passMark, weekly, t }: { data: CompanyKnowledgeData; scopeName: string; passMark: number; weekly: boolean; t: Texts }) {
  const { lang } = useLang();
  const levels = data.workers.flatMap((w) => (w.summary.level === null ? [] : [w.summary.level]));
  const average = levels.length ? levels.reduce((sum, level) => sum + level, 0) / levels.length : null;
  const passed = levels.filter((level) => level >= passMark).length;
  const tone: LevelTone = average === null ? 'ok' : average < passMark ? 'weak' : toneOf(average);
  return (
    <Hero>
      <div>
        <Kicker>{scopeName}</Kicker>
        <Headline>
          {average === null ? t.averageNone : <>{t.averageIs} <span className="value" style={{ color: TONE_INK[tone] }}>{percent(average)}</span></>}
        </Headline>
        <Stats>
          <li><i style={{ background: DOTS.tested }} /><span><b>{levels.length}</b> {t.statTested(data.workers.length)}</span></li>
          {levels.length > 0 && <li><i style={{ background: DOTS.passed }} /><span><b>{passed}</b> {t.statPassed(passMark)}</span></li>}
          {levels.length > 0 && <li><i style={{ background: DOTS.below }} /><span><b>{levels.length - passed}</b> {t.statBelow}</span></li>}
          {weekly && data.totals.readiness !== null && <li><i style={{ background: DOTS.readiness }} /><span><b>{percent(data.totals.readiness)}</b> {t.statReadiness}</span></li>}
        </Stats>
        <Note>{t.latestCounts}</Note>
      </div>
      {average !== null && (
        <GaugeBox>
          <ScoreGauge value={average} passMark={passMark} color={TONE_FILL[tone]} rtl={languageOf(lang).dir === 'rtl'} />
          <div className="center"><strong>{percent(average)}</strong><small>{t.averageTitle}</small></div>
        </GaugeBox>
      )}
      <HistogramStrip>
        <ScoreHistogram bands={data.histogram.buckets} untested={data.histogram.untested} passMark={passMark} title={t.histogramTitle} caption={t.histogramSub} />
      </HistogramStrip>
    </Hero>
  );
}

function QuestionRow({ question, t }: { question: QuestionStat; t: Texts }) {
  return (
    <Row>
      <RowText>
        <b dir="auto">{question.text}</b>
        <small>{t.answeredRight(question.correct, question.answered)}</small>
      </RowText>
      <Measure $tone={toneOf(question.percent)}>
        <span className="value">{percent(question.percent)}</span>
        <span className="track" aria-hidden><span style={{ width: `${question.percent}%` }} /></span>
      </Measure>
    </Row>
  );
}

function TopicRow({ topic, t }: { topic: TopicSnapshot; t: Texts }) {
  const names = shortList(topic.weakWorkers, NAMES_SHOWN);
  return (
    <Row>
      <RowText>
        <b className="topic" dir="auto">{topic.topic}</b>
        <small title={topic.weakWorkers.join(', ')}>{t.weakIn(`${names.shown.join(', ')}${names.rest ? ` ${t.andMore(names.rest)}` : ''}`)}</small>
      </RowText>
      <Measure $tone="weak">
        <span className="value">{topic.weak} <small>{t.ofWorkers(topic.workers)}</small></span>
        <span className="track" aria-hidden><span style={{ width: `${(topic.weak / topic.workers) * 100}%` }} /></span>
      </Measure>
    </Row>
  );
}

function Lists({ data, t }: { data: CompanyKnowledgeData; t: Texts }) {
  const [tab, setTab] = useState<Tab>('hard');
  const { hardest, easiest } = useMemo(() => hardAndEasy(data.questions, SHOWN, MIN_ANSWERS), [data.questions]);
  const topics = useMemo(() => weakestTopics(data.topics, SHOWN), [data.topics]);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'hard', label: t.tabHard },
    { key: 'easy', label: t.tabEasy },
    { key: 'topics', label: t.tabTopics },
  ];
  const questions = tab === 'hard' ? hardest : easiest;
  return (
    <Panel>
      <ListsHead>
        <Segments role="tablist" aria-label={t.listsLabel}>
          {tabs.map(({ key, label }) => (
            <Segment key={key} type="button" role="tab" aria-selected={tab === key} $active={tab === key} onClick={() => setTab(key)}>{label}</Segment>
          ))}
        </Segments>
        <p>{tab === 'topics' ? t.topicsHint : t.questionsHint}</p>
      </ListsHead>
      <div role="tabpanel">
        {tab === 'topics'
          ? topics.length ? topics.map((topic) => <TopicRow key={topic.topic} topic={topic} t={t} />) : <EmptyBox>{t.noWeakTopics}</EmptyBox>
          : questions.length ? questions.map((question, index) => <QuestionRow key={`${index}:${question.text}`} question={question} t={t} />) : <EmptyBox>{t.noQuestions}</EmptyBox>}
      </div>
    </Panel>
  );
}

export default function KnowledgeSummary({ data, scopeName, passMark = DEFAULT_PASS_MARK, weekly }: { data: CompanyKnowledgeData; scopeName: string; passMark?: number; weekly: boolean }) {
  const t = useTranslations(texts);
  return (
    <>
      <Overview data={data} scopeName={scopeName} passMark={passMark} weekly={weekly} t={t} />
      <Lists data={data} t={t} />
    </>
  );
}
