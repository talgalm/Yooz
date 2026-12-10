import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import LangDrawer from '../../components/LangDrawer';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { saveWorkerToken } from '../../utils/workerSession';
import AccessForm, { type AccessErrors } from './AccessForm';
import { orgMark } from './accessRules';
import { fetchInvite, registerWorker } from './workerAccountApi';
import { texts } from './WorkerJoinPage.i18n';
import { ShieldIcon } from './WorkerJoinPage.icons';
import { Alt, Body, Notice, OrgMark, Screen, Sub, Ticket, Title, Top } from './WorkerJoinPage.styled';

type InviteState = { status: 'loading' } | { status: 'ready'; organization: string; logoUrl: string | null } | { status: 'invalid' } | { status: 'failed' };

export default function WorkerJoinPage() {
  const { inviteToken = '' } = useParams<{ inviteToken: string }>();
  const t = useTranslations(texts);
  const { lang } = useLang();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<InviteState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<AccessErrors>({});
  const language = languageOf(lang);

  useEffect(() => {
    fetchInvite(inviteToken)
      .then((data) => setInvite({ status: 'ready', organization: data.organization.name, logoUrl: data.organization.logoUrl }))
      .catch((err) => setInvite(err instanceof HttpError && err.status === 404 ? { status: 'invalid' } : { status: 'failed' }));
  }, [inviteToken]);

  const create = async (email: string, password: string) => {
    setBusy(true);
    setErrors({});
    try {
      const { token } = await registerWorker({ inviteToken, email, password, language: lang });
      saveWorkerToken(token);
      navigate('/my', { replace: true });
    } catch (err) {
      const code = err instanceof HttpError ? err.message : '';
      const status = err instanceof HttpError ? err.status : 0;
      if (code === 'email_taken') setErrors({ email: t.emailTaken });
      else if (code === 'invalid_email') setErrors({ email: t.emailInvalid });
      else if (code === 'weak_password') setErrors({ password: t.passwordShort });
      else if (code === 'invalid_invite') setInvite({ status: 'invalid' });
      else setErrors({ form: status === 429 ? t.tooMany : t.failed });
      setBusy(false);
    }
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
              <small>{t.inviteSub}</small>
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
        <Title>{t.joinTitle}</Title>
        {invite.status === 'invalid' && <Notice role="alert">{t.inviteInvalid}</Notice>}
        {invite.status === 'failed' && <Notice role="alert">{t.failed}</Notice>}
        {invite.status === 'ready' && (
          <>
            <Sub>{t.joinSub}</Sub>
            <AccessForm
              t={t}
              mode="register"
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
