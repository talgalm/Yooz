import { useCallback, useEffect, useState } from 'react';
import { GENERAL_BANK, fetchDocuments, fetchOrganizations, type KnowledgeDocument, type Organization } from './aiAgentApi';

const POLL_MS = 3000;

export interface KnowledgeBank {
  organizations: Organization[];
  generalCount: number;
  bank: string | null;
  setBank: (bank: string) => void;
  documents: KnowledgeDocument[] | null;
  failed: boolean;
  reload: () => Promise<void>;
}

export function useKnowledgeBank(initialBank: string | null): KnowledgeBank {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [generalCount, setGeneralCount] = useState(0);
  const [bank, setBank] = useState<string | null>(initialBank);
  const [documents, setDocuments] = useState<KnowledgeDocument[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pollKey, setPollKey] = useState(0);

  const loadOrganizations = useCallback(async () => {
    const data = await fetchOrganizations();
    setOrganizations(data.organizations);
    setGeneralCount(data.generalDocumentCount);
    return data;
  }, []);

  useEffect(() => {
    loadOrganizations()
      .then((data) => {
        setBank((current) => {
          if (current) return current;
          const withDocs = data.organizations.find((o) => o.documentCount > 0);
          return data.generalDocumentCount === 0 && withDocs ? withDocs._id : GENERAL_BANK;
        });
      })
      .catch(() => setFailed(true));
  }, [loadOrganizations]);

  useEffect(() => {
    if (!bank) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const data = await fetchDocuments(bank);
        if (cancelled) return;
        setDocuments(data.documents);
        if (data.documents.some((d) => d.status === 'processing')) timer = setTimeout(tick, POLL_MS);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [bank, pollKey]);

  const changeBank = useCallback((next: string) => {
    setDocuments(null);
    setBank(next);
  }, []);

  const reload = useCallback(async () => {
    setFailed(false);
    await loadOrganizations();
    setPollKey((k) => k + 1);
  }, [loadOrganizations]);

  return { organizations, generalCount, bank, setBank: changeBank, documents, failed, reload };
}
