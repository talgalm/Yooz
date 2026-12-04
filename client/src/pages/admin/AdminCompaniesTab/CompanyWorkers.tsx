import { useCallback, useEffect, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { fetchOrganizationWorkers, resetOrganizationInvite, sendWorkerReset, type Organization, type OrganizationWorker } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, ErrorBox, Hint, Row, Spacer, Table } from '../AdminAiAgentTab/styled';
import { texts as reportTexts } from '../AdminStatisticsTab/LearningReportSection.i18n';
import { texts } from './AdminCompaniesTab.i18n';
import { InviteBox, StatusNote } from './styled';

export function inviteLinkOf(company: Pick<Organization, 'inviteToken'>): string {
  return company.inviteToken ? `${window.location.origin}/join/${company.inviteToken}` : '';
}

export default function CompanyWorkers({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const statusTexts = useTranslations(reportTexts) as Record<string, unknown>;
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [workers, setWorkers] = useState<OrganizationWorker[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const link = inviteLinkOf(company);

  const loadWorkers = useCallback(() => {
    fetchOrganizationWorkers(company._id).then((data) => setWorkers(data.workers)).catch(() => setWorkers([]));
  }, [company._id]);

  useEffect(() => {
    setNotice(null);
    loadWorkers();
  }, [loadWorkers]);

  const run = async (action: () => Promise<unknown>) => {
    setError(false);
    try {
      await action();
      await onChanged();
    } catch {
      setError(true);
    }
  };

  const reset = async (worker: OrganizationWorker) => {
    if (!window.confirm(t.confirmReset(worker.username))) return;
    setError(false);
    try {
      const { sent } = await sendWorkerReset(company._id, worker._id);
      setNotice(sent ? t.resetSent(worker.username) : t.resetRecent(worker.username));
    } catch {
      setError(true);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(true);
    }
  };

  const replace = () => {
    if (window.confirm(t.confirmReplace)) void run(() => resetOrganizationInvite(company._id));
  };

  const day = (value?: string) => (value ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: '2-digit' }).format(new Date(value)) : '-');
  const statusLabel = (status: string | null) => {
    const label = status ? statusTexts[`status_${status}`] : null;
    return typeof label === 'string' ? label : t.noStatus;
  };

  return (
    <>
      <Card style={{ padding: 24 }}>
        <Row>
          <div>
            <CardTitle>{t.inviteTitle}</CardTitle>
            <Hint style={{ display: 'block', marginTop: 4 }}>{t.inviteHint}</Hint>
          </div>
          {!link && <><Spacer /><Button type="button" $variant="primary" onClick={() => void run(() => resetOrganizationInvite(company._id))}>{t.createInvite}</Button></>}
        </Row>
        {link && (
          <InviteBox>
            <code title={link}>{link}</code>
            <Button type="button" onClick={() => void copy()}>{copied ? t.copied : t.copy}</Button>
            <Button type="button" $variant="quiet" onClick={replace}>{t.replaceInvite}</Button>
          </InviteBox>
        )}
      </Card>

      <Card style={{ padding: 24 }}>
        <div>
          <CardTitle>{t.workersTitle}{workers ? ` (${workers.length})` : ''}</CardTitle>
          <Hint style={{ display: 'block', marginTop: 4 }}>{t.workersHint}</Hint>
        </div>
        {notice && <StatusNote role="status">{notice}</StatusNote>}
        {workers && workers.length === 0 && <Hint style={{ fontSize: 14 }}>{t.noWorkers}</Hint>}
        {workers && workers.length > 0 && (
          <div style={{ margin: '0 -24px -24px', borderTop: '1px solid #eeecf5', overflowX: 'auto' }}>
            <Table>
              <thead>
                <tr>
                  <th>{t.colUsername}</th>
                  <th>{t.colRegistered}</th>
                  <th>{t.colLastLogin}</th>
                  <th>{t.colLearning}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {workers.map((worker) => (
                  <tr key={worker._id}>
                    <td style={{ fontWeight: 600 }}><bdi dir="ltr">{worker.username}</bdi></td>
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>{day(worker.registeredAt)}</td>
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>{day(worker.lastLoginAt)}</td>
                    <td>{statusLabel(worker.status)}</td>
                    <td style={{ textAlign: 'end' }}><Button type="button" $small onClick={() => void reset(worker)}>{t.resetPassword}</Button></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
        {error && <ErrorBox>{t.failed}</ErrorBox>}
      </Card>
    </>
  );
}
