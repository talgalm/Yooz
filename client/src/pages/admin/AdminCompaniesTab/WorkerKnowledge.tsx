import { useEffect, useRef, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { ErrorBox } from '../AdminAiAgentTab/styled';
import { texts } from './CompanyKnowledge.i18n';
import { CompanyIcon, type CompanyIconName } from './AdminCompaniesTab.icons';
import { Avatar, Chip, Crumb, DateCell, EmptyBox, History, KindTile, LevelBar, Panel, PanelHead, ProfileHead, Root, StatStrip, Table, TableScroll, TopicName, What, type Tone } from './CompanyKnowledge.styled';
import { fetchWorkerKnowledge, type KnowledgeEvent, type TopicProfile, type WorkerKnowledgeData } from './knowledgeApi';
import { dayMonth, initialsOf, percent, toneOf, weekday } from './knowledgeFormat';

type Texts = typeof texts.he;
type EventKind = 'test' | 'lesson' | 'retest' | 'refresh' | 'weekly';

const KIND_OF: Record<KnowledgeEvent['kind'], EventKind> = {
  test_passed: 'test',
  test_failed: 'test',
  lesson_read: 'lesson',
  retest_passed: 'retest',
  retest_failed: 'retest',
  no_response: 'retest',
  refresh_passed: 'refresh',
  refresh_failed: 'refresh',
  weekly_done: 'weekly',
};

const KIND_ICON: Record<EventKind, CompanyIconName> = { test: 'clipboard', lesson: 'book', retest: 'clipcheck', refresh: 'refresh', weekly: 'calendar' };

function kindTone(event: KnowledgeEvent): Tone {
  if (event.kind === 'test_failed' || event.kind === 'retest_failed' || event.kind === 'refresh_failed' || event.kind === 'no_response') return 'weak';
  if (event.kind === 'lesson_read') return 'violet';
  return 'strong';
}

function whatOf(event: KnowledgeEvent, t: Texts): string {
  const round = event.round && event.round > 1 ? t.roundSuffix(event.round) : '';
  switch (KIND_OF[event.kind]) {
    case 'lesson': return `${t.what_lesson(event.title)}${round}`;
    case 'retest': return event.kind === 'no_response' ? (event.round === 0 ? t.what_refreshMissed(event.title) : `${t.what_noResponse(event.title)}${round}`) : `${t.what_retest(event.title)}${round}`;
    case 'refresh': return t.what_refresh(event.title);
    case 'weekly': return t.what_weekly(event.title);
    default: return event.title;
  }
}

function resultOf(event: KnowledgeEvent, t: Texts): { tone: Tone; label: string } {
  const score = Math.round(event.score ?? 0);
  if (event.kind === 'lesson_read') return { tone: 'violet', label: t.result_read };
  if (event.kind === 'weekly_done') return { tone: 'strong', label: t.result_done };
  if (event.kind === 'no_response') return { tone: 'weak', label: t.result_missed };
  if (event.kind.endsWith('_failed')) return { tone: 'weak', label: t.result_failed(score) };
  return { tone: 'strong', label: t.result_passed(score) };
}

function HistoryCell({ topic, locale }: { topic: TopicProfile; locale: string }) {
  const points = topic.history.slice(-2);
  return (
    <History>
      {points.map((point, i) => (
        <span key={`${point.at}-${i}`} style={{ display: 'contents' }}>
          {i > 0 && <span className="line" aria-hidden />}
          <span className="point">
            <b className={toneOf(point.percent)}>{percent(point.percent)}</b>
            <small>{dayMonth(point.at, locale)}</small>
          </span>
        </span>
      ))}
    </History>
  );
}

function Flags({ topic, now, t }: { topic: TopicProfile; now: number; t: Texts }) {
  const days = Math.floor((now - new Date(topic.lastSeen).getTime()) / 86_400_000);
  const flags = [
    topic.forgetting && <Chip key="forgetting" $tone="amber"><CompanyIcon name="down" size={13} stroke={2.2} />{t.flagForgetting}</Chip>,
    topic.stale && <Chip key="stale" $tone="neutral" $dashed><CompanyIcon name="clock" size={13} />{t.flagStale(days)}</Chip>,
    !topic.forgetting && (topic.trend ?? 0) >= 10 && <Chip key="up" $tone="strong"><CompanyIcon name="up" size={13} stroke={2.2} />{t.flagUp}</Chip>,
  ].filter(Boolean);
  return flags.length ? <>{flags}</> : <span className="faint">-</span>;
}

export default function WorkerKnowledge({ companyId, workerId, onBack }: { companyId: string; workerId: string; onBack: () => void }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [data, setData] = useState<WorkerKnowledgeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => Date.now());
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    fetchWorkerKnowledge(companyId, workerId).then(setData).catch(() => setFailed(true));
  }, [companyId, workerId]);

  useEffect(() => {
    back.current?.focus();
  }, [data, failed]);

  if (failed && !data) {
    return (
      <Root>
        <Crumb><button ref={back} type="button" onClick={onBack}>{t.backToCompany}</button></Crumb>
        <ErrorBox>{t.workerNotFound}</ErrorBox>
      </Root>
    );
  }
  if (!data) return null;
  const { worker, summary, topics, events } = data;
  const ok = topics.filter((topic) => topic.status === 'ok').length;

  return (
    <Root>
      <Crumb aria-label={t.backToCompany}>
        <button ref={back} type="button" onClick={onBack}>{t.backToCompany}</button>
        <CompanyIcon name="chevron" size={14} />
        <b dir="auto">{worker.name}</b>
      </Crumb>

      <ProfileHead>
        <Avatar $size={52}>{initialsOf(worker.name)}</Avatar>
        <div className="who">
          <h3 dir="auto">{worker.name}</h3>
          <p>{summary.lastSeen ? t.profileSub(dayMonth(summary.lastSeen, locale)) : t.profileSubNone}</p>
        </div>
        <StatStrip $cols={6} style={{ flex: '0 1 620px' }}>
          <div><b>{summary.level === null ? '-' : percent(summary.level)}</b><small>{t.statAverage}</small></div>
          <div><b className={summary.strong ? 'green' : 'faint'}>{summary.strong}</b><small>{t.statStrong}</small></div>
          <div><b className={ok ? '' : 'faint'}>{ok}</b><small>{t.statOk}</small></div>
          <div><b className={summary.weak.length ? 'red' : 'faint'}>{summary.weak.length}</b><small>{t.statWeak}</small></div>
          <div><b className={summary.forgetting.length ? 'amber' : 'faint'}>{summary.forgetting.length}</b><small>{t.statForgetting}</small></div>
          <div><b className="faint">{summary.stale.length}</b><small>{t.statStale}</small></div>
        </StatStrip>
      </ProfileHead>

      <Panel>
        <PanelHead>
          <div>
            <h4>{t.byTopicTitle}</h4>
            <p>{t.byTopicSub}</p>
          </div>
        </PanelHead>
        {topics.length === 0 ? <EmptyBox>{t.noTopics}</EmptyBox> : (
          <TableScroll>
            <Table>
              <thead>
                <tr>
                  <th>{t.colTopic}</th>
                  <th>{t.colLevel}</th>
                  <th>{t.colStatus}</th>
                  <th>{t.colHistory}</th>
                  <th>{t.colLastSeen}</th>
                  <th>{t.colFlags}</th>
                </tr>
              </thead>
              <tbody>
                {topics.map((topic) => (
                  <tr key={topic.topic}>
                    <td><TopicName><b dir="auto">{topic.topic}</b></TopicName></td>
                    <td>
                      <LevelBar $tone={topic.status}>
                        <span className="track"><span className="fill" style={{ width: `${Math.max(2, Math.min(100, topic.level))}%` }} /></span>
                        <b>{percent(topic.level)}</b>
                      </LevelBar>
                    </td>
                    <td><Chip $tone={topic.status}>{t[`status_${topic.status}`]}</Chip></td>
                    <td><HistoryCell topic={topic} locale={locale} /></td>
                    <td className="num">{dayMonth(topic.lastSeen, locale)}</td>
                    <td><Flags topic={topic} now={now} t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Panel>

      <Panel>
        <PanelHead>
          <div>
            <h4>{t.timelineTitle}</h4>
            <p>{t.timelineSub(worker.name)}</p>
          </div>
        </PanelHead>
        {events.length === 0 ? <EmptyBox>{t.noEvents}</EmptyBox> : (
          <TableScroll>
            <Table>
              <thead>
                <tr>
                  <th>{t.colDate}</th>
                  <th>{t.colKind}</th>
                  <th>{t.colWhat}</th>
                  <th>{t.colResult}</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event, index) => {
                  const kind = event.kind === 'no_response' && event.round === 0 ? 'refresh' : KIND_OF[event.kind];
                  const result = resultOf(event, t);
                  const detail = event.kind === 'lesson_read' ? t.lessonDetail : (event.topics ?? []).map((topic) => `${topic.topic} ${percent(topic.percent)}`).join(', ');
                  return (
                    <tr key={`${event.at}-${event.kind}-${index}`}>
                      <td style={{ width: 96 }}><DateCell><b>{dayMonth(event.at, locale)}</b><small>{weekday(event.at, locale)}</small></DateCell></td>
                      <td style={{ width: 170 }}><KindTile $tone={kindTone(event)}><span className="icon"><CompanyIcon name={KIND_ICON[kind]} size={15} /></span>{t[`kind_${kind}`]}</KindTile></td>
                      <td><What><b dir="auto">{whatOf(event, t)}</b>{detail && <small dir="auto">{detail}</small>}</What></td>
                      <td style={{ width: 150 }}><Chip $tone={result.tone}>{result.label}</Chip></td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Panel>
    </Root>
  );
}
