import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { useTranslations } from '../../../context/LanguageContext';
import { deleteDocument, type CompanySite, type KnowledgeDocument, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { companyUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, ErrorBox, InfoBox, PulseDot } from '../AdminAiAgentTab/styled';
import { useBankDocuments } from '../AdminAiAgentTab/useBankDocuments';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { assigningTopics, filesFor } from './audiences';
import { changeDepartmentTopics, setSiteDocumentUse } from './companyApi';
import { texts } from './UnitTopics.i18n';
import { AddWrap, EmptyTopics, FileItem, FileList, MenuCard, OpenLink, Pane, PickRow, ReadRow, Split, TopicGrid, TopicSection, TopicsCard, TopicsHead, TopicsRoot } from './UnitTopics.styled';

type Texts = typeof texts.he;
type TopicGroup = { doc: KnowledgeDocument; topics: string[] };

const keyOf = (documentId: string, topic: string) => JSON.stringify([documentId, topic]);

const parseKey = (key: string) => {
  const [documentId, topic] = JSON.parse(key) as [string, string];
  return { documentId, topic };
};

const picksOf = (documents: KnowledgeDocument[], departmentId: string, by?: 'ai' | 'manual') =>
  new Set(documents.flatMap((doc) => (doc.departmentTopics ?? []).filter((entry) => entry.departmentId === departmentId && (!by || entry.by === by)).map((entry) => keyOf(doc._id, entry.topic))));

const parkedOn = (doc: KnowledgeDocument, departmentIds: string[]) => (doc.parkedTopics ?? []).filter((entry) => departmentIds.includes(entry.departmentId));

function withPending(server: Set<string>, pending: Map<string, boolean>): Set<string> {
  const next = new Set(server);
  for (const [key, on] of pending) {
    if (on) next.add(key);
    else next.delete(key);
  }
  return next;
}

function withoutSettled<K>(current: Map<K, boolean>, keys: K[], on: boolean): Map<K, boolean> {
  const next = new Map(current);
  for (const key of keys) if (next.get(key) === on) next.delete(key);
  return next;
}

function TopicMenu({ id, groups, t, onAdd, onCancel }: { id: string; groups: TopicGroup[]; t: Texts; onAdd: (keys: string[]) => void; onCancel: () => void }) {
  const [chosen, setChosen] = useState<Set<string>>(new Set());

  const set = (keys: string[], on: boolean) => setChosen((current) => {
    const next = new Set(current);
    for (const key of keys) {
      if (on) next.add(key);
      else next.delete(key);
    }
    return next;
  });

  return (
    <MenuCard id={id} role="group" aria-label={t.addTopics}>
      <div className="list">
        {groups.map(({ doc, topics }) => {
          const keys = topics.map((topic) => keyOf(doc._id, topic));
          return (
            <div key={doc._id} role="group" aria-label={doc.title} className="group">
              <label className="file">
                <input type="checkbox" checked={keys.every((key) => chosen.has(key))} onChange={(event) => set(keys, event.target.checked)} />
                <bdi>{doc.title}</bdi>
                <small>{t.topicsCount(topics.length)}</small>
              </label>
              {topics.map((topic, index) => (
                <label key={topic} className="topic">
                  <input type="checkbox" checked={chosen.has(keys[index])} onChange={(event) => set([keys[index]], event.target.checked)} />
                  <span>{topic}</span>
                </label>
              ))}
            </div>
          );
        })}
      </div>
      <footer>
        <Button type="button" $variant="primary" $small disabled={chosen.size === 0} onClick={() => onAdd([...chosen])}>{t.addSelected(chosen.size)}</Button>
        <Button type="button" $variant="quiet" $small onClick={onCancel}>{t.cancel}</Button>
      </footer>
    </MenuCard>
  );
}

interface SiteFilesProps {
  companyId: string;
  siteId: string;
  departmentIds: string[];
  files: KnowledgeDocument[];
  ready: KnowledgeDocument[];
  canEdit: boolean;
  t: Texts;
  onPatch: (documents: KnowledgeDocument[]) => void;
  onSaved: () => void;
  onReload: () => void;
}

function SiteFiles({ companyId, siteId, departmentIds, files, ready, canEdit, t, onPatch, onSaved, onReload }: SiteFilesProps) {
  const { confirm, dialog } = useConfirm();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<Map<string, boolean>>(new Map());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const used = new Set(files.map((file) => file._id));
  const inUse = (doc: KnowledgeDocument) => pending.get(doc._id) ?? used.has(doc._id);
  const list = ready.flatMap((doc) => {
    const shown = files.find((file) => file._id === doc._id);
    if (shown) return [shown];
    const parked = new Set(parkedOn(doc, departmentIds).map((entry) => entry.topic));
    return parked.size > 0 ? [{ ...doc, topics: doc.topics.filter((topic) => parked.has(topic)) }] : [];
  });
  const selected = list.find((doc) => doc._id === selectedId) ?? list[0];

  const setInSite = async (doc: KnowledgeDocument, on: boolean) => {
    setPending((current) => new Map(current).set(doc._id, on));
    setBusy(true);
    setFailed(false);
    try {
      const result = await setSiteDocumentUse(companyId, siteId, doc._id, on);
      onPatch(result.documents);
      onSaved();
    } catch {
      setFailed(true);
      onReload();
    }
    setPending((current) => withoutSettled(current, [doc._id], on));
    setBusy(false);
  };

  const remove = async (doc: KnowledgeDocument) => {
    if (!(await confirm({ title: doc.title, message: t.confirmDelete, confirmLabel: t.deleteFile, danger: true }))) return;
    setBusy(true);
    setFailed(false);
    try {
      await deleteDocument(doc._id);
      onSaved();
    } catch {
      setFailed(true);
    }
    onReload();
    setBusy(false);
  };

  if (!selected) {
    return (
      <TopicsCard>
        <EmptyTopics style={{ borderTop: 'none', paddingTop: 8 }}>
          <b>{t.emptyTitle}</b>
          <p>{canEdit ? t.emptyBody : t.emptyBodyReadOnly}</p>
        </EmptyTopics>
      </TopicsCard>
    );
  }

  const selectedOff = !inUse(selected);
  const link = selected.fileUrl ?? selected.sourceUrl;

  return (
    <>
      {dialog}
      {failed && <ErrorBox>{t.failed}</ErrorBox>}
      <Split>
        <FileList aria-label={t.siteTitle}>
          {list.map((doc) => (
            <li key={doc._id} className={inUse(doc) ? undefined : 'off'}>
              {canEdit && <input type="checkbox" aria-label={t.inSite(doc.title)} checked={inUse(doc)} disabled={busy} onChange={(event) => void setInSite(doc, event.target.checked)} />}
              <FileItem type="button" aria-current={doc === selected ? 'true' : undefined} onClick={() => setSelectedId(doc._id)}>
                <CompanyIcon name="file" size={16} />
                <bdi>{doc.title}</bdi>
                <small aria-label={t.topicsCount(doc.topics.length)}>{doc.topics.length}</small>
              </FileItem>
            </li>
          ))}
        </FileList>
        <Pane aria-label={selected.title}>
          <div className="head">
            <div>
              <h4><bdi>{selected.title}</bdi></h4>
              <small>{t.topicsCount(selected.topics.length)}</small>
            </div>
            <div className="actions">
              {link && (
                <OpenLink href={link} target="_blank" rel="noopener noreferrer">
                  <CompanyIcon name="external" size={15} />
                  {t.openFile}
                </OpenLink>
              )}
              <Button type="button" $variant="danger" $small disabled={busy} onClick={() => void remove(selected)}>
                <CompanyIcon name="trash" size={15} />
                {t.deleteFile}
              </Button>
            </div>
          </div>
          {selectedOff && <p className="note">{canEdit ? t.notInSite : t.notInSiteReadOnly}</p>}
          <ul className={selectedOff ? 'off' : undefined}>{selected.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
        </Pane>
      </Split>
    </>
  );
}

interface DepartmentTopicsProps {
  companyId: string;
  departmentId: string;
  ready: KnowledgeDocument[];
  canEdit: boolean;
  t: Texts;
  onPatch: (documents: KnowledgeDocument[]) => void;
  onSaved: () => void;
  onFailed: () => void;
}

function DepartmentTopics({ companyId, departmentId, ready, canEdit, t, onPatch, onSaved, onFailed }: DepartmentTopicsProps) {
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const serverPicks = useMemo(() => picksOf(ready, departmentId), [ready, departmentId]);
  const aiPicks = useMemo(() => picksOf(ready, departmentId, 'ai'), [ready, departmentId]);
  const manualPicks = useMemo(() => picksOf(ready, departmentId, 'manual'), [ready, departmentId]);
  const [aiAtOpen] = useState(aiPicks);
  const [manualAtOpen] = useState(manualPicks);
  const [pending, setPending] = useState<Map<string, boolean>>(new Map());
  const [extra, setExtra] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const inFlight = useRef(0);
  const picked = useMemo(() => withPending(serverPicks, pending), [serverPicks, pending]);

  useEffect(() => {
    if (!adding) return undefined;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setAdding(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAdding(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [adding]);

  const linked = new Set([...aiAtOpen, ...aiPicks]);
  const added = new Set([...manualAtOpen, ...manualPicks, ...extra].filter((key) => !linked.has(key)));
  const rowsOf = (keys: Set<string>) => ready.flatMap((doc) => doc.topics.filter((topic) => keys.has(keyOf(doc._id, topic))).map((topic) => ({ key: keyOf(doc._id, topic), topic })));
  const sections = [{ title: t.linkedByAi, rows: rowsOf(canEdit ? linked : new Set([...linked].filter((key) => picked.has(key)))) }, { title: t.addedByHand, rows: rowsOf(canEdit ? added : new Set([...added].filter((key) => picked.has(key)))) }].filter((section) => section.rows.length > 0);
  const shown = new Set(sections.flatMap((section) => section.rows.map((row) => row.key)));
  const menu = ready.map((doc) => ({ doc, topics: doc.topics.filter((topic) => !shown.has(keyOf(doc._id, topic))) })).filter((group) => group.topics.length > 0);

  const send = (keys: string[], on: boolean) => {
    if (keys.length === 0) return;
    setFailed(false);
    setPending((current) => {
      const next = new Map(current);
      for (const key of keys) next.set(key, on);
      return next;
    });
    inFlight.current += 1;
    const choices = keys.map(parseKey);
    queue.current = queue.current
      .then(() => changeDepartmentTopics(companyId, departmentId, on ? { add: choices } : { remove: choices }))
      .then((result) => {
        onPatch(result.documents);
        return true;
      }, () => false)
      .then((ok) => {
        inFlight.current -= 1;
        setPending((current) => withoutSettled(current, keys, on));
        if (!ok) {
          setFailed(true);
          onFailed();
        } else if (inFlight.current === 0) {
          onSaved();
        }
      });
  };

  const addTopics = (keys: string[]) => {
    setExtra((current) => new Set([...current, ...keys]));
    setAdding(false);
    send(keys.filter((key) => !picked.has(key)), true);
  };

  return (
    <TopicsRoot>
      <TopicsHead>
        <div>
          <div className="title">
            <h3>{t.departmentTitle}</h3>
            <span className="count" aria-label={t.topicsCount(picked.size)}>{picked.size}</span>
          </div>
          <p>{canEdit ? t.departmentHint : t.departmentReadOnly}</p>
        </div>
        {canEdit && menu.length > 0 && (
          <AddWrap ref={wrapRef}>
            <Button type="button" aria-expanded={adding} aria-controls={menuId} onClick={() => setAdding((value) => !value)}>
              <CompanyIcon name="plus" size={16} stroke={2.4} />
              {t.addTopics}
            </Button>
            {adding && <TopicMenu id={menuId} groups={menu} t={t} onAdd={addTopics} onCancel={() => setAdding(false)} />}
          </AddWrap>
        )}
      </TopicsHead>
      {failed && <ErrorBox>{t.failed}</ErrorBox>}
      <TopicsCard>
        {sections.length === 0 ? (
          <EmptyTopics style={{ borderTop: 'none', paddingTop: 0 }}>
            <b>{t.emptyTitle}</b>
            <p>{canEdit ? t.emptyDepartment : t.emptyDepartmentReadOnly}</p>
          </EmptyTopics>
        ) : sections.map(({ title, rows }) => (
          <TopicSection key={title} aria-label={title}>
            <h4>{title}<span>{rows.length}</span></h4>
            <TopicGrid>
              {rows.map(({ key, topic }) => (canEdit ? (
                <PickRow key={key}>
                  <input type="checkbox" checked={picked.has(key)} onChange={(event) => send([key], event.target.checked)} />
                  <span className="topic">{topic}</span>
                </PickRow>
              ) : (
                <ReadRow key={key}>{topic}</ReadRow>
              )))}
            </TopicGrid>
          </TopicSection>
        ))}
      </TopicsCard>
    </TopicsRoot>
  );
}

export default function UnitTopics({ company, site, departmentId, onChanged }: { company: Organization; site: CompanySite; departmentId?: string; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const navigate = useNavigate();
  const canEdit = useAdminAuth().admin?.role !== 'customer';
  const departmentIds = useMemo(() => (departmentId ? [departmentId] : site.departments.map((d) => d._id)), [departmentId, site]);
  const bank = useBankDocuments(company._id, (documents) => assigningTopics(documents, departmentIds));
  const ready = useMemo(() => (bank.documents ?? []).filter((doc) => doc.status === 'ready' && doc.topics.length > 0), [bank.documents]);
  const files = useMemo(() => filesFor(ready, company, departmentId ? `dept:${departmentId}` : `site:${site._id}`), [ready, company, departmentId, site._id]);
  const assigning = bank.assigning && assigningTopics(bank.documents ?? [], departmentIds);
  const wasAssigning = useRef(assigning);

  useEffect(() => {
    if (wasAssigning.current && !assigning) void onChanged();
    wasAssigning.current = assigning;
  }, [assigning, onChanged]);

  if (bank.failed && !bank.documents) return <ErrorBox>{t.loadFailed}</ErrorBox>;
  if (!bank.documents) return null;

  const assigningNote = assigning && (
    <InfoBox role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
      <PulseDot />
      {t.assigning}
    </InfoBox>
  );

  if (departmentId && ready.length > 0) {
    return (
      <>
        {assigningNote}
        <DepartmentTopics key={departmentId} companyId={company._id} departmentId={departmentId} ready={ready} canEdit={canEdit} t={t} onPatch={bank.patch} onSaved={() => void onChanged()} onFailed={bank.reload} />
      </>
    );
  }

  const total = files.reduce((sum, doc) => sum + doc.topics.length, 0);

  return (
    <TopicsRoot>
      <TopicsHead>
        <div>
          <div className="title">
            <h3>{departmentId ? t.departmentTitle : t.siteTitle}</h3>
            {total > 0 && <span className="count" aria-label={t.topicsCount(total)}>{total}</span>}
          </div>
          <p>{departmentId ? (canEdit ? t.departmentHint : t.departmentReadOnly) : canEdit ? t.siteHint : t.siteReadOnly}</p>
        </div>
        <Button type="button" onClick={() => navigate(companyUrl(company._id, 'files'))}>
          <CompanyIcon name="file" size={16} />
          {t.openBank}
        </Button>
      </TopicsHead>
      {assigningNote}
      {!departmentId && ready.length > 0 ? (
        <SiteFiles key={site._id} companyId={company._id} siteId={site._id} departmentIds={departmentIds} files={files} ready={ready} canEdit={canEdit} t={t} onPatch={bank.patch} onSaved={() => void onChanged()} onReload={bank.reload} />
      ) : !assigning && (
        <TopicsCard>
          <EmptyTopics style={{ borderTop: 'none', paddingTop: 8 }}>
            <b>{t.emptyTitle}</b>
            {ready.length > 0 && <p>{canEdit ? t.emptyBody : t.emptyBodyReadOnly}</p>}
          </EmptyTopics>
        </TopicsCard>
      )}
    </TopicsRoot>
  );
}
