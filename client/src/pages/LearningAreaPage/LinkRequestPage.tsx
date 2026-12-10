import { useTranslations } from '../../context/LanguageContext';
import ResendLinkForm from './ResendLinkForm';
import { texts } from './LearningAreaPage.i18n';
import { Heading, Lead, Logo, Page } from './styled';

export default function LinkRequestPage() {
  const t = useTranslations(texts);
  return (
    <Page>
      <Logo src="/images/logo-purple.png" alt="YOOZ" />
      <div>
        <Heading>{t.areaTitle}</Heading>
        <Lead>{t.areaLead}</Lead>
      </div>
      <ResendLinkForm />
    </Page>
  );
}
