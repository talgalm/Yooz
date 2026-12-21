import type { HydratedDocument, Types } from 'mongoose';
import crypto from 'crypto';
import { Resend } from 'resend';
import { Activity, Report, type IActivity } from '../models';
import { REPORT_INTERVAL_DAYS, type IScheduledReport } from '../models/Activity';
import { RESEND_API_KEY, EMAIL_FROM } from '../config';
import { buildAnalyticsWorkbookBuffer, type ExportActivity, type ExportReport } from '../utils/analyticsExcelExport';
import { israelDayString, israelHour, israelDayOfWeek, israelDaysBetween } from '../utils/israelTime';
import { runCompanyReports } from './companyReports';
import { claimPeriod, hourOf, onlyLeader } from './leases';
import { runLearningSweep } from './learning/processRunner';
import { runWeeklySweep } from './weekly/weeklyRunner';
import { runWeeklyDeadlines } from './weekly/deadlineRunner';

const REPORT_TYPE_LABELS: Record<string, string> = {
  executive: 'דוח מנהלים מלא',
  participants: 'דוח משתתפים',
  scores: 'דוח ציונים',
  progress: 'דוח התקדמות',
};

export function computeReportsSnapshot(reports: ExportReport[]): string {
  const summary = reports
    .map((r) => `${r.participantName}|${r.completionStatus ?? ''}|${r.data?.totalScore ?? 0}|${r.sessionCompletedAt ?? ''}`)
    .sort()
    .join('\n');
  return crypto.createHash('sha256').update(summary).digest('hex');
}

export function sameIsraelHour(a: Date, b: Date): boolean {
  return israelDayString(a) === israelDayString(b) && israelHour(a) === israelHour(b);
}

type ScheduleFields = Pick<IScheduledReport, 'frequency' | 'dayOfWeek' | 'intervalDays' | 'scheduleHour' | 'lastSentAt'>;

const ONE_HOUR_MS = 60 * 60_000;
const LOOKAHEAD_HOURS = 24 * (REPORT_INTERVAL_DAYS.max + 1);
const HOURLY_SWEEP = 'hourly-sweep';
const HOURLY_SWEEP_CHECK_MS = 60_000;

export function scheduleSkipReason(settings: ScheduleFields, now: Date): string | null {
  const currentHour = israelHour(now);
  if (settings.scheduleHour !== currentHour) {
    return `scheduled for hour ${settings.scheduleHour}, current Israel hour is ${currentHour}`;
  }
  if (settings.lastSentAt && sameIsraelHour(settings.lastSentAt, now)) {
    return `already sent within this Israel hour (lastSentAt=${settings.lastSentAt.toISOString()})`;
  }
  if (settings.frequency === 'weekly' && settings.dayOfWeek !== israelDayOfWeek(now)) {
    return `scheduled for day-of-week ${settings.dayOfWeek}, today is ${israelDayOfWeek(now)}`;
  }
  if (settings.frequency === 'interval' && settings.lastSentAt) {
    const everyDays = settings.intervalDays ?? REPORT_INTERVAL_DAYS.default;
    const daysSinceLast = israelDaysBetween(settings.lastSentAt, now);
    if (daysSinceLast < everyDays) return `sent every ${everyDays} days, last sent ${daysSinceLast} day(s) ago`;
  }
  return null;
}

export function nextScheduledSend(settings: ScheduleFields, now = new Date()): Date | null {
  const nextHour = now.getTime() - (now.getTime() % ONE_HOUR_MS) + ONE_HOUR_MS;
  for (let hour = 0; hour < LOOKAHEAD_HOURS; hour += 1) {
    const at = new Date(nextHour + hour * ONE_HOUR_MS);
    if (scheduleSkipReason(settings, at) === null) return at;
  }
  return null;
}

