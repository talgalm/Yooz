import { formatDate, outgoingMessage, type OutgoingMessage } from '../learning/messages';
import type { LearningLanguage } from '../learning/types';
import { textsFor } from '../messageTexts';
import { firstInOneUnit } from '../sms/smsUnits';
import { MISSED_LISTED, type MissedWorker } from './deadline';

export function weeklyReminderMessage(input: { language: LearningLanguage; workerName: string; organization: string; activityName: string; dueAt: Date; url: string }): OutgoingMessage {
  const t = textsFor(input.language);
  const when = formatDate(input.dueAt, input.language);
  return outgoingMessage(
    input.language,
    t.weekly.reminder.subject(input.activityName, when),
    [t.hey(input.workerName), t.weekly.reminder.stillWaiting(input.activityName, input.organization), t.weekly.reminder.until(when), t.weekly.fewMinutes],
    firstInOneUnit([t.weekly.reminder.sms.named(input.organization, input.url), t.weekly.reminder.sms.plain(input.url)]),
    { label: t.weekly.button, url: input.url },
  );
}

export interface MissedSummary {
  language: LearningLanguage;
  organization: string;
  unit: string | null;
  activityName: string;
  dueAt: Date;
  done: number;
  total: number;
  missed: MissedWorker[];
  url: string;
}

function listed(missed: MissedWorker[]): string[] {
  return missed.slice(0, MISSED_LISTED).map((worker) => `- ${worker.name}${worker.unit ? ` (${worker.unit})` : ''}`);
}

export function weeklyMissedMessage(input: MissedSummary): OutgoingMessage {
  const t = textsFor(input.language).weekly.missed;
  const place = input.unit ? `${input.organization}, ${input.unit}` : input.organization;
  const when = formatDate(input.dueAt, input.language);
  const count = input.missed.length;
  const more = count - Math.min(count, MISSED_LISTED);
  const subject = t.subject(count, place);
  const lines = [
    t.closed(input.activityName, place, when),
    t.didIt(input.done, input.total, count),
    ...listed(input.missed),
    ...(more > 0 ? [t.more(more)] : []),
  ];
  return outgoingMessage(input.language, subject, lines, subject, { label: t.button, url: input.url });
}
