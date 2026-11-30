import { useEffect, useState, type ChangeEvent } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { Input, Select, SelectionButton, SelectionGroup } from '../../../components/styled';
import { SectionDescription, SectionLabelSmall } from '../styled';
import { fetchDocuments, fetchOrganizations, type KnowledgeDocument, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { learningBlockers, type LearningChannel, type LearningSettings } from '../../../utils/learning';
import { texts } from './LearningSection.i18n';

const Card = styled('section')({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  padding: '20px 24px',
  marginTop: 16,
  borderRadius: 16,
  border: '1px solid #ececf4',
  background: '#fff',
  minWidth: 0,
  '@media (max-width: 600px)': { padding: '16px 14px' },
});

const Header = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  paddingBottom: 10,
  borderBottom: '1px solid #f0f0f4',
});

const Title = styled('h3')({ margin: 0, fontSize: 15, fontWeight: 700, color: '#333' });

const Toggle = styled('label')({ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600, color: '#333' });

const Grid = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
  gap: 14,
});

const Field = styled('label')({ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 });

const Notice = styled('div')({
  padding: '10px 14px',
  borderRadius: 12,
  background: '#fff8e6',
  border: '1px solid #f3dfae',
  color: '#7a5a12',
  fontSize: 13,
  lineHeight: 1.6,
});

const Chips = styled('div')({ display: 'flex', flexWrap: 'wrap', gap: 8 });

const Chip = styled('button')<{ selected: boolean }>(({ selected }) => ({
  padding: '7px 12px',
  borderRadius: 999,
  border: `1.5px solid ${selected ? '#6c5ce7' : '#e3e1ee'}`,
  background: selected ? '#f1eefe' : '#fff',
  color: selected ? '#5a4bd6' : '#443c66',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
}));

const Check = styled('input')({ width: 18, height: 18, accentColor: '#6c5ce7', flexShrink: 0 });

const CHANNELS: LearningChannel[] = ['email', 'sms', 'both'];

type NumberKey = 'passMark' | 'retestQuestions' | 'daysUntilRetest' | 'daysToComplete' | 'reminderHoursBefore' | 'lessonMaxWords';
const HOURS = Array.from({ length: 24 }, (_, h) => h);

interface LearningSectionProps {
  value: LearningSettings;
  onChange: (next: LearningSettings) => void;
  organizationId: string | null;
  onOrganizationChange: (id: string | null) => void;
  connectionType: string;
  loginFields: Set<string>;
}

