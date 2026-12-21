import { retestItemCount } from './retestStations';
import { retestClosesAt, retestDueAt } from './schedule';
import type { WorkerMapDesign, WorkerWeeklyItem } from '../weekly/weeklyRunner';
import type { WorkerNotifyChannel } from '../weekly/notifyChannel';
import type { LearningChannel, LearningLanguage, LearningSettings, LearningStatus, LessonMedia, ProcessKind, RetestStation, TopicScore } from './types';

export type WorkerStage = 'preparing' | 'lesson' | 'retest' | 'checking' | 'passed' | 'not_passed';

export const RECENT_RESULT_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const WORDS_PER_MINUTE = 180;

const PREPARING: LearningStatus[] = ['pending', 'analyzing', 'awaiting_approval', 'scheduled'];
const IN_PROGRESS: WorkerStage[] = ['preparing', 'lesson', 'retest', 'checking'];
const PASSED: LearningStatus[] = ['passed', 'passed_first'];

export interface HomeProcess {
  _id: unknown;
  activityId: unknown;
  status: LearningStatus;
  kind?: ProcessKind;
  round?: number;
  createdAt: Date;
  closedAt?: Date | null;
  firstScore?: number;
  topics?: TopicScore[];
  lesson?: { text?: string } | null;
  lessonSentAt?: Date | null;
  lessonOpenedAt?: Date | null;
  lessonReadAt?: Date | null;
  settings: Pick<LearningSettings, 'passMark' | 'retestQuestions' | 'channel' | 'daysToComplete' | 'sendHour'>;
  retest?: { questions?: unknown[]; statements?: unknown[]; stations?: RetestStation[]; scheduledAt?: Date; dueAt?: Date; startedAt?: Date; reportId?: unknown; score?: number; topics?: TopicScore[]; finishedAt?: Date } | null;
}

export function itemCountOf(retest: HomeProcess['retest']): number {
  return retestItemCount(retest);
}

export function isQuizOnly(proc: Pick<HomeProcess, 'kind' | 'round'>): boolean {
  return proc.kind === 'refresh' && (proc.round ?? 1) === 0;
}

export interface WorkerTheme {
  mainColor: string;
}

export interface WorkerProcessView {
  id: string;
  testName: string;
  stage: WorkerStage;
  kind: ProcessKind;
  round: number;
  quizOnly: boolean;
  firstScore: number;
  passMark: number;
  channel: LearningChannel;
  topics: TopicScore[];
  lesson: { minutes: number; opened: boolean; read: boolean } | null;
  retest: { questionCount: number; opensAt?: Date; dueAt?: Date };
  score?: number;
  contactEmail?: string;
  theme: WorkerTheme | null;
}

export interface WorkerHistoryItem {
  id: string;
  testName: string;
  score: number;
  date: Date;
}

export interface WorkerHome {
  name: string;
  language: LearningLanguage;
  languages: LearningLanguage[];
  organization: string | null;
  current: WorkerProcessView | null;
  history: WorkerHistoryItem[];
  weekly: WorkerWeeklyItem[];
  nextWeekly: { at: Date; notify: boolean; channel: WorkerNotifyChannel | null } | null;
  companyMap: WorkerMapDesign;
}

export function stageOf(proc: Pick<HomeProcess, 'status' | 'retest'>, now = new Date()): WorkerStage | null {
  if (PREPARING.includes(proc.status)) return 'preparing';
  if (proc.status === 'lesson_sent') return 'lesson';
  if (proc.status === 'retest_sent') {
    if (proc.retest?.reportId) return 'checking';
    const closesAt = retestClosesAt(proc.retest);
    return closesAt && closesAt > now ? 'retest' : 'not_passed';
  }
  if (PASSED.includes(proc.status)) return 'passed';
  if (proc.status === 'failed_again' || proc.status === 'no_response') return 'not_passed';
  return null;
}

function dueTime(proc: HomeProcess): number {
  return new Date(proc.retest?.dueAt ?? 0).getTime();
}

