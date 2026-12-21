import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslations } from '../../context/LanguageContext';
import { tokenSource } from './learningAreaApi';
import { texts } from './LearningAreaPage.i18n';
import ResendLinkForm from './ResendLinkForm';
import { Logo, Message, Page } from './styled';
import WorkerHomeScreen, { type HomeFailure } from './WorkerHomeScreen';

export default function LearningAreaPage() {
  const { token = '' } = useParams<{ token: string }>();
  const t = useTranslations(texts);
  const source = useMemo(() => tokenSource(token), [token]);
  const [failure, setFailure] = useState<HomeFailure | null>(null);
  const onFailure = useCallback((next: HomeFailure) => setFailure(next), []);

  if (!failure) return <WorkerHomeScreen source={source} onFailure={onFailure} />;

  const message = failure === 'not_found' ? t.notFound : failure === 'expired' ? t.expiredLink : t.loadFailed;
  return (
    <Page>
      <Logo src="/images/logo-purple.png" alt="YOOZ" />
      <Message>{message}</Message>
      {(failure === 'not_found' || failure === 'expired') && <ResendLinkForm title={t.linkTitle} />}
    </Page>
  );
}
