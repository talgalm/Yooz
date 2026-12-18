import { useCallback, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslations } from '../../context/LanguageContext';
import { forgetWorkerToken, workerToken } from '../../utils/workerSession';
import { accountSource } from './learningAreaApi';
import { texts } from './LearningAreaPage.i18n';
import { Logo, Message, Page } from './styled';
import WorkerHomeScreen, { type HomeFailure } from './WorkerHomeScreen';

const endsTheAccount = (failure: HomeFailure | null) => failure === 'unauthorized' || failure === 'not_found';

export default function AccountHomePage() {
  const t = useTranslations(texts);
  const [failure, setFailure] = useState<HomeFailure | null>(null);
  const onFailure = useCallback((next: HomeFailure) => {
    if (endsTheAccount(next)) forgetWorkerToken();
    setFailure(next);
  }, []);

  if (!workerToken() || endsTheAccount(failure)) return <Navigate to="/my/login" replace />;
  if (!failure) return <WorkerHomeScreen source={accountSource} onFailure={onFailure} signedIn />;

  return (
    <Page>
      <Logo src="/images/logo-purple.png" alt="YOOZ" />
      <Message>{t.loadFailed}</Message>
    </Page>
  );
}