export function pickCurrent<T extends HomeProcess>(newestFirst: T[], now = new Date()): T | null {
  const [retestDueFirst] = newestFirst.filter((p) => stageOf(p, now) === 'retest').sort((a, b) => dueTime(a) - dueTime(b));
  if (retestDueFirst) return retestDueFirst;
  const open = newestFirst.find((p) => {
    const stage = stageOf(p, now);
    return stage !== null && IN_PROGRESS.includes(stage);
  });
  if (open) return open;
  return newestFirst.find((p) => {
    if (stageOf(p, now) === null) return false;
    const closedAt = p.closedAt ? new Date(p.closedAt).getTime() : new Date(p.createdAt).getTime();
    return now.getTime() - closedAt <= RECENT_RESULT_DAYS * DAY_MS;
  }) ?? null;
}

export function readingMinutes(text: string | undefined): number {
  const words = (text ?? '').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

export function topicsWeakFirst(topics: TopicScore[]): TopicScore[] {
  return [...topics].sort((a, b) => Number(b.weak) - Number(a.weak) || a.percent - b.percent);
}

function finalScore(proc: HomeProcess): number {
  return Math.floor(proc.status === 'passed' ? proc.retest?.score ?? 0 : proc.firstScore ?? 0);
}

export function processView(proc: HomeProcess, testName: string, theme: WorkerTheme | null, contactEmail: string, now = new Date()): WorkerProcessView | null {
  const stage = stageOf(proc, now);
  if (!stage) return null;
  const opensAt = proc.retest?.scheduledAt ? new Date(proc.retest.scheduledAt) : undefined;
  const dueAt = proc.retest?.dueAt ? new Date(proc.retest.dueAt) : opensAt ? retestDueAt(opensAt, proc.settings) : undefined;
  const latestTopics = isQuizOnly(proc) ? proc.retest?.topics ?? [] : stage === 'not_passed' && proc.retest?.topics?.length ? proc.retest.topics : proc.topics ?? [];
  return {
    id: String(proc._id),
    testName,
    stage,
    kind: proc.kind ?? 'remedial',
    round: proc.round ?? 1,
    quizOnly: isQuizOnly(proc),
    firstScore: Math.round(proc.firstScore ?? 0),
    passMark: proc.settings.passMark,
    channel: proc.settings.channel,
    topics: topicsWeakFirst(latestTopics),
    lesson: proc.lesson && proc.lessonSentAt ? { minutes: readingMinutes(proc.lesson.text), opened: Boolean(proc.lessonOpenedAt), read: Boolean(proc.lessonReadAt) } : null,
    retest: { questionCount: itemCountOf(proc.retest) || proc.settings.retestQuestions, ...(opensAt && { opensAt }), ...(dueAt && { dueAt }) },
    ...(stage === 'passed' && { score: finalScore(proc) }),
    ...(stage === 'not_passed' && contactEmail && { contactEmail }),
    theme,
  };
}

export function historyOf(newestFirst: HomeProcess[], currentId: string | null, testNames: Map<string, string>): WorkerHistoryItem[] {
  return newestFirst
    .filter((p) => PASSED.includes(p.status) && String(p._id) !== currentId)
    .map((p) => ({
      id: String(p._id),
      testName: testNames.get(String(p.activityId)) ?? '',
      score: finalScore(p),
      date: p.closedAt ? new Date(p.closedAt) : new Date(p.createdAt),
    }));
}

export interface WorkerLessonView {
  name: string;
  language: LearningLanguage;
  testName: string;
  organization: string | null;
  stage: WorkerStage | null;
  title: string;
  text: string;
  read: boolean;
  minutes: number;
  keyPoints: string[];
  sources: { title: string; fromDocument: boolean }[];
  media: LessonMedia[];
  round: number;
  weakTopics: TopicScore[];
  retest: { opensAt?: Date; dueAt?: Date };
  theme: WorkerTheme | null;
}

export function lessonView(
  proc: HomeProcess & { language: LearningLanguage; lesson?: { title?: string; text?: string; keyPoints?: string[]; sources?: { documentId?: string; title: string }[]; media?: LessonMedia[] } | null },
  context: { name: string; language: LearningLanguage; testName: string; organization: string | null; theme: WorkerTheme | null; now: Date },
): WorkerLessonView {
  const view = processView(proc, context.testName, context.theme, '', context.now);
  return {
    name: context.name,
    language: context.language,
    testName: context.testName,
    organization: context.organization,
    stage: view?.stage ?? null,
    title: proc.lesson?.title ?? '',
    text: proc.lesson?.text ?? '',
    read: Boolean(proc.lessonReadAt),
    minutes: readingMinutes(proc.lesson?.text),
    keyPoints: proc.lesson?.keyPoints ?? [],
    sources: (proc.lesson?.sources ?? []).map((s) => ({ title: s.title, fromDocument: Boolean(s.documentId) })),
    media: proc.lesson?.media ?? [],
    round: proc.round ?? 1,
    weakTopics: topicsWeakFirst((proc.topics ?? []).filter((t) => t.weak)),
    retest: { ...(view?.retest.opensAt && { opensAt: view.retest.opensAt }), ...(view?.retest.dueAt && { dueAt: view.retest.dueAt }) },
    theme: context.theme,
  };
}

export interface TopicChange {
  topic: string;
  before: { correct: number; total: number } | null;
  after: { correct: number; total: number; percent: number; weak: boolean };
}

export interface WorkerResultView {
  name: string;
  language: LearningLanguage;
  testName: string;
  kind: 'retest' | 'first' | 'refresh';
  round: number;
  score: number;
  correct: number;
  total: number;
  passMark: number;
  date: Date;
  topics: TopicChange[];
  theme: WorkerTheme | null;
}

function counted(topics: TopicScore[] | undefined): { correct: number; total: number } | null {
  if (!topics?.length) return null;
  return { correct: topics.reduce((sum, t) => sum + t.correct, 0), total: topics.reduce((sum, t) => sum + t.total, 0) };
}

export function resultView(
  proc: HomeProcess & { language: LearningLanguage; answeredCount?: number },
  context: { name: string; language: LearningLanguage; testName: string; theme: WorkerTheme | null },
): WorkerResultView | null {
  if (!PASSED.includes(proc.status)) return null;
  const retest = proc.status === 'passed';
  const quizOnly = isQuizOnly(proc);
  const score = finalScore(proc);
  const answered = proc.answeredCount ?? 0;
  const totals = retest
    ? counted(proc.retest?.topics) ?? { correct: Math.round((score * itemCountOf(proc.retest)) / 100), total: itemCountOf(proc.retest) }
    : counted(proc.topics) ?? { correct: Math.round(((proc.firstScore ?? 0) * answered) / 100), total: answered };
  const before = new Map((proc.topics ?? []).map((t) => [t.topic, t]));
  const topics: TopicChange[] = retest
    ? (proc.retest?.topics ?? []).map((t) => {
        const first = quizOnly ? undefined : before.get(t.topic);
        return { topic: t.topic, before: first ? { correct: first.correct, total: first.total } : null, after: { correct: t.correct, total: t.total, percent: t.percent, weak: t.weak } };
      })
    : (proc.topics ?? []).map((t) => ({ topic: t.topic, before: null, after: { correct: t.correct, total: t.total, percent: t.percent, weak: t.weak } }));
  const finished = retest ? proc.retest?.finishedAt : undefined;
  return {
    name: context.name,
    language: context.language,
    testName: context.testName,
    kind: quizOnly ? 'refresh' : retest ? 'retest' : 'first',
    round: proc.round ?? 1,
    score,
    correct: totals.correct,
    total: totals.total,
    passMark: proc.settings.passMark,
    date: new Date(finished ?? proc.closedAt ?? proc.createdAt),
    topics: [...topics].sort((a, b) => Number(b.after.weak) - Number(a.after.weak) || a.after.percent - b.after.percent),
    theme: context.theme,
  };
}
