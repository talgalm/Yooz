import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { markWorkerActivity, saveWorkerToken, workerFetch, workerToken } from '../../utils/workerSession';
import { Form } from '../styled';
import { LoginButton, LoginErrorText, LoginInput } from './loginStyles';
import { texts } from './WorkerActivityLogin.i18n';

interface Props {
  activityCode: string;
  onLogin: (data: { activityCode: string; email?: string }) => Promise<void>;
  onSuccess: () => void;
}

const Hint = styled('p')({
  margin: 0,
  color: 'rgba(255,255,255,0.88)',
  fontSize: 15,
  lineHeight: 1.5,
  textAlign: 'center',
});

const Small = styled('p')({
  margin: 0,
  color: 'rgba(255,255,255,0.75)',
  fontSize: 13,
  lineHeight: 1.5,
  textAlign: 'center',
  '& a': { color: '#fff', fontWeight: 600 },
});

const isWrongCompany = (err: unknown) => err instanceof HttpError && err.status === 401;

export default function WorkerActivityLogin({ activityCode, onLogin, onSuccess }: Props) {
  const t = useTranslations(texts);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(() => workerToken() !== null);
  const [error, setError] = useState<string | null>(null);
  const triedSession = useRef(false);

  const loginFailureText = (err: unknown) => {
    if (!(err instanceof HttpError) || err.status >= 500) return t.failed;
    return err.status === 429 ? t.tooMany : t.badCredentials;
  };

  const enter = useCallback(async (knownEmail?: string) => {
    await onLogin({ activityCode, ...(knownEmail && { email: knownEmail }) });
    markWorkerActivity(activityCode);
    onSuccess();
  }, [activityCode, onLogin, onSuccess]);

  useEffect(() => {
    if (triedSession.current || !workerToken()) return;
    triedSession.current = true;
    enter().catch(() => setChecking(false));
  }, [enter]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address || !password) return;
    setBusy(true);
    setError(null);
    try {
      const { token } = await workerFetch<{ token: string }>('/api/worker/login', {
        method: 'POST',
        body: JSON.stringify({ login: address, password }),
      });
      saveWorkerToken(token);
    } catch (err) {
      setError(loginFailureText(err));
      setBusy(false);
      return;
    }
    try {
      await enter(address.includes('@') ? address : undefined);
    } catch (err) {
      setError(isWrongCompany(err) ? t.otherCompany : t.failed);
      setBusy(false);
    }
  };

  if (checking) return <Hint>{t.entering}</Hint>;

  return (
    <Form onSubmit={submit}>
      <Hint>{t.hint}</Hint>
      <LoginInput type="text" inputMode="email" autoComplete="username" autoCapitalize="none" placeholder={t.email} aria-label={t.email} value={email} onChange={(e) => setEmail(e.target.value)} />
      <LoginInput type="password" autoComplete="current-password" placeholder={t.password} aria-label={t.password} value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <LoginErrorText role="alert">{error}</LoginErrorText>}
      <LoginButton type="submit" disabled={busy || !email.trim() || !password}>{busy ? t.entering : t.submit}</LoginButton>
      <Small><Link to="/my/forgot">{t.forgot}</Link></Small>
      <Small>{t.noAccount}</Small>
    </Form>
  );
}
