import { useEffect, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import type { Organization, WorkerLogin } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, ErrorBox, Field, Hint, Row, Segment, Segments, SelectInput, TextInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { fetchCompanyReport, saveCompanyReport, saveWorkerLogin, sendCompanyReportNow, type CompanyReport } from './companyApi';
import { texts } from './CompanyPeopleSettings.i18n';
import { CheckLine } from './CompanySchedule.styled';
import { dayMonthOf, hourLabel, timeOf, weekdayName, weekdayOf } from './scheduleFormat';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const INTERVALS = Array.from({ length: 13 }, (_, index) => index + 2);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREQUENCIES: CompanyReport['frequency'][] = ['daily', 'weekly', 'interval'];

export function SavedNote({ text }: { text: string }) {
  return (
    <Hint role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1f6f47', fontWeight: 600 }}>
      <CompanyIcon name="check" size={16} stroke={2.4} />
      {text}
    </Hint>
  );
}

export function WorkerLoginCard({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const [login, setLogin] = useState<WorkerLogin>(company.workerLogin ?? 'email');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);

  const choose = async (next: WorkerLogin) => {
    if (next === login) return;
    const previous = login;
    setLogin(next);
    setSaved(false);
    setError(false);
    try {
      await saveWorkerLogin(company._id, next);
      await onChanged();
      setSaved(true);
    } catch {
      setLogin(previous);
      setError(true);
    }
  };

  return (
    <Card style={{ padding: 24, gap: 14 }}>
      <div>
        <CardTitle>{t.loginTitle}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.loginHint}</Hint>
      </div>
      <Row>
        <Segments role="radiogroup" aria-label={t.loginTitle}>
          {(['email', 'phone'] as const).map((option) => (
            <Segment key={option} type="button" role="radio" aria-checked={login === option} $active={login === option} onClick={() => void choose(option)}>
              {option === 'email' ? t.loginEmail : t.loginPhone}
            </Segment>
          ))}
        </Segments>
        {login === 'phone' && <Hint>{t.loginPhoneNote}</Hint>}
        {saved && <SavedNote text={t.saved} />}
      </Row>
      {error && <ErrorBox>{t.failed}</ErrorBox>}
    </Card>
  );
}

type ReportDraft = Omit<CompanyReport, 'nextSendAt' | 'lastSentAt'>;

const draftOf = (report: CompanyReport): ReportDraft => ({
  enabled: report.enabled,
  recipients: report.recipients,
  frequency: report.frequency,
  dayOfWeek: report.dayOfWeek ?? 0,
  intervalDays: report.intervalDays ?? 3,
  scheduleHour: report.scheduleHour,
});

export function CompanyReportCard({ companyId }: { companyId: string }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [report, setReport] = useState<CompanyReport | null>(null);
  const [draft, setDraft] = useState<ReportDraft | null>(null);
  const [recipientsText, setRecipientsText] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCompanyReport(companyId).then(({ report: loaded }) => {
      setReport(loaded);
      setDraft(draftOf(loaded));
      setRecipientsText(loaded.recipients.join(', '));
    }).catch(() => setError(t.failed));
  }, [companyId, t.failed]);

  if (!draft || !report) return error ? <ErrorBox>{error}</ErrorBox> : null;

  const recipients = recipientsText.split(/[\s,;]+/).map((r) => r.trim().toLowerCase()).filter(Boolean);
  const dirty = JSON.stringify({ ...draft, recipients }) !== JSON.stringify(draftOf(report));
  const change = (next: Partial<ReportDraft>) => {
    setDraft({ ...draft, ...next });
    setState('idle');
    setError(null);
  };
  const when = (iso: string) => `${weekdayOf(iso, locale)} ${dayMonthOf(iso, locale)}, ${timeOf(iso, locale)}`;

  const save = async () => {
    if (recipients.some((r) => !EMAIL_RE.test(r))) return setError(t.badRecipients);
    if (draft.enabled && recipients.length === 0) return setError(t.needRecipients);
    setState('saving');
    try {
      const { report: next } = await saveCompanyReport(companyId, { ...draft, recipients });
      setReport(next);
      setDraft(draftOf(next));
      setRecipientsText(next.recipients.join(', '));
      setState('saved');
    } catch {
      setError(t.failed);
      setState('idle');
    }
  };

  const sendNow = async () => {
    setState('sending');
    setError(null);
    try {
      const { report: next } = await sendCompanyReportNow(companyId);
      setReport(next);
      setState('sent');
    } catch {
      setError(t.sendFailed);
      setState('idle');
    }
  };

  return (
    <Card style={{ padding: 24, gap: 16 }}>
      <div>
        <CardTitle>{t.reportTitle}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.reportHint}</Hint>
      </div>
      <CheckLine>
        <input type="checkbox" checked={draft.enabled} onChange={(e) => change({ enabled: e.target.checked })} />
        {t.reportOn}
      </CheckLine>
      <Field>
        {t.recipients}
        <TextInput dir="ltr" value={recipientsText} placeholder={t.recipientsHint} onChange={(e) => { setRecipientsText(e.target.value); setState('idle'); setError(null); }} />
      </Field>
      <Row style={{ alignItems: 'flex-end', gap: 14 }}>
        <Field>
          {t.frequency}
          <Segments role="radiogroup" aria-label={t.frequency}>
            {FREQUENCIES.map((frequency) => (
              <Segment key={frequency} type="button" role="radio" aria-checked={draft.frequency === frequency} $active={draft.frequency === frequency} onClick={() => change({ frequency })}>
                {t[frequency]}
              </Segment>
            ))}
          </Segments>
        </Field>
        {draft.frequency === 'weekly' && (
          <Field>
            {t.day}
            <SelectInput value={draft.dayOfWeek} onChange={(e) => change({ dayOfWeek: Number(e.target.value) })} style={{ width: 'auto' }}>
              {DAYS.map((day) => <option key={day} value={day}>{weekdayName(day, locale)}</option>)}
            </SelectInput>
          </Field>
        )}
        {draft.frequency === 'interval' && (
          <Field>
            {t.everyDays}
            <SelectInput value={draft.intervalDays} onChange={(e) => change({ intervalDays: Number(e.target.value) })} style={{ width: 'auto' }}>
              {INTERVALS.map((days) => <option key={days} value={days}>{t.days(days)}</option>)}
            </SelectInput>
          </Field>
        )}
        <Field>
          {t.hour}
          <SelectInput value={draft.scheduleHour} onChange={(e) => change({ scheduleHour: Number(e.target.value) })} style={{ width: 'auto' }}>
            {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
          </SelectInput>
        </Field>
      </Row>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="button" $variant="primary" disabled={!dirty || state === 'saving'} onClick={() => void save()}>
          {state === 'saving' ? t.saving : t.save}
        </Button>
        <Button type="button" disabled={report.recipients.length === 0 || dirty || state === 'sending'} onClick={() => void sendNow()}>
          <CompanyIcon name="mail" size={16} />
          {state === 'sending' ? t.sending : t.sendNow}
        </Button>
        {state === 'saved' && <SavedNote text={t.saved} />}
        {state === 'sent' && <SavedNote text={t.sent} />}
      </Row>
      {(report.nextSendAt || report.lastSentAt) && (
        <Hint>
          {[report.nextSendAt && t.next(when(report.nextSendAt)), report.lastSentAt && t.last(when(report.lastSentAt))].filter(Boolean).join(' · ')}
        </Hint>
      )}
    </Card>
  );
}
