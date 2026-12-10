import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import CompanySpace from '../AdminCompaniesTab/CompanySpace';
import { CompaniesRoot } from '../AdminCompaniesTab/styled';
import { useCompanies } from '../AdminCompaniesTab/useCompanies';
import { GENERAL_BANK } from './aiAgentApi';
import type { CompanySection } from './agentRoutes';
import RequestView from './RequestView';

export default function AdminAiAgentTab() {
  const [searchParams] = useSearchParams();
  const requestId = searchParams.get('request');
  const section = searchParams.get('section') as CompanySection | null;
  const data = useCompanies();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [requestId]);

  return (
    <CompaniesRoot>
      {requestId ? <RequestView key={requestId} id={requestId} /> : <CompanySpace bank={GENERAL_BANK} section={section} data={data} />}
    </CompaniesRoot>
  );
}
