import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import LangDrawer from '../../components/LangDrawer';
import { useAuth } from '../../context/AuthContext';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { belongsToAnotherWorker, saveWorkerToken, workerReturnPath, workerToken } from '../../utils/workerSession';
import AccessForm, { type AccessErrors } from './AccessForm';
import { loginWorker } from './workerAccountApi';
import { texts } from './WorkerJoinPage.i18n';
import { Alt, Body, Screen, Sub, Title, Top } from './WorkerJoinPage.styled';

export default function WorkerLoginPage() {
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<AccessErrors>({});
  const language = languageOf(lang);
  const [params] = useSearchParams();
  const next = workerReturnPath(params.get('next'));
  const { token: gameToken, logout } = useAuth();

  if (workerToken()) return <Navigate to={next} replace />;

  const signIn = async (login: string, password: string) => {
    setBusy(true);
    setErrors({});
    try {
      const { token, language: accountLanguage } = await loginWorker({ login, password });
      saveWorkerToken(token);
      if (gameToken && belongsToAnotherWorker(gameToken)) logout();
      setLang(accountLanguage);
      navigate(next, { replace: true });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      setErrors({ form: status === 401 ? t.badCredentials : status === 429 ? t.tooMany : t.failed });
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
        <Title>{t.loginTitle}</Title>
        <Sub>{t.loginSub}</Sub>
        <AccessForm
          t={t}
          mode="login"
          rtl={language.dir === 'rtl'}
          busy={busy}
          submitLabel={t.signIn}
          busyLabel={t.signingIn}
          errors={errors}
          onSubmit={signIn}
          onInvalid={setErrors}
        />
        <Alt>{t.noAccount}</Alt>
      </Body>
    </Screen>
  );
}
