import { useEffect, useState, type ChangeEvent } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { Input, Select, SelectionButton, SelectionGroup } from '../../../components/styled';
import { SectionDescription, SectionLabelSmall } from '../styled';
import { fetchDocuments, fetchOrganizations, type KnowledgeDocument, type Organization } from '../AdminAiAgentTab/aiAgentApi';
import { learningBlockers, type LearningChannel, type LearningSettings } from '../../../utils/learning';
import { delayAmount, delayPatch, MAX_DELAY, shownDelayUnit, type DelayUnit } from '../../../utils/retestDelay';
import { texts } from './LearningSection.i18n';
import LearningExtras from './LearningExtras';
import { Card, Check, Chip, Chips, Field, Grid, Header, Notice, Title, Toggle } from './LearningSection.styled';

const CHANNELS: LearningChannel[] = ['email', 'sms', 'both', 'whatsapp'];

type NumberKey = 'passMark' | 'retestQuestions' | 'daysToComplete' | 'reminderHoursBefore' | 'lessonMaxWords';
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
  const [chosenUnit, setChosenUnit] = useState<DelayUnit | null>(null);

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
      if (e.target.value !== '' && Number.isFinite(parsed)) onChange({ ...value, [key]: Math.max(0, Math.round(parsed)) });
    },
    onBlur: () => set(key, Math.min(max, Math.max(min, value[key]))),
  });
  const delayUnit = shownDelayUnit(chosenUnit, value);
  const changeDelay = (unit: DelayUnit, amount: number) => {
    setChosenUnit(unit);
    onChange({ ...value, ...delayPatch(unit, Math.min(MAX_DELAY[unit], Math.max(0, Math.round(amount)))) });
  };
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
      {loadFailed && <Notice>{t.loadFailed}</Notice>}

      <Field>
        <SectionLabelSmall style={{ marginBottom: 0 }}>{t.organization}</SectionLabelSmall>
        <Select value={organizationId ?? ''} onChange={(e) => { onOrganizationChange(e.target.value || null); set('documentIds', []); }}>
          <option value="">{t.noOrganization}</option>
          {organizations.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
        </Select>
        <SectionDescription style={{ margin: 0 }}>{t.organizationHint}</SectionDescription>
      </Field>

      {value.enabled && (
        <>
          {blockers.length > 0 && <Notice>{blockers.map((b) => t[`blocker_${b}`]).join(' ')}</Notice>}

          <Grid>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.passMark}</SectionLabelSmall>
              <Input {...numberField('passMark', 1, 100)} />
            </Field>
            <Field>
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.retestQuestions}</SectionLabelSmall>
              <Input {...numberField('retestQuestions', 3, 8)} />
            </Field>
            <Field as="div">
              <SectionLabelSmall style={{ marginBottom: 0 }}>{t.retestDelay}</SectionLabelSmall>
              <div style={{ display: 'flex', gap: 8 }}>
                <Input
                  type="number"
                  min={0}
                  max={MAX_DELAY[delayUnit]}
                  aria-label={t.retestDelay}
                  value={delayAmount(value, delayUnit)}
                  style={{ flex: 1, minWidth: 0 }}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (e.target.value !== '' && Number.isFinite(parsed)) changeDelay(delayUnit, parsed);
                  }}
                />
                <Select aria-label={t.retestUnit} value={delayUnit} style={{ width: 'auto' }} onChange={(e) => changeDelay(e.target.value as DelayUnit, delayAmount(value, delayUnit))}>
                  <option value="days">{t.unitDays}</option>
                  <option value="hours">{t.unitHours}</option>
                  <option value="minutes">{t.unitMinutes}</option>
                </Select>
              </div>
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
            {value.channel === 'whatsapp' && <SectionDescription style={{ margin: 0 }}>{t.whatsappHint}</SectionDescription>}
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

          <LearningExtras value={value} onChange={onChange} />
        </>
      )}
    </Card>
  );
}
