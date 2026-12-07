import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { GENERAL_BANK, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { COMPANIES_URL, companyUrl, type CompanySection } from '../AdminAiAgentTab/agentRoutes';
import KnowledgeBankPanel from '../AdminAiAgentTab/KnowledgeBankPanel';
import NewRequestForm from '../AdminAiAgentTab/NewRequestForm';
import RequestHistory from '../AdminAiAgentTab/RequestHistory';
import { Button, ErrorBox } from '../AdminAiAgentTab/styled';
import { useBankDocuments } from '../AdminAiAgentTab/useBankDocuments';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon, type CompanyIconName } from './AdminCompaniesTab.icons';
import CompanyActivities from './CompanyActivities';
import CompanyKnowledge from './CompanyKnowledge';
import CompanyMark from './CompanyMark';
import CompanySchedule from './CompanySchedule';
import CompanySettings from './CompanySettings';
import CompanyWorkers, { inviteLinkOf } from './CompanyWorkers';
import { companyColor, YOOZ_COVER } from './companyColors';
import CompanyCrumbs from './CompanyCrumbs';
import { Cover, CoverActions, CoverText, CoverTop, EmptyNote, GlassButton, SectionBody, Tab, TabCount, Tabs, WhiteButton } from './styled';
import type { Companies } from './useCompanies';

const COMPANY_SECTIONS: CompanySection[] = ['activities', 'schedule', 'knowledge', 'files', 'workers', 'agent', 'settings'];
const GENERAL_SECTIONS: CompanySection[] = ['files', 'agent'];
const LIMITED_SECTIONS: CompanySection[] = ['activities', 'knowledge', 'files', 'agent'];
const YOOZ_LOGO = '/images/logo-purple.png';
const YOOZ_INK = '#6c5ce7';

const SECTION_ICONS: Record<CompanySection, CompanyIconName> = { activities: 'grid', schedule: 'calendar', knowledge: 'bulb', files: 'file', workers: 'users', agent: 'spark', settings: 'settings' };

function FilesSection({ bank, onChanged }: { bank: string; onChanged: () => Promise<void> }) {
  const files = useBankDocuments(bank);
  return <KnowledgeBankPanel files={files} onChanged={() => void onChanged()} />;
}

function AgentSection({ bank, company }: { bank: string; company: Organization | null }) {
  const files = useBankDocuments(bank);
  return (
    <>
      <NewRequestForm bank={bank} organization={company} documents={files.documents} autoFocus />
      <RequestHistory bank={bank} />
    </>
  );
}

function SectionContent({ section, bank, company, onChanged }: { section: CompanySection; bank: string; company: Organization | null; onChanged: () => Promise<void> }) {
  const navigate = useNavigate();
  if (section === 'files') return <FilesSection bank={bank} onChanged={onChanged} />;
  if (section === 'agent') return <AgentSection bank={bank} company={company} />;
  if (!company) return null;
  if (section === 'workers') return <CompanyWorkers company={company} onChanged={onChanged} />;
  if (section === 'settings') return <CompanySettings key={company._id} company={company} onChanged={onChanged} />;
  if (section === 'knowledge') return <CompanyKnowledge companyId={company._id} />;
  if (section === 'schedule') return <CompanySchedule companyId={company._id} onOpenFiles={() => navigate(companyUrl(bank, 'files'), { replace: true })} />;
  return <CompanyActivities companyId={company._id} />;
}

export default function CompanySpace({ bank, section, data, limited = false }: { bank: string; section: CompanySection | null; data: Companies; limited?: boolean }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const general = bank === GENERAL_BANK;
  const company = data.companies?.find((c) => c._id === bank) ?? null;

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

  const sections = general ? GENERAL_SECTIONS : limited ? LIMITED_SECTIONS : COMPANY_SECTIONS;
  const current = section && sections.includes(section) ? section : sections[0];
  const color = company ? companyColor(company) : YOOZ_INK;
  const name = company ? company.name : t.generalTitle;
  const locale = languageOf(lang).locale;
  const link = company ? inviteLinkOf(company) : '';

  const counts: Partial<Record<CompanySection, number>> = company
    ? { activities: company.activityCount, files: company.documentCount, workers: company.workerCount, agent: company.requestCount }
    : { files: data.generalDocumentCount, agent: data.generalRequestCount };
  const labels: Record<CompanySection, string> = { activities: t.tabActivities, schedule: t.tabSchedule, knowledge: t.tabKnowledge, files: t.tabFiles, workers: t.tabWorkers, agent: t.tabAgent, settings: t.tabSettings };

  const subline = company
    ? [company.industry, t.created(new Date(company.createdAt).toLocaleDateString(locale)), company.contactEmail && t.contact(company.contactEmail)].filter(Boolean).join(' · ')
    : t.generalSub;

  const shareInvite = async () => {
    if (!link) {
      navigate(companyUrl(bank, 'workers'));
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      navigate(companyUrl(bank, 'workers'));
    }
  };

  return (
    <>
      <CompanyCrumbs current={name} />
      <Cover $background={company ? color : YOOZ_COVER}>
        <CoverTop>
          <CompanyMark name={name} logoUrl={company ? company.logoUrl : YOOZ_LOGO} color="rgba(255,255,255,0.14)" size={76} />
          <CoverText>
            <h2>{name}</h2>
            <p>{subline}</p>
          </CoverText>
          <CoverActions>
            {company && !limited && (
              <GlassButton type="button" onClick={() => void shareInvite()}>
                <CompanyIcon name={copied ? 'check' : 'link'} size={16} stroke={copied ? 2.4 : 1.9} />
                <span aria-live="polite">{copied ? t.inviteCopied : t.inviteLink}</span>
              </GlassButton>
            )}
            <WhiteButton type="button" $ink={color} onClick={() => navigate(companyUrl(bank, 'agent'))}>
              <CompanyIcon name="spark" size={17} />
              {t.buildWithAi}
            </WhiteButton>
          </CoverActions>
        </CoverTop>
        <Tabs role="tablist" aria-label={t.sectionsLabel}>
          {sections.map((key) => (
            <Tab
              key={key}
              type="button"
              role="tab"
              aria-selected={current === key}
              $active={current === key}
              onClick={() => navigate(companyUrl(bank, key), { replace: true })}
            >
              <CompanyIcon name={SECTION_ICONS[key]} size={16} />
              {labels[key]}
              {counts[key] !== undefined && <TabCount $active={current === key}>{counts[key]}</TabCount>}
            </Tab>
          ))}
        </Tabs>
      </Cover>
      <SectionBody key={`${bank}:${current}`} role="tabpanel">
        <SectionContent section={current} bank={bank} company={company} onChanged={data.reload} />
      </SectionBody>
    </>
  );
}
