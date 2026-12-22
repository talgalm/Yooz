import { Fragment, useEffect, useState } from 'react';
import { styled } from '@mui/material/styles';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import FileUploadButton from '../../../components/FileUploadButton';
import ScoreHistogram from '../../../components/ScoreHistogram';
import { CLOSABLE_STATUSES, MAX_LESSON_MEDIA, mediaKindOfUrl, type LearningStatus, type LessonMedia } from '../../../utils/learning';
import {
  approveLearningProcess,
  cancelLearningProcess,
  downloadLearningExcel,
  fetchLearningProcess,
  retryLearningProcess,
  startLearningRound,
  type LearningProcessDetail,
  type LearningReport,
  type LearningRow,
  type RetestStation,
} from './learningApi';
import { texts } from './LearningReportSection.i18n';
import {
  ActionButton,
  DashboardGrid,
  EmptyState,
  FullPanel,
  MetricCard,
  MetricGrid,
  MetricLabel,
  MetricValue,
  PanelTitle,
  ParticipantTable,
  ValueBadge,
} from './styled';

type Texts = typeof texts.he;
type Tone = 'green' | 'blue' | 'amber' | 'red' | 'neutral';

const STATUS_TONE: Record<LearningStatus, Tone> = {
  pending: 'neutral',
  analyzing: 'neutral',
  passed_first: 'green',
  awaiting_approval: 'amber',
  scheduled: 'blue',
  lesson_sent: 'blue',
  retest_sent: 'blue',
  passed: 'green',
  failed_again: 'red',
  no_response: 'red',
  error: 'red',
  cancelled: 'neutral',
};

const PanelHead = styled('div')({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 });

const Note = styled('div')({ fontSize: 13, color: '#697586', lineHeight: 1.6 });

const Muted = styled('span')({ fontSize: 12, color: '#697586' });

const TableScroll = styled('div')({ overflowX: 'auto' });

const HistogramBox = styled('div')({ marginTop: 22, paddingTop: 18, borderTop: '1px solid #ecebf3' });

const DetailCell = styled('td')({ background: '#fbfaff' });

const DetailGrid = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
  gap: 20,
  padding: '6px 4px',
  '@media (max-width: 900px)': { gridTemplateColumns: '1fr' },
});

const Block = styled('div')({ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 });

const BlockTitle = styled('h4')({ margin: 0, fontSize: 13, fontWeight: 800, color: '#241f38' });

const LessonInput = styled('input')({
  width: '100%',
  boxSizing: 'border-box',
  padding: '9px 12px',
  borderRadius: 8,
  border: '1px solid #e3e1ee',
  fontSize: 14,
  fontWeight: 700,
  fontFamily: 'inherit',
});

const LessonArea = styled('textarea')({
  width: '100%',
  boxSizing: 'border-box',
  minHeight: 180,
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid #e3e1ee',
  fontSize: 14,
  lineHeight: 1.7,
  fontFamily: 'inherit',
  resize: 'vertical',
});

const Prose = styled('div')({ fontSize: 14, lineHeight: 1.7, color: '#241f38', whiteSpace: 'pre-wrap' });

const List = styled('ul')({ margin: 0, paddingInlineStart: 18, fontSize: 13, lineHeight: 1.7, color: '#241f38' });

const Question = styled('li')({ marginBottom: 10 });

const Correct = styled('span')({ color: '#1f7a4d', fontWeight: 700 });

const Actions = styled('div')({ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 });

const Tags = styled('div')({ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 });

const Thumbs = styled('ul')({ listStyle: 'none', margin: 0, padding: 0, display: 'flex', gap: 10, flexWrap: 'wrap' });

