import { useEffect, useState } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { Button, Card, CardTitle, Disclosure, ErrorBox, Hint, Row, TextInput } from '../AdminAiAgentTab/styled';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { texts } from './CompanyIntegrations.i18n';
import { createApiKey, fetchIntegration, revokeApiKey, saveWebhook, testWebhook, type Integration } from './integrationsApi';
import { CodeText, Divider, FieldBlock, FieldTitle, InviteBox, StatusNote } from './styled';

const ENDPOINTS = [
  { method: 'GET', path: '/api/v1/workers', key: 'endpoint_workers' },
  { method: 'GET', path: '/api/v1/workers/{id|email}/knowledge', key: 'endpoint_worker' },
  { method: 'GET', path: '/api/v1/knowledge', key: 'endpoint_knowledge' },
  { method: 'GET', path: '/api/v1/learning?status=&since=', key: 'endpoint_learning' },
  { method: 'GET', path: '/api/v1/tests', key: 'endpoint_tests' },
  { method: 'POST', path: '/api/v1/results', key: 'endpoint_results' },
] as const;

function Secret({ label, value, note, copyLabel, copiedLabel }: { label: string; value: string; note: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <FieldBlock>
      <FieldTitle>{label}</FieldTitle>
      <InviteBox>
        <code>{value}</code>
        <Button type="button" onClick={() => void copy()}>{copied ? copiedLabel : copyLabel}</Button>
      </InviteBox>
      <Hint>{note}</Hint>
    </FieldBlock>
  );
}

export default function CompanyIntegrations({ companyId }: { companyId: string }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const [data, setData] = useState<Integration | null>(null);
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);

  useEffect(() => {
    fetchIntegration(companyId)
      .then((next) => {
        setData(next);
        setUrl(next.webhookUrl);
      })
      .catch(() => setError(t.failed));
  }, [companyId, t.failed]);

  const date = (value: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: '2-digit' }).format(new Date(value));

  const run = async (action: () => Promise<Integration & { key?: string }>) => {
    setBusy(true);
    setError(null);
    setTestResult(null);
    try {
      const next = await action();
      setData(next);
      setUrl(next.webhookUrl);
      return next;
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setError(code === 'invalid_url' ? t.invalidUrl : code === 'too_many_keys' ? t.tooMany : t.failed);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    const next = await run(() => createApiKey(companyId, name.trim()));
    if (next?.key) {
      setNewKey(next.key);
      setName('');
    }
  };

  const revoke = async (id: string, keyName: string) => {
    if (!(await confirm({ title: t.revokeLabel(keyName), message: t.revokeConfirm(keyName), confirmLabel: t.revokeButton, danger: true }))) return;
    void run(() => revokeApiKey(companyId, id));
  };

  const save = async (rotate = false, nextUrl = url.trim()) => {
    const next = await run(() => saveWebhook(companyId, nextUrl, rotate));
    setSecret(next?.webhookSecret ?? null);
  };

  const test = async () => {
    setBusy(true);
    try {
      const result = await testWebhook(companyId);
      setTestResult(result.ok && result.status ? t.testOk(result.status) : t.testFailed);
    } catch {
      setTestResult(t.testFailed);
    }
    setBusy(false);
  };

  return (
    <Card style={{ padding: 24, gap: 16 }}>
      {dialog}
      <CardTitle>{t.title}</CardTitle>
      <Hint style={{ fontSize: 14 }}>{t.intro}</Hint>

      <FieldBlock>
        <FieldTitle>{t.keysTitle}</FieldTitle>
        {data && data.keys.length === 0 && <Hint>{t.noKeys}</Hint>}
        {data?.keys.map((key) => (
          <Row key={key.id} style={{ justifyContent: 'space-between', padding: '10px 12px', border: '1px solid #ecebf4', borderRadius: 12 }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <b style={{ fontSize: 14 }} dir="auto">{key.name}</b>
              <CodeText>{`yz_${key.prefix}_…`}</CodeText>
            </span>
            <Hint className="num">{t.created(date(key.createdAt))} · {key.lastUsedAt ? t.lastUsed(date(key.lastUsedAt)) : t.neverUsed}</Hint>
            <Button type="button" $variant="quiet" $small disabled={busy} aria-label={t.revokeLabel(key.name)} onClick={() => void revoke(key.id, key.name)}>{t.revoke}</Button>
          </Row>
        ))}
        <Row>
          <TextInput aria-label={t.keyName} placeholder={t.keyName} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} style={{ flex: '1 1 220px' }} />
          <Button type="button" $variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>{busy ? t.creating : t.createKey}</Button>
        </Row>
      </FieldBlock>
      {newKey && <Secret label={t.newKeyTitle} value={newKey} note={t.newKeyNote} copyLabel={t.copy} copiedLabel={t.copied} />}

      <Divider />
      <FieldBlock>
        <FieldTitle>{t.webhookTitle}</FieldTitle>
        <Hint>{t.webhookHint}</Hint>
        <Row>
          <TextInput aria-label={t.webhookUrl} placeholder="https://" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} style={{ flex: '1 1 320px' }} />
          <Button type="button" $variant="primary" disabled={busy || !url.trim() || url.trim() === data?.webhookUrl} onClick={() => void save()}>{busy ? t.saving : t.saveWebhook}</Button>
          {data?.webhookUrl && <Button type="button" disabled={busy} onClick={() => void test()}>{t.testWebhook}</Button>}
          {data?.webhookUrl && <Button type="button" $variant="quiet" disabled={busy} onClick={() => void save(false, '')}>{t.removeWebhook}</Button>}
        </Row>
        {data?.hasWebhookSecret && !secret && (
          <Row>
            <Hint>{t.hasSecret}</Hint>
            <Button type="button" $variant="quiet" $small disabled={busy} onClick={() => void save(true, data.webhookUrl)}>{t.rotate}</Button>
          </Row>
        )}
      </FieldBlock>
      {secret && <Secret label={t.secretTitle} value={secret} note={t.secretNote} copyLabel={t.copy} copiedLabel={t.copied} />}
      {testResult && <StatusNote role="status">{testResult}</StatusNote>}
      {error && <ErrorBox>{error}</ErrorBox>}

      <Disclosure>
        <summary>{t.docsTitle}</summary>
        <Hint style={{ display: 'block', margin: '8px 0' }}>{t.docsAuth}</Hint>
        {ENDPOINTS.map((endpoint) => (
          <div key={endpoint.path} style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', padding: '4px 0' }}>
            <CodeText style={{ minWidth: 300 }}>{`${endpoint.method} ${endpoint.path}`}</CodeText>
            <Hint>{t[endpoint.key]}</Hint>
          </div>
        ))}
      </Disclosure>
    </Card>
  );
}
