import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { newActivityUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, ErrorBox, Row, SelectInput } from '../AdminAiAgentTab/styled';
import { audienceLabel } from './audiences';
import ReadinessPanel from './ReadinessPanel';
import { texts } from './CompanyKnowledge.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import {
  Avatar,
  Change,
  Chip,
  Chips,
  ClickRow,
  EmptyBox,
  Head,
  HeadTools,
  IndexDot,
  Legend,
  NameButton,
  NoScores,
  Panel,
  PanelHead,
  ProfileLink,
  Root,
  Score,
  SortButton,
  Spread,
  StatStrip,
  Table,
  TableScroll,
  TestHead,
  TestsGrid,
  TopicName,
  Totals,
  WorkerCell,
} from './CompanyKnowledge.styled';
import { downloadKnowledgeExcel, fetchCompanyKnowledge, type CompanyKnowledgeData, type CompanyTestRow, type CompanyWorkerRow, type TopicSnapshot } from './knowledgeApi';
import { dayMonth, initialsOf, percent, scoreTone, shortList, untestedOf } from './knowledgeFormat';
import WorkerKnowledge from './WorkerKnowledge';

type Texts = typeof texts.he;
type SortKey = 'level' | 'name';

const PERIODS = [0, 30, 90, 365];
const NAMES_SHOWN = 3;

function SpreadBar({ topic, workers, t }: { topic: TopicSnapshot; workers: number; t: Texts }) {
  const untested = untestedOf(workers, topic.workers);
  const parts = [
    { key: 'weak', count: topic.weak },
    { key: 'ok', count: topic.ok },
    { key: 'strong', count: topic.strong },
    { key: 'untested', count: untested },
  ].filter((p) => p.count > 0);
  return (
    <Spread role="img" aria-label={t.spreadLabel(topic.strong, topic.ok, topic.weak, untested)}>
      {parts.map((p) => <span key={p.key} className={p.key} style={{ flexGrow: p.count }}>{p.count}</span>)}
    </Spread>
  );
}

