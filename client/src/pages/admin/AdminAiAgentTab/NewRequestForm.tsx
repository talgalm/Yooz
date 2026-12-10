import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { UiIcon } from './AdminAiAgentTab.icons';
import { kindLabel } from './agentLabels';
import { agentRequestUrl } from './agentRoutes';
import {
  MAX_ACTIVITIES,
  MAX_SERIES_PARTS,
  STATION_KINDS,
  createRequest,
  fetchOrganizationActivities,
  fetchResultGaps,
  type KnowledgeDocument,
  type OrganizationActivity,
  type Organization,
  type RequestMode,
  type StationKind,
  type WebSearchLevel,
} from './aiAgentApi';
import {
  BigTextArea,
  Button,
  Card,
  ComposerTitle,
  ErrorBox,
  ExampleChip,
  Field,
  Grid,
  Hint,
  PageSub,
  Row,
  Segment,
  Segments,
  SelectInput,
  SettingsPanel,
  Spacer,
  TextInput,
} from './styled';

const ALL_ACTIVITIES = 'all';

const MODES: RequestMode[] = ['topic', 'gaps', 'manual'];
const WEB_LEVELS: WebSearchLevel[] = ['off', 'gaps', 'allowed'];

interface NewRequestFormProps {
  bank: string;
  organization: Organization | null;
  documents: KnowledgeDocument[] | null;
  autoFocus?: boolean;
}

