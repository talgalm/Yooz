import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { createOrganization, GENERAL_BANK, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { companyUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, Card, ComposerTitle, ErrorBox, Hint, Row, Spacer } from '../AdminAiAgentTab/styled';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import CompanyFields, { draftProblem, inputOf, type CompanyDraft } from './CompanyFields';
import CompanyMark from './CompanyMark';
import { companyColor, nextCompanyColor } from './companyColors';
import {
  CompanyGrid,
  CompanyTile,
  EmptyNote,
  Facts,
  GeneralStrip,
  ListHead,
  MarkRing,
  NewTile,
  Pill,
  SearchBox,
  TileBody,
  TileCover,
  TileField,
  TileFoot,
  TileName,
} from './styled';
import type { Companies } from './useCompanies';

type Texts = typeof texts.he;

const YOOZ_LOGO = '/images/logo-purple.png';

function emptyDraft(companies: Organization[]): CompanyDraft {
  return { name: '', industry: '', contactEmail: '', webSearchDefault: 'off', color: nextCompanyColor(companies), managers: '' };
}

function CompanyCard({ company, t, onOpen }: { company: Organization; t: Texts; onOpen: () => void }) {
  const color = companyColor(company);
  return (
    <CompanyTile type="button" onClick={onOpen}>
      <TileCover $background={color} />
      <TileBody>
        <MarkRing><CompanyMark name={company.name} logoUrl={company.logoUrl} color={color} size={56} /></MarkRing>
        <TileName>{company.name}</TileName>
        <TileField>{company.industry || company.contactEmail || ''}</TileField>
        <Facts>
          <span><b>{company.activityCount}</b>{t.factActivities}</span>
          <span><b>{company.documentCount}</b>{t.factFiles}</span>
          <span><b>{company.workerCount}</b>{t.factWorkers}</span>
        </Facts>
        <TileFoot>
          {company.learningOpen > 0 && <Pill $tone="violet">{t.learningOpen(company.learningOpen)}</Pill>}
          {company.learningAttention > 0 && <Pill $tone="red">{t.learningAttention(company.learningAttention)}</Pill>}
          {company.learningOpen === 0 && company.learningAttention === 0 && t.noLearning}
        </TileFoot>
      </TileBody>
    </CompanyTile>
  );
}

function NewCompanyForm({ companies, onCancel, onCreated }: { companies: Organization[]; onCancel: () => void; onCreated: (company: Organization) => void }) {
  const t = useTranslations(texts);
  const [draft, setDraft] = useState<CompanyDraft>(() => emptyDraft(companies));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    const problem = draftProblem(draft);
    if (problem) {
      setError(t[problem]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { organization } = await createOrganization(inputOf(draft));
      onCreated(organization);
    } catch {
      setError(t.failed);
      setBusy(false);
    }
  };

  return (
    <Card style={{ padding: 24, gap: 18 }} aria-label={t.newCompanyTitle}>
      <div>
        <ComposerTitle>{t.newCompanyTitle}</ComposerTitle>
        <Hint style={{ display: 'block', marginTop: 4, fontSize: 13.5 }}>{t.newCompanyHint}</Hint>
      </div>
      <CompanyFields draft={draft} onChange={setDraft} autoFocus />
      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="button" $variant="primary" disabled={busy || draft.name.trim().length < 2} onClick={() => void create()}>
          {busy ? t.creating : t.createCompany}
        </Button>
        <Button type="button" $variant="quiet" onClick={onCancel}>{t.cancel}</Button>
      </Row>
    </Card>
  );
}

export default function CompaniesHome({ data, limited = false }: { data: Companies; limited?: boolean }) {
  const t = useTranslations(texts);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const companies = useMemo(() => data.companies ?? [], [data.companies]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return companies;
    return companies.filter((c) => `${c.name} ${c.industry ?? ''} ${c.contactEmail ?? ''}`.toLowerCase().includes(needle));
  }, [companies, query]);

  const startCreating = () => {
    setCreating(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const created = async (company: Organization) => {
    await data.reload();
    navigate(companyUrl(company._id, 'files'));
  };

  if (data.failed && !data.companies) return <ErrorBox>{t.loadFailed}</ErrorBox>;
  if (!data.companies) return null;

  return (
    <>
      <ListHead>
        <p>{t.listIntro}</p>
        <Spacer />
        {!creating && !limited && (
          <Button type="button" $variant="primary" onClick={startCreating}>
            <CompanyIcon name="plus" size={16} stroke={2.4} />
            {t.newCompany}
          </Button>
        )}
      </ListHead>

      {creating && <NewCompanyForm companies={companies} onCancel={() => setCreating(false)} onCreated={(company) => void created(company)} />}

      {companies.length > 0 && (
        <SearchBox>
          <CompanyIcon name="search" size={18} />
          <input type="search" value={query} placeholder={t.searchCompanies} aria-label={t.searchCompanies} onChange={(e) => setQuery(e.target.value)} />
        </SearchBox>
      )}

      {companies.length === 0 && !creating && (
        <EmptyNote>
          <b>{limited ? t.emptyLimitedTitle : t.emptyTitle}</b>
          <p>{limited ? t.emptyLimitedBody : t.emptyBody}</p>
        </EmptyNote>
      )}
      {companies.length > 0 && shown.length === 0 && <EmptyNote><p>{t.noMatches}</p></EmptyNote>}

      <CompanyGrid>
        {shown.map((company) => (
          <CompanyCard key={company._id} company={company} t={t} onOpen={() => navigate(companyUrl(company._id))} />
        ))}
        {!creating && !query.trim() && !limited && (
          <NewTile type="button" onClick={startCreating}>
            <span>
              <i><CompanyIcon name="plus" size={22} stroke={2.2} /></i>
              {t.newCompany}
            </span>
          </NewTile>
        )}
      </CompanyGrid>

      {!limited && (
        <GeneralStrip>
          <CompanyMark name="YOOZ" logoUrl={YOOZ_LOGO} color="#6c5ce7" size={44} />
          <div>
            <b>{t.generalTitle}</b>
            <p>{t.generalBody(data.generalDocumentCount)}</p>
          </div>
          <Button type="button" onClick={() => navigate(companyUrl(GENERAL_BANK))}>{t.openGeneral}</Button>
        </GeneralStrip>
      )}
    </>
  );
}
