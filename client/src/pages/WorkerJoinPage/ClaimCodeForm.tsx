import { useEffect, useState, type FormEvent } from 'react';
import type { texts } from './WorkerJoinPage.i18n';
import { AlertIcon, ArrowIcon } from './WorkerJoinPage.icons';
import { Alt, Done, Field, FieldError, Form, Label, LinkButton, Submit } from './WorkerJoinPage.styled';

type Texts = typeof texts.he;

const RESEND_GAP_SECONDS = 60;
const CODE_LENGTH = 6;

interface ClaimCodeFormProps {
  t: Texts;
  rtl: boolean;
  busy: boolean;
  sentAt: number;
  error: string | null;
  notice: string | null;
  onVerify: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
  onInvalid: (error: string) => void;
}

export default function ClaimCodeForm({ t, rtl, busy, sentAt, error, notice, onVerify, onResend, onBack, onInvalid }: ClaimCodeFormProps) {
  const [code, setCode] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const waitSeconds = Math.min(RESEND_GAP_SECONDS, Math.max(0, Math.ceil((sentAt - now) / 1000) + RESEND_GAP_SECONDS));

  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [waitSeconds, now]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (code.length !== CODE_LENGTH) {
      onInvalid(t.codeMissing);
      return;
    }
    onVerify(code);
  };

  return (
    <Form onSubmit={submit} noValidate>
      <Label htmlFor="worker-claim-code">{t.codeLabel}</Label>
      <Field invalid={Boolean(error)}>
        <input
          id="worker-claim-code"
          name="code"
          className="masked"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'worker-claim-code-error' : undefined}
          autoFocus
        />
      </Field>
      {error && <FieldError id="worker-claim-code-error" role="alert"><AlertIcon />{error}</FieldError>}
      {notice && !error && <Done role="status">{notice}</Done>}

      <Submit type="submit" disabled={busy}>
        {busy ? t.verifying : t.verify}
        {!busy && <ArrowIcon flip={!rtl} />}
      </Submit>
      <Alt>
        {waitSeconds > 0
          ? t.resendIn(waitSeconds)
          : <LinkButton type="button" onClick={onResend} disabled={busy}>{t.resend}</LinkButton>}
      </Alt>
      <Alt>
        <LinkButton type="button" onClick={onBack} disabled={busy}>{t.backToDetails}</LinkButton>
      </Alt>
    </Form>
  );
}
