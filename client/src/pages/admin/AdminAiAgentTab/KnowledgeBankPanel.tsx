import { useState } from 'react';
import FileUploadButton from '../../../components/FileUploadButton';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { UiIcon } from './AdminAiAgentTab.icons';
import {
  GENERAL_BANK,
  addFileDocument,
  addLinkDocument,
  addTextDocument,
  createOrganization,
  deleteDocument,
  type KnowledgeDocument,
  type WebSearchLevel,
} from './aiAgentApi';
import { texts } from './KnowledgeBankPanel.i18n';
import {
  Button,
  Card,
  Chip,
  ComposerTitle,
  ErrorBox,
  Field,
  Grid,
  Hint,
  Muted,
  PageSub,
  Row,
  Segment,
  Segments,
  SettingsPanel,
  Spacer,
  Table,
  TextArea,
  TextInput,
  UploadSlot,
} from './styled';
import type { KnowledgeBank } from './useKnowledgeBank';

type Texts = typeof texts.he;
type Form = 'organization' | 'link' | 'text' | null;

const WEB_LEVELS: WebSearchLevel[] = ['off', 'gaps', 'allowed'];

function statusTone(status: KnowledgeDocument['status']): 'grey' | 'amber' | 'red' {
  return status === 'ready' ? 'grey' : status === 'failed' ? 'red' : 'amber';
}

export default function KnowledgeBankPanel({ knowledge }: { knowledge: KnowledgeBank }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const { organizations, generalCount, bank, setBank, documents, reload } = knowledge;
  const [form, setForm] = useState<Form>(null);
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgWeb, setOrgWeb] = useState<WebSearchLevel>('off');
  const [link, setLink] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);

  const toggle = (next: Form) => setForm((current) => (current === next ? null : next));

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      await reload();
    } catch {
      setError(t.errorGeneric);
    }
  };

  const addOrganization = () => run(async () => {
    const { organization } = await createOrganization({ name: orgName.trim(), contactEmail: orgEmail.trim() || undefined, webSearchDefault: orgWeb });
    setOrgName('');
    setOrgEmail('');
    setForm(null);
    setBank(organization._id);
  });

  const remove = (doc: KnowledgeDocument) => {
    if (!window.confirm(t.confirmDelete)) return;
    void run(() => deleteDocument(doc._id));
  };

  const webLabel = (level: WebSearchLevel) => (level === 'off' ? t.webOff : level === 'gaps' ? t.webGaps : t.webAllowed);
  const current = bank ?? GENERAL_BANK;

  return (
    <Card style={{ padding: 24 }}>
      <Row>
        <ComposerTitle>{t.pageTitle}</ComposerTitle>
        <Spacer />
        <UploadSlot>
          <FileUploadButton
            accept=".pdf,.docx,.pptx,.txt"
            folder="knowledge"
            label={t.uploadFile}
            uploadingLabel={t.uploading}
            onUploaded={(url, file) => void run(() => addFileDocument({ bank: current, fileUrl: url, fileName: file?.name ?? url.split('/').pop() ?? '' }))}
          />
        </UploadSlot>
        <Button type="button" aria-expanded={form === 'link'} onClick={() => toggle('link')}>
          <UiIcon name="globe" size={16} />
          {t.addLink}
        </Button>
        <Button type="button" aria-expanded={form === 'text'} onClick={() => toggle('text')}>
          <UiIcon name="doc" size={16} />
          {t.addText}
        </Button>
      </Row>
      <PageSub>{t.pageSubtitle}</PageSub>

      <Row>
        <Segments>
          <Segment type="button" $active={current === GENERAL_BANK} onClick={() => setBank(GENERAL_BANK)}>
            {t.generalBank} · {generalCount}
          </Segment>
          {organizations.map((o) => (
            <Segment key={o._id} type="button" $active={current === o._id} onClick={() => setBank(o._id)}>
              {o.name} · {o.documentCount}
            </Segment>
          ))}
        </Segments>
        <Button type="button" $variant="quiet" aria-expanded={form === 'organization'} onClick={() => toggle('organization')}>
          <UiIcon name="plus" size={15} />
          {t.newOrganization}
        </Button>
      </Row>

      {form === 'organization' && (
        <SettingsPanel>
          <Grid>
            <Field>
              {t.organizationName}
              <TextInput value={orgName} onChange={(e) => setOrgName(e.target.value)} />
            </Field>
            <Field>
              {t.contactEmail}
              <TextInput type="email" value={orgEmail} onChange={(e) => setOrgEmail(e.target.value)} />
            </Field>
          </Grid>
          <Field as="div">
            {t.webDefault}
            <Segments>
              {WEB_LEVELS.map((level) => (
                <Segment key={level} type="button" $active={orgWeb === level} onClick={() => setOrgWeb(level)}>{webLabel(level)}</Segment>
              ))}
            </Segments>
          </Field>
          <Row>
            <Button type="button" $variant="primary" disabled={orgName.trim().length < 2} onClick={addOrganization}>{t.createOrganization}</Button>
          </Row>
        </SettingsPanel>
      )}

      {form === 'link' && (
        <SettingsPanel style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <TextInput placeholder={t.linkPlaceholder} value={link} onChange={(e) => setLink(e.target.value)} style={{ flex: '1 1 320px' }} dir="ltr" />
          <Button type="button" $variant="primary" disabled={!link.startsWith('https://')} onClick={() => run(async () => { await addLinkDocument({ bank: current, url: link.trim() }); setLink(''); setForm(null); })}>
            {t.addLink}
          </Button>
        </SettingsPanel>
      )}

      {form === 'text' && (
        <SettingsPanel>
          <TextInput placeholder={t.textTitle} value={textTitle} onChange={(e) => setTextTitle(e.target.value)} />
          <TextArea placeholder={t.textPlaceholder} value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} />
          <Row>
            <Button type="button" $variant="primary" disabled={pasted.trim().length < 40} onClick={() => run(async () => { await addTextDocument({ bank: current, title: textTitle.trim() || undefined, text: pasted }); setPasted(''); setTextTitle(''); setForm(null); })}>
              {t.addText}
            </Button>
          </Row>
        </SettingsPanel>
      )}

      {error && <ErrorBox>{error}</ErrorBox>}

      {documents && documents.length === 0 && (
        <div style={{ padding: '18px 0 4px', borderTop: '1px solid #f1eff6' }}>
          <Muted style={{ display: 'block', color: '#333', fontSize: 14 }}>{t.noDocuments}</Muted>
          <Hint>{t.fileHint}</Hint>
        </div>
      )}
      {documents && documents.length > 0 && (
        <DocumentsTable documents={documents} onRemove={remove} locale={languageOf(lang).locale} t={t} />
      )}
    </Card>
  );
}

