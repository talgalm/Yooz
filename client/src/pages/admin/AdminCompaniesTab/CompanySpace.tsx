import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { GENERAL_BANK, type CompanySite, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { COMPANIES_URL, companyUrl, groupUrl, type CompanySection } from '../AdminAiAgentTab/agentRoutes';
import KnowledgeBankPanel from '../AdminAiAgentTab/KnowledgeBankPanel';
import NewRequestForm from '../AdminAiAgentTab/NewRequestForm';
import RequestHistory from '../AdminAiAgentTab/RequestHistory';
import { Button, ErrorBox } from '../AdminAiAgentTab/styled';
import { useBankDocuments } from '../AdminAiAgentTab/useBankDocuments';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon, type CompanyIconName } from './AdminCompaniesTab.icons';
import CompanyActivities from './CompanyActivities';
import CompanyGroups, { GroupUnits, scheduleStateText, useGroupSummaries } from './CompanyGroups';
import { texts as groupTexts } from './CompanyGroups.i18n';
import { GroupMark, LineTab, LineTabs, SchedulePill, UnitHead, UnitLayout } from './CompanyGroups.styled';
import CompanyKnowledge from './CompanyKnowledge';
import CompanyMark from './CompanyMark';
import CompanySchedule from './CompanySchedule';
import CompanySettings from './CompanySettings';
import SiteSettings from './SiteContacts';
import CompanyWorkers, { inviteLinkOf } from './CompanyWorkers';
import UnitTopics from './UnitTopics';
import { companyColor, YOOZ_COVER } from './companyColors';
import { dayMonthOf, timeOf, weekdayOf } from './scheduleFormat';
import CompanyCrumbs from './CompanyCrumbs';
import { WHOLE_COMPANY } from './audiences';
import { Cover, CoverActions, CoverText, CoverTop, EmptyNote, SectionBody, Tab, TabCount, Tabs, WhiteButton } from './styled';
import type { Companies } from './useCompanies';

const DEPARTMENT_SECTIONS: CompanySection[] = ['activities', 'schedule', 'knowledge', 'files', 'workers'];
const SITE_SECTIONS: CompanySection[] = ['activities', 'schedule', 'knowledge', 'files', 'workers', 'settings'];
const GENERAL_SECTIONS: CompanySection[] = ['agent', 'files'];
const LIMITED_SECTIONS: CompanySection[] = ['activities', 'knowledge', 'files'];
const YOOZ_LOGO = '/images/logo-purple.png';

const SECTION_ICONS: Record<CompanySection, CompanyIconName> = { activities: 'grid', schedule: 'calendar', knowledge: 'bulb', files: 'file', workers: 'users', agent: 'spark', settings: 'settings' };

function FilesSection({ bank, onChanged }: { bank: string; onChanged: () => Promise<void> }) {
  const files = useBankDocuments(bank);
  return <KnowledgeBankPanel files={files} onChanged={() => void onChanged()} />;
}

function AgentSection({ bank }: { bank: string }) {
  const files = useBankDocuments(bank);
  return (
    <>
      <NewRequestForm bank={bank} organization={null} documents={files.documents} autoFocus />
      <RequestHistory bank={bank} />
    </>
  );
}

function GroupContent({ section, company, site, departmentId, onChanged, go }: { section: CompanySection; company: Organization; site: CompanySite; departmentId?: string; onChanged: () => Promise<void>; go: (section: CompanySection) => void }) {
  const audience = departmentId ? `dept:${departmentId}` : `site:${site._id}`;
  if (section === 'files') return <UnitTopics company={company} site={site} departmentId={departmentId} onChanged={onChanged} />;
  if (section === 'workers') return <CompanyWorkers company={company} siteId={site._id} departmentId={departmentId} onChanged={onChanged} />;
  if (section === 'knowledge') return <CompanyKnowledge company={company} audience={audience} />;
  if (section === 'schedule') return <CompanySchedule company={company} audience={audience} onOpenFiles={() => go('files')} onChanged={onChanged} />;
  if (section === 'settings') return <SiteSettings company={company} site={site} onChanged={onChanged} />;
  const unitName = site.departments.find((d) => d._id === departmentId)?.name ?? null;
  const departmentNames = departmentId ? undefined : Object.fromEntries(site.departments.map((d) => [`dept:${d._id}`, d.name]));
  return <CompanyActivities companyId={company._id} audience={audience} unitName={unitName} departmentNames={departmentNames} />;
}

