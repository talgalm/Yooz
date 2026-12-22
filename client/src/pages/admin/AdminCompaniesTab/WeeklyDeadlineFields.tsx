import { useTranslations } from '../../../context/LanguageContext';
import { Hint, Row } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { Switch } from './CompanySchedule';
import { LinkButton, StepRow } from './CompanySchedule.styled';
import NumberCombo from './NumberCombo';
import { dayMonthOf, timeOf, weekdayOf } from './scheduleFormat';
import { texts } from './WeeklyDeadline.i18n';
import type { PastWeek } from './weeklyApi';
import { MAX_DAYS_TO_COMPLETE, MAX_REMINDER_HOURS, type WeeklyDeadline } from './weeklyDeadlineApi';

const DAY_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 14];
const HOUR_OPTIONS = [0, 2, 4, 8, 12, 24, 48, 72];

function RecipientsNote({ recipients, t }: { recipients: string[] | null; t: typeof texts.he }) {
  if (recipients === null) return <Hint>{t.sitesNote}</Hint>;
  if (recipients.length === 0) return <Hint style={{ color: '#a93226', fontWeight: 600 }}>{t.noContact}</Hint>;
  return <Hint><bdi>{t.contactNote(recipients.join(', '))}</bdi></Hint>;
}

export function WeeklyDeadlineFields({ value, recipients, onChange }: { value: WeeklyDeadline; recipients: string[] | null; onChange: (next: WeeklyDeadline) => void }) {
  const t = useTranslations(texts);
  const open = value.daysToComplete > 0;
  const change = (patch: Partial<WeeklyDeadline>) => onChange({ ...value, ...patch });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Row style={{ gap: 10 }}>
        <Hint>{t.daysLabel}</Hint>
        <NumberCombo
          label={t.daysLabel}
          value={value.daysToComplete}
          min={0}
          max={MAX_DAYS_TO_COMPLETE}
          options={DAY_OPTIONS.map((days) => ({ value: days, label: days === 0 ? t.noDeadlineOption : String(days) }))}
          onCommit={(daysToComplete) => change({ daysToComplete })}
        />
        <Hint>{t.daysWord}</Hint>
        {open && (
          <>
            <Hint>{t.reminderLabel}</Hint>
            <NumberCombo
              label={t.reminderLabel}
              value={value.reminderHoursBefore}
              min={0}
              max={MAX_REMINDER_HOURS}
              options={HOUR_OPTIONS.map((hours) => ({ value: hours, label: hours === 0 ? t.noReminderOption : String(hours) }))}
              onCommit={(reminderHoursBefore) => change({ reminderHoursBefore })}
            />
            <Hint>{t.hoursWord}</Hint>
          </>
        )}
      </Row>
      {open && <Switch checked={value.reportMissed} label={t.reportMissed} onChange={(reportMissed) => change({ reportMissed })} />}
      <Hint>{open ? t.closesNote(value.daysToComplete) : t.noDeadlineNote}</Hint>
      {open && value.reportMissed && <RecipientsNote recipients={recipients} t={t} />}
    </div>
  );
}

export function PlanDeadline({ own, company, recipients, onChange }: { own: WeeklyDeadline | null; company: WeeklyDeadline; recipients: string[] | null; onChange: (next: WeeklyDeadline | null) => void }) {
  const t = useTranslations(texts);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
      <StepRow>
        <span className="word">{t.planLabel}</span>
        {!own && (
          <span className="word">
            <strong>{t.summary(company)}</strong>
            {` · ${t.companyDefault}`}
          </span>
        )}
        <LinkButton type="button" onClick={() => onChange(own ? null : company)}>{own ? t.useCompany : t.customize}</LinkButton>
      </StepRow>
      {own && <WeeklyDeadlineFields value={own} recipients={recipients} onChange={onChange} />}
    </div>
  );
}

export function WeekDeadline({ week, locale }: { week: PastWeek; locale: string }) {
  const t = useTranslations(texts);
  if (week.status !== 'published' || !week.dueAt) return null;
  const when = `${weekdayOf(week.dueAt, locale)} ${dayMonthOf(week.dueAt, locale)}, ${timeOf(week.dueAt, locale)}`;
  const parts = week.closed
    ? [t.closedOn(when), typeof week.missed === 'number' ? t.missedCount(week.missed) : '', week.reported ? t.reported : '']
    : [t.dueBy(when), typeof week.reminded === 'number' ? t.reminded(week.reminded) : ''];
  return (
    <span className="note" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <CompanyIcon name="clock" size={13} />
      <bdi>{parts.filter(Boolean).join(' · ')}</bdi>
    </span>
  );
}
