import { DEFAULT_LANG } from '../../utils/languages';
import { formatDate, outgoingMessage, type OutgoingMessage } from '../learning/messages';
import { firstInOneUnit } from '../sms/smsUnits';
import type { LearningLanguage } from '../learning/types';
import { textsFor } from '../messageTexts';

export function newWeeklyMessage(input: { language: LearningLanguage; workerName: string; organization: string; activityName: string; url: string }): OutgoingMessage {
  const t = textsFor(input.language);
  const subject = t.weekly.newActivity.subject(input.activityName);
  const lines = [t.hey(input.workerName), t.weekly.newActivity.published(input.organization, input.activityName), t.weekly.fewMinutes];
  const sms = firstInOneUnit([t.weekly.newActivity.sms.named(input.organization, input.url), t.weekly.newActivity.sms.plain(input.url)]);
  return outgoingMessage(input.language, subject, lines, sms, { label: t.weekly.button, url: input.url });
}

export function weeklyFailedMessage(input: { organization: string; unit: string | null; when: Date; reason: string; attempts: number; url: string; language?: LearningLanguage }): OutgoingMessage {
  const language = input.language ?? DEFAULT_LANG;
  const t = textsFor(language).weekly.failed;
  const place = input.unit ? `${input.organization}, ${input.unit}` : input.organization;
  const subject = t.subject(place);
  const lines = [
    t.notBuilt(place, formatDate(input.when, language)),
    t.reason(t.reasons[input.reason] ?? t.unknownReason),
    t.tried(input.attempts),
  ];
  return outgoingMessage(language, subject, lines, `${subject} ${input.url}`, { label: t.button, url: input.url });
}

export function failureAlertGroups(ownerEmail: string | undefined, adminEmail: string | undefined, language: LearningLanguage): { to: string[]; language: LearningLanguage }[] {
  const recipients = [
    ...(ownerEmail ? [{ email: ownerEmail, language }] : []),
    ...(adminEmail && adminEmail !== ownerEmail ? [{ email: adminEmail, language: DEFAULT_LANG }] : []),
  ];
  const languages = [...new Set(recipients.map((recipient) => recipient.language))];
  return languages.map((each) => ({ to: recipients.filter((recipient) => recipient.language === each).map((recipient) => recipient.email), language: each }));
}
