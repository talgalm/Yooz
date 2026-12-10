import { useState, type FormEvent } from 'react';
import { useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { requestPersonalLink } from './learningAreaApi';
import { texts } from './LearningAreaPage.i18n';
import { CardTitle, EmailInput, ErrorLine, FieldLabel, FormCard, Meta, Primary, SentNote } from './styled';

type SendState = 'idle' | 'sending' | 'sent' | 'invalid' | 'limited' | 'failed';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function stateFor(err: unknown): SendState {
  if (err instanceof HttpError && err.status === 400) return 'invalid';
  if (err instanceof HttpError && err.status === 429) return 'limited';
  return 'failed';
}

export default function ResendLinkForm({ title }: { title?: string }) {
  const t = useTranslations(texts);
  const [email, setEmail] = useState('');
  const [state, setState] = useState<SendState>('idle');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(email.trim())) {
      setState('invalid');
      return;
    }
    setState('sending');
    try {
      await requestPersonalLink(email.trim());
      setState('sent');
    } catch (err) {
      setState(stateFor(err));
    }
  };

  const error = state === 'invalid' ? t.linkInvalid : state === 'limited' ? t.linkLimited : state === 'failed' ? t.linkFailed : '';

  return (
    <FormCard onSubmit={submit} noValidate>
      {title && <CardTitle>{title}</CardTitle>}
      <Meta>{t.linkLead}</Meta>
      <FieldLabel htmlFor="learning-link-email">{t.emailLabel}</FieldLabel>
      <EmailInput
        id="learning-link-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        dir="ltr"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          if (state !== 'sending') setState('idle');
        }}
      />
      {error && <ErrorLine role="alert">{error}</ErrorLine>}
      {state === 'sent' ? (
        <SentNote role="status">{t.linkSent}</SentNote>
      ) : (
        <Primary type="submit" disabled={state === 'sending'}>
          {state === 'sending' ? t.sendingLink : t.sendLink}
        </Primary>
      )}
    </FormCard>
  );
}