export async function sendScheduledReportNow(activity: HydratedDocument<IActivity>): Promise<{ resendId?: string }> {
  const settings = activity.scheduledReport;
  if (!settings) throw new Error('No scheduledReport configured for this activity');
  if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY is not configured');
  if (settings.recipients.length === 0) throw new Error('No recipients configured');

  const reports = await Report.find({ activityId: activity._id }).lean();
  const buffer = await buildAnalyticsWorkbookBuffer(
    activity as unknown as ExportActivity,
    reports as ExportReport[],
    settings.reportType,
  );
  const label = REPORT_TYPE_LABELS[settings.reportType] || settings.reportType;
  const safeName = activity.name.replace(/[^a-zA-Z0-9֐-׿]/g, '_');
  const fileName = `${safeName}_${settings.reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`;

  const resend = new Resend(RESEND_API_KEY);
  const { data, error } = await resend.emails.send({
    from: EMAIL_FROM,
    to: settings.recipients,
    subject: `${label} - ${activity.name}`,
    text: `מצורף ${label} עבור הפעילות "${activity.name}" (קוד: ${activity.code}).`,
    attachments: [{ filename: fileName, content: buffer }],
  });
  if (error) throw new Error(error.message || 'Resend send failed');

  settings.lastSentAt = new Date();
  settings.lastSentSnapshot = computeReportsSnapshot(reports as ExportReport[]);
  await activity.save();

  return { resendId: data?.id };
}

async function claimScheduledSend(activityId: Types.ObjectId, previous: Date | undefined, now: Date): Promise<boolean> {
  const claimed = await Activity.updateOne({ _id: activityId, 'scheduledReport.enabled': true, 'scheduledReport.lastSentAt': previous ?? null }, { $set: { 'scheduledReport.lastSentAt': now } });
  return claimed.modifiedCount > 0;
}

async function releaseScheduledSend(activityId: Types.ObjectId, previous: Date | undefined, now: Date): Promise<void> {
  await Activity.updateOne({ _id: activityId, 'scheduledReport.lastSentAt': now }, previous ? { $set: { 'scheduledReport.lastSentAt': previous } } : { $unset: { 'scheduledReport.lastSentAt': 1 } });
}

export async function runScheduledReports(options: { verbose?: boolean } = {}): Promise<number> {
  const { verbose = false } = options;
  const now = new Date();
  let sent = 0;

  const candidates = await Activity.find({ 'scheduledReport.enabled': true });
  if (verbose) console.log(`[scheduledReports] ${candidates.length} activity/activities have automated reports enabled`);

  for (const activity of candidates) {
    const settings = activity.scheduledReport;
    if (!settings) continue;
    try {
      const skipReason = scheduleSkipReason(settings, now);
      if (skipReason) {
        if (verbose) console.log(`[scheduledReports] skip ${activity.code}: ${skipReason}`);
        continue;
      }

      if (settings.skipIfUnchanged && settings.lastSentSnapshot) {
        const reports = await Report.find({ activityId: activity._id }).lean();
        const snapshot = computeReportsSnapshot(reports as ExportReport[]);
        if (snapshot === settings.lastSentSnapshot) {
          console.log(`[scheduledReports] skip ${activity.code}: no change since last send`);
          continue;
        }
      }

      const previous = settings.lastSentAt;
      if (!(await claimScheduledSend(activity._id, previous, now))) continue;
      await sendScheduledReportNow(activity).catch(async (err: unknown) => {
        await releaseScheduledSend(activity._id, previous, now).catch(() => undefined);
        throw err;
      });
      sent++;
      console.log(`[scheduledReports] sent ${settings.reportType} report for ${activity.code} to ${settings.recipients.length} recipient(s)`);
    } catch (err) {
      console.error('[scheduledReports] failed for activity', activity.code, err);
    }
  }
  if (sent > 0 || verbose) console.log(`[scheduledReports] sweep complete: checked ${candidates.length}, sent ${sent} report(s)`);
  return sent;
}

export function startScheduledReportsScheduler(): void {
  const run = () => runScheduledReports()
    .catch((err) => console.error('[scheduledReports] sweep crashed', err))
    .then(() => runLearningSweep())
    .catch((err) => console.error('[learning] sweep crashed', err))
    .then(() => runWeeklySweep())
    .catch((err) => console.error('[weekly] sweep crashed', err))
    .then(() => runWeeklyDeadlines())
    .catch((err) => console.error('[weekly] deadline sweep crashed', err))
    .then(() => runCompanyReports())
    .catch((err) => console.error('[companyReports] sweep crashed', err));
  const tick = onlyLeader(async () => {
    if (await claimPeriod(HOURLY_SWEEP, hourOf(new Date()))) await run();
  });
  setInterval(tick, HOURLY_SWEEP_CHECK_MS).unref();
  tick();
  console.log('[scheduledReports] hourly sweep started: the leader instance runs it once in each hour, checking every minute');
}
