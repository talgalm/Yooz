import { useCallback, useEffect, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { fetchOrganizationWorkers, resetOrganizationInvite, type Organization, type OrganizationWorker } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, ErrorBox, Hint, Row, SelectInput, Spacer, Table } from '../AdminAiAgentTab/styled';
import { texts as reportTexts } from '../AdminStatisticsTab/LearningReportSection.i18n';
import { texts } from './AdminCompaniesTab.i18n';
import { placeWorker } from './companyApi';
import WorkerAddForm from './WorkerAddForm';
import { texts as addTexts } from './WorkerAddForm.i18n';
import WorkerImport from './WorkerImport';
import WorkerActions from './WorkerActions';
import { texts as actionTexts } from './WorkerActions.i18n';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { styled } from '@mui/material/styles';

const WorkersTable = styled(Table)({ '& th, & td': { paddingInline: 12 } });
import { InviteBox, Pill, StatusNote } from './styled';

const MUTED_CELL = { opacity: 0.55 };

export function inviteLinkOf(company: Pick<Organization, 'inviteToken'>, place?: string): string {
  if (!company.inviteToken) return '';
  return `${window.location.origin}/join/${company.inviteToken}${place ? `?place=${place}` : ''}`;
}

function useWorkers(companyId: string) {
  const [workers, setWorkers] = useState<OrganizationWorker[] | null>(null);
  const reload = useCallback(() => {
    fetchOrganizationWorkers(companyId).then((data) => setWorkers(data.workers)).catch(() => setWorkers([]));
  }, [companyId]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { workers, reload };
}

function usePlacement(company: Organization, afterPlace: () => Promise<void>) {
  const [failed, setFailed] = useState(false);
  const place = async (worker: OrganizationWorker, value: string) => {
    const [siteId, departmentId] = value.split('|');
    setFailed(false);
    try {
      await placeWorker(company._id, worker._id, { siteId: siteId || null, departmentId: departmentId || null });
      await afterPlace();
    } catch {
      setFailed(true);
    }
  };
  return { place, failed };
}

function PlacementSelect({ company, worker, onPlace }: { company: Organization; worker: OrganizationWorker; onPlace: (value: string) => void }) {
  const t = useTranslations(texts);
  return (
    <SelectInput
      aria-label={t.placeLabel(worker.name)}
      value={`${worker.siteId ?? ''}|${worker.departmentId ?? ''}`}
      onChange={(e) => onPlace(e.target.value)}
      style={{ width: 'auto', minWidth: 170, height: 36, paddingBlock: 0 }}
    >
      <option value="|">{t.noPlacement}</option>
      {(company.sites ?? []).map((site) => (
        <optgroup key={site._id} label={site.name}>
          <option value={`${site._id}|`}>{site.name}</option>
          {site.departments.map((department) => <option key={department._id} value={`${site._id}|${department._id}`}>{`${site.name} - ${department.name}`}</option>)}
        </optgroup>
      ))}
    </SelectInput>
  );
}

export function InviteCard({ company, place, onChanged }: { company: Organization; place?: { id: string; name: string }; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const link = inviteLinkOf(company, place?.id);
  const { confirm, dialog } = useConfirm();

  const run = async (action: () => Promise<unknown>) => {
    setError(false);
    try {
      await action();
      await onChanged();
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

  const replace = async () => {
    if (await confirm({ title: t.replaceInvite, message: t.confirmReplace, confirmLabel: t.replaceInvite, danger: true })) void run(() => resetOrganizationInvite(company._id));
  };

  return (
    <Card style={{ padding: 24 }}>
      <Row>
        <div>
          <CardTitle>{place ? t.placeInviteTitle(place.name) : t.inviteTitle}</CardTitle>
          <Hint style={{ display: 'block', marginTop: 4 }}>{place ? t.placeInviteHint(place.name) : t.inviteHint(company.workerLogin === 'phone')}</Hint>
        </div>
        {!link && <><Spacer /><Button type="button" $variant="primary" onClick={() => void run(() => resetOrganizationInvite(company._id))}>{t.createInvite}</Button></>}
      </Row>
      {link && (
        <InviteBox>
          <code title={link}>{link}</code>
          <Button type="button" onClick={() => void copy()}>{copied ? t.copied : t.copy}</Button>
          {!place && <Button type="button" $variant="quiet" onClick={() => void replace()}>{t.replaceInvite}</Button>}
        </InviteBox>
      )}
      {error && <ErrorBox>{t.failed}</ErrorBox>}
      {dialog}
    </Card>
  );
}

export function UnplacedWorkers({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const actionsText = useTranslations(actionTexts);
  const { workers, reload } = useWorkers(company._id);
  const { place, failed } = usePlacement(company, async () => {
    reload();
    await onChanged();
  });
  const unplaced = (workers ?? []).filter((worker) => !worker.siteId);
  if (unplaced.length === 0) return null;

  return (
    <Card style={{ padding: 24 }}>
      <div>
        <CardTitle>{t.unplacedTitle(unplaced.length)}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.unplacedHint}</Hint>
      </div>
      <div style={{ margin: '0 -24px -24px', borderTop: '1px solid #eeecf5', overflowX: 'auto' }}>
        <Table>
          <thead>
            <tr>
              <th>{t.colName}</th>
              <th>{t.colContact}</th>
              <th>{t.colPlace}</th>
            </tr>
          </thead>
          <tbody>
            {unplaced.map((worker) => (
              <tr key={worker._id}>
                <td style={{ fontWeight: 600 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={worker.disabledAt ? MUTED_CELL : undefined}>{worker.name}</span>
                    {worker.disabledAt && <Pill>{actionsText.disabledBadge}</Pill>}
                  </span>
                </td>
                <td><bdi dir="ltr">{worker.phone ?? worker.email ?? worker.username ?? '-'}</bdi></td>
                <td><PlacementSelect company={company} worker={worker} onPlace={(value) => void place(worker, value)} /></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      {failed && <ErrorBox>{t.failed}</ErrorBox>}
    </Card>
  );
}

export default function CompanyWorkers({ company, siteId, departmentId, onChanged }: { company: Organization; siteId: string; departmentId?: string; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const actionsText = useTranslations(actionTexts);
  const statusTexts = useTranslations(reportTexts) as Record<string, unknown>;
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const { workers, reload } = useWorkers(company._id);
  const addText = useTranslations(addTexts);
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const reloadAll = async () => {
    reload();
    await onChanged();
  };
  const { place, failed } = usePlacement(company, reloadAll);
  const shown = (workers ?? []).filter((worker) => worker.siteId === siteId && (!departmentId || worker.departmentId === departmentId));
  const site = company.sites?.find((s) => s._id === siteId);
  const department = site?.departments.find((d) => d._id === departmentId);

  const day = (value?: string) => (value ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: '2-digit' }).format(new Date(value)) : '-');
  const statusLabel = (status: string | null) => {
    const label = status ? statusTexts[`status_${status}`] : null;
    return typeof label === 'string' ? label : t.noStatus;
  };

  return (
    <>
      {site && <InviteCard company={company} place={{ id: department?._id ?? site._id, name: department ? `${site.name} - ${department.name}` : site.name }} onChanged={onChanged} />}
      <WorkerImport company={company} siteId={siteId} departmentId={departmentId} onImported={reloadAll} />

      <Card style={{ padding: 24 }}>
        <Row>
          <div>
            <CardTitle>{t.workersTitle}{workers ? ` (${shown.length})` : ''}</CardTitle>
            <Hint style={{ display: 'block', marginTop: 4 }}>{t.workersHint}</Hint>
          </div>
          <Spacer />
          {!adding && <Button type="button" $variant="primary" onClick={() => { setAdded(null); setAdding(true); }}>{addText.add}</Button>}
        </Row>
        {adding && (
          <WorkerAddForm
            company={company}
            siteId={siteId}
            departmentId={departmentId}
            place={department ? `${site?.name ?? ''} - ${department.name}` : site?.name ?? ''}
            onAdded={async (name) => {
              setAdding(false);
              setAdded(name);
              await reloadAll();
            }}
            onCancel={() => setAdding(false)}
          />
        )}
        {added && <StatusNote role="status">{addText.added(added)}</StatusNote>}
        {workers && shown.length === 0 && !adding && <Hint style={{ fontSize: 14 }}>{t.noWorkers}</Hint>}
        {shown.length > 0 && (
          <div style={{ margin: '0 -24px -24px', borderTop: '1px solid #eeecf5', overflowX: 'auto' }}>
            <WorkersTable>
              <thead>
                <tr>
                  <th>{t.colName}</th>
                  <th>{t.colContact}</th>
                  <th>{t.colPlace}</th>
                  <th>{t.colRegistered}</th>
                  <th>{t.colLastLogin}</th>
                  <th>{t.colLearning}</th>
                  <th>{actionsText.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((worker) => {
                  const muted = worker.disabledAt ? MUTED_CELL : undefined;
                  return (
                    <tr key={worker._id} style={worker.disabledAt ? { background: '#faf9fd' } : undefined}>
                      <td style={{ fontWeight: 600, minWidth: 96 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={muted}>{worker.name}</span>
                          {worker.disabledAt && <Pill title={actionsText.disabledSince(day(worker.disabledAt))}>{actionsText.disabledBadge}</Pill>}
                        </span>
                      </td>
                      <td style={muted}><bdi dir="ltr">{worker.phone ?? worker.email ?? worker.username ?? '-'}</bdi></td>
                      <td><PlacementSelect company={company} worker={worker} onPlace={(value) => void place(worker, value)} /></td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', ...muted }}>{worker.registeredAt ? day(worker.registeredAt) : <span style={{ color: '#a35f00', fontWeight: 600 }}>{t.notRegistered}</span>}</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', ...muted }}>{day(worker.lastLoginAt)}</td>
                      <td style={muted}>{statusLabel(worker.status)}</td>
                      <td><WorkerActions companyId={company._id} worker={worker} onChanged={reloadAll} onError={setActionError} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </WorkersTable>
          </div>
        )}
        {failed && <ErrorBox>{t.failed}</ErrorBox>}
        {actionError && <ErrorBox role="alert">{actionError}</ErrorBox>}
      </Card>
    </>
  );
}
