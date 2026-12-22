import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import LangDrawer from '../../components/LangDrawer';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { saveWorkerToken } from '../../utils/workerSession';
import AccessForm, { type AccessErrors } from './AccessForm';
import { orgMark, type LoginKind } from './accessRules';
import ClaimCodeForm from './ClaimCodeForm';
import { fetchInvite, registerWorker, verifyWorkerClaim, type Registration } from './workerAccountApi';
import { texts } from './WorkerJoinPage.i18n';
import { ShieldIcon } from './WorkerJoinPage.icons';
import { Alt, Body, Notice, OrgMark, Screen, Sub, Ticket, Title, Top } from './WorkerJoinPage.styled';

type InviteState = { status: 'loading' } | { status: 'ready'; organization: string; logoUrl: string | null; login: LoginKind; place: string | null } | { status: 'invalid' } | { status: 'failed' };

interface Details {
  login: string;
  password: string;
  name: string;
}

interface Claim extends Details {
  sentAt: number;
  error: string | null;
  notice: string | null;
}

export default function WorkerJoinPage() {
  const { inviteToken = '' } = useParams<{ inviteToken: string }>();
  const place = useSearchParams()[0].get('place') ?? '';
  const t = useTranslations(texts);
  const { lang } = useLang();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<InviteState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<AccessErrors>({});
  const [claim, setClaim] = useState<Claim | null>(null);
  const language = languageOf(lang);

  useEffect(() => {
    fetchInvite(inviteToken, place)
      .then((data) => setInvite({ status: 'ready', organization: data.organization.name, logoUrl: data.organization.logoUrl, login: data.organization.login ?? 'email', place: data.place ?? null }))
      .catch((err) => setInvite(err instanceof HttpError && err.status === 404 ? { status: 'invalid' } : { status: 'failed' }));
  }, [inviteToken, place]);

  const registration = (details: Details): Registration => ({
    inviteToken,
    login: details.login,
    password: details.password,
    language: lang,
    ...(details.name && { name: details.name }),
    ...(place && { place }),
  });

  const enter = (token: string) => {
    saveWorkerToken(token);
    navigate('/my', { replace: true });
  };

  const showRegistrationError = (err: unknown) => {
    const code = err instanceof HttpError ? err.message : '';
    const status = err instanceof HttpError ? err.status : 0;
    if (code === 'email_taken') setErrors({ login: t.emailTaken });
    else if (code === 'phone_taken') setErrors({ login: t.phoneTaken });
    else if (code === 'invalid_email') setErrors({ login: t.emailInvalid });
    else if (code === 'invalid_phone') setErrors({ login: t.phoneInvalid });
    else if (code === 'weak_password') setErrors({ password: t.passwordShort });
    else if (code === 'send_failed') setErrors({ form: t.sendFailed });
    else if (code === 'invalid_invite') setInvite({ status: 'invalid' });
    else setErrors({ form: status === 429 ? t.tooMany : t.failed });
  };

  const create = async (login: string, password: string, name: string) => {
    setBusy(true);
    setErrors({});
    try {
      const result = await registerWorker(registration({ login, password, name }));
      if ('token' in result) {
        enter(result.token);
        return;
      }
      setClaim({ login, password, name, sentAt: Date.now(), error: null, notice: null });
    } catch (err) {
      showRegistrationError(err);
    }
    setBusy(false);
  };

  const leaveClaim = (err: unknown) => {
    setClaim(null);
    showRegistrationError(err);
  };

  const verify = async (code: string) => {
    if (!claim) return;
    setBusy(true);
    setClaim({ ...claim, error: null, notice: null });
    try {
      const { token } = await verifyWorkerClaim({ ...registration(claim), code });
      enter(token);
      return;
    } catch (err) {
      const reason = err instanceof HttpError ? err.message : '';
      const status = err instanceof HttpError ? err.status : 0;
      if (reason === 'invalid_code') setClaim({ ...claim, error: t.codeInvalid, notice: null });
      else if (reason === 'code_expired') setClaim({ ...claim, error: t.codeExpired, notice: null });
      else if (status === 429) setClaim({ ...claim, error: t.tooMany, notice: null });
      else if (status >= 500 || status === 0) setClaim({ ...claim, error: t.failed, notice: null });
      else leaveClaim(err);
    }
    setBusy(false);
  };

  const resend = async () => {
    if (!claim) return;
    setBusy(true);
    setClaim({ ...claim, error: null, notice: null });
    try {
      const result = await registerWorker(registration(claim));
      if ('token' in result) {
        enter(result.token);
        return;
      }
      setClaim({ ...claim, sentAt: Date.now(), error: null, notice: t.resent });
    } catch (err) {
      const reason = err instanceof HttpError ? err.message : '';
      const status = err instanceof HttpError ? err.status : 0;
      if (reason === 'send_failed') setClaim({ ...claim, error: t.sendFailed, notice: null });
      else if (status === 429) setClaim({ ...claim, error: t.tooMany, notice: null });
      else if (status >= 500 || status === 0) setClaim({ ...claim, error: t.failed, notice: null });
      else leaveClaim(err);
    }
    setBusy(false);
  };

  return (
    <Screen dir={language.dir}>
      <Top>
        <img className="logo" src="/images/logo-purple.png" alt="Yooz" />
        <LangDrawer />
      </Top>
      {invite.status === 'ready' && (
        <Ticket>
          <div className="head">
            <span>{t.personalInvite}</span>
            <span className="badge"><ShieldIcon />{t.verified}</span>
          </div>
          <div className="rule" />
          <div className="org">
            <OrgMark aria-hidden>{invite.logoUrl ? <img src={invite.logoUrl} alt="" /> : orgMark(invite.organization)}</OrgMark>
            <div>
              <b>{invite.organization}</b>
              <small>{invite.place ? t.invitePlace(invite.place) : t.inviteSub}</small>
            </div>
          </div>
          <div className="tear" />
          <div className="features">
            {t.features.map((feature, index) => (
              <Fragment key={feature}>
                {index > 0 && <i aria-hidden />}
                <span>{feature}</span>
              </Fragment>
            ))}
          </div>
        </Ticket>
      )}
      <Body>
        <Title>{claim ? t.verifyTitle : t.joinTitle}</Title>
        {invite.status === 'invalid' && <Notice role="alert">{t.inviteInvalid}</Notice>}
        {invite.status === 'failed' && <Notice role="alert">{t.failed}</Notice>}
        {invite.status === 'ready' && claim && (
          <>
            <Sub>{invite.login === 'phone' ? t.verifySubPhone(claim.login) : t.verifySubEmail(claim.login)}</Sub>
            <ClaimCodeForm
              t={t}
              rtl={language.dir === 'rtl'}
              busy={busy}
              sentAt={claim.sentAt}
              error={claim.error}
              notice={claim.notice}
              onVerify={verify}
              onResend={resend}
              onBack={() => setClaim(null)}
              onInvalid={(error) => setClaim({ ...claim, error, notice: null })}
            />
          </>
        )}
        {invite.status === 'ready' && !claim && (
          <>
            <Sub>{invite.login === 'phone' ? t.joinSubPhone : t.joinSub}</Sub>
            <AccessForm
              t={t}
              mode="register"
              by={invite.login}
              rtl={language.dir === 'rtl'}
              busy={busy}
              submitLabel={t.create}
              busyLabel={t.creating}
              errors={errors}
              onSubmit={create}
              onInvalid={setErrors}
            />
            <Alt>{t.haveAccount} <Link to="/my/login">{t.signIn}</Link></Alt>
          </>
        )}
      </Body>
    </Screen>
  );
}
