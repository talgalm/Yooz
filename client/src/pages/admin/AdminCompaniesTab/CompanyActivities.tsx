import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import { languageOf } from '../../../utils/languages';
import { fetchOrganizationActivities, type OrganizationActivity } from '../AdminAiAgentTab/aiAgentApi';
import { newActivityUrl } from '../AdminAiAgentTab/agentRoutes';
import { Button, ClickableRow, ErrorBox, Table, TableCard } from '../AdminAiAgentTab/styled';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { CodeText, EmptyNote, NameCell, Pill, SearchBox, SectionBar } from './styled';

export default function CompanyActivities({ companyId, audience, unitName, departmentNames }: { companyId: string; audience: string; unitName: string | null; departmentNames?: Record<string, string> }) {
  const t = useTranslations(texts);
  const { lang } = useLang();
  const navigate = useNavigate();
  const [activities, setActivities] = useState<OrganizationActivity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const locale = languageOf(lang).locale;

  useEffect(() => {
    fetchOrganizationActivities(companyId, audience).then((data) => setActivities(data.activities)).catch(() => setFailed(true));
  }, [companyId, audience]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!activities || !needle) return activities ?? [];
    return activities.filter((a) => `${a.name} ${a.code}`.toLowerCase().includes(needle));
  }, [activities, query]);

  const open = (id: string) => navigate(`/admin/activities/${id}`);

  return (
    <>
      <SectionBar>
        <h3>{t.activitiesTitle(unitName)}</h3>
        {activities && activities.length > 0 && (
          <SearchBox style={{ width: 260, height: 40 }}>
            <CompanyIcon name="search" size={17} />
            <input type="search" value={query} placeholder={t.searchActivities} aria-label={t.searchActivities} onChange={(e) => setQuery(e.target.value)} />
          </SearchBox>
        )}
        <Button type="button" $variant="primary" onClick={() => navigate(newActivityUrl(companyId, audience))}>
          <CompanyIcon name="plus" size={16} stroke={2.2} />
          {t.emptyActivity}
        </Button>
      </SectionBar>

      {failed && <ErrorBox>{t.failed}</ErrorBox>}
      {activities && activities.length === 0 && (
        <EmptyNote style={{ paddingTop: 8 }}>
          <b>{t.noActivities}</b>
          <p>{t.noActivitiesHint}</p>
        </EmptyNote>
      )}
      {activities && activities.length > 0 && shown.length === 0 && <EmptyNote style={{ paddingTop: 8 }}><p>{t.noActivityMatches}</p></EmptyNote>}
      {shown.length > 0 && (
        <TableCard>
          <Table>
            <thead>
              <tr>
                <th>{t.colActivity}</th>
                <th>{t.colCode}</th>
                <th>{t.colStatus}</th>
                <th>{t.colPlayers}</th>
                <th>{t.colCreated}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((activity) => (
                <ClickableRow
                  key={activity._id}
                  tabIndex={0}
                  onClick={() => open(activity._id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') open(activity._id); }}
                >
                  <td>
                    <NameCell>
                      <b>{activity.name}</b>
                      {activity.learning && <Pill $tone="violet">{t.learningPill}</Pill>}
                      {activity.fromAgent && <Pill>{t.agentPill}</Pill>}
                      {activity.audience && departmentNames?.[activity.audience] && <Pill>{departmentNames[activity.audience]}</Pill>}
                    </NameCell>
                  </td>
                  <td><CodeText>{activity.code}</CodeText></td>
                  <td><Pill $tone={activity.status === 'live' ? 'green' : 'amber'}>{activity.status === 'live' ? t.statusLive : t.statusPreview}</Pill></td>
                  <td style={{ fontVariantNumeric: 'tabular-nums' }}>{activity.players.toLocaleString(locale)}</td>
                  <td style={{ whiteSpace: 'nowrap', color: '#6f6b85', fontVariantNumeric: 'tabular-nums' }}>{new Date(activity.createdAt).toLocaleDateString(locale)}</td>
                </ClickableRow>
              ))}
            </tbody>
          </Table>
        </TableCard>
      )}
    </>
  );
}