function DocumentsTable({ documents, onRemove, locale, t }: { documents: KnowledgeDocument[]; onRemove: (doc: KnowledgeDocument) => void; locale: string; t: Texts }) {
  return (
    <div style={{ margin: '0 -24px -24px', borderTop: '1px solid #eeecf5', overflowX: 'auto' }}>
      <Table>
        <thead>
          <tr>
            <th>{t.titleCol}</th>
            <th>{t.kindCol}</th>
            <th>{t.statusCol}</th>
            <th>{t.sizeCol}</th>
            <th>{t.topicsCol}</th>
            <th>{t.dateCol}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {documents.map((d) => (
            <tr key={d._id}>
              <td style={{ fontWeight: 600, color: '#241f38' }}>{d.title}</td>
              <td>{t[`kind_${d.kind}`]}</td>
              <td>
                <Chip $tone={statusTone(d.status)}>{t[`status_${d.status}`]}</Chip>
                {d.status === 'failed' && d.error && <div><Muted>{t[`error_${d.error}` as keyof Texts] ?? t.errorGeneric}</Muted></div>}
              </td>
              <td style={{ fontVariantNumeric: 'tabular-nums' }}>{d.wordCount ? d.wordCount.toLocaleString(locale) : ''}</td>
              <td><Row style={{ gap: 6 }}>{d.topics.slice(0, 4).map((topic) => <Chip key={topic}>{topic}</Chip>)}</Row></td>
              <td style={{ whiteSpace: 'nowrap', color: '#6f6886' }}>{new Date(d.createdAt).toLocaleDateString(locale)}</td>
              <td><Button type="button" $variant="danger" $small onClick={() => onRemove(d)}>{t.delete}</Button></td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
