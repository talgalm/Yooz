import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FileUploadButton from '../../../components/FileUploadButton';
import { useTranslations } from '../../../context/LanguageContext';
import { deleteOrganization, setOrganizationLogo, updateOrganization, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { COMPANIES_URL } from '../AdminAiAgentTab/agentRoutes';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { Button, Card, CardTitle, ErrorBox, Hint, Row, UploadSlot } from '../AdminAiAgentTab/styled';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import CompanyFields, { draftOf, draftProblem, inputOf, type CompanyDraft } from './CompanyFields';
import CompanyMark from './CompanyMark';
import CompanyIntegrations from './CompanyIntegrations';
import CompanyLearningCard from './CompanyLearningCard';
import { CompanyReportCard, WorkerLoginCard } from './CompanyPeopleSettings';
import CompanyStructure from './CompanyStructure';
import CompanyThemeCard from './CompanyThemeCard';
import CompanyWeeklyDeadlineCard from './CompanyWeeklyDeadlineCard';
import { InviteCard } from './CompanyWorkers';
import { DangerCard, Divider, FieldBlock, FieldTitle, LogoRow } from './styled';

export default function CompanySettings({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<CompanyDraft>(() => draftOf(company));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(company));

  const change = (next: CompanyDraft) => {
    setDraft(next);
    setSaved(false);
  };

  const save = async () => {
    const problem = draftProblem(draft);
    if (problem) {
      setError(t[problem]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateOrganization(company._id, inputOf(draft));
      await onChanged();
      setSaved(true);
    } catch {
      setError(t.failed);
    }
    setBusy(false);
  };

  const changeLogo = async (logoUrl: string) => {
    setError(null);
    try {
      await setOrganizationLogo(company._id, logoUrl);
      await onChanged();
    } catch {
      setError(t.failed);
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: t.deleteTitle, message: t.confirmDelete(company.name), confirmLabel: t.deleteButton, danger: true }))) return;
    setDeleteError(null);
    try {
      await deleteOrganization(company._id);
      await onChanged();
      navigate(COMPANIES_URL);
    } catch {
      setDeleteError(t.failed);
    }
  };

  return (
    <>
      <Card style={{ padding: 24, gap: 18 }}>
        <CardTitle>{t.detailsTitle}</CardTitle>
        <CompanyFields draft={draft} onChange={change} />
        <Divider />
        <FieldBlock>
          <FieldTitle>{t.logoTitle}</FieldTitle>
          <LogoRow>
            <CompanyMark name={draft.name || company.name} logoUrl={company.logoUrl} color={draft.color} size={56} />
            <UploadSlot>
              <FileUploadButton
                accept="image/png,image/svg+xml,image/jpeg,image/webp"
                folder="organizations"
                label={company.logoUrl ? t.replaceLogo : t.uploadLogo}
                uploadingLabel={t.uploading}
                onUploaded={(url) => void changeLogo(url)}
              />
            </UploadSlot>
            {company.logoUrl && <Button type="button" $variant="quiet" onClick={() => void changeLogo('')}>{t.removeLogo}</Button>}
          </LogoRow>
          <Hint>{t.logoHint}</Hint>
        </FieldBlock>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Row>
          <Button type="button" $variant="primary" disabled={busy || !dirty} onClick={() => void save()}>
            {busy ? t.saving : t.save}
          </Button>
          {saved && !dirty && (
            <Hint role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1f6f47', fontWeight: 600 }}>
              <CompanyIcon name="check" size={16} stroke={2.4} />
              {t.saved}
            </Hint>
          )}
        </Row>
      </Card>

      <CompanyThemeCard company={company} onChanged={onChanged} />

      <CompanyLearningCard company={company} onChanged={onChanged} />

      <CompanyWeeklyDeadlineCard key={`deadline-${company._id}`} company={company} onChanged={onChanged} />

      <CompanyStructure key={company._id} company={company} onChanged={onChanged} />

      <InviteCard company={company} onChanged={onChanged} />

      <WorkerLoginCard company={company} onChanged={onChanged} />

      <CompanyReportCard companyId={company._id} />

      <CompanyIntegrations companyId={company._id} />

      <DangerCard>
        <div>
          <b>{t.deleteTitle}</b>
          <p>{t.deleteHint}</p>
        </div>
        <Button type="button" $variant="danger" onClick={() => void remove()}>{t.deleteButton}</Button>
        {deleteError && <ErrorBox style={{ flexBasis: '100%' }}>{deleteError}</ErrorBox>}
      </DangerCard>
      {dialog}
    </>
  );
}
