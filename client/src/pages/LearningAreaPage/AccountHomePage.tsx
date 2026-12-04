import { useCallback, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslations } from '../../context/LanguageContext';
import { workerToken } from '../../utils/workerSession';
import { accountSource } from './learningAreaApi';
import { texts } from './LearningAreaPage.i18n';
import { Logo, Message, Page } from './styled';
import WorkerHomeScreen, { type HomeFailure } from './WorkerHomeScreen';

export default function AccountHomePage() {
  const t = useTranslations(texts);
  const [failure, setFailure] = useState<HomeFailure | null>(null);
  const onFailure = useCallback((next: HomeFailure) => setFailure(next), []);

  if (!workerToken() || failure === 'unauthorized' || failure === 'not_found') return <Navigate to="/my/login" replace />;
  if (!failure) return <WorkerHomeScreen source={accountSource} onFailure={onFailure} signedIn />;

  return (
    <Page>
      <Logo src="/images/logo-purple.png" alt="YOOZ" />
      <Message>{t.loadFailed}</Message>
    </Page>
  );
}
