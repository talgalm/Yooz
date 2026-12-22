import type { Types } from 'mongoose';
import { Activity, Employee, Organization, Report, WeeklyActivity } from '../../models';
import { emailLanguageOf } from '../../utils/organizationLanguage';
import { audienceName, audienceOf, siteAudience, workersOf, WHOLE_COMPANY } from '../audience';
import { appBaseUrl, sendEmail } from '../email';
import { learningReportLink } from '../learning/processRunner';
import { isQuietTime } from '../learning/schedule';
import { namesByLanguage } from '../localNames';
import { getSmsProvider } from '../sms/smsProvider';
import { contactsOfSite } from '../siteContacts';
import { bySite, closingCutoff, missedList } from './deadline';
import { weeklyMissedMessage, weeklyReminderMessage } from './deadlineMessages';
import { workerEmailOf } from './notifyChannel';

const SWEEP_BATCH = 200;
const WORKER_FIELDS = { name: 1, email: 1, username: 1, phone: 1, language: 1, siteId: 1, departmentId: 1 };

function audienceWorkers(organizationId: Types.ObjectId, audience: string) {
  return Employee.find({ organizationId, username: { $type: 'string' }, disabledAt: null, ...workersOf(audience) }, WORKER_FIELDS).lean();
}

async function doneIdsOf(activityId: Types.ObjectId, employeeIds: Types.ObjectId[]): Promise<Set<string>> {
  const ids = await Report.distinct('employeeId', { activityId, completionStatus: 'completed', employeeId: { $in: employeeIds } });
  return new Set(ids.map(String));
}

export async function sendWeeklyReminder(weeklyId: string, now = new Date()): Promise<number> {
  const row = await WeeklyActivity.findOneAndUpdate(
    { _id: weeklyId, status: 'published', remindAt: { $lte: now }, dueAt: { $gt: now }, reminderSentAt: null },
    { $set: { reminderSentAt: now } },
    { new: true, projection: { organizationId: 1, audience: 1, activityId: 1, dueAt: 1 } },
  ).lean();
  if (!row?.activityId || !row.dueAt) return 0;
  const [organization, activity] = await Promise.all([
    Organization.findById(row.organizationId, { name: 1 }).lean(),
    Activity.findOne({ _id: row.activityId, status: 'live' }, { name: 1 }).lean(),
  ]);
  if (!organization || !activity) return 0;
  const workers = await audienceWorkers(row.organizationId, row.audience ?? WHOLE_COMPANY);
  const done = await doneIdsOf(row.activityId, workers.map((worker) => worker._id));
  const url = `${appBaseUrl()}/my`;
  const namesFor = namesByLanguage([organization.name, activity.name]);
  let sent = 0;
  for (const worker of workers) {
    if (done.has(String(worker._id))) continue;
    const nameOf = await namesFor(worker.language);
    const message = weeklyReminderMessage({ language: worker.language, workerName: worker.name, organization: nameOf(organization.name), activityName: nameOf(activity.name), dueAt: row.dueAt, url });
    const email = workerEmailOf(worker);
    const result = email
      ? await sendEmail({ to: [email], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' })
      : worker.phone
        ? await getSmsProvider().send(worker.phone, message.sms)
        : { success: false, error: 'no_contact' };
    if (result.success) sent += 1;
    else console.error('[weekly] reminder failed', String(worker._id), result.error);
  }
  await WeeklyActivity.updateOne({ _id: row._id }, { $set: { reminded: sent } });
  return sent;
}

export async function closeWeeklyWeek(weeklyId: string, now = new Date()): Promise<boolean> {
  const row = await WeeklyActivity.findOneAndUpdate(
    { _id: weeklyId, status: 'published', dueAt: { $lte: closingCutoff(now) }, closedAt: null },
    { $set: { closedAt: now } },
    { new: true, projection: { organizationId: 1, audience: 1, activityId: 1, dueAt: 1, reportMissed: 1 } },
  ).lean();
  if (!row) return false;
  const activity = row.activityId ? await Activity.findOne({ _id: row.activityId, status: 'live' }, { name: 1 }).lean() : null;
  if (!activity || !row.dueAt) return true;
  const audience = row.audience ?? WHOLE_COMPANY;
  const [organization, workers] = await Promise.all([
    Organization.findById(row.organizationId, { name: 1, contactEmail: 1, emailLanguage: 1, sites: 1 }).lean(),
    audienceWorkers(row.organizationId, audience),
  ]);
  const done = await doneIdsOf(activity._id, workers.map((worker) => worker._id));
  const missed = missedList(workers, done, (worker) => (organization ? audienceName(organization, audienceOf(worker)) : null));
  await WeeklyActivity.updateOne({ _id: row._id }, { $set: { missed: missed.length } });
  if (!row.reportMissed || missed.length === 0 || !organization) return true;
  let reported = false;
  for (const [siteId, siteWorkers] of bySite(workers)) {
    const to = contactsOfSite(organization, siteId || null);
    const siteMissed = missedList(siteWorkers, done, (worker) => audienceName(organization, audienceOf(worker)));
    if (to.length === 0 || siteMissed.length === 0) continue;
    const message = weeklyMissedMessage({
      language: emailLanguageOf(organization),
      organization: organization.name,
      unit: audience === WHOLE_COMPANY && siteId ? audienceName(organization, siteAudience(siteId)) : audienceName(organization, audience),
      activityName: activity.name,
      dueAt: row.dueAt,
      done: siteWorkers.length - siteMissed.length,
      total: siteWorkers.length,
      missed: siteMissed,
      url: learningReportLink(String(activity._id)),
    });
    const result = await sendEmail({ to, subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
    if (result.success) reported = true;
    else console.error('[weekly] missed report not sent', weeklyId, siteId, result.error);
  }
  if (reported) await WeeklyActivity.updateOne({ _id: row._id }, { $set: { reportedAt: now } });
  return true;
}

async function eachRow(filter: Record<string, unknown>, step: (id: string) => Promise<number | boolean>): Promise<number> {
  const rows = await WeeklyActivity.find(filter, { _id: 1 }).sort({ dueAt: 1 }).limit(SWEEP_BATCH).lean();
  let handled = 0;
  for (const row of rows) {
    try {
      handled += Number(await step(String(row._id)));
    } catch (err) {
      console.error('[weekly] deadline step failed', String(row._id), err);
    }
  }
  return handled;
}

export async function runWeeklyDeadlines(now = new Date()): Promise<{ reminded: number; closed: number }> {
  const reminded = isQuietTime(now)
    ? 0
    : await eachRow({ status: 'published', remindAt: { $lte: now }, dueAt: { $gt: now }, reminderSentAt: null }, (id) => sendWeeklyReminder(id, now));
  const closed = await eachRow({ status: 'published', dueAt: { $lte: closingCutoff(now) }, closedAt: null }, (id) => closeWeeklyWeek(id, now));
  return { reminded, closed };
}
