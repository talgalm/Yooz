import { Fragment, useEffect, useState } from 'react';
import { styled } from '@mui/material/styles';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { CLOSABLE_STATUSES, type LearningStatus } from '../../../utils/learning';
import { shekels } from '../AdminAiAgentTab/aiAgentApi';
import {
  approveLearningProcess,
  cancelLearningProcess,
  downloadLearningExcel,
  fetchLearningProcess,
  type LearningProcessDetail,
  type LearningReport,
  type LearningRow,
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

function formatDate(value: string | undefined, locale: string): string {
  if (!value) return '';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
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
  const { counters, rows, settings } = report;

  const exportExcel = async () => {
    setExporting(true);
    try {
      await downloadLearningExcel(activityId);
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
        </MetricGrid>
      </FullPanel>

      <FullPanel>
        <PanelHead>
          <PanelTitle style={{ margin: 0 }}>{t.employeesTitle}</PanelTitle>
          <ActionButton type="button" variant="primary" disabled={exporting || rows.length === 0} onClick={exportExcel}>{t.exportExcel}</ActionButton>
        </PanelHead>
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
    ? `${row.retestScore}%`
    : row.retestSentAt ? t.dueBy(formatDate(row.retestDueAt, locale))
      : row.retestScheduledAt ? t.scheduledFor(formatDate(row.retestScheduledAt, locale)) : '';
  return (
    <tr>
      <td>
        <div style={{ fontWeight: 700 }}>{row.employee.name}</div>
        <Muted dir="ltr">{row.employee.email || row.employee.phone}</Muted>
      </td>
      <td>{row.firstScore !== undefined ? `${row.firstScore}%` : ''}</td>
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
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchLearningProcess(id)
      .then(({ process }) => {
        setDetail(process);
        setTitle(process.lesson?.title ?? '');
        setText(process.lesson?.text ?? '');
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

  return (
    <DetailGrid>
      <Block>
        {detail.topics.length > 0 && <BlockTitle>{t.topicsTitle}</BlockTitle>}
        <List>
          {detail.topics.map((topic) => (
            <li key={topic.topic}>
              {topic.topic}: {t.topicLine(topic.correct, topic.total)} ({topic.percent}%) <ValueBadge tone={topic.weak ? 'red' : 'green'}>{topic.weak ? t.weak : t.ok}</ValueBadge>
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
          </>
        )}
      </Block>
      <Block>
        {detail.retest.questions.length > 0 && (
          <>
            <BlockTitle>{t.questionsTitle}</BlockTitle>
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
        {detail.lastError && <Note>{errorText(t, detail.lastError)}</Note>}
        <Muted>{t.cost(shekels(detail.costUsd))}</Muted>
        <BlockTitle>{t.logTitle}</BlockTitle>
        <List>
          {detail.log.slice(-8).map((entry, i) => (
            <li key={`${entry.at}-${i}`}><Muted>{formatDate(entry.at, locale)}</Muted> {entry.message}</li>
          ))}
        </List>
        {failed && <Note style={{ color: '#b42318' }}>{t.actionFailed}</Note>}
        <Actions>
          {awaiting && (
            <ActionButton type="button" variant="primary" disabled={busy || !title.trim() || !text.trim()} onClick={() => act(() => approveLearningProcess(id, { title, text }))}>
              {busy ? t.approving : t.approve}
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
