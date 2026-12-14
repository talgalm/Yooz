import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { newActivityUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, ErrorBox, Row, SelectInput } from '../AdminAiAgentTab/styled';
import { audienceLabel, placeOf } from './audiences';
import { texts } from './CompanyKnowledge.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import {
  Avatar,
  Chips,
  ClickRow,
  EmptyBox,
  Head,
  HeadTools,
  LevelBar,
  LoadMore,
  NameButton,
  NoScores,
  Panel,
  PanelHead,
  ProfileLink,
  Root,
  ShowAll,
  SortButton,
  StatusPill,
  Table,
  TableScroll,
  TopicName,
  WeakLine,
  WorkerCell,
  type Tone,
} from './CompanyKnowledge.styled';
import { downloadKnowledgeExcel, fetchCompanyKnowledge, type CompanyKnowledgeData, type CompanyTestRow, type CompanyWorkerRow } from './knowledgeApi';
import { dayMonth, initialsOf, percent, toneOf, workerStatus, type WorkerStatus } from './knowledgeFormat';
import KnowledgeSummary from './KnowledgeSummary';
import WorkerKnowledge from './WorkerKnowledge';

type Texts = typeof texts.he;
type SortKey = 'level' | 'name';

const PERIODS = [0, 30, 90, 365];
const TESTS_SHOWN = 6;
const WORKERS_BATCH = 20;

const STATUS_TONE: Record<WorkerStatus, Tone> = {
  awaiting_approval: 'amber',
  failed_again: 'weak',
  no_response: 'weak',
  error: 'weak',
  retest_sent: 'violet',
  learning: 'violet',
  untested: 'neutral',
};

function Level({ value }: { value: number }) {
  return (
    <LevelBar $tone={toneOf(Math.round(value))} $width={70}>
      <b>{percent(value)}</b>
      <span className="track"><span className="fill" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} /></span>
    </LevelBar>
  );
}

function LearningCell({ test, t }: { test: CompanyTestRow; t: Texts }) {
  const c = test.counters;
  const pills = [
    c.needsAttention > 0 && <StatusPill key="needs" $tone="weak">{t.learnNeeds(c.needsAttention)}</StatusPill>,
    c.inProgress > 0 && <StatusPill key="now" $tone="violet">{t.learnNow(c.inProgress)}</StatusPill>,
    c.passedAfter > 0 && <StatusPill key="after" $tone="strong">{t.learnPassedAfter(c.passedAfter)}</StatusPill>,
  ].filter(Boolean);
  if (pills.length > 0) return <Chips>{pills}</Chips>;
  if (c.failedFirst > 0) return <span className="faint">{t.learnFailedFirst(c.failedFirst)}</span>;
  return test.scored > 0 && test.passed === test.scored ? <span className="faint">{t.learnAllPassed}</span> : null;
}