function TopicsPanel({ data, t }: { data: CompanyKnowledgeData; t: Texts }) {
  const { totals, topics, workers } = data;
  const tested = workers.filter((w) => w.summary.level !== null);
  const average = tested.length ? tested.reduce((sum, w) => sum + (w.summary.level ?? 0), 0) / tested.length : null;
  return (
    <Panel>
      <PanelHead>
        <div>
          <h4>{t.topicsTitle}</h4>
          <p>{t.topicsSub(totals.workers)}</p>
        </div>
        <Totals>
          <span><b>{totals.workers}</b>{t.totalWorkers}</span>
          <span><b>{totals.tested}</b>{t.totalTested}</span>
          <span><b>{totals.needsAttention}</b>{t.totalAttention}</span>
          {average !== null && <span><b>{percent(average)}</b>{t.totalAverage}</span>}
        </Totals>
      </PanelHead>
      <TableScroll>
        <Table>
          <thead>
            <tr>
              <th className="index" aria-hidden />
              <th>{t.colTopic}</th>
              <th>{t.colSpread}</th>
              <th className="center">{t.colAverage}</th>
              <th className="center">{t.colWeak}</th>
              <th className="center">{t.colForgetting}</th>
              <th className="center tested">{t.colTested}</th>
            </tr>
          </thead>
          <tbody>
            {topics.map((topic, index) => {
              const names = shortList(topic.weakWorkers, NAMES_SHOWN);
              return (
                <tr key={topic.topic}>
                  <td className="index"><IndexDot>{index + 1}</IndexDot></td>
                  <td>
                    <TopicName>
                      <b dir="auto">{topic.topic}</b>
                      <small dir="auto" title={topic.weakWorkers.join(', ')}>
                        {topic.weakWorkers.length ? t.weakIn(`${names.shown.join(', ')}${names.rest ? ` ${t.andMore(names.rest)}` : ''}`) : t.noneWeak}
                      </small>
                    </TopicName>
                  </td>
                  <td style={{ width: '36%' }}><SpreadBar topic={topic} workers={totals.workers} t={t} /></td>
                  <td className="center"><Score $tone={scoreTone(topic.average)}>{percent(topic.average)}</Score></td>
                  <td className="center">{topic.weak ? <Score $tone="weak">{topic.weak}</Score> : <span className="faint">-</span>}</td>
                  <td className="center">{topic.forgetting ? <Chip $tone="amber"><CompanyIcon name="down" size={13} stroke={2.2} />{t.forgotCount(topic.forgetting)}</Chip> : <span className="faint">-</span>}</td>
                  <td className="center num tested"><b><bdi>{`${topic.workers}/${totals.workers}`}</bdi></b></td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
      <Legend>
        <span><i className="weak" />{t.legendWeak}</span>
        <span><i className="ok" />{t.legendOk}</span>
        <span><i className="strong" />{t.legendStrong}</span>
        <span><i className="untested" />{t.legendUntested}</span>
      </Legend>
    </Panel>
  );
}

function TestCard({ test, t }: { test: CompanyTestRow; t: Texts }) {
  const c = test.counters;
  const cell = (value: number, tone: 'green' | 'red' | '', label: string) => (
    <div><b className={value > 0 ? tone : 'faint'}>{value > 0 ? value : '-'}</b><small>{label}</small></div>
  );
  return (
    <Panel>
      <TestHead>
        <span className="icon"><CompanyIcon name="clipboard" size={18} /></span>
        <div>
          <b dir="auto">{test.name}</b>
          <small>{t.testKind} · {t.testedCount(c.tested)}{test.refresh ? ` · ${t.refreshOn}` : ''}</small>
        </div>
      </TestHead>
      <StatStrip $cols={4}>
        {cell(c.failedFirst, '', t.failedFirst)}
        {cell(c.passedAfter, 'green', t.passedAfter)}
        {cell(c.inProgress, '', t.inProgress)}
        {cell(c.needsAttention, 'red', t.needsAttention)}
      </StatStrip>
    </Panel>
  );
}

function WorkersPanel({ workers, locale, t, focusId, onOpen }: { workers: CompanyWorkerRow[]; locale: string; t: Texts; focusId: string | null; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<SortKey>('level');
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const rows = useMemo(() => (sort === 'name' ? [...workers].sort((a, b) => a.name.localeCompare(b.name)) : workers), [workers, sort]);

  useEffect(() => {
    if (focusId) buttons.current.get(focusId)?.focus();
  }, [focusId]);

  return (
    <Panel>
      <PanelHead>
        <div>
          <h4>{t.workersTitle}</h4>
          <p>{t.workersSub}</p>
        </div>
        <SortButton type="button" onClick={() => setSort(sort === 'level' ? 'name' : 'level')}>
          <CompanyIcon name="sort" size={15} />
          {sort === 'level' ? t.sortByLevel : t.sortByName}
        </SortButton>
      </PanelHead>
      <TableScroll>
        <Table>
          <thead>
            <tr>
              <th>{t.colWorker}</th>
              <th className="center">{t.colReadiness}</th>
              <th className="center">{t.colAverage}</th>
              <th>{t.colWeakIn}</th>
              <th>{t.colForgetting}</th>
              <th>{t.colStale}</th>
              <th>{t.colLastSeen}</th>
              <th aria-hidden />
            </tr>
          </thead>
          <tbody>
            {rows.map((worker) => {
              const open = () => onOpen(worker.id);
              const level = worker.summary.level;
              const forgot = worker.forgetting[0];
              const stale = worker.stale[0];
              const closed = worker.attention.find((r) => r === 'failed_again' || r === 'no_response');
              return (
                <ClickRow key={worker.id} onClick={open}>
                  <td>
                    <WorkerCell>
                      <Avatar aria-hidden>{initialsOf(worker.name)}</Avatar>
                      <span>
                        <NameButton
                          type="button"
                          ref={(node) => { if (node) buttons.current.set(worker.id, node); else buttons.current.delete(worker.id); }}
                          aria-label={t.openProfile(worker.name)}
                          onClick={(event) => { event.stopPropagation(); open(); }}
                        >
                          <bdi>{worker.name}</bdi>
                        </NameButton>
                        {closed && <small className="alert">{t[`open_${closed}`]}</small>}
                      </span>
                    </WorkerCell>
                  </td>
                  <td className="center">
                    {worker.readiness.percent === null ? <span className="faint">-</span> : (
                      <span title={t.readinessOf(worker.readiness.done, worker.readiness.assigned)} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.2 }}>
                        <Score $tone={worker.readiness.percent === 100 ? 'strong' : worker.readiness.percent < 50 ? 'weak' : 'plain'}>{percent(worker.readiness.percent)}</Score>
                        <small className="faint num" style={{ fontSize: 11.5 }}>{t.readinessOf(worker.readiness.done, worker.readiness.assigned)}</small>
                      </span>
                    )}
                  </td>
                  <td className="center">{level === null ? <span className="faint">-</span> : <Score $tone={scoreTone(level)}>{percent(level)}</Score>}</td>
                  <td>
                    {level === null ? (
                      <span className="faint">{t.notTested}</span>
                    ) : worker.summary.weak.length ? (
                      <Chips>{worker.summary.weak.map((topic) => <Chip key={topic} $tone="weak"><bdi>{topic}</bdi></Chip>)}</Chips>
                    ) : <span className="faint">-</span>}
                  </td>
                  <td>
                    {forgot ? (
                      <Change>
                        <span className="topic" dir="auto">{forgot.topic}</span>
                        <span className="values"><bdi className="from">{percent(forgot.best)}</bdi><span className="arrow">{t.arrow}</span><bdi className="to">{percent(forgot.latest)}</bdi></span>
                      </Change>
                    ) : <span className="faint">-</span>}
                  </td>
                  <td>
                    {stale ? (
                      <Change>
                        <span className="topic" dir="auto">{stale.topic}</span>
                        <span className="faint num">{t.daysAgo(stale.days)}</span>
                      </Change>
                    ) : <span className="faint">-</span>}
                  </td>
                  <td className="num">{worker.summary.lastSeen ? dayMonth(worker.summary.lastSeen, locale) : <span className="faint">-</span>}</td>
                  <td className="end"><ProfileLink aria-hidden><span className="label">{t.toProfile}</span><CompanyIcon name="chevron" size={15} /></ProfileLink></td>
                </ClickRow>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
    </Panel>
  );
}

export default function CompanyKnowledge({ company, audience }: { company: Organization; audience: string }) {
  const companyId = company._id;
  const navigate = useNavigate();
  const weekly = audience.startsWith('dept:');
  const t = useTranslations(texts);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [params, setParams] = useSearchParams();
  const workerId = params.get('worker');
  const [days, setDays] = useState(0);
  const [data, setData] = useState<CompanyKnowledgeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const exportExcel = async () => {
    setExporting(true);
    setExportFailed(false);
    try {
      await downloadKnowledgeExcel(companyId, days, audience);
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (workerId) return;
    fetchCompanyKnowledge(companyId, days, audience).then(setData).catch(() => setFailed(true));
  }, [companyId, workerId, days, audience]);

  const openWorker = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('worker', id);
    setReturnTo(id);
    setParams(next);
    top.current?.scrollIntoView({ block: 'start' });
  };

  const closeWorker = () => {
    const next = new URLSearchParams(params);
    next.delete('worker');
    setParams(next);
  };

  return (
    <div ref={top} style={{ scrollMarginTop: 16 }}>
      {workerId ? (
        <WorkerKnowledge companyId={companyId} workerId={workerId} onBack={closeWorker} />
      ) : failed && !data ? (
        <ErrorBox>{t.loadFailed}</ErrorBox>
      ) : data && data.totals.results === 0 && days === 0 ? (
        <Root>
          <Head><h3>{t.title}</h3></Head>
          <Panel>
            <NoScores>
              <span className="icon"><CompanyIcon name="bulb" size={24} /></span>
              <div>
                <h4>{t.noScoresTitle}</h4>
                <p>{weekly ? t.noScoresDepartment : t.noScoresGeneral}</p>
                <Button type="button" onClick={() => navigate(newActivityUrl(companyId, audience))}>
                  <CompanyIcon name="plus" size={16} stroke={2.2} />
                  {t.createActivity}
                </Button>
              </div>
            </NoScores>
          </Panel>
          {data.workers.length > 0 && <WorkersPanel workers={data.workers} locale={locale} t={t} focusId={returnTo} onOpen={openWorker} />}
        </Root>
      ) : data ? (
        <Root>
          <HeadTools>
            <Head>
              <h3>{t.title}</h3>
              <p>{t.basedOn(data.totals.results)}</p>
            </Head>
            <Row>
              <Button type="button" disabled={exporting || data.workers.length === 0} onClick={() => void exportExcel()}>{exporting ? t.exporting : t.exportExcel}</Button>
              <SelectInput aria-label={t.periodLabel} value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {PERIODS.map((period) => <option key={period} value={period}>{t.period(period)}</option>)}
              </SelectInput>
            </Row>
          </HeadTools>
          {exportFailed && <ErrorBox role="alert">{t.exportFailed}</ErrorBox>}
          <ReadinessPanel data={data} audienceName={audienceLabel(company, audience, { whole: t.wholeCompany })} weekly={weekly} />
          {data.topics.length === 0 ? (
            <Panel><EmptyBox>{days ? t.emptyPeriod : t.empty}</EmptyBox></Panel>
          ) : (
            <TopicsPanel data={data} t={t} />
          )}
          {data.tests.length > 0 && (
            <TestsGrid>
              {data.tests.map((test) => <TestCard key={test.id} test={test} t={t} />)}
            </TestsGrid>
          )}
          {data.workers.length > 0 && <WorkersPanel workers={data.workers} locale={locale} t={t} focusId={returnTo} onOpen={openWorker} />}
        </Root>
      ) : null}
    </div>
  );
}

