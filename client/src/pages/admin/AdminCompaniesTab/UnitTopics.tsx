import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { deleteDocument, type CompanySite, type KnowledgeDocument, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { companyUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, ErrorBox, InfoBox, PulseDot } from '../AdminAiAgentTab/styled';
import { useBankDocuments } from '../AdminAiAgentTab/useBankDocuments';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { assigningTopics, filesFor } from './audiences';
import { saveDepartmentTopics } from './companyApi';
import { texts } from './UnitTopics.i18n';
import { AddWrap, EmptyTopics, FileItem, FileList, MenuCard, OpenLink, Pane, PickRow, Split, TopicGrid, TopicSection, TopicsCard, TopicsHead, TopicsRoot } from './UnitTopics.styled';

type Texts = typeof texts.he;
type TopicGroup = { doc: KnowledgeDocument; topics: string[] };
type SitePick = { departmentId: string; topic: string };

const keyOf = (documentId: string, topic: string) => JSON.stringify([documentId, topic]);

const parseKey = (key: string) => {
  const [documentId, topic] = JSON.parse(key) as [string, string];
  return { documentId, topic };
};

const picksOf = (documents: KnowledgeDocument[], departmentId: string, by?: 'ai' | 'manual') =>
  new Set(documents.flatMap((doc) => (doc.departmentTopics ?? []).filter((entry) => entry.departmentId === departmentId && (!by || entry.by === by)).map((entry) => keyOf(doc._id, entry.topic))));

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

function SiteFiles({ companyId, departmentIds, files, ready, t, onSaved, onFailed }: { companyId: string; departmentIds: string[]; files: KnowledgeDocument[]; ready: KnowledgeDocument[]; t: Texts; onSaved: () => void; onFailed: () => void }) {
  const { confirm, dialog } = useConfirm();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [parked, setParked] = useState<Map<string, { doc: KnowledgeDocument; picks: SitePick[] }>>(new Map());
  const [model, setModel] = useState<Map<string, Set<string>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const current = model ?? new Map(departmentIds.map((id) => [id, picksOf(ready, id)]));
  const list = ready.flatMap((doc) => {
    const shown = files.find((file) => file._id === doc._id) ?? parked.get(doc._id)?.doc;
    return shown ? [shown] : [];
  });
  const selected = list.find((doc) => doc._id === selectedId) ?? list[0];

  const run = async (action: () => Promise<unknown>, revert: () => void) => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
      onSaved();
    } catch {
      revert();
      setModel(null);
      setFailed(true);
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  const setInSite = (doc: KnowledgeDocument, on: boolean) => {
    const next = new Map([...current].map(([id, keys]) => [id, new Set(keys)]));
    const picks = on
      ? parked.get(doc._id)?.picks ?? []
      : [...next].flatMap(([departmentId, keys]) => [...keys].map(parseKey).filter((pick) => pick.documentId === doc._id).map((pick) => ({ departmentId, topic: pick.topic })));
    for (const pick of picks) {
      const keys = next.get(pick.departmentId);
      if (on) keys?.add(keyOf(doc._id, pick.topic));
      else keys?.delete(keyOf(doc._id, pick.topic));
    }
    if (!on) setParked((map) => new Map(map).set(doc._id, { doc, picks }));
    const flip = (value: boolean) => setOff((set) => {
      const copy = new Set(set);
      if (value) copy.add(doc._id);
      else copy.delete(doc._id);
      return copy;
    });
    flip(!on);
    setModel(next);
    void run(async () => {
      for (const departmentId of new Set(picks.map((pick) => pick.departmentId))) {
        await saveDepartmentTopics(companyId, departmentId, [...(next.get(departmentId) ?? [])].map(parseKey));
      }
    }, () => flip(on));
  };

  const remove = async (doc: KnowledgeDocument) => {
    if (!(await confirm({ title: doc.title, message: t.confirmDelete, confirmLabel: t.deleteFile, danger: true }))) return;
    await run(async () => {
      await deleteDocument(doc._id);
      setParked((map) => {
        const copy = new Map(map);
        copy.delete(doc._id);
        return copy;
      });
      setModel((map) => map && new Map([...map].map(([id, keys]) => [id, new Set([...keys].filter((key) => parseKey(key).documentId !== doc._id))])));
    }, () => undefined);
  };

  if (!selected) {
    return (
      <TopicsCard>
        <EmptyTopics style={{ borderTop: 'none', paddingTop: 8 }}>
          <b>{t.emptyTitle}</b>
          <p>{t.emptyBody}</p>
        </EmptyTopics>
      </TopicsCard>
    );
  }

  const selectedOff = off.has(selected._id);
  const link = selected.fileUrl ?? selected.sourceUrl;

  return (
    <>
      {dialog}
      {failed && <ErrorBox>{t.failed}</ErrorBox>}
      <Split>
        <FileList aria-label={t.siteTitle}>
          {list.map((doc) => (
            <li key={doc._id} className={off.has(doc._id) ? 'off' : undefined}>
              <input type="checkbox" aria-label={t.inSite(doc.title)} checked={!off.has(doc._id)} disabled={busy} onChange={(event) => setInSite(doc, event.target.checked)} />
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
          {selectedOff && <p className="note">{t.notInSite}</p>}
          <ul className={selectedOff ? 'off' : undefined}>{selected.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
        </Pane>
      </Split>
    </>
  );
}

function DepartmentTopics({ companyId, departmentId, ready, t, onSaved, onFailed }: { companyId: string; departmentId: string; ready: KnowledgeDocument[]; t: Texts; onSaved: () => void; onFailed: () => void }) {
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const serverPicks = useMemo(() => picksOf(ready, departmentId), [ready, departmentId]);
  const aiPicks = useMemo(() => picksOf(ready, departmentId, 'ai'), [ready, departmentId]);
  const manualPicks = useMemo(() => picksOf(ready, departmentId, 'manual'), [ready, departmentId]);
  const [aiAtOpen] = useState(aiPicks);
  const [manualAtOpen] = useState(manualPicks);
  const [edited, setEdited] = useState<Set<string> | null>(null);
  const [extra, setExtra] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const picked = edited ?? serverPicks;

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
  const sections = [{ title: t.linkedByAi, rows: rowsOf(linked) }, { title: t.addedByHand, rows: rowsOf(added) }].filter((section) => section.rows.length > 0);
  const shown = new Set(sections.flatMap((section) => section.rows.map((row) => row.key)));
  const menu = ready.map((doc) => ({ doc, topics: doc.topics.filter((topic) => !shown.has(keyOf(doc._id, topic))) })).filter((group) => group.topics.length > 0);

  const commit = (next: Set<string>) => {
    setEdited(next);
    setFailed(false);
    pending.current += 1;
    const topics = [...next].map(parseKey);
    queue.current = queue.current
      .then(() => saveDepartmentTopics(companyId, departmentId, topics))
      .then(() => true, () => false)
      .then((ok) => {
        pending.current -= 1;
        if (!ok) {
          setFailed(true);
          setEdited(null);
          onFailed();
        } else if (pending.current === 0) {
          onSaved();
        }
      });
  };

  const toggle = (key: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(key);
    else next.delete(key);
    commit(next);
  };

  const addTopics = (keys: string[]) => {
    setExtra((current) => new Set([...current, ...keys]));
    setAdding(false);
    commit(new Set([...picked, ...keys]));
  };

  return (
    <TopicsRoot>
      <TopicsHead>
        <div>
          <div className="title">
            <h3>{t.departmentTitle}</h3>
            <span className="count" aria-label={t.topicsCount(picked.size)}>{picked.size}</span>
          </div>
          <p>{t.departmentHint}</p>
        </div>
        {menu.length > 0 && (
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
            <p>{t.emptyDepartment}</p>
          </EmptyTopics>
        ) : sections.map(({ title, rows }) => (
          <TopicSection key={title} aria-label={title}>
            <h4>{title}<span>{rows.length}</span></h4>
            <TopicGrid>
              {rows.map(({ key, topic }) => (
                <PickRow key={key}>
                  <input type="checkbox" checked={picked.has(key)} onChange={(event) => toggle(key, event.target.checked)} />
                  <span className="topic">{topic}</span>
                </PickRow>
              ))}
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
        <DepartmentTopics key={departmentId} companyId={company._id} departmentId={departmentId} ready={ready} t={t} onSaved={() => void onChanged()} onFailed={bank.reload} />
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
          <p>{departmentId ? t.departmentHint : t.siteHint}</p>
        </div>
        <Button type="button" onClick={() => navigate(companyUrl(company._id, 'files'))}>
          <CompanyIcon name="file" size={16} />
          {t.openBank}
        </Button>
      </TopicsHead>
      {assigningNote}
      {!departmentId && ready.length > 0 ? (
        <SiteFiles key={site._id} companyId={company._id} departmentIds={departmentIds} files={files} ready={ready} t={t} onSaved={() => { bank.reload(); void onChanged(); }} onFailed={bank.reload} />
      ) : !assigning && (
        <TopicsCard>
          <EmptyTopics style={{ borderTop: 'none', paddingTop: 8 }}>
            <b>{t.emptyTitle}</b>
            {ready.length > 0 && <p>{t.emptyBody}</p>}
          </EmptyTopics>
        </TopicsCard>
      )}
    </TopicsRoot>
  );
}