function TestsPanel({ tests, places, locale, t }: { tests: CompanyTestRow[]; places: (audience: string) => string | null; locale: string; t: Texts }) {
  const [all, setAll] = useState(false);
  return (
    <Panel>
      <PanelHead>
        <div>
          <h4>{t.testsTitle}</h4>
          <p>{t.testsSub}</p>
        </div>
      </PanelHead>
      <TableScroll>
        <Table>
          <thead>
            <tr>
              <th>{t.colTest}</th>
              <th>{t.colDate}</th>
              <th>{t.colPassed}</th>
              <th>{t.colAverage}</th>
              <th>{t.colLearning}</th>
            </tr>
          </thead>
          <tbody>
            {(all ? tests : tests.slice(0, TESTS_SHOWN)).map((test) => {
              const sub = [places(test.audience), test.refresh ? t.refreshOn : null].filter(Boolean).join(' · ');
              return (
                <tr key={test.id}>
                  <td>
                    <TopicName>
                      <b dir="auto">{test.name}</b>
                      {sub && <small>{sub}</small>}
                    </TopicName>
                  </td>
                  <td className="num nowrap">{test.date ? dayMonth(test.date, locale) : null}</td>
                  <td className="num nowrap">{test.scored > 0 ? t.passedOf(test.passed, test.scored) : null}</td>
                  <td>{test.average === null ? null : <Level value={test.average} />}</td>
                  <td><LearningCell test={test} t={t} /></td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
      {tests.length > TESTS_SHOWN && (
        <ShowAll style={{ marginTop: 14 }}>
          <Button type="button" onClick={() => setAll(!all)}>{all ? t.showFewerTests : t.showMoreTests(tests.length - TESTS_SHOWN)}</Button>
        </ShowAll>
      )}
    </Panel>
  );
}

function WorkersPanel({ workers, places, locale, t, focusId, onOpen }: { workers: CompanyWorkerRow[]; places: (audience: string) => string | null; locale: string; t: Texts; focusId: string | null; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<SortKey>('level');
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const rows = useMemo(() => (sort === 'name' ? [...workers].sort((a, b) => a.name.localeCompare(b.name)) : workers), [workers, sort]);
  const [shown, setShown] = useState(() => (Math.floor(Math.max(0, workers.findIndex((w) => w.id === focusId)) / WORKERS_BATCH) + 1) * WORKERS_BATCH);
  const more = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusId) buttons.current.get(focusId)?.focus();
  }, [focusId]);

  useEffect(() => {
    const node = more.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setShown((count) => count + WORKERS_BATCH);
    }, { rootMargin: '400px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [shown]);

  return (
    <Panel>
      <PanelHead>
        <div>
          <h4>{t.workersTitle}</h4>
          <p>{t.workersSub(workers.length)}</p>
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
              <th>{t.colAverage}</th>
              <th>{t.colReadiness}</th>
              <th>{t.colWeakTopics}</th>
              <th>{t.colState}</th>
              <th>{t.colChecked}</th>
              <th aria-hidden />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((worker) => {
              const open = () => onOpen(worker.id);
              const level = worker.summary.level;
              const weak = worker.summary.weak;
              const status = workerStatus(worker);
              const place = places(worker.departmentId ? `dept:${worker.departmentId}` : worker.siteId ? `site:${worker.siteId}` : '');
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
                        {place && <small>{place}</small>}
                      </span>
                    </WorkerCell>
                  </td>
                  <td>{level === null ? null : <Level value={level} />}</td>
                  <td className="num nowrap">{worker.readiness.percent === null ? null : t.readinessOf(worker.readiness.done, worker.readiness.assigned)}</td>
                  <td>
                    {level === null ? null : weak.length > 0 ? (
                      <WeakLine title={weak.join(', ')}>
                        <bdi>{weak[0]}</bdi>
                        {weak.length > 1 && <span className="more"> {t.andMore(weak.length - 1)}</span>}
                      </WeakLine>
                    ) : <WeakLine className="none">{t.noWeakTopic}</WeakLine>}
                  </td>
                  <td>{status && <StatusPill $tone={STATUS_TONE[status]}>{t[`status_${status}`]}</StatusPill>}</td>
                  <td className="num faint nowrap">{worker.summary.lastSeen ? dayMonth(worker.summary.lastSeen, locale) : null}</td>
                  <td className="end"><ProfileLink aria-hidden><span className="label">{t.toProfile}</span><CompanyIcon name="chevron" size={15} /></ProfileLink></td>
                </ClickRow>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
      {shown < rows.length && (
        <LoadMore ref={more}>
          <span className="spinner" aria-hidden />
          {t.loadingMore}
          <span className="count">{t.shownOf(shown, rows.length)}</span>
        </LoadMore>
      )}
    </Panel>
  );
}

export default function CompanyKnowledge({ company, audience }: { company: Organization; audience: string }) {
  const companyId = company._id;
  const navigate = useNavigate();
  const weekly = !audience.startsWith('site:') || (company.sites?.find((s) => `site:${s._id}` === audience)?.departments.length ?? 0) > 0;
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
  const places = (target: string) => (audience.startsWith('dept:') ? null : placeOf(company, target));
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
          {data.workers.length > 0 && <WorkersPanel workers={data.workers} places={places} locale={locale} t={t} focusId={returnTo} onOpen={openWorker} />}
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
          {data.topics.length === 0 ? (
            <Panel><EmptyBox>{days ? t.emptyPeriod : t.empty}</EmptyBox></Panel>
          ) : (
            <KnowledgeSummary data={data} scopeName={audienceLabel(company, audience, { whole: t.wholeCompany })} passMark={company.learning?.passMark} weekly={weekly} />
          )}
          {data.tests.length > 0 && <TestsPanel tests={data.tests} places={places} locale={locale} t={t} />}
          {data.workers.length > 0 && <WorkersPanel workers={data.workers} places={places} locale={locale} t={t} focusId={returnTo} onOpen={openWorker} />}
        </Root>
      ) : null}
    </div>
  );
}

