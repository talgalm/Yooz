import { useCallback, useEffect, useState } from 'react';
import { fetchOrganizations, type Organization } from '../AdminAiAgentTab/aiAgentApi';

export interface Companies {
  companies: Organization[] | null;
  generalDocumentCount: number;
  generalRequestCount: number;
  failed: boolean;
  reload: () => Promise<void>;
}

export function useCompanies(): Companies {
  const [companies, setCompanies] = useState<Organization[] | null>(null);
  const [generalDocumentCount, setGeneralDocumentCount] = useState(0);
  const [generalRequestCount, setGeneralRequestCount] = useState(0);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await fetchOrganizations();
      setCompanies(data.organizations);
      setGeneralDocumentCount(data.generalDocumentCount);
      setGeneralRequestCount(data.generalRequestCount);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { companies, generalDocumentCount, generalRequestCount, failed, reload };
}