function UnitTabs({ sections, current, counts, onPick }: { sections: CompanySection[]; current: CompanySection; counts: Partial<Record<CompanySection, number>>; onPick: (section: CompanySection) => void }) {
  const t = useTranslations(texts);
  const labels: Record<CompanySection, string> = { activities: t.tabActivities, schedule: t.tabSchedule, knowledge: t.tabKnowledge, files: t.tabFiles, workers: t.tabWorkers, agent: t.tabAgent, settings: t.tabSettings };
  return (
    <LineTabs role="tablist" aria-label={t.sectionsLabel}>
      {sections.map((key) => (
        <LineTab key={key} type="button" role="tab" aria-selected={current === key} $active={current === key} onClick={() => onPick(key)}>
          <CompanyIcon name={SECTION_ICONS[key]} size={16} />
          {labels[key]}
          {counts[key] !== undefined && <i>{counts[key]}</i>}
        </LineTab>
      ))}
    </LineTabs>
  );
}

function SectionTabs({ sections, current, counts, onPick }: { sections: CompanySection[]; current: CompanySection; counts: Partial<Record<CompanySection, number>>; onPick: (section: CompanySection) => void }) {
  const t = useTranslations(texts);
  const labels: Record<CompanySection, string> = { activities: t.tabActivities, schedule: t.tabSchedule, knowledge: t.tabKnowledge, files: t.tabFiles, workers: t.tabWorkers, agent: t.tabAgent, settings: t.tabSettings };
  return (
    <Tabs role="tablist" aria-label={t.sectionsLabel}>
      {sections.map((key) => (
        <Tab key={key} type="button" role="tab" aria-selected={current === key} $active={current === key} onClick={() => onPick(key)}>
          <CompanyIcon name={SECTION_ICONS[key]} size={16} />
          {labels[key]}
          {counts[key] !== undefined && <TabCount $active={current === key}>{counts[key]}</TabCount>}
        </Tab>
      ))}
    </Tabs>
  );
}

type CompanyArea = 'groups' | 'files' | 'knowledge' | 'settings';

function CompanyNav({ company, current, limited, onPick }: { company: Organization; current: CompanyArea; limited: boolean; onPick: (area: CompanyArea) => void }) {
  const t = useTranslations(texts);
  const gt = useTranslations(groupTexts);
  const labels: Record<CompanyArea, string> = { groups: gt.title, files: t.tabFiles, knowledge: t.tabKnowledge, settings: t.tabSettings };
  const counts: Partial<Record<CompanyArea, number>> = { groups: company.sites?.length ?? 0, files: company.documentCount, knowledge: company.workerCount };
  const areas: CompanyArea[] = limited ? ['groups', 'files', 'knowledge'] : ['groups', 'files', 'knowledge', 'settings'];
  return (
    <Tabs role="tablist" aria-label={t.sectionsLabel}>
      {areas.map((area) => (
        <Tab key={area} type="button" role="tab" aria-selected={current === area} $active={current === area} onClick={() => onPick(area)}>
          <CompanyIcon name={area === 'groups' ? 'building' : SECTION_ICONS[area]} size={16} />
          {labels[area]}
          {counts[area] !== undefined && <TabCount $active={current === area}>{counts[area]}</TabCount>}
        </Tab>
      ))}
    </Tabs>
  );
}

