import { useRef, useState } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, Chip, ErrorBox, Hint, Row, Spacer, Table } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { errorCodeOf, importWorkers, MAX_WORKER_FILE_MB, type ImportResult } from './companyApi';
import { StatusNote } from './styled';
import { texts } from './WorkerImport.i18n';

const PREVIEW_ROWS = 8;
const MAX_FILE_BYTES = MAX_WORKER_FILE_MB * 1024 * 1024;

type Phase = 'idle' | 'reading' | 'preview' | 'importing';

export default function WorkerImport({ company, siteId, departmentId, onImported }: { company: Organization; siteId?: string; departmentId?: string; onImported: () => Promise<void> }) {
  const t = useTranslations(texts);
  const scope = departmentId ? 'department' : siteId ? 'group' : 'company';
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const failure = (err: unknown) => (errorCodeOf(err) === 'too_large' ? t.tooLarge(MAX_WORKER_FILE_MB) : t.unreadable);

  const read = async (chosen: File) => {
    setDone(null);
    if (chosen.size > MAX_FILE_BYTES) {
      setError(t.tooLarge(MAX_WORKER_FILE_MB));
      if (input.current) input.current.value = '';
      return;
    }
    setFile(chosen);
    setPhase('reading');
    setError(null);
    try {
      const result = await importWorkers(company._id, chosen, { commit: false, siteId, departmentId });
      if (result.rows.length === 0) {
        setError(scope === 'department' ? t.emptyDepartment : scope === 'company' ? t.emptyCompany : t.empty);
        setPhase('idle');
        return;
      }
      setPreview(result);
      setPhase('preview');
    } catch (err) {
      setError(failure(err));
      setPhase('idle');
      if (input.current) input.current.value = '';
    }
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setPhase('idle');
    if (input.current) input.current.value = '';
  };

  const commit = async () => {
    if (!file) return;
    setPhase('importing');
    setError(null);
    try {
      const result = await importWorkers(company._id, file, { commit: true, siteId, departmentId });
      await onImported();
      reset();
      setDone(result);
    } catch (err) {
      setError(failure(err));
      setPhase('preview');
    }
  };

  const ready = preview ? preview.counts.new + preview.counts.update : 0;
  const created = preview ? [...preview.createdSites, ...preview.createdDepartments] : [];

  return (
    <Card style={{ padding: 24, gap: 16 }}>
      <Row>
        <div style={{ flex: '1 1 360px' }}>
          <CardTitle>{scope === 'company' ? t.titleCompany : t.title}</CardTitle>
          <Hint style={{ display: 'block', marginTop: 4, maxWidth: 680 }}>{scope === 'department' ? t.hintDepartment : scope === 'company' ? t.hintCompany : t.hint}</Hint>
        </div>
        <Spacer />
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { const chosen = e.target.files?.[0]; if (chosen) void read(chosen); }} />
        <Button type="button" disabled={phase === 'reading' || phase === 'importing'} onClick={() => input.current?.click()}>
          <CompanyIcon name="upload" size={16} />
          {phase === 'reading' ? t.reading : t.choose}
        </Button>
      </Row>

      {done && (
        <StatusNote role="status">
          <b>{t.done(done.counts.new + done.counts.update - done.counts.failed)}</b> {t.doneNext}
          {done.counts.failed > 0 && <div>{t.failedRows(done.counts.failed)}</div>}
        </StatusNote>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}

      {preview && (phase === 'preview' || phase === 'importing') && (
        <>
          <Row style={{ gap: 10 }}>
            <b style={{ fontSize: 15 }}>{file?.name}</b>
            <Hint style={{ fontSize: 14 }}>{t.summary(preview.counts.new, preview.counts.update, preview.counts.problem)}</Hint>
          </Row>
          {created.length > 0 && <Hint style={{ fontSize: 13.5 }}>{t.created(created.join(', '))}</Hint>}
          <div style={{ border: '1px solid #eeecf5', borderRadius: 12, overflowX: 'auto' }}>
            <Table>
              <thead>
                <tr>
                  <th>{t.colRow}</th>
                  <th>{t.colName}</th>
                  <th>{t.colContact}</th>
                  {!departmentId && <th>{siteId ? t.colPlace : t.colGroupPlace}</th>}
                  <th>{t.colLanguage}</th>
                  <th>{t.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, PREVIEW_ROWS).map((row) => (
                  <tr key={row.row}>
                    <td style={{ color: '#6f6886', fontVariantNumeric: 'tabular-nums' }}>{row.row}</td>
                    <td style={{ fontWeight: 600 }}>{row.name || '-'}</td>
                    <td><bdi dir="ltr">{row.phone ?? row.email ?? '-'}</bdi></td>
                    {!departmentId && <td>{[row.site, row.department].filter(Boolean).join(' - ') || '-'}</td>}
                    <td>{row.problem ? '-' : row.language ? t.languageNames[row.language] : t.languageKept}</td>
                    <td>
                      {row.problem
                        ? <Chip $tone="red">{t[`problem_${row.problem}`]}</Chip>
                        : <Chip $tone={row.status === 'new' ? 'green' : 'grey'}>{row.status === 'new' ? t.status_new : t.status_update}</Chip>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          {preview.rows.length > PREVIEW_ROWS && <Hint>{t.more(preview.rows.length - PREVIEW_ROWS)}</Hint>}
          <Row>
            <Button type="button" $variant="primary" disabled={ready === 0 || phase === 'importing'} onClick={() => void commit()}>
              {phase === 'importing' ? t.importing : t.confirm(ready)}
            </Button>
            <Button type="button" $variant="quiet" disabled={phase === 'importing'} onClick={reset}>{t.cancel}</Button>
          </Row>
        </>
      )}
    </Card>
  );
}
