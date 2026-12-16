import { useState, type FormEvent } from 'react';
import { emailOf, loginOf, MIN_PASSWORD, phoneOf, type LoginKind } from './accessRules';
import PasswordInput from './PasswordInput';
import type { texts } from './WorkerJoinPage.i18n';
import { AlertIcon, ArrowIcon, TickIcon } from './WorkerJoinPage.icons';
import { Field, FieldError, Forgot, Form, Label, Submit, Valid } from './WorkerJoinPage.styled';

type Texts = typeof texts.he;

export interface AccessErrors {
  name?: string;
  login?: string;
  password?: string;
  form?: string;
}

interface AccessFormProps {
  t: Texts;
  mode: 'register' | 'login';
  by?: LoginKind;
  rtl: boolean;
  busy: boolean;
  submitLabel: string;
  busyLabel: string;
  errors: AccessErrors;
  onSubmit: (login: string, password: string, name: string) => void;
  onInvalid: (errors: AccessErrors) => void;
}

export default function AccessForm({ t, mode, by = 'email', rtl, busy, submitLabel, busyLabel, errors, onSubmit, onInvalid }: AccessFormProps) {
  const [name, setName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const register = mode === 'register';
  const byPhone = register && by === 'phone';
  const value = !register ? loginOf(login) : byPhone ? phoneOf(login) : emailOf(login);
  const loginOk = register && value !== null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found: AccessErrors = {};
    if (register && name.trim().length < 2) found.name = t.nameMissing;
    if (register && !value) found.login = byPhone ? t.phoneInvalid : t.emailInvalid;
    if (register && password.length < MIN_PASSWORD) found.password = t.passwordShort;
    if (!register && (!login.trim() || !password)) found.form = t.badCredentials;
    if (Object.keys(found).length > 0) {
      onInvalid(found);
      return;
    }
    onSubmit(value ?? login.trim().toLowerCase(), password, name.trim());
  };

  const loginField = byPhone
    ? { label: t.phone, type: 'tel', inputMode: 'tel' as const, autoComplete: 'tel' }
    : register
      ? { label: t.email, type: 'email', inputMode: 'email' as const, autoComplete: 'email' }
      : { label: t.emailOrPhone, type: 'text', inputMode: 'email' as const, autoComplete: 'username' };

  return (
    <Form onSubmit={submit} noValidate>
      {register && (
        <>
          <Label htmlFor="worker-name">{t.name}</Label>
          <Field invalid={Boolean(errors.name)}>
            <input
              id="worker-name"
              name="name"
              dir="auto"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={80}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'worker-name-error' : undefined}
            />
          </Field>
          {errors.name && <FieldError id="worker-name-error" role="alert"><AlertIcon />{errors.name}</FieldError>}
        </>
      )}

      <Label htmlFor="worker-login">{loginField.label}</Label>
      <Field invalid={Boolean(errors.login)}>
        <input
          id="worker-login"
          name={byPhone ? 'tel' : 'email'}
          type={loginField.type}
          inputMode={loginField.inputMode}
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          autoComplete={loginField.autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={200}
          aria-invalid={Boolean(errors.login)}
          aria-describedby={errors.login ? 'worker-login-error' : undefined}
        />
        {loginOk && !errors.login && <Valid aria-label={byPhone ? t.phoneOk : t.emailOk}><TickIcon size={18} /></Valid>}
      </Field>
      {errors.login && <FieldError id="worker-login-error" role="alert"><AlertIcon />{errors.login}</FieldError>}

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