export default function LearningSection({ value, onChange, organizationId, onOrganizationChange, connectionType, loginFields }: LearningSectionProps) {
  const t = useTranslations(texts);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    fetchOrganizations().then((data) => setOrganizations(data.organizations)).catch(() => setLoadFailed(true));
  }, []);

  useEffect(() => {
    if (!organizationId) {
      setDocuments([]);
      return;
    }
    fetchDocuments(organizationId)
      .then((data) => setDocuments(data.documents.filter((d) => d.status === 'ready')))
      .catch(() => setDocuments([]));
  }, [organizationId]);

  const set = <K extends keyof LearningSettings>(key: K, next: LearningSettings[K]) => onChange({ ...value, [key]: next });
  const numberField = (key: NumberKey, min: number, max: number) => ({
    type: 'number',
    min,
    max,
    value: value[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const parsed = Number(e.target.value);
      if (e.target.value !== '' && Number.isFinite(parsed)) set(key, Math.max(0, Math.round(parsed)));
    },
    onBlur: () => set(key, Math.min(max, Math.max(min, value[key]))),
  });
  const toggleDocument = (id: string) => set('documentIds', value.documentIds.includes(id) ? value.documentIds.filter((d) => d !== id) : [...value.documentIds, id]);
  const blockers = learningBlockers({ connectionType, loginFields, organizationId });

  return (
    <Card>
      <Header>
        <Title>{t.title}</Title>
      </Header>
      <Toggle>
        <Check type="checkbox" checked={value.enabled} onChange={(e) => set('enabled', e.target.checked)} />
        {t.enable}
      </Toggle>
      <SectionDescription style={{ margin: 0 }}>{t.description}</SectionDescription>

      {value.enabled && (
        <>
          {blockers.length > 0 && <Notice>{blockers.map((b) => t[`blocker_${b}`]).join(' ')}</Notice>}
          {loadFailed && <Notice>{t.loadFailed}</Notice>}

          <Field>
            <SectionLabelSmall style={{ marginBottom: 0 }}>{t.organization}</SectionLabelSmall>
            <Select value={organizationId ?? ''} onChange={(e) => { onOrganizationChange(e.target.value || null); set('documentIds', []); }}>
              <option value="">{t.noOrganization}</option>
              {organizations.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </Select>
            <SectionDescription style={{ margin: 0 }}>{t.organizationHint}</SectionDescription>
          </Field>

          <Grid>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.passMark}</SectionLabelSmall>
              <Input {...numberField('passMark', 1, 100)} />
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.retestQuestions}</SectionLabelSmall>
              <Input {...numberField('retestQuestions', 3, 8)} />
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.daysUntilRetest}</SectionLabelSmall>
              <Input {...numberField('daysUntilRetest', 1, 14)} />
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.daysToComplete}</SectionLabelSmall>
              <Input {...numberField('daysToComplete', 1, 14)} />
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.reminderHours}</SectionLabelSmall>
              <Input {...numberField('reminderHoursBefore', 0, 72)} />
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.sendHour}</SectionLabelSmall>
              <Select value={value.sendHour} onChange={(e) => set('sendHour', Number(e.target.value))}>
                {HOURS.map((h) => <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>)}
              </Select>
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.lessonMaxWords}</SectionLabelSmall>
              <Input {...numberField('lessonMaxWords', 60, 400)} />
            </Field>
          </Grid>
          <SectionDescription style={{ margin: '-4px 0 0' }}>{t.passMarkHint} {t.reminderHint}.</SectionDescription>

          <Field as="div">
            <SectionLabelSmall style={{ marginBottom: 0 }}>{t.channel}</SectionLabelSmall>
            <SelectionGroup>
              {CHANNELS.map((channel) => (
                <SelectionButton key={channel} type="button" selected={value.channel === channel} onClick={() => set('channel', channel)}>
                  {t[`channel_${channel}`]}
                </SelectionButton>
              ))}
            </SelectionGroup>
          </Field>

          <Field>
            <SectionLabelSmall style={{ marginBottom: 0 }}>{t.contactEmail}</SectionLabelSmall>
            <Input type="email" dir="ltr" placeholder={t.contactEmailPlaceholder} value={value.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} />
          </Field>

          {organizationId && (
            <Field as="div">
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.documents}</SectionLabelSmall>
              {documents.length === 0 ? (
                <SectionDescription style={{ margin: 0 }}>{t.noDocuments}</SectionDescription>
              ) : (
                <Chips>
                  {documents.map((d) => (
                    <Chip key={d._id} type="button" selected={value.documentIds.includes(d._id)} aria-pressed={value.documentIds.includes(d._id)} onClick={() => toggleDocument(d._id)}>
                      {d.title}
                    </Chip>
                  ))}
                </Chips>
              )}
              <SectionDescription style={{ margin: 0 }}>{t.documentsHint}</SectionDescription>
            </Field>
          )}

          <Toggle>
            <Check type="checkbox" checked={value.requireApproval} onChange={(e) => set('requireApproval', e.target.checked)} />
            {t.requireApproval}
          </Toggle>
          <SectionDescription style={{ margin: '-8px 0 0' }}>{t.requireApprovalHint}</SectionDescription>
          <Toggle>
            <Check type="checkbox" checked={value.webSearch} onChange={(e) => set('webSearch', e.target.checked)} />
            {t.webSearch}
          </Toggle>
          <SectionDescription style={{ margin: '-8px 0 0' }}>{t.webSearchHint}</SectionDescription>
        </>
      )}
    </Card>
  );
}