const Thumb = styled('li')({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  width: 132,
  fontSize: 12,
  color: '#697586',
  '& .media': { width: 132, height: 88, borderRadius: 10, overflow: 'hidden', background: '#ecebf4', display: 'grid', placeItems: 'center', fontWeight: 700, color: '#5f5c75' },
  '& img': { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  '& button': { alignSelf: 'flex-start', border: 'none', background: 'none', color: '#b42318', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, padding: '2px 0', cursor: 'pointer' },
});

const ROUND_TAG_TONE = 'neutral' as const;

type Row = Record<string, unknown>;

const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object') : []);

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

function stationRows(station: RetestStation, yes: string, no: string): { text: string; answer: string; topic: string }[] {
  const { content } = station;
  switch (station.kind) {
    case 'trivia':
      return rowsOf(content.questions).map((q) => ({ text: textOf(q.text), answer: textOf((Array.isArray(q.answers) ? q.answers : [])[Number(q.correctIndex)]), topic: textOf(q.topic) }));
    case 'ballGame':
      return rowsOf(content.questions).map((q) => ({ text: textOf(q.text), answer: textOf(q.correct), topic: textOf(q.topic) }));
    case 'trueFalse':
      return rowsOf(content.statements).map((st) => ({ text: textOf(st.text), answer: st.isTrue === true ? yes : no, topic: textOf(st.topic) }));
    case 'order':
      return rowsOf(content.rounds).map((r) => ({ text: textOf(r.title), answer: (Array.isArray(r.cards) ? r.cards : []).map((card, i) => `${i + 1}. ${textOf(card)}`).join('   '), topic: textOf(r.topic) }));
    default:
      return [{ text: textOf(content.clue), answer: textOf(content.answer), topic: textOf(content.topic) }];
  }
}

function itemsOf(detail: LearningProcessDetail): number {
  const stationItems = (detail.retest.stations ?? []).reduce((sum, station) => sum + stationRows(station, '', '').length, 0);
  return detail.retest.questions.length + (detail.retest.statements?.length ?? 0) + stationItems;
}

const ISRAEL_TIME_ZONE = 'Asia/Jerusalem';

function formatDate(value: string | undefined, locale: string): string {
  if (!value) return '';
  return new Intl.DateTimeFormat(locale, { timeZone: ISRAEL_TIME_ZONE, day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

function errorText(t: Texts, code?: string): string {
  if (!code) return '';
  const key = `error_${code}` as keyof Texts;
  const known = t[key];
  return typeof known === 'string' ? known : code;
}

interface Props {
  activityId: string;
  report: LearningReport;
  onChanged: () => void;
}

export default function LearningReportSection({ activityId, report, onChanged }: Props) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [openId, setOpenId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const { counters, rows, settings } = report;

  const exportExcel = async () => {
    setExporting(true);
    setExportFailed(false);
    try {
      await downloadLearningExcel(activityId);
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <DashboardGrid>
      <FullPanel>
        <PanelHead>
          <PanelTitle style={{ margin: 0 }}>{t.tab}</PanelTitle>
          {settings && <Muted>{t.passMarkLine(settings.passMark)}</Muted>}
        </PanelHead>
        {settings && !settings.enabled && <Note style={{ marginBottom: 12 }}>{t.off}</Note>}
        <MetricGrid>
          <MetricCard tone="purple"><MetricLabel>{t.tested}</MetricLabel><MetricValue>{counters.tested}</MetricValue></MetricCard>
          <MetricCard tone="amber"><MetricLabel>{t.failedFirst}</MetricLabel><MetricValue>{counters.failedFirst}</MetricValue></MetricCard>
          <MetricCard tone="green"><MetricLabel>{t.passedAfter}</MetricLabel><MetricValue>{counters.passedAfter}</MetricValue></MetricCard>
          <MetricCard tone="red"><MetricLabel>{t.needsAttention}</MetricLabel><MetricValue>{counters.needsAttention}</MetricValue></MetricCard>
          <MetricCard tone="blue"><MetricLabel>{t.inProgress}</MetricLabel><MetricValue>{counters.inProgress}</MetricValue></MetricCard>
          {(counters.refreshes ?? 0) > 0 && (
            <MetricCard tone="purple"><MetricLabel>{t.refreshes(counters.refreshPassed ?? 0)}</MetricLabel><MetricValue>{counters.refreshes}</MetricValue></MetricCard>
          )}
        </MetricGrid>
        <HistogramBox>
          <ScoreHistogram bands={report.histogram.buckets} passMark={settings?.passMark ?? null} title={t.histogramTitle} caption={t.histogramSub} />
        </HistogramBox>
      </FullPanel>

      <FullPanel>
        <PanelHead>
          <PanelTitle style={{ margin: 0 }}>{t.employeesTitle}</PanelTitle>
          <ActionButton type="button" variant="primary" disabled={exporting || rows.length === 0} onClick={exportExcel}>{t.exportExcel}</ActionButton>
        </PanelHead>
        {exportFailed && <Note role="alert" style={{ marginBottom: 12, color: '#b42318', fontWeight: 600 }}>{t.exportFailed}</Note>}
        {rows.length === 0 ? (
          <EmptyState>{t.empty}</EmptyState>
        ) : (
          <TableScroll>
            <ParticipantTable>
              <thead>
                <tr>
                  <th>{t.employee}</th>
                  <th>{t.firstScore}</th>
                  <th>{t.weakTopics}</th>
                  <th>{t.lesson}</th>
                  <th>{t.retest}</th>
                  <th>{t.status}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Fragment key={row._id}>
                    <EmployeeRow row={row} t={t} locale={locale} open={openId === row._id} onToggle={() => setOpenId(openId === row._id ? null : row._id)} />
                    {openId === row._id && (
                      <tr>
                        <DetailCell colSpan={7}>
                          <ProcessDetail id={row._id} t={t} locale={locale} onChanged={onChanged} />
                        </DetailCell>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </ParticipantTable>
          </TableScroll>
        )}
      </FullPanel>
    </DashboardGrid>
  );
}

function EmployeeRow({ row, t, locale, open, onToggle }: { row: LearningRow; t: Texts; locale: string; open: boolean; onToggle: () => void }) {
  const lesson = !row.lessonSentAt ? t.notSent : row.lessonOpenedAt ? t.opened : t.notOpened;
  const retest = row.retestScore !== undefined
    ? `${Math.round(row.retestScore)}%`
    : row.retestSentAt ? t.dueBy(formatDate(row.retestDueAt, locale))
      : row.retestScheduledAt ? t.scheduledFor(formatDate(row.retestScheduledAt, locale)) : '';
  return (
    <tr>
      <td>
        <div style={{ fontWeight: 700 }}>{row.employee.name}</div>
        <Muted dir="ltr">{row.employee.email || row.employee.phone}</Muted>
        {(row.kind === 'refresh' || (row.round ?? 1) > 1 || row.external) && (
          <Tags>
            {row.kind === 'refresh' && <ValueBadge tone="blue">{t.refreshTag}</ValueBadge>}
            {(row.round ?? 1) > 1 && <ValueBadge tone={ROUND_TAG_TONE}>{t.roundTag(row.round ?? 1)}</ValueBadge>}
            {row.external && <ValueBadge tone={ROUND_TAG_TONE}>{t.externalTag}</ValueBadge>}
          </Tags>
        )}
      </td>
      <td>{row.firstScore !== undefined ? `${Math.round(row.firstScore)}%` : ''}</td>
      <td>{row.weakTopics.join(', ')}</td>
      <td>{lesson}</td>
      <td>{retest}</td>
      <td>
        <ValueBadge tone={STATUS_TONE[row.status]}>{t[`status_${row.status}`]}</ValueBadge>
        {row.lastError && row.status === 'error' && <div><Muted>{errorText(t, row.lastError)}</Muted></div>}
      </td>
      <td><ActionButton type="button" aria-expanded={open} onClick={onToggle}>{open ? t.hide : t.details}</ActionButton></td>
    </tr>
  );
}

function ProcessDetail({ id, t, locale, onChanged }: { id: string; t: Texts; locale: string; onChanged: () => void }) {
  const [detail, setDetail] = useState<LearningProcessDetail | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [media, setMedia] = useState<LessonMedia[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchLearningProcess(id)
      .then(({ process }) => {
        setDetail(process);
        setTitle(process.lesson?.title ?? '');
        setText(process.lesson?.text ?? '');
        setMedia(process.lesson?.media ?? []);
      })
      .catch(() => setFailed(true));
  }, [id]);

  const act = async (action: () => Promise<{ process: LearningProcessDetail }>) => {
    setBusy(true);
    setFailed(false);
    try {
      const { process } = await action();
      setDetail(process);
      onChanged();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (!detail) return failed ? <Note>{t.loadFailed}</Note> : null;
  const awaiting = detail.status === 'awaiting_approval';
  const closable = CLOSABLE_STATUSES.includes(detail.status);
  const canAddRound = detail.status === 'failed_again' || detail.status === 'no_response';
  const shownMedia = awaiting ? media : detail.lesson?.media ?? [];
  const pastRounds = detail.rounds ?? [];

  return (
    <DetailGrid>
      <Block>
        {detail.topics.length > 0 && <BlockTitle>{t.topicsTitle}</BlockTitle>}
        <List>
          {detail.topics.map((topic) => (
            <li key={topic.topic}>
              {topic.topic}: {t.topicLine(topic.correct, topic.total)} ({Math.round(topic.percent)}%) <ValueBadge tone={topic.weak ? 'red' : 'green'}>{topic.weak ? t.weak : t.ok}</ValueBadge>
            </li>
          ))}
        </List>
        {detail.lesson && (
          <>
            <BlockTitle style={{ marginTop: 8 }}>{t.lesson}</BlockTitle>
            {awaiting ? (
              <>
                <LessonInput aria-label={t.lessonTitle} value={title} onChange={(e) => setTitle(e.target.value)} />
                <LessonArea aria-label={t.lessonText} value={text} onChange={(e) => setText(e.target.value)} />
              </>
            ) : (
              <>
                <Prose style={{ fontWeight: 700 }}>{detail.lesson.title}</Prose>
                <Prose>{detail.lesson.text}</Prose>
              </>
            )}
            {detail.lesson.keyPoints.length > 0 && (
              <>
                <BlockTitle>{t.keyPoints}</BlockTitle>
                <List>{detail.lesson.keyPoints.map((point) => <li key={point}>{point}</li>)}</List>
              </>
            )}
            {detail.lesson.sources.length > 0 && <Muted>{t.sources}: {detail.lesson.sources.map((s) => s.title).join(', ')}</Muted>}
            {(shownMedia.length > 0 || awaiting) && (
              <>
                <BlockTitle>{t.mediaTitle}</BlockTitle>
                {shownMedia.length > 0 && (
                  <Thumbs>
                    {shownMedia.map((item) => (
                      <Thumb key={item.url}>
                        <a className="media" href={item.url} target="_blank" rel="noreferrer">{item.kind === 'image' ? <img src={item.url} alt={item.caption ?? ''} /> : t.video}</a>
                        {item.caption && <span dir="auto">{item.caption}</span>}
                        {awaiting && <button type="button" onClick={() => setMedia(media.filter((m) => m.url !== item.url))}>{t.removeMedia}</button>}
                      </Thumb>
                    ))}
                  </Thumbs>
                )}
                {awaiting && media.length < MAX_LESSON_MEDIA && (
                  <div>
                    <FileUploadButton accept="image/*,video/*" folder="learning" label={t.addMedia} uploadingLabel={t.uploading} onUploaded={(url, file) => setMedia([...media, { kind: mediaKindOfUrl(url, file?.type), url }])} />
                  </div>
                )}
              </>
            )}
          </>
        )}
        {pastRounds.length > 0 && (
          <>
            <BlockTitle style={{ marginTop: 8 }}>{t.roundsTitle}</BlockTitle>
            <List>
              {pastRounds.map((past) => (
                <li key={past.round}>
                  {past.round === 0 ? t.refreshRound : t.roundLine(past.round)}
                  {': '}
                  {past.round > 0 && `${past.lessonReadAt ? t.lessonWasRead : t.lessonNotRead}, `}
                  {past.outcome === 'no_response' ? t.noAnswer : past.retest.score !== undefined ? t.scoreWas(Math.round(past.retest.score)) : ''}
                  {past.topics.length > 0 && <Muted>{` · ${past.topics.filter((topic) => topic.weak).map((topic) => topic.topic).join(', ')}`}</Muted>}
                </li>
              ))}
            </List>
          </>
        )}
      </Block>
      <Block>
        {itemsOf(detail) > 0 && (detail.round ?? 1) > 1 && <Muted>{t.roundLine(detail.round ?? 1)}</Muted>}
        {detail.retest.questions.length > 0 && (
          <>
            <BlockTitle>{detail.kind === 'refresh' && detail.round === 0 ? t.refreshQuestionsTitle : t.questionsTitle}</BlockTitle>
            <List as="ol">
              {detail.retest.questions.map((q) => (
                <Question key={q.text}>
                  <div style={{ fontWeight: 700 }}>{q.text}</div>
                  <div>{q.answers.map((a, i) => <Fragment key={a}>{i > 0 && ' · '}{i === q.correctIndex ? <Correct>{a}</Correct> : a}</Fragment>)}</div>
                  <Muted>{q.topic}</Muted>
                </Question>
              ))}
            </List>
          </>
        )}
        {(detail.retest.statements ?? []).length > 0 && (
          <>
            <BlockTitle>{t.statementsTitle}</BlockTitle>
            <List as="ol">
              {(detail.retest.statements ?? []).map((s) => (
                <Question key={s.text}>
                  <div style={{ fontWeight: 700 }}>{s.text}</div>
                  <Correct>{s.isTrue ? t.statementTrue : t.statementFalse}</Correct>
                  <div><Muted>{s.topic}</Muted></div>
                </Question>
              ))}
            </List>
          </>
        )}
        {(detail.retest.stations ?? []).map((station, index) => (
          <Fragment key={`${index}-${station.kind}`}>
            <BlockTitle>{t.stationTitle(index + 1, t.stationKind[station.kind] ?? station.kind, station.title)}</BlockTitle>
            <List as="ol">
              {stationRows(station, t.statementTrue, t.statementFalse).map((row, i) => (
                <Question key={`${i}-${row.text}`}>
                  <div style={{ fontWeight: 700 }}>{row.text}</div>
                  <Correct>{row.answer}</Correct>
                  <div><Muted>{row.topic}</Muted></div>
                </Question>
              ))}
            </List>
          </Fragment>
        ))}
        {detail.lastError && <Note>{errorText(t, detail.lastError)}</Note>}
        <BlockTitle>{t.logTitle}</BlockTitle>
        <List>
          {detail.log.slice(-8).map((entry, i) => (
            <li key={`${entry.at}-${i}`}><Muted>{formatDate(entry.at, locale)}</Muted> {entry.message}</li>
          ))}
        </List>
        {failed && <Note style={{ color: '#b42318' }}>{t.actionFailed}</Note>}
        <Actions>
          {awaiting && (
            <ActionButton type="button" variant="primary" disabled={busy || (detail.lesson !== null && (!title.trim() || !text.trim()))} onClick={() => act(() => approveLearningProcess(id, detail.lesson ? { title, text, media } : {}))}>
              {busy ? t.approving : t.approve}
            </ActionButton>
          )}
          {canAddRound && (
            <ActionButton type="button" variant="primary" disabled={busy} onClick={() => { if (window.confirm(t.roundConfirm)) void act(() => startLearningRound(id)); }}>
              {t.addRound}
            </ActionButton>
          )}
          {detail.status === 'error' && (
            <ActionButton type="button" variant="primary" disabled={busy} onClick={() => act(() => retryLearningProcess(id))}>
              {t.retry}
            </ActionButton>
          )}
          {closable && (
            <ActionButton type="button" disabled={busy} onClick={() => { if (window.confirm(t.cancelConfirm)) void act(() => cancelLearningProcess(id)); }}>
              {t.cancel}
            </ActionButton>
          )}
        </Actions>
      </Block>
    </DetailGrid>
  );
}