export default function NewRequestForm({ bank, organization, documents, autoFocus }: NewRequestFormProps) {
  const t = useTranslations(texts);
  const navigate = useNavigate();
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [mode, setMode] = useState<RequestMode>('topic');
  const [prompt, setPrompt] = useState('');
  const [stationCount, setStationCount] = useState(8);
  const [activityCount, setActivityCount] = useState(1);
  const [duration, setDuration] = useState('');
  const [audience, setAudience] = useState('');
  const [language, setLanguage] = useState<'he' | 'en'>('he');
  const [webSearch, setWebSearch] = useState<WebSearchLevel>('gaps');
  const [approvePlan, setApprovePlan] = useState(false);
  const [manualKinds, setManualKinds] = useState<StationKind[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [series, setSeries] = useState(false);
  const [images, setImages] = useState(false);
  const [englishVersion, setEnglishVersion] = useState(false);
  const [activities, setActivities] = useState<OrganizationActivity[]>([]);
  const [resultSource, setResultSource] = useState(ALL_ACTIVITIES);
  const [fromActivityId, setFromActivityId] = useState<string | undefined>(undefined);
  const [resultNote, setResultNote] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  const [params, setParams] = useSearchParams();
  const gapsFrom = params.get('gapsFrom');
  const maxParts = series ? MAX_SERIES_PARTS : MAX_ACTIVITIES;

  const webDefault = organization ? organization.webSearchDefault : 'gaps';
  useEffect(() => {
    setSelectedDocs([]);
    setWebSearch(webDefault);
  }, [bank, webDefault]);

  useEffect(() => {
    if (!organization) return;
    fetchOrganizationActivities(organization._id).then((data) => setActivities(data.activities)).catch(() => setActivities([]));
  }, [organization]);

  const fillFromResults = async (source: string) => {
    if (!organization) return;
    setFilling(true);
    setResultNote(null);
    try {
      const activityId = source === ALL_ACTIVITIES ? null : source;
      const result = await fetchResultGaps(organization._id, activityId, language);
      if (!result.prompt) {
        setResultNote(t.fromResultsEmpty);
      } else {
        setMode('gaps');
        setPrompt(result.prompt);
        setFromActivityId(activityId ?? undefined);
        setResultNote(t.fromResultsHint.replace('{n}', String(result.gaps.participants)));
      }
    } catch {
      setResultNote(t.fromResultsFailed);
    }
    setFilling(false);
  };

  useEffect(() => {
    if (!gapsFrom || !organization) return;
    setResultSource(gapsFrom);
    void fillFromResults(gapsFrom);
    const next = new URLSearchParams(params);
    next.delete('gapsFrom');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gapsFrom, organization]);

  const readyDocs = useMemo(() => (documents ?? []).filter((d) => d.status === 'ready'), [documents]);
  const bankName = organization?.name ?? t.generalBank;
  const canSend = prompt.trim().length >= 5 && (mode !== 'manual' || manualKinds.length > 0) && !sending;

  const toggleDoc = (id: string) => setSelectedDocs((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));

  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      const { request } = await createRequest({
        bank,
        mode,
        prompt: prompt.trim(),
        stationCount,
        activityCount,
        ...(duration && { durationMinutes: Number(duration) }),
        ...(audience.trim() && { audience: audience.trim() }),
        language,
        documentIds: selectedDocs,
        webSearch,
        approvePlan,
        manualKinds: mode === 'manual' ? manualKinds : [],
        ...(series && activityCount > 1 && { series: true }),
        ...(images && { images: true }),
        ...(englishVersion && language === 'he' && { englishVersion: true }),
        ...(mode === 'gaps' && fromActivityId && { fromActivityId }),
      });
      navigate(agentRequestUrl(request._id, bank));
    } catch (err) {
      setError(err instanceof Error && err.message === 'empty_bank' ? t.error_empty_bank : t.errorGeneric);
      setSending(false);
    }
  };

  return (
    <Card style={{ gap: 16, padding: 24 }}>
      <div>
        <ComposerTitle>{t.heroTitle}</ComposerTitle>
        <PageSub style={{ marginTop: 4 }}>{t.heroHint}</PageSub>
        {organization && <PageSub style={{ marginTop: 4 }}>{t.heroHintResults}</PageSub>}
      </div>
      <BigTextArea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit(); }}
        aria-label={t.heroTitle}
        autoFocus={autoFocus}
        rows={3}
      />
      <Row>
        <Hint style={{ fontSize: 13.5 }}>
          {t.buildFrom.replace('{bank}', bankName)} · {readyDocs.length === 0 ? t.noDocuments : t.docsReady.replace('{n}', String(readyDocs.length))}
        </Hint>
        <Button type="button" $variant="quiet" aria-expanded={showSettings} onClick={() => setShowSettings((v) => !v)}>
          {showSettings ? t.fewerSettings : t.moreSettings}
        </Button>
        <Spacer />
        <Button type="button" $variant="primary" disabled={!canSend} onClick={submit}>
          <UiIcon name="spark" size={17} />
          {sending ? t.starting : t.start}
        </Button>
      </Row>
      {error && <ErrorBox>{error}</ErrorBox>}
      {resultNote && !showSettings && <Hint role="status">{resultNote}</Hint>}

      {showSettings && (
        <SettingsPanel>
          <Grid>
            {mode !== 'manual' && (
              <Field>
                {t.stationCount}
                <TextInput type="number" min={1} max={20} value={stationCount} onChange={(e) => setStationCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
              </Field>
            )}
            <Field>
              {series ? t.partsCount : t.activityCount}
              <TextInput type="number" min={1} max={maxParts} value={activityCount} onChange={(e) => setActivityCount(Math.max(1, Math.min(maxParts, Number(e.target.value) || 1)))} />
            </Field>
            <Field>
              {t.duration}
              <TextInput type="number" min={5} max={180} placeholder={t.optional} value={duration} onChange={(e) => setDuration(e.target.value)} />
            </Field>
            <Field>
              {t.audience}
              <TextInput placeholder={t.optional} value={audience} onChange={(e) => setAudience(e.target.value)} />
            </Field>
          </Grid>

          <Field as="div">
            {t.mode}
            <Segments>
              {MODES.map((m) => (
                <Segment key={m} type="button" $active={mode === m} onClick={() => setMode(m)}>
                  {m === 'topic' ? t.modeTopic : m === 'gaps' ? t.modeGaps : t.modeManual}
                </Segment>
              ))}
            </Segments>
            {mode !== 'topic' && <Hint>{mode === 'gaps' ? t.modeGapsHint : t.modeManualHint}</Hint>}
          </Field>

          {organization && mode === 'gaps' && (
            <Field as="div">
              {t.fromResults}
              <Row>
                <SelectInput aria-label={t.fromResults} value={resultSource} onChange={(e) => setResultSource(e.target.value)} style={{ flex: '1 1 260px', width: 'auto' }}>
                  <option value={ALL_ACTIVITIES}>{t.fromResultsAll}</option>
                  {activities.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
                </SelectInput>
                <Button type="button" disabled={filling} onClick={() => void fillFromResults(resultSource)}>{filling ? t.fromResultsLoading : t.fromResultsFill}</Button>
              </Row>
              {resultNote && <Hint role="status">{resultNote}</Hint>}
            </Field>
          )}

          {mode === 'manual' && (
            <Field as="div">
              {t.stationKinds}
              <Row>
                {STATION_KINDS.map((k) => (
                  <ExampleChip key={k} type="button" onClick={() => setManualKinds((prev) => [...prev, k])}>+ {kindLabel(t, k)}</ExampleChip>
                ))}
              </Row>
              {manualKinds.length > 0 && (
                <Row>
                  {manualKinds.map((k, i) => (
                    <Button key={`${k}-${i}`} type="button" $small onClick={() => setManualKinds((prev) => prev.filter((_, idx) => idx !== i))}>
                      {i + 1}. {kindLabel(t, k)}
                      <UiIcon name="close" size={13} />
                    </Button>
                  ))}
                </Row>
              )}
            </Field>
          )}

          {readyDocs.length > 1 && (
            <Field as="div">
              {t.documents}
              <Row>
                {readyDocs.map((d) => (
                  <ExampleChip
                    key={d._id}
                    type="button"
                    aria-pressed={selectedDocs.includes(d._id)}
                    onClick={() => toggleDoc(d._id)}
                    style={selectedDocs.includes(d._id) ? { borderColor: '#b9aef5', background: '#f0edfb', color: '#4a3bc4' } : undefined}
                  >
                    {d.title}
                  </ExampleChip>
                ))}
              </Row>
              <Hint>{t.allDocuments}</Hint>
            </Field>
          )}

          <Field as="div">
            {t.webSearch}
            <Segments>
              {WEB_LEVELS.map((level) => (
                <Segment key={level} type="button" $active={webSearch === level} onClick={() => setWebSearch(level)}>
                  {level === 'off' ? t.webOff : level === 'gaps' ? t.webGaps : t.webAllowed}
                </Segment>
              ))}
            </Segments>
            <Hint>{webSearch === 'off' ? t.webOffHint : webSearch === 'gaps' ? t.webGapsHint : t.webAllowedHint}</Hint>
          </Field>

          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <Field as="div">
              {t.language}
              <Segments>
                <Segment type="button" $active={language === 'he'} onClick={() => setLanguage('he')}>{t.langHe}</Segment>
                <Segment type="button" $active={language === 'en'} onClick={() => setLanguage('en')}>{t.langEn}</Segment>
              </Segments>
            </Field>
            <Row as="label" style={{ fontSize: 14, color: '#333', cursor: 'pointer' }}>
              <input type="checkbox" checked={approvePlan} onChange={(e) => setApprovePlan(e.target.checked)} style={{ accentColor: '#6c5ce7', width: 16, height: 16 }} />
              {t.approvePlan}
            </Row>
          </Row>

          <Field as="div">
            <Row as="label" style={{ fontSize: 14, color: '#333', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={series}
                onChange={(e) => {
                  setSeries(e.target.checked);
                  setActivityCount(e.target.checked ? Math.max(2, activityCount) : Math.min(MAX_ACTIVITIES, activityCount));
                }}
                style={{ accentColor: '#6c5ce7', width: 16, height: 16 }}
              />
              {t.series}
            </Row>
            {series && <Hint>{t.seriesHint}</Hint>}
            <Row as="label" style={{ fontSize: 14, color: '#333', cursor: 'pointer' }}>
              <input type="checkbox" checked={images} onChange={(e) => setImages(e.target.checked)} style={{ accentColor: '#6c5ce7', width: 16, height: 16 }} />
              {t.images}
            </Row>
            {images && <Hint>{t.imagesHint}</Hint>}
            {language === 'he' && (
              <Row as="label" style={{ fontSize: 14, color: '#333', cursor: 'pointer' }}>
                <input type="checkbox" checked={englishVersion} onChange={(e) => setEnglishVersion(e.target.checked)} style={{ accentColor: '#6c5ce7', width: 16, height: 16 }} />
                {t.englishVersion}
              </Row>
            )}
          </Field>
        </SettingsPanel>
      )}
    </Card>
  );
}
