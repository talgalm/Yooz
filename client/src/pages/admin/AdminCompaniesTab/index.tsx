import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CompanySection } from '../AdminAiAgentTab/agentRoutes';
import RequestView from '../AdminAiAgentTab/RequestView';
import CompaniesHome from './CompaniesHome';
import CompanySpace from './CompanySpace';
import { CompaniesRoot } from './styled';
import { useCompanies } from './useCompanies';

export default function AdminCompaniesTab({ limited = false }: { limited?: boolean }) {
  const [searchParams] = useSearchParams();
  const requestId = searchParams.get('request');
  const bank = searchParams.get('company') ?? searchParams.get('bank');
  const section = searchParams.get('section') as CompanySection | null;
  const group = searchParams.get('group');
  const department = searchParams.get('dept');
  const data = useCompanies();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [requestId, bank, group]);

  return (
    <CompaniesRoot>
      {requestId ? (
        <RequestView key={requestId} id={requestId} />
      ) : bank ? (
        <CompanySpace bank={bank} section={section} group={group} department={department} data={data} limited={limited} />
      ) : (
        <CompaniesHome data={data} limited={limited} />
      )}
    </CompaniesRoot>
  );
}
