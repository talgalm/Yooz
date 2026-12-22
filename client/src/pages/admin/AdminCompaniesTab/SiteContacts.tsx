import { useState, type FormEvent } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import type { CompanySite, Organization, SiteContact } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, ErrorBox, Field, Hint, IconButton, Row, TextInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { saveSiteContacts } from './companyApi';
import { texts } from './SiteContacts.i18n';
import { ContactRow, ContactRows, ContactWarning, SetupCard } from './SiteContacts.styled';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CONTACTS = 10;
const BLANK: SiteContact = { name: '', email: '' };

type Texts = typeof texts.he;

const filled = (rows: SiteContact[]): SiteContact[] =>
  rows.filter((row) => row.name.trim() || row.email.trim()).map((row) => ({ name: row.name.trim(), email: row.email.trim().toLowerCase() }));
const isBad = (row: SiteContact): boolean => Boolean(row.name.trim() || row.email.trim()) && !EMAIL_RE.test(row.email.trim());
const startRows = (contacts: SiteContact[] | undefined): SiteContact[] => (contacts && contacts.length > 0 ? contacts.map((c) => ({ name: c.name, email: c.email })) : [BLANK]);
const sameContacts = (rows: SiteContact[], stored: SiteContact[]): boolean => JSON.stringify(filled(rows)) === JSON.stringify(filled(stored));

function ContactsEditor({ rows, showErrors, t, onChange }: { rows: SiteContact[]; showErrors: boolean; t: Texts; onChange: (rows: SiteContact[]) => void }) {
  const set = (index: number, patch: Partial<SiteContact>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const remove = (index: number) => onChange(rows.length === 1 ? [BLANK] : rows.filter((_, i) => i !== index));
  return (
    <ContactRows>
      {rows.map((row, index) => {
        const bad = showErrors && isBad(row);
        const empty = !row.name && !row.email;
        return (
          <ContactRow key={index}>
            <Field>
              {t.name}
              <TextInput value={row.name} maxLength={80} placeholder={t.namePlaceholder} onChange={(e) => set(index, { name: e.target.value })} />
            </Field>
            <Field>
              {t.email}
              <TextInput type="email" dir="ltr" value={row.email} aria-invalid={bad} placeholder="name@company.co.il" style={bad ? { borderColor: '#a93226' } : undefined} onChange={(e) => set(index, { email: e.target.value })} />
            </Field>
            <IconButton type="button" aria-label={t.remove(row.name.trim() || row.email.trim() || t.contact)} disabled={rows.length === 1 && empty} onClick={() => remove(index)}>
              <CompanyIcon name="trash" size={15} />
            </IconButton>
          </ContactRow>
        );
      })}
      {rows.length < MAX_CONTACTS && (
        <Button type="button" $variant="quiet" $small onClick={() => onChange([...rows, BLANK])}>
          <CompanyIcon name="plus" size={15} />
          {t.add}
        </Button>
      )}
    </ContactRows>
  );
}

export function SiteContactsStep({ companyId, siteId, siteName, onDone }: { companyId: string; siteId: string; siteName: string; onDone: () => Promise<void> }) {
  const t = useTranslations(texts);
  const [rows, setRows] = useState<SiteContact[]>([BLANK]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  const finish = async () => {
    setBusy(true);
    await onDone();
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (rows.some(isBad)) {
      setShowErrors(true);
      setError(t.badEmail);
      return;
    }
    const contacts = filled(rows);
    if (contacts.length === 0) return finish();
    setBusy(true);
    setError(null);
    try {
      await saveSiteContacts(companyId, siteId, contacts);
      await onDone();
    } catch {
      setError(t.failed);
      setBusy(false);
    }
  };

  return (
    <SetupCard noValidate onSubmit={(e) => void save(e)}>
      <b>{t.stepTitle(siteName)}</b>
      <Hint>{`${t.stepBody} ${t.stepLater}`}</Hint>
      <ContactsEditor rows={rows} showErrors={showErrors} t={t} onChange={setRows} />
      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="submit" $variant="primary" disabled={busy}>{busy ? t.saving : t.saveAndContinue}</Button>
        <Button type="button" $variant="quiet" disabled={busy} onClick={() => void finish()}>{t.skip}</Button>
      </Row>
    </SetupCard>
  );
}

export default function SiteSettings({ company, site, onChanged }: { company: Organization; site: CompanySite; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const stored = site.contacts ?? [];
  const [rows, setRows] = useState<SiteContact[]>(() => startRows(stored));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saved, setSaved] = useState(false);
  const dirty = !sameContacts(rows, stored);

  const change = (next: SiteContact[]) => {
    setRows(next);
    setSaved(false);
  };

  const discard = () => {
    setRows(startRows(stored));
    setShowErrors(false);
    setError(null);
  };

  const save = async () => {
    if (busy) return;
    if (rows.some(isBad)) {
      setShowErrors(true);
      setError(t.badEmail);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { contacts } = await saveSiteContacts(company._id, site._id, filled(rows));
      setRows(startRows(contacts));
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
        <CardTitle>{t.settingsTitle}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.settingsBody}</Hint>
      </div>
      <ContactsEditor rows={rows} showErrors={showErrors} t={t} onChange={change} />
      {stored.length === 0 && !dirty && <ContactWarning>{company.contactEmail ? t.fallback(company.contactEmail) : t.none}</ContactWarning>}
      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="button" $variant="primary" disabled={busy || !dirty} onClick={() => void save()}>{busy ? t.saving : t.save}</Button>
        {dirty && !busy && <Button type="button" $variant="quiet" onClick={discard}>{t.discard}</Button>}
        {saved && !dirty && (
          <Hint style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CompanyIcon name="check" size={14} />
            {t.saved}
          </Hint>
        )}
      </Row>
    </Card>
  );
}
