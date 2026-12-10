import { Link } from 'react-router-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { COMPANIES_URL } from '../AdminAiAgentTab/agentRoutes';
import { Crumbs } from './styled';

export interface Crumb {
  label: string;
  to: string;
}

export default function CompanyCrumbs({ trail = [], current, root }: { trail?: Crumb[]; current: string; root?: Crumb }) {
  const t = useTranslations(texts);
  const links = [root ?? { label: t.companies, to: COMPANIES_URL }, ...trail];
  return (
    <Crumbs aria-label={t.companies}>
      {links.map((crumb) => (
        <span key={crumb.to} style={{ display: 'contents' }}>
          <Link to={crumb.to}>{crumb.label}</Link>
          <CompanyIcon name="chevron" size={14} stroke={2} />
        </span>
      ))}
      <b aria-current="page">{current}</b>
    </Crumbs>
  );
}
