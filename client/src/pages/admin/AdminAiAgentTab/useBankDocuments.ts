import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDocuments, type KnowledgeDocument } from './aiAgentApi';

const POLL_MS = 3000;

export interface BankDocuments {
  bank: string;
  documents: KnowledgeDocument[] | null;
  assigning: boolean;
  failed: boolean;
  reload: () => void;
}

export function useBankDocuments(bank: string, waitFor?: (documents: KnowledgeDocument[]) => boolean): BankDocuments {
  const [documents, setDocuments] = useState<KnowledgeDocument[] | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pollKey, setPollKey] = useState(0);
  const waiting = useRef(waitFor);
  waiting.current = waitFor;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const data = await fetchDocuments(bank);
        if (cancelled) return;
        setFailed(false);
        setDocuments(data.documents);
        setAssigning(Boolean(data.assigning));
        if (data.documents.some((d) => d.status === 'processing') || (data.assigning && waiting.current?.(data.documents))) timer = setTimeout(tick, POLL_MS);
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

  const reload = useCallback(() => setPollKey((k) => k + 1), []);

  return { bank, documents, assigning, failed, reload };
}
