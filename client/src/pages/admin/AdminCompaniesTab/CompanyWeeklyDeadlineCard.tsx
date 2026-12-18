import { useState } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, ErrorBox, Hint, Row } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { texts } from './WeeklyDeadline.i18n';
import { WeeklyDeadlineFields } from './WeeklyDeadlineFields';
import { DEFAULT_WEEKLY_DEADLINE, sameDeadline, saveCompanyWeeklyDeadline, type WeeklyDeadline } from './weeklyDeadlineApi';

export default function CompanyWeeklyDeadlineCard({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const stored = company.weeklyDeadline ?? DEFAULT_WEEKLY_DEADLINE;
  const [draft, setDraft] = useState<WeeklyDeadline>(stored);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = !sameDeadline(draft, stored);

  const change = (next: WeeklyDeadline) => {
    setDraft(next);
    setSaved(false);
    setError(null);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await saveCompanyWeeklyDeadline(company._id, draft);
      await onChanged();
      setSaved(true);
    } catch {
      setError(t.failed);
    }
    setBusy(false);
  };

  return (
    <Card style={{ padding: 24, gap: 14 }}>
      <div>
        <CardTitle>{t.cardTitle}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.cardHint}</Hint>
      </div>
      <WeeklyDeadlineFields value={draft} contactEmail={company.contactEmail ?? ''} onChange={change} />
      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="button" $variant="primary" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? t.saving : t.save}
        </Button>
        {dirty && !busy && <Button type="button" $variant="quiet" onClick={() => change(stored)}>{t.discard}</Button>}
        {dirty && <Hint>{t.unsaved}</Hint>}
        {saved && !dirty && (
          <Hint role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1f6f47', fontWeight: 600 }}>
            <CompanyIcon name="check" size={16} stroke={2.4} />
            {t.saved}
          </Hint>
        )}
      </Row>
    </Card>
  );
}