function SpaceCover({ background, mark, title, subline, actions, children }: { background: string; mark: ReactNode; title: string; subline: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <Cover $background={background} style={children ? undefined : { paddingBottom: 28 }}>
      <CoverTop>
        {mark}
        <CoverText>
          <h2>{title}</h2>
          <p>{subline}</p>
        </CoverText>
        <CoverActions>{actions}</CoverActions>
      </CoverTop>
      {children}
    </Cover>
  );
}

export default function CompanySpace({ bank, section, group = null, department = null, data, limited = false }: { bank: string; section: CompanySection | null; group?: string | null; department?: string | null; data: Companies; limited?: boolean }) {
  const t = useTranslations(texts);
  const gt = useTranslations(groupTexts);
  const { lang } = useLang();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const general = bank === GENERAL_BANK;
  const company = data.companies?.find((c) => c._id === bank) ?? null;
  const { summaries, reload: reloadGroups } = useGroupSummaries(company ? company._id : null);

  if (data.failed && !data.companies) return <ErrorBox>{t.loadFailed}</ErrorBox>;
  if (!data.companies) return null;
  if ((!general && !company) || (general && limited)) {
    return (
      <EmptyNote>
        <b>{t.notFound}</b>
        <Button type="button" style={{ marginTop: 14 }} onClick={() => navigate(COMPANIES_URL)}>{t.backToList}</Button>
      </EmptyNote>
    );
  }

  if (!company) {
    const current = section && GENERAL_SECTIONS.includes(section) ? section : GENERAL_SECTIONS[0];
    return (
      <>
        <SpaceCover background={YOOZ_COVER} mark={<CompanyMark name={t.generalTitle} logoUrl={YOOZ_LOGO} color="rgba(255,255,255,0.14)" size={76} />} title={t.generalTitle} subline={t.generalSub}>
          <SectionTabs sections={GENERAL_SECTIONS} current={current} counts={{ files: data.generalDocumentCount, agent: data.generalRequestCount }} onPick={(key) => navigate(companyUrl(bank, key), { replace: true })} />
        </SpaceCover>
        <SectionBody key={current} role="tabpanel">
          {current === 'agent' ? <AgentSection bank={bank} /> : <FilesSection bank={bank} onChanged={data.reload} />}
        </SectionBody>
      </>
    );
  }

  const color = companyColor(company);
  const locale = languageOf(lang).locale;
  const onChanged = async () => {
    await data.reload();
    await reloadGroups();
  };
  const site = company.sites?.find((s) => s._id === group) ?? null;
  const departmentId = site?.departments.find((d) => d._id === department)?._id;
  const link = inviteLinkOf(company, departmentId ?? site?._id);
  const companyMark = <CompanyMark name={company.name} logoUrl={company.logoUrl} color="rgba(255,255,255,0.14)" size={76} />;
  const companySub = [company.industry, t.created(new Date(company.createdAt).toLocaleDateString(locale))].filter(Boolean).join(' · ');

  const shareInvite = async () => {
    if (!link) {
      navigate(companyUrl(bank, 'settings'));
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      navigate(companyUrl(bank, 'settings'));
    }
  };
  const inviteButton = !limited && (
    <WhiteButton type="button" $ink={color} onClick={() => void shareInvite()}>
      <CompanyIcon name={copied ? 'check' : 'link'} size={16} stroke={copied ? 2.4 : 1.9} />
      <span aria-live="polite">{copied ? t.inviteCopied : t.inviteLink}</span>
    </WhiteButton>
  );
  const companyCover = (current: CompanyArea) => (
    <SpaceCover background={color} mark={companyMark} title={company.name} subline={companySub} actions={inviteButton}>
      <CompanyNav company={company} current={current} limited={limited} onPick={(area) => navigate(area === 'groups' ? companyUrl(bank) : companyUrl(bank, area))} />
    </SpaceCover>
  );

  if (group && !site) {
    return (
      <EmptyNote>
        <b>{gt.notFound}</b>
        <Button type="button" style={{ marginTop: 14 }} onClick={() => navigate(companyUrl(bank))}>{gt.backToGroups}</Button>
      </EmptyNote>
    );
  }

  if (site) {
    const sections = limited ? LIMITED_SECTIONS : departmentId ? DEPARTMENT_SECTIONS : SITE_SECTIONS;
    const current = section && sections.includes(section) ? section : sections[0];
    const summary = summaries?.groups.find((g) => g._id === site._id);
    const unit = summary?.units[departmentId ?? site._id];
    const go = (key: CompanySection) => navigate(groupUrl(bank, site._id, key, departmentId), { replace: true });
    const unitName = site.departments.find((d) => d._id === departmentId)?.name ?? gt.general;
    const nextAt = unit?.nextAt ?? null;
    return (
      <>
        <CompanyCrumbs trail={[{ label: company.name, to: companyUrl(bank) }]} current={site.name} />
        <SpaceCover
          background={color}
          mark={<GroupMark $color={color}><CompanyIcon name="building" size={28} stroke={1.7} /></GroupMark>}
          title={site.name}
          subline={gt.groupSub(company.name, summary?.workers ?? 0, site.departments.length)}
          actions={inviteButton}
        />
        <UnitLayout>
          <GroupUnits
            company={company}
            site={site}
            active={departmentId ?? null}
            counts={summary}
            limited={limited}
            onSelect={(id) => navigate(groupUrl(bank, site._id, current, id ?? undefined), { replace: true })}
            onChanged={onChanged}
          />
          <div>
            <UnitHead>
              <h2>{unitName}</h2>
              {unit && <p>{departmentId ? gt.workersCount(unit.workers) : gt.generalMeta(unit.workers)}</p>}
              {unit && (departmentId || !limited) && (
                <SchedulePill $on={nextAt !== null}>
                  <CompanyIcon name="calendar" size={14} />
                  {nextAt ? gt.next(`${weekdayOf(nextAt, locale)} ${dayMonthOf(nextAt, locale)}, ${timeOf(nextAt, locale)}`) : scheduleStateText(unit.schedule, gt)}
                </SchedulePill>
              )}
            </UnitHead>
            <UnitTabs sections={sections} current={current} counts={unit ? { files: unit.topics, workers: unit.workers } : {}} onPick={go} />
            <SectionBody key={`${site._id}:${departmentId ?? ''}:${current}`} role="tabpanel" style={{ paddingTop: 22 }}>
              <GroupContent section={current} company={company} site={site} departmentId={departmentId} onChanged={onChanged} go={go} />
            </SectionBody>
          </div>
        </UnitLayout>
      </>
    );
  }

  if (section === 'knowledge') {
    return (
      <>
        <CompanyCrumbs trail={[{ label: company.name, to: companyUrl(bank) }]} current={t.tabKnowledge} />
        {companyCover('knowledge')}
        <SectionBody key="knowledge">
          <CompanyKnowledge company={company} audience={WHOLE_COMPANY} />
        </SectionBody>
      </>
    );
  }

  if (section === 'files') {
    return (
      <>
        <CompanyCrumbs trail={[{ label: company.name, to: companyUrl(bank) }]} current={t.tabFiles} />
        {companyCover('files')}
        <SectionBody key="files">
          <FilesSection bank={company._id} onChanged={onChanged} />
        </SectionBody>
      </>
    );
  }

  if (section === 'settings' && !limited) {
    return (
      <>
        <CompanyCrumbs trail={[{ label: company.name, to: companyUrl(bank) }]} current={t.companySettings} />
        {companyCover('settings')}
        <SectionBody key="settings">
          <CompanySettings key={company._id} company={company} onChanged={onChanged} />
        </SectionBody>
      </>
    );
  }

  return (
    <>
      <CompanyCrumbs current={company.name} />
      {companyCover('groups')}
      <SectionBody key="groups">
        <CompanyGroups company={company} summaries={summaries} limited={limited} onChanged={onChanged} onOpen={(id) => navigate(groupUrl(bank, id))} />
      </SectionBody>
    </>
  );
}
