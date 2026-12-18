import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDocuments, type KnowledgeDocument } from './aiAgentApi';
import { retryDelay, worthRetrying } from './pollBackoff';

const POLL_MS = 3000;

export interface BankDocuments {
  bank: string;
  documents: KnowledgeDocument[] | null;
  assigning: boolean;
  failed: boolean;
  reload: () => void;
  patch: (changed: KnowledgeDocument[]) => void;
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
    let failures = 0;
    let stillChanging = true;
    const tick = async () => {
      try {
        const data = await fetchDocuments(bank);
        if (cancelled) return;
        failures = 0;
        setFailed(false);
        setDocuments(data.documents);
        setAssigning(Boolean(data.assigning));
        stillChanging = data.documents.some((d) => d.status === 'processing') || Boolean(data.assigning && waiting.current?.(data.documents));
        if (stillChanging) timer = setTimeout(tick, POLL_MS);
      } catch (err) {
        if (cancelled) return;
        failures += 1;
        setFailed(true);
        if (stillChanging && worthRetrying(err)) timer = setTimeout(tick, retryDelay(failures, POLL_MS));
      }
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [bank, pollKey]);

  const reload = useCallback(() => setPollKey((k) => k + 1), []);

  const patch = useCallback((changed: KnowledgeDocument[]) => {
    const byId = new Map(changed.map((doc) => [doc._id, doc]));
    setDocuments((current) => current && current.map((doc) => byId.get(doc._id) ?? doc));
  }, []);

  return { bank, documents, assigning, failed, reload, patch };
}
