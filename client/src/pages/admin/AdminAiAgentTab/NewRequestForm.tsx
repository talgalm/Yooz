import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { UiIcon } from './AdminAiAgentTab.icons';
import { kindLabel } from './agentLabels';
import { agentRequestUrl } from './agentRoutes';
import {
  GENERAL_BANK,
  STATION_KINDS,
  createRequest,
  type RequestMode,
  type StationKind,
  type WebSearchLevel,
} from './aiAgentApi';
import type { KnowledgeBank } from './useKnowledgeBank';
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
  SettingsPanel,
  Spacer,
  TextInput,
} from './styled';

const MODES: RequestMode[] = ['topic', 'gaps', 'manual'];
const WEB_LEVELS: WebSearchLevel[] = ['off', 'gaps', 'allowed'];

export default function NewRequestForm({ knowledge }: { knowledge: KnowledgeBank }) {
  const t = useTranslations(texts);
  const navigate = useNavigate();
  const { organizations, documents } = knowledge;
  const bank = knowledge.bank ?? GENERAL_BANK;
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

  useEffect(() => {
    setSelectedDocs([]);
    const organization = organizations.find((o) => o._id === bank);
    setWebSearch(organization ? organization.webSearchDefault : 'gaps');
  }, [bank, organizations]);

  const readyDocs = useMemo(() => (documents ?? []).filter((d) => d.status === 'ready'), [documents]);
  const bankName = organizations.find((o) => o._id === bank)?.name ?? t.generalBank;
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
      });
      navigate(agentRequestUrl(request._id));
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
      </div>
      <BigTextArea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit(); }}
        aria-label={t.heroTitle}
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
              {t.activityCount}
              <TextInput type="number" min={1} max={3} value={activityCount} onChange={(e) => setActivityCount(Math.max(1, Math.min(3, Number(e.target.value) || 1)))} />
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
        </SettingsPanel>
      )}
    </Card>
  );
}
