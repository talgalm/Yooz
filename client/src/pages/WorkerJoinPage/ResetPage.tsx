import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import LangDrawer from '../../components/LangDrawer';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { saveWorkerToken } from '../../utils/workerSession';
import { MIN_PASSWORD } from './accessRules';
import PasswordInput from './PasswordInput';
import { resetPassword } from './workerAccountApi';
import { texts } from './WorkerJoinPage.i18n';
import { AlertIcon, ArrowIcon } from './WorkerJoinPage.icons';
import { Alt, Body, FieldError, Form, Label, Notice, Screen, Sub, Submit, Title, Top } from './WorkerJoinPage.styled';

export default function WorkerResetPage() {
  const { resetToken = '' } = useParams<{ resetToken: string }>();
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const language = languageOf(lang);
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (password.length < MIN_PASSWORD) {
      setError(t.passwordShort);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { token, language: accountLanguage } = await resetPassword(resetToken, password);
      saveWorkerToken(token);
      setLang(accountLanguage);
      navigate('/my', { replace: true });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      if (status === 410) setExpired(true);
      else setError(status === 429 ? t.tooMany : status === 400 ? t.passwordShort : t.failed);
      setBusy(false);
    }
  };

  return (
    <Screen dir={language.dir}>
      <Top>
        <img className="logo" src="/images/logo-purple.png" alt="Yooz" />
        <LangDrawer />
      </Top>
      <Body style={{ paddingTop: 44 }}>
        <Title>{t.resetTitle}</Title>
        {expired ? (
          <>
            <Notice role="alert">{t.resetInvalid}</Notice>
            <Alt><Link to="/my/forgot">{t.requestNew}</Link></Alt>
          </>
        ) : (
          <>
            <Sub>{t.resetSub}</Sub>
            <Form onSubmit={submit} noValidate>
              <Label htmlFor="worker-new-password">{t.newPassword}</Label>
              <PasswordInput id="worker-new-password" value={password} onChange={setPassword} t={t} invalid={Boolean(error)} isNew />
              {error && <FieldError role="alert"><AlertIcon />{error}</FieldError>}
              <Submit type="submit" disabled={busy}>
                {busy ? t.savingReset : t.saveReset}
                {!busy && <ArrowIcon flip={language.dir !== 'rtl'} />}
              </Submit>
            </Form>
          </>
        )}
      </Body>
    </Screen>
  );
}
