import { useState, type FormEvent } from 'react';
import { EMAIL_PATTERN, MIN_PASSWORD } from './accessRules';
import PasswordInput from './PasswordInput';
import type { texts } from './WorkerJoinPage.i18n';
import { AlertIcon, ArrowIcon, TickIcon } from './WorkerJoinPage.icons';
import { Field, FieldError, Forgot, Form, Label, Submit, Valid } from './WorkerJoinPage.styled';

type Texts = typeof texts.he;

export interface AccessErrors {
  email?: string;
  password?: string;
  form?: string;
}

interface AccessFormProps {
  t: Texts;
  mode: 'register' | 'login';
  rtl: boolean;
  busy: boolean;
  submitLabel: string;
  busyLabel: string;
  errors: AccessErrors;
  onSubmit: (email: string, password: string) => void;
  onInvalid: (errors: AccessErrors) => void;
}

export default function AccessForm({ t, mode, rtl, busy, submitLabel, busyLabel, errors, onSubmit, onInvalid }: AccessFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const register = mode === 'register';
  const address = email.trim().toLowerCase();
  const emailOk = register && EMAIL_PATTERN.test(address);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found: AccessErrors = {};
    if (register && !EMAIL_PATTERN.test(address)) found.email = t.emailInvalid;
    if (register && password.length < MIN_PASSWORD) found.password = t.passwordShort;
    if (!register && (!address || !password)) found.form = t.badCredentials;
    if (Object.keys(found).length > 0) {
      onInvalid(found);
      return;
    }
    onSubmit(address, password);
  };

  return (
    <Form onSubmit={submit} noValidate>
      <Label htmlFor="worker-email">{t.email}</Label>
      <Field invalid={Boolean(errors.email)}>
        <input
          id="worker-email"
          name="email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete={register ? 'email' : 'username'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={200}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'worker-email-error' : undefined}
        />
        {emailOk && !errors.email && <Valid aria-label={t.emailOk}><TickIcon size={18} /></Valid>}
      </Field>
      {errors.email && <FieldError id="worker-email-error" role="alert"><AlertIcon />{errors.email}</FieldError>}

      <Label htmlFor="worker-password">{t.password}</Label>
      <PasswordInput id="worker-password" value={password} onChange={setPassword} t={t} invalid={Boolean(errors.password)} isNew={register} />
      {!register && <Forgot to="/my/forgot">{t.forgotLink}</Forgot>}
      {errors.password && <FieldError role="alert"><AlertIcon />{errors.password}</FieldError>}
      {errors.form && <FieldError role="alert"><AlertIcon />{errors.form}</FieldError>}

      <Submit type="submit" disabled={busy}>
        {busy ? busyLabel : submitLabel}
        {!busy && <ArrowIcon flip={!rtl} />}
      </Submit>
    </Form>
  );
}

