import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import LangDrawer from '../../components/LangDrawer';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { EMAIL_PATTERN } from './accessRules';
import { requestReset } from './workerAccountApi';
import { texts } from './WorkerJoinPage.i18n';
import { AlertIcon, ArrowIcon } from './WorkerJoinPage.icons';
import { Alt, Body, Done, Field, FieldError, Form, Label, Screen, Sub, Submit, Title, Top } from './WorkerJoinPage.styled';

type SendState = 'idle' | 'sending' | 'sent' | 'invalid' | 'limited' | 'failed';

export default function WorkerForgotPage() {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const language = languageOf(lang);
  const [email, setEmail] = useState('');
  const [state, setState] = useState<SendState>('idle');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(address)) {
      setState('invalid');
      return;
    }
    setState('sending');
    try {
      await requestReset(address);
      setState('sent');
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      setState(status === 400 ? 'invalid' : status === 429 ? 'limited' : 'failed');
    }
  };

  const error = state === 'invalid' ? t.emailInvalid : state === 'limited' ? t.tooMany : state === 'failed' ? t.failed : '';

  return (
    <Screen dir={language.dir}>
      <Top>
        <img className="logo" src="/images/logo-purple.png" alt="Yooz" />
        <LangDrawer />
      </Top>
      <Body style={{ paddingTop: 44 }}>
        <Title>{t.forgotTitle}</Title>
        <Sub>{t.forgotSub}</Sub>
        <Form onSubmit={submit} noValidate>
          <Label htmlFor="worker-forgot-email">{t.email}</Label>
          <Field invalid={state === 'invalid'}>
            <input
              id="worker-forgot-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (state !== 'sending') setState('idle');
              }}
            />
          </Field>
          {error && <FieldError role="alert"><AlertIcon />{error}</FieldError>}
          {state === 'sent' ? (
            <Done role="status">{t.resetSent}</Done>
          ) : (
            <Submit type="submit" disabled={state === 'sending'}>
              {state === 'sending' ? t.sendingReset : t.sendReset}
              {state !== 'sending' && <ArrowIcon flip={language.dir !== 'rtl'} />}
            </Submit>
          )}
        </Form>
        <Alt><Link to="/my/login">{t.backToLogin}</Link></Alt>
      </Body>
    </Screen>
  );
}
