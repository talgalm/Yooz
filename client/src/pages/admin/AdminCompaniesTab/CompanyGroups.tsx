import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import type { CompanySite, Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, ErrorBox, Row, Spacer, TextInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { fetchGroups, saveStructure, siteDrafts, type GroupSummaries, type GroupSummary, type UnitScheduleState } from './companyApi';
import { texts } from './CompanyGroups.i18n';
import { GroupIcon, GroupNext, GroupsHead, GroupStats, GroupTile, GroupTop, NewGroupCard, UnitAdd, UnitAddForm, UnitItem, UnitLabel, UnitRail } from './CompanyGroups.styled';
import { UnplacedWorkers } from './CompanyWorkers';
import WorkerImport from './WorkerImport';
import { SiteContactsStep } from './SiteContacts';
import { companyColor } from './companyColors';
import { percent, scoreTone } from './knowledgeFormat';
import { dayMonthOf, timeOf, weekdayOf } from './scheduleFormat';
import { CompanyGrid, EmptyNote, NewTile, SearchBox } from './styled';

export function useGroupSummaries(companyId: string | null) {
  const [summaries, setSummaries] = useState<GroupSummaries | null>(null);
  const reload = useCallback(async () => {
    if (!companyId) return;
    try {
      setSummaries(await fetchGroups(companyId));
    } catch {
      setSummaries({ groups: [], unplaced: 0 });
    }
  }, [companyId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { summaries, reload };
}

type ScheduleTexts = Pick<(typeof texts)['he'], 'noNext' | 'schedulePaused' | 'scheduleEnded' | 'scheduleIdle'>;

const STATE_RANK: UnitScheduleState[] = ['active', 'paused', 'ended', 'none'];

export function scheduleStateText(state: UnitScheduleState | undefined, t: ScheduleTexts): string {
  if (state === 'active') return t.scheduleIdle;
  if (state === 'paused') return t.schedulePaused;
  if (state === 'ended') return t.scheduleEnded;
  return t.noNext;
}

const groupScheduleState = (summary?: GroupSummary): UnitScheduleState | undefined => {
  const states = Object.values(summary?.units ?? {}).map((unit) => unit.schedule);
  return STATE_RANK.find((state) => states.includes(state));
};

function GroupCard({ site, summary, color, onOpen }: { site: CompanySite; summary?: GroupSummary; color: string; onOpen: () => void }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const readiness = summary?.readiness ?? null;
  const knowledge = summary?.knowledge ?? null;
  return (
    <GroupTile type="button" aria-label={t.open(site.name)} onClick={onOpen}>
      <GroupTop>
        <GroupIcon $color={color}><CompanyIcon name="building" size={21} /></GroupIcon>
        <b>{site.name}</b>
        <CompanyIcon name="chevron" size={18} stroke={2} />
      </GroupTop>
      <GroupStats>
        <span><b>{summary?.workers ?? '-'}</b><small>{t.workers}</small></span>
        <span><b>{summary?.documents ?? '-'}</b><small>{t.files}</small></span>
        <span><b className={readiness === null ? 'none' : scoreTone(readiness)}>{readiness === null ? '-' : percent(readiness)}</b><small>{t.readiness}</small></span>
        <span><b className={knowledge === null ? 'none' : scoreTone(knowledge)}>{knowledge === null ? '-' : percent(knowledge)}</b><small>{t.knowledge}</small></span>
      </GroupStats>
      <GroupNext>
        <CompanyIcon name="calendar" size={15} />
        {summary?.nextAt ? t.next(`${weekdayOf(summary.nextAt, locale)} ${dayMonthOf(summary.nextAt, locale)}, ${timeOf(summary.nextAt, locale)}`) : scheduleStateText(groupScheduleState(summary), t)}
      </GroupNext>
    </GroupTile>
  );
}

function NewGroupForm({ company, onCancel, onCreated }: { company: Organization; onCancel?: () => void; onCreated: (groupId: string) => Promise<void> }) {
  const t = useTranslations(texts);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { sites } = await saveStructure(company._id, { sites: [...siteDrafts(company), { name: trimmed, departments: [] }] });
      setCreated({ id: sites[sites.length - 1]._id, name: trimmed });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  if (created) return <SiteContactsStep companyId={company._id} siteId={created.id} siteName={created.name} onDone={() => onCreated(created.id)} />;

  return (
    <NewGroupCard onSubmit={(e) => void create(e)}>
      <b>{t.newGroup}</b>
      <TextInput autoFocus value={name} maxLength={60} placeholder={t.groupName} aria-label={t.groupName} onChange={(e) => setName(e.target.value)} />
      {failed && <ErrorBox>{t.failed}</ErrorBox>}
      <Row>
        <Button type="submit" $variant="primary" disabled={busy || !name.trim()}>{busy ? t.creating : t.create}</Button>
        {onCancel && <Button type="button" $variant="quiet" onClick={onCancel}>{t.cancel}</Button>}
      </Row>
    </NewGroupCard>
  );
}

export default function CompanyGroups({ company, summaries, limited, onChanged, onOpen }: { company: Organization; summaries: GroupSummaries | null; limited: boolean; onChanged: () => Promise<void>; onOpen: (groupId: string) => void }) {
  const t = useTranslations(texts);
  const sites = company.sites ?? [];
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const color = companyColor(company);
  const needle = query.trim().toLowerCase();
  const shown = needle ? sites.filter((site) => [site.name, ...site.departments.map((d) => d.name)].some((name) => name.toLowerCase().includes(needle))) : sites;
  const empty = sites.length === 0;

  const created = async (groupId: string) => {
    await onChanged();
    onOpen(groupId);
  };

  return (
    <>
      <GroupsHead>
        <div>
          <h3>{empty ? t.emptyTitle : t.title}</h3>
          <p>{empty ? (limited ? t.emptyLimited : t.emptyBody) : t.hint}</p>
        </div>
        <Spacer />
        {!empty && (
          <SearchBox style={{ width: 300, height: 42 }}>
            <CompanyIcon name="search" size={17} />
            <input type="search" value={query} placeholder={t.search} aria-label={t.search} onChange={(e) => setQuery(e.target.value)} />
          </SearchBox>
        )}
        {!limited && (
          <Button type="button" aria-expanded={importing} onClick={() => setImporting((open) => !open)}>
            <CompanyIcon name="upload" size={16} />
            {t.importExcel}
          </Button>
        )}
      </GroupsHead>

      {importing && (
        <div style={{ marginBottom: 18 }}>
          <WorkerImport company={company} onImported={onChanged} />
        </div>
      )}

      {needle && shown.length === 0 && <EmptyNote style={{ paddingTop: 0 }}><p>{t.noMatches}</p></EmptyNote>}

      <CompanyGrid style={{ marginTop: 0 }}>
        {shown.map((site) => (
          <GroupCard key={site._id} site={site} summary={summaries?.groups.find((g) => g._id === site._id)} color={color} onOpen={() => onOpen(site._id)} />
        ))}
        {!limited && !needle && (creating || empty ? (
          <NewGroupForm company={company} onCancel={empty ? undefined : () => setCreating(false)} onCreated={created} />
        ) : (
          <NewTile type="button" style={{ minHeight: 0 }} onClick={() => setCreating(true)}>
            <span>
              <i><CompanyIcon name="plus" size={22} stroke={2.2} /></i>
              {t.newGroup}
            </span>
          </NewTile>
        ))}
      </CompanyGrid>

      {!limited && !empty && (summaries?.unplaced ?? 0) > 0 && (
        <div style={{ marginTop: 24 }}>
          <UnplacedWorkers company={company} onChanged={onChanged} />
        </div>
      )}
    </>
  );
}

export function GroupUnits({ company, site, active, counts, limited, onSelect, onChanged }: { company: Organization; site: CompanySite; active: string | null; counts?: GroupSummary; limited: boolean; onSelect: (departmentId: string | null) => void; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { lang } = useLang();
  const locale = languageOf(lang).locale;
  const unitOf = (id: string) => counts?.units[id];
  const scheduleOf = (id: string) => {
    const next = unitOf(id)?.nextAt;
    return next ? t.unitSchedule(weekdayOf(next, locale), timeOf(next, locale)) : scheduleStateText(unitOf(id)?.schedule, t);
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const drafts = siteDrafts(company).map((draft) => (draft._id === site._id ? { ...draft, departments: [...draft.departments, { name: trimmed }] } : draft));
      const { sites } = await saveStructure(company._id, { sites: drafts });
      await onChanged();
      const added = sites.find((s) => s._id === site._id)?.departments.slice(-1)[0];
      setAdding(false);
      setName('');
      if (added) onSelect(added._id);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <UnitRail aria-label={t.departmentsLabel}>
      <UnitItem type="button" $active={active === null} aria-current={active === null ? 'page' : undefined} onClick={() => onSelect(null)}>
        <span className="icon"><CompanyIcon name="home" size={16} /></span>
        <span className="text">{t.general}<small>{t.generalSub}</small></span>
        {counts && <i>{unitOf(site._id)?.workers ?? 0}</i>}
      </UnitItem>
      {(site.departments.length > 0 || !limited) && <UnitLabel><span>{t.departments}</span><span>{site.departments.length}</span></UnitLabel>}
      {site.departments.map((department) => (
        <UnitItem key={department._id} type="button" $active={active === department._id} aria-current={active === department._id ? 'page' : undefined} onClick={() => onSelect(department._id)}>
          <span className="icon"><CompanyIcon name="layers" size={16} /></span>
          <span className="text">{department.name}{counts && <small>{scheduleOf(department._id)}</small>}</span>
          {counts && <i>{unitOf(department._id)?.workers ?? 0}</i>}
        </UnitItem>
      ))}
      {!limited && (adding ? (
        <UnitAddForm onSubmit={(e) => void add(e)}>
          <input autoFocus value={name} maxLength={60} placeholder={t.departmentName} aria-label={t.departmentName} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setAdding(false); }} />
          <div>
            <Button type="submit" $variant="primary" $small disabled={busy || !name.trim()}>{t.add}</Button>
            <Button type="button" $variant="quiet" $small onClick={() => setAdding(false)}>{t.cancel}</Button>
          </div>
        </UnitAddForm>
      ) : (
        <UnitAdd type="button" onClick={() => setAdding(true)}>
          <CompanyIcon name="plus" size={16} stroke={2.2} />
          {t.addDepartment}
        </UnitAdd>
      ))}
      {failed && <ErrorBox style={{ marginTop: 8 }}>{t.failed}</ErrorBox>}
    </UnitRail>
  );
}
