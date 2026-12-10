import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { texts } from './AdminAiAgentTab.i18n';
import { statusLabel, statusTone } from './agentLabels';
import { agentRequestUrl } from './agentRoutes';
import { fetchRequests, shekels, type GenerationRequestSummary } from './aiAgentApi';
import { CardTitle, Chip, ClickableRow, Muted, Table, TableCard } from './styled';

const SHOWN = 12;

export default function RequestHistory({ bank }: { bank: string }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const navigate = useNavigate();
  const [requests, setRequests] = useState<GenerationRequestSummary[] | null>(null);

  useEffect(() => {
    fetchRequests(bank).then((data) => setRequests(data.requests)).catch(() => setRequests([]));
  }, [bank]);

  if (!requests) return null;

  return (
    <section style={{ marginTop: 28 }}>
      <CardTitle style={{ margin: '0 4px 12px' }}>{t.recent}</CardTitle>
      {requests.length === 0 ? (
        <Muted style={{ display: 'block', margin: '0 4px' }}>{t.noRequests}</Muted>
      ) : (
        <TableCard>
          <Table>
            <thead>
              <tr>
                <th>{t.requestCol}</th>
                <th>{t.statusCol}</th>
                <th>{t.dateCol}</th>
                <th>{t.costCol}</th>
              </tr>
            </thead>
            <tbody>
              {requests.slice(0, SHOWN).map((r) => (
                <ClickableRow
                  key={r._id}
                  tabIndex={0}
                  onClick={() => navigate(agentRequestUrl(r._id, bank))}
                  onKeyDown={(e) => { if (e.key === 'Enter') navigate(agentRequestUrl(r._id, bank)); }}
                >
                  <td style={{ maxWidth: 560 }}>
                    <div style={{ fontWeight: 600, color: '#241f38', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.prompt}</div>
                  </td>
                  <td><Chip $tone={statusTone(r.status)}>{statusLabel(t, r.status)}</Chip></td>
                  <td style={{ color: '#888', whiteSpace: 'nowrap' }}>{new Date(r.createdAt).toLocaleDateString(languageOf(lang).locale)}</td>
                  <td style={{ color: '#888', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{t.costValue.replace('{value}', shekels(r.costUsd))}</td>
                </ClickableRow>
              ))}
            </tbody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}
