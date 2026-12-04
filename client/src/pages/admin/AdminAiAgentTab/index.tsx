import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import KnowledgeBankPanel from './KnowledgeBankPanel';
import NewRequestForm from './NewRequestForm';
import RequestHistory from './RequestHistory';
import RequestView from './RequestView';
import { AgentRoot } from './styled';
import { useKnowledgeBank } from './useKnowledgeBank';

function AgentHome({ initialBank }: { initialBank: string | null }) {
  const knowledge = useKnowledgeBank(initialBank);
  return (
    <>
      <KnowledgeBankPanel knowledge={knowledge} />
      <NewRequestForm knowledge={knowledge} />
      <RequestHistory />
    </>
  );
}

export default function AdminAiAgentTab() {
  const [searchParams] = useSearchParams();
  const requestId = searchParams.get('request');
  const bank = searchParams.get('bank');

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [requestId]);

  return (
    <AgentRoot>
      {requestId ? <RequestView key={requestId} id={requestId} /> : <AgentHome key={bank ?? 'home'} initialBank={bank} />}
    </AgentRoot>
  );
}
