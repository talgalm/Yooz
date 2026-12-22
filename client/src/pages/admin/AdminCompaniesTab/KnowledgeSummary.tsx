import { useMemo, useState, type ReactNode } from 'react';
import ScoreHistogram from '../../../components/ScoreHistogram';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { Segment, Segments } from '../AdminAiAgentTab/styled';
import { texts } from './CompanyKnowledge.i18n';
import { EmptyBox, Panel } from './CompanyKnowledge.styled';
import type { CompanyKnowledgeData, QuestionStat, TopicSnapshot } from './knowledgeApi';
import { hardAndEasy, percent, shortList, toneOf, weakestTopics, type LevelTone } from './knowledgeFormat';
import { ScoreGauge, type GaugeMarker } from './KnowledgeSummary.icons';
import { DOTS, GaugeBox, GaugeCell, GaugeNote, Gauges, Hero, HistogramStrip, ListsHead, Measure, Note, Row, RowText, Scope, StatsRow, TONE_FILL, TONE_INK } from './KnowledgeSummary.styled';

type Texts = typeof texts.he;
type Tab = 'hard' | 'easy' | 'topics';

const DEFAULT_PASS_MARK = 60;
const SHOWN = 5;
const MIN_ANSWERS = 5;
const NAMES_SHOWN = 3;

function Gauge({ value, center, caption, note, color, zonesFrom, marker, centerColor }: { value: number | null; center: ReactNode; caption: string; note: string; color: string; zonesFrom?: number; marker?: GaugeMarker; centerColor?: string }) {
  const { lang } = useLang();
  return (
    <GaugeCell>
      <GaugeBox>
        <ScoreGauge value={value} color={color} rtl={languageOf(lang).dir === 'rtl'} zonesFrom={zonesFrom} marker={marker} />
        <div className="center">{center !== null && <strong style={centerColor ? { color: centerColor } : undefined}>{center}</strong>}<small>{caption}</small></div>
      </GaugeBox>
      <GaugeNote>{note}</GaugeNote>
    </GaugeCell>
  );
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function Overview({ data, scopeName, passMark, weekly, t }: { data: CompanyKnowledgeData; scopeName: string; passMark: number; weekly: boolean; t: Texts }) {
  const levels = data.workers.flatMap((w) => (w.summary.level === null ? [] : [w.summary.level]));
  const average = levels.length ? levels.reduce((sum, level) => sum + level, 0) / levels.length : null;
  const passed = levels.filter((level) => level >= passMark).length;
  const tone: LevelTone = average === null ? 'ok' : average < passMark ? 'weak' : toneOf(average);
  const workers = data.workers.length;
  const weeklyShare = weekly ? data.totals.readiness : null;
  const participation = weeklyShare ?? (workers > 0 ? Math.round((levels.length / workers) * 100) : null);
  const scoped = data.histogram.scope !== '';
  const company = data.totals.companyAverage ?? null;
  const difference = company !== null && average !== null ? Math.round(average) - company : null;
  const retests = data.totals.retests ?? { taken: 0, passed: 0 };
  const retestRate = retests.taken > 0 ? Math.round((retests.passed / retests.taken) * 100) : null;
  return (
    <Hero>
      <Scope>{scopeName}</Scope>
      <Gauges aria-label={t.gaugesLabel}>
        <Gauge
          value={average}
          center={average === null ? null : percent(average)}
          caption={t.averageTitle}
          note={average === null ? t.averageNone : `${levels.length} ${t.statTested(workers)}`}
          color={TONE_FILL[tone]}
          zonesFrom={passMark}
          marker={{ value: passMark, label: String(passMark) }}
        />
        <Gauge
          value={participation}
          center={participation === null ? null : percent(participation)}
          caption={t.participationTitle}
          note={participation === null ? t.gaugeEmpty : weeklyShare !== null ? t.participationWeekly : t.participationTested(levels.length, workers)}
          color={DOTS.readiness}
        />
        {scoped ? (
          <Gauge
            value={difference === null ? null : average}
            center={difference === null ? null : <bdi dir="ltr">{signed(difference)}</bdi>}
            caption={t.vsCompanyTitle}
            note={difference === null || company === null || average === null ? t.gaugeEmpty : t.vsCompanyNote(percent(company), percent(average))}
            color={TONE_FILL[tone]}
            centerColor={difference === null ? undefined : difference >= 0 ? TONE_INK.strong : TONE_INK.weak}
            zonesFrom={passMark}
            marker={company === null ? undefined : { value: company, label: String(company) }}
          />
        ) : (
          <Gauge
            value={retestRate}
            center={retestRate === null ? null : percent(retestRate)}
            caption={t.retestTitle}
            note={retestRate === null ? t.retestNone : t.retestNote(retests.passed, retests.taken)}
            color={TONE_FILL[retestRate === null ? 'ok' : toneOf(retestRate)]}
          />
        )}
      </Gauges>
      {levels.length > 0 && (
        <div style={{ flexBasis: '100%' }}>
          <StatsRow>
            <li><i style={{ background: DOTS.passed }} /><span><b>{passed}</b> {t.statPassed(passMark)}</span></li>
            <li><i style={{ background: DOTS.below }} /><span><b>{levels.length - passed}</b> {t.statBelow}</span></li>
          </StatsRow>
          <Note>{t.latestCounts}</Note>
        </div>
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
