import { useState } from 'react';
import FileUploadButton from '../../../components/FileUploadButton';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { UiIcon } from './AdminAiAgentTab.icons';
import { GENERAL_BANK, addFileDocument, addLinkDocument, addTextDocument, deleteDocument, type KnowledgeDocument, type Organization } from './aiAgentApi';
import { filesFor, WHOLE_COMPANY } from '../AdminCompaniesTab/audiences';
import { texts } from './KnowledgeBankPanel.i18n';
import {
  Button,
  Card,
  Chip,
  ComposerTitle,
  ErrorBox,
  Hint,
  Muted,
  PageSub,
  Row,
  SettingsPanel,
  Spacer,
  Table,
  TextArea,
  TextInput,
  UploadSlot,
} from './styled';
import type { BankDocuments } from './useBankDocuments';
import { useConfirm } from './useConfirm';

type Texts = typeof texts.he;
type Form = 'link' | 'text' | null;

function statusTone(status: KnowledgeDocument['status']): 'grey' | 'amber' | 'red' {
  return status === 'ready' ? 'grey' : status === 'failed' ? 'red' : 'amber';
}

export default function KnowledgeBankPanel({ files, onChanged, company, audience }: { files: BankDocuments; onChanged: () => void; company?: Organization | null; audience?: string }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const { lang } = useLang();
  const { bank, documents, reload } = files;
  const [form, setForm] = useState<Form>(null);
  const [link, setLink] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);
  const shown = documents && audience !== undefined ? filesFor(documents, company ?? {}, audience) : documents;
  const inherited = (doc: KnowledgeDocument) => audience !== undefined && (doc.audience ?? WHOLE_COMPANY) !== audience;
  const sharedWithDepartments = (company?.sites?.find((site) => `site:${site._id}` === audience)?.departments.length ?? 0) > 0;

  const toggle = (next: Form) => setForm((current) => (current === next ? null : next));

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      reload();
      onChanged();
    } catch {
      setError(t.errorGeneric);
    }
  };

  const remove = async (doc: KnowledgeDocument) => {
    const message = inherited(doc) ? t.confirmHide : sharedWithDepartments ? t.confirmDeleteShared : t.confirmDelete;
    if (!(await confirm({ title: doc.title, message, confirmLabel: t.delete, danger: true }))) return;
    void run(() => deleteDocument(doc._id, inherited(doc) ? audience : undefined));
  };

  return (
    <Card style={{ padding: 24 }}>
      {dialog}
      <Row>
        <ComposerTitle>{t.pageTitle}</ComposerTitle>
        <Spacer />
        <UploadSlot>
          <FileUploadButton
            accept=".pdf,.docx,.pptx,.txt"
            folder="knowledge"
            label={t.uploadFile}
            uploadingLabel={t.uploading}
            onUploaded={(url, file) => void run(() => addFileDocument({ bank, audience, fileUrl: url, fileName: file?.name ?? url.split('/').pop() ?? '' }))}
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
      <PageSub>{bank === GENERAL_BANK ? t.generalSubtitle : t.companySubtitle}</PageSub>

      {form === 'link' && (
        <SettingsPanel style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <TextInput placeholder={t.linkPlaceholder} value={link} onChange={(e) => setLink(e.target.value)} style={{ flex: '1 1 320px' }} dir="ltr" />
          <Button type="button" $variant="primary" disabled={!link.startsWith('https://')} onClick={() => run(async () => { await addLinkDocument({ bank, audience, url: link.trim() }); setLink(''); setForm(null); })}>
            {t.addLink}
          </Button>
        </SettingsPanel>
      )}

      {form === 'text' && (
        <SettingsPanel>
          <TextInput placeholder={t.textTitle} value={textTitle} onChange={(e) => setTextTitle(e.target.value)} />
          <TextArea placeholder={t.textPlaceholder} value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} />
          <Row>
            <Button type="button" $variant="primary" disabled={pasted.trim().length < 40} onClick={() => run(async () => { await addTextDocument({ bank, audience, title: textTitle.trim() || undefined, text: pasted }); setPasted(''); setTextTitle(''); setForm(null); })}>
              {t.addText}
            </Button>
          </Row>
        </SettingsPanel>
      )}

      {(error || files.failed) && <ErrorBox>{error ?? t.errorGeneric}</ErrorBox>}

      {audience !== undefined && documents && documents.length > 0 && shown?.length === 0 && (
        <Muted style={{ display: 'block', padding: '14px 0 2px', borderTop: '1px solid #f1eff6', color: '#333', fontSize: 14 }}>{t.noDocumentsHere}</Muted>
      )}
      {documents && documents.length === 0 && (
        <div style={{ padding: '18px 0 4px', borderTop: '1px solid #f1eff6' }}>
          <Muted style={{ display: 'block', color: '#333', fontSize: 14 }}>{t.noDocuments}</Muted>
          <Hint>{t.fileHint}</Hint>
        </div>
      )}
      {shown && shown.length > 0 && (
        <DocumentsTable
          documents={shown}
          onRemove={remove}
          locale={languageOf(lang).locale}
          t={t}
        />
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
                {d.status === 'failed' && d.error && <div><Muted>{(t[`error_${d.error}` as keyof Texts] as string | undefined) ?? t.errorGeneric}</Muted></div>}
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
