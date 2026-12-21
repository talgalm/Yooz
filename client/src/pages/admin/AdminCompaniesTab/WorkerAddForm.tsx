import { useState, type FormEvent } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { LANGS } from '../../../utils/languages';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, ErrorBox, Field, Hint, Segment, Segments, TextInput } from '../AdminAiAgentTab/styled';
import { addWorker, errorCodeOf } from './companyApi';
import { texts } from './WorkerAddForm.i18n';

const Form = styled('form')({
  display: 'grid',
  gap: 14,
  padding: 18,
  borderRadius: 12,
  border: '1px solid #ecebf4',
  background: '#faf9fd',
});

const Fields = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
  gap: 12,
});

const Actions = styled('div')({ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' });

const EMPTY = { name: '', phone: '', email: '' };

const ERROR_CODES = ['invalid_name', 'invalid_email', 'invalid_phone', 'contact_required', 'invalid_language', 'invalid_placement', 'email_taken', 'phone_taken', 'contact_taken'] as const;
type ErrorCode = (typeof ERROR_CODES)[number];
const isErrorCode = (code: string): code is ErrorCode => (ERROR_CODES as readonly string[]).includes(code);

export default function WorkerAddForm({ company, siteId, departmentId, place, onAdded, onCancel }: { company: Organization; siteId: string; departmentId?: string; place: string; onAdded: (name: string) => Promise<void>; onCancel: () => void }) {
  const t = useTranslations(texts);
  const [values, setValues] = useState(EMPTY);
  const [language, setLanguage] = useState<string>(company.workerLanguage ?? 'he');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof EMPTY, value: string) => setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!values.name.trim()) {
      setError(t.error_invalid_name);
      return;
    }
    if (!values.phone.trim() && !values.email.trim()) {
      setError(t.error_contact_required);
      return;
    }
    setSaving(true);
    try {
      await addWorker(company._id, { ...values, language, siteId, ...(departmentId && { departmentId }) });
      await onAdded(values.name.trim());
      setValues(EMPTY);
    } catch (err) {
      const code = errorCodeOf(err);
      setError(isErrorCode(code) ? t[`error_${code}`] : t.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Form onSubmit={(event) => void submit(event)} noValidate aria-label={t.title}>
      <Fields>
        <Field>
          {t.name}
          <TextInput value={values.name} maxLength={80} autoFocus onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field>
          {t.phone}
          <TextInput type="tel" dir="ltr" value={values.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field>
          {t.email}
          <TextInput type="email" dir="ltr" value={values.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
      </Fields>
      {LANGS.length > 1 && (
        <Field as="div">
          {t.language}
          <Segments role="radiogroup" aria-label={t.language}>
            {LANGS.map((each) => (
              <Segment key={each.code} type="button" role="radio" aria-checked={language === each.code} $active={language === each.code} lang={each.code} onClick={() => setLanguage(each.code)}>{each.label}</Segment>
            ))}
          </Segments>
        </Field>
      )}
      <Hint>{t.contactHint} {t.placedIn(place)}</Hint>
      {error && <ErrorBox role="alert">{error}</ErrorBox>}
      <Actions>
        <Button type="submit" $variant="primary" disabled={saving}>{saving ? t.saving : t.save}</Button>
        <Button type="button" $variant="quiet" disabled={saving} onClick={onCancel}>{t.cancel}</Button>
      </Actions>
    </Form>
  );
}
