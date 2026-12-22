import { useState } from 'react';
import FileUploadButton from '../../../components/FileUploadButton';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { UiIcon } from './AdminAiAgentTab.icons';
import { GENERAL_BANK, addFileDocument, addLinkDocument, addTextDocument, deleteDocument, type KnowledgeDocument } from './aiAgentApi';
import { texts } from './KnowledgeBankPanel.i18n';
import {
  Button,
  Card,
  Chip,
  ComposerTitle,
  EmptyBank,
  EmptyUpload,
  ErrorBox,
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

export default function KnowledgeBankPanel({ files, onChanged }: { files: BankDocuments; onChanged: () => void }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const { lang } = useLang();
  const { bank, documents, reload } = files;
  const [form, setForm] = useState<Form>(null);
  const [link, setLink] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);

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
    if (!(await confirm({ title: doc.title, message: t.confirmDelete, confirmLabel: t.delete, danger: true }))) return;
    void run(() => deleteDocument(doc._id));
  };

  const empty = documents?.length === 0;
  const uploadButton = (
    <FileUploadButton
      accept=".pdf,.docx,.pptx,.txt"
      folder="knowledge"
      multiple
      label={t.uploadFile}
      uploadingLabel={t.uploading}
      onUploaded={(url, file) => void run(() => addFileDocument({ bank, fileUrl: url, fileName: file?.name ?? url.split('/').pop() ?? '' }))}
    />
  );

  return (
    <Card style={{ padding: 24 }}>
      {dialog}
      <Row>
        <ComposerTitle>{t.pageTitle}</ComposerTitle>
        <Spacer />
        {!empty && <UploadSlot>{uploadButton}</UploadSlot>}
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
          <Button type="button" $variant="primary" disabled={!link.startsWith('https://')} onClick={() => run(async () => { await addLinkDocument({ bank, url: link.trim() }); setLink(''); setForm(null); })}>
            {t.addLink}
          </Button>
        </SettingsPanel>
      )}

      {form === 'text' && (
        <SettingsPanel>
          <TextInput placeholder={t.textTitle} value={textTitle} onChange={(e) => setTextTitle(e.target.value)} />
          <TextArea placeholder={t.textPlaceholder} value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} />
          <Row>
            <Button type="button" $variant="primary" disabled={pasted.trim().length < 40} onClick={() => run(async () => { await addTextDocument({ bank, title: textTitle.trim() || undefined, text: pasted }); setPasted(''); setTextTitle(''); setForm(null); })}>
              {t.addText}
            </Button>
          </Row>
        </SettingsPanel>
      )}

      {(error || files.failed) && <ErrorBox>{error ?? t.errorGeneric}</ErrorBox>}

      {empty && (
        <EmptyBank>
          <span className="icon">
            <UiIcon name="doc" size={26} />
          </span>
          <b>{t.noDocuments}</b>
          <p>{t.fileHint}</p>
          <EmptyUpload>{uploadButton}</EmptyUpload>
        </EmptyBank>
      )}
      {documents && documents.length > 0 && (
        <DocumentsTable
          documents={documents}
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
              <td style={{ fontWeight: 600, color: '#241f38' }}>
                {d.title}
              </td>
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
