import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslations } from '../../../context/LanguageContext';
import type { CompanySite, KnowledgeDocument, Organization } from '../AdminAiAgentTab/aiAgentApi';
import { companyUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, Card, CardTitle, DialogBackdrop, ErrorBox, Hint, InfoBox, PulseDot, Row } from '../AdminAiAgentTab/styled';
import { useBankDocuments } from '../AdminAiAgentTab/useBankDocuments';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { assigningTopics, filesFor } from './audiences';
import { saveDepartmentTopics } from './companyApi';
import { texts } from './UnitTopics.i18n';
import { EmptyTopics, PickerCard, PickerList, PickRow, SearchBox, TopicChip, TopicFile, TopicFiles } from './UnitTopics.styled';

type Texts = typeof texts.he;

const keyOf = (documentId: string, topic: string) => JSON.stringify([documentId, topic]);

const picksOf = (documents: KnowledgeDocument[], departmentId: string, by?: 'ai') =>
  new Set(documents.flatMap((doc) => (doc.departmentTopics ?? []).filter((entry) => entry.departmentId === departmentId && (!by || entry.by === by)).map((entry) => keyOf(doc._id, entry.topic))));

function TopicPicker({ companyId, departmentId, departmentName, documents, t, onClose, onSaved }: { companyId: string; departmentId: string; departmentName: string; documents: KnowledgeDocument[]; t: Texts; onClose: () => void; onSaved: () => void }) {
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(() => picksOf(documents, departmentId));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const byAi = useMemo(() => picksOf(documents, departmentId, 'ai'), [documents, departmentId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const needle = query.trim().toLowerCase();
  const shown = documents
    .map((doc) => ({ doc, topics: needle && !doc.title.toLowerCase().includes(needle) ? doc.topics.filter((topic) => topic.toLowerCase().includes(needle)) : doc.topics }))
    .filter((group) => group.topics.length > 0);

  const toggle = (key: string) => setPicked((current) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const topics = [...picked].map((key) => {
        const [documentId, topic] = JSON.parse(key) as [string, string];
        return { documentId, topic };
      });
      await saveDepartmentTopics(companyId, departmentId, topics);
      onSaved();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return createPortal(
    <DialogBackdrop onClick={onClose}>
      <PickerCard role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(event) => event.stopPropagation()}>
        <header>
          <h2 id={titleId}>{t.pickerTitle(departmentName)}</h2>
          <SearchBox>
            <CompanyIcon name="search" size={16} />
            <input type="search" autoFocus value={query} placeholder={t.search} aria-label={t.search} onChange={(event) => setQuery(event.target.value)} />
          </SearchBox>
        </header>
        <PickerList>
          {shown.length === 0 && <p className="empty">{t.noMatch}</p>}
          {shown.map(({ doc, topics }) => (
            <fieldset key={doc._id}>
              <legend><bdi>{doc.title}</bdi></legend>
              {topics.map((topic) => {
                const key = keyOf(doc._id, topic);
                return (
                  <PickRow key={topic}>
                    <input type="checkbox" checked={picked.has(key)} onChange={() => toggle(key)} />
                    <span className="topic">{topic}</span>
                    {byAi.has(key) && <span className="by" title={t.aiTagLabel}>{t.aiTag}</span>}
                  </PickRow>
                );
              })}
            </fieldset>
          ))}
        </PickerList>
        {failed && <ErrorBox style={{ margin: '0 24px 12px' }}>{t.failed}</ErrorBox>}
        <footer>
          <span className="count" aria-live="polite">{t.pickedCount(picked.size)}</span>
          <Button type="button" $variant="quiet" onClick={onClose}>{t.cancel}</Button>
          <Button type="button" $variant="primary" disabled={busy} onClick={() => void save()}>{busy ? t.saving : t.save}</Button>
        </footer>
      </PickerCard>
    </DialogBackdrop>,
    document.body,
  );
}

export default function UnitTopics({ company, site, departmentId, onChanged }: { company: Organization; site: CompanySite; departmentId?: string; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  const departmentIds = useMemo(() => (departmentId ? [departmentId] : site.departments.map((d) => d._id)), [departmentId, site]);
  const bank = useBankDocuments(company._id, (documents) => assigningTopics(documents, departmentIds));
  const ready = useMemo(() => (bank.documents ?? []).filter((doc) => doc.status === 'ready' && doc.topics.length > 0), [bank.documents]);
  const files = useMemo(() => filesFor(ready, company, departmentId ? `dept:${departmentId}` : `site:${site._id}`), [ready, company, departmentId, site._id]);
  const byAi = useMemo(() => (departmentId ? picksOf(ready, departmentId, 'ai') : new Set<string>()), [ready, departmentId]);
  const assigning = bank.assigning && assigningTopics(bank.documents ?? [], departmentIds);
  const departmentName = site.departments.find((d) => d._id === departmentId)?.name ?? '';

  if (bank.failed && !bank.documents) return <ErrorBox>{t.loadFailed}</ErrorBox>;
  if (!bank.documents) return null;

  const saved = () => {
    setPicking(false);
    bank.reload();
    void onChanged();
  };

  return (
    <Card style={{ padding: 24, gap: 16 }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <CardTitle>{departmentId ? t.departmentTitle : t.siteTitle}</CardTitle>
          <Hint style={{ display: 'block', marginTop: 4 }}>{departmentId ? t.departmentHint : t.siteHint}</Hint>
        </div>
        {departmentId && ready.length > 0 && (
          <Button type="button" $variant="primary" onClick={() => setPicking(true)}>
            <CompanyIcon name="check" size={16} />
            {t.pick}
          </Button>
        )}
        <Button type="button" onClick={() => navigate(companyUrl(company._id, 'files'))}>
          <CompanyIcon name="file" size={16} />
          {t.openBank}
        </Button>
      </Row>
      {assigning && (
        <InfoBox role="status" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PulseDot />
          {t.assigning}
        </InfoBox>
      )}
      {files.length === 0 && !assigning && (
        <EmptyTopics>
          <b>{t.emptyTitle}</b>
          <p>{ready.length > 0 ? t.emptyBody : t.emptyBankBody}</p>
        </EmptyTopics>
      )}
      {files.length > 0 && (
        <TopicFiles>
          {files.map((doc) => (
            <TopicFile key={doc._id}>
              <span className="head">
                <span className="icon"><CompanyIcon name="file" size={16} /></span>
                <bdi>{doc.title}</bdi>
                <small>{t.topicsCount(doc.topics.length)}</small>
              </span>
              <span className="chips">
                {doc.topics.map((topic) => (
                  <TopicChip key={topic}>
                    {topic}
                    {byAi.has(keyOf(doc._id, topic)) && <span className="by" title={t.aiTagLabel}>{t.aiTag}</span>}
                  </TopicChip>
                ))}
              </span>
            </TopicFile>
          ))}
        </TopicFiles>
      )}
      {picking && departmentId && (
        <TopicPicker companyId={company._id} departmentId={departmentId} departmentName={departmentName} documents={ready} t={t} onClose={() => setPicking(false)} onSaved={saved} />
      )}
    </Card>
  );
}
