import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { UiIcon } from './AdminAiAgentTab.icons';
import { BuildProgress, FoundPassages, PlanPanel } from './BuildPanels';
import SourceConnector from './SourceConnector';
import SourcePanel from './SourcePanel';
import StationEditor from './StationEditor';
import StationImagePanel from './StationImagePanel';
import StationList, { type ListRow, type RowKey } from './StationList';
import { SOURCELESS_KINDS, kindLabel, stationSummary, statusLabel, statusTone } from './agentLabels';
import { AGENT_URL, agentRequestUrl, companyUrl } from './agentRoutes';
import CompanyCrumbs from '../AdminCompaniesTab/CompanyCrumbs';
import {
  GENERAL_BANK,
  RUNNING_STATUSES,
  STATION_KINDS,
  approvePlan,
  createRequest,
  fetchActivityCode,
  fetchOrganizations,
  fetchRequest,
  regenerateStation,
  repeatRequest,
  saveRequest,
  type DraftActivity,
  type DraftStation,
  type Evidence,
  type GenerationPlan,
  type GenerationRequest,
  type StationKind,
  ILLUSTRATED_KINDS,
  scheduleSeries,
  type CompanySite,
} from './aiAgentApi';
import { audienceGroups } from '../AdminCompaniesTab/audiences';
import { itemReference, itemSourceIds } from './stationItems';
import { retryDelay, worthRetrying } from './pollBackoff';
import { saveErrorText } from './requestErrors';
import { texts as requestErrorTexts } from './requestErrors.i18n';
import {
  AddRow,
  Button,
  Chip,
  Columns,
  EditorCard,
  EditorHead,
  ErrorBox,
  Field,
  FieldLabel,
  GapNote,
  InfoBox,
  KindBadge,
  LinkButton,
  Muted,
  NoticePanel,
  PulseDot,
  Row,
  Segment,
  Segments,
  SelectInput,
  SkeletonBar,
  Stack,
  Strip,
  StripPrompt,
  TextArea,
  TitleInput,
  TitleMeta,
  TitleRow,
} from './styled';

type Texts = typeof texts.he;

const POLL_MS = 2000;

function resolveEvidence(ids: string[], evidence: Evidence[]): Evidence[] {
  return ids.map((id) => evidence.find((e) => e.id === id)).filter((e): e is Evidence => Boolean(e));
}

function draftRows(t: Texts, activity: DraftActivity, unseen: Set<number>): ListRow[] {
  const rows: ListRow[] = [];
  if (activity.intro.trim()) rows.push({ key: 'intro', title: t.openingCard, sub: activity.intro });
  activity.stations.forEach((s, i) => rows.push({
    key: i,
    kind: s.kind,
    title: s.title,
    sub: [kindLabel(t, s.kind), stationSummary(t, s)].filter(Boolean).join(' · '),
    flag: unseen.has(i) ? 'changed' : s.problems.length > 0 ? 'review' : undefined,
  }));
  if (activity.outro.trim()) rows.push({ key: 'outro', title: t.closingCard, sub: activity.outro });
  return rows;
}

export default function RequestView({ id }: { id: string }) {
  const t = useTranslations(texts);
  const errorTexts = useTranslations(requestErrorTexts);
  const navigate = useNavigate();
  const canSchedule = useAdminAuth().admin?.role !== 'customer';
  const [request, setRequest] = useState<GenerationRequest | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pollKey, setPollKey] = useState(0);
  const [bankName, setBankName] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftActivity[] | null>(null);
  const [plan, setPlan] = useState<GenerationPlan | null>(null);
  const [activityIndex, setActivityIndex] = useState(0);
  const [selected, setSelected] = useState<RowKey>(0);
  const [item, setItem] = useState(0);
  const [unseen, setUnseen] = useState<Set<string>>(() => new Set());
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [seriesNote, setSeriesNote] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [bankSites, setBankSites] = useState<CompanySite[]>([]);
  const [seriesUnit, setSeriesUnit] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [playCode, setPlayCode] = useState<string | null>(null);
  const [newKind, setNewKind] = useState<StationKind>('trivia');
  const [newTopic, setNewTopic] = useState('');
  const [layoutTick, bumpLayout] = useReducer((n: number) => n + 1, 0);
  const fromRef = useRef<HTMLElement | null>(null);
  const toRef = useRef<HTMLElement | null>(null);
  const columnsRef = useRef<HTMLDivElement | null>(null);
  const selectionRef = useRef('0:0');
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(async () => {
    const data = await fetchRequest(id);
    setRequest(data.request);
    return data.request;
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let loaded = false;
    let running = true;
    const tick = async () => {
      try {
        const current = await load();
        if (cancelled) return;
        loaded = true;
        failures = 0;
        setLoadFailed(false);
        running = RUNNING_STATUSES.includes(current.status);
        if (running) timer = setTimeout(tick, POLL_MS);
      } catch (err) {
        if (cancelled) return;
        failures += 1;
        if (!loaded) setLoadFailed(true);
        if (running && worthRetrying(err)) timer = setTimeout(tick, retryDelay(failures, POLL_MS));
      }
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [load, pollKey]);

  useEffect(() => {
    if (!request) return;
    const stage = `${request._id}:${request.status}`;
    if (loadedFor.current === stage) return;
    if (['ready', 'stopped', 'saved'].includes(request.status) && request.drafts.length > 0) {
      loadedFor.current = stage;
      setDrafts(request.drafts);
      setSavedIds(request.activityIds ?? []);
      setSelected(0);
      setItem(0);
    } else if (request.status === 'awaiting_plan' && request.plan) {
      loadedFor.current = stage;
      setPlan(request.plan);
      setSelected(0);
      setNewTopic(request.coverage.find((c) => c.status !== 'missing')?.topic ?? '');
    }
  }, [request]);

  const bankKey = request?.bankKey;
  const general = bankKey === GENERAL_BANK;
  useEffect(() => {
    if (!bankKey) return;
    if (bankKey === GENERAL_BANK) {
      setBankName(null);
      setBankSites([]);
      return;
    }
    fetchOrganizations()
      .then((data) => {
        const bank = data.organizations.find((o) => o._id === bankKey);
        setBankName(bank?.name ?? null);
        setBankSites(bank?.sites ?? []);
      })
      .catch(() => setBankName(null));
  }, [bankKey]);

  useEffect(() => {
    if (savedIds.length === 0) return;
    fetchActivityCode(savedIds[0]).then(setPlayCode).catch(() => setPlayCode(null));
  }, [savedIds]);

  useEffect(() => {
    selectionRef.current = `${activityIndex}:${String(selected)}`;
  }, [activityIndex, selected]);

  if (loadFailed) return <ErrorBox>{t.errorGeneric}</ErrorBox>;
  if (!request) return <Muted>{t.loading}</Muted>;

  const running = RUNNING_STATUSES.includes(request.status);
  const awaiting = request.status === 'awaiting_plan' && plan !== null;
  const saved = savedIds.length > 0;
  const activities = drafts ?? request.drafts;
  const activityCount = Math.max(drafts?.length ?? 0, plan?.activities.length ?? 0, request.plan?.activities.length ?? 0, 1);
  const activity = drafts?.[activityIndex] ?? null;
  const gaps = request.coverage.filter((c) => c.status === 'missing');

  const select = (key: RowKey) => {
    setSelected(key);
    setItem(0);
    if (typeof key === 'number') {
      setUnseen((prev) => {
        const next = new Set(prev);
        next.delete(`${activityIndex}:${key}`);
        return next;
      });
    }
  };

  const updateActivity = (change: (a: DraftActivity) => DraftActivity) =>
    setDrafts((prev) => prev?.map((a, i) => (i === activityIndex ? change(a) : a)) ?? prev);

  const updateStation = (ai: number, si: number, station: DraftStation) =>
    setDrafts((prev) => prev?.map((a, i) => (i === ai ? { ...a, stations: a.stations.map((s, j) => (j === si ? station : s)) } : a)) ?? prev);

  const setStationImage = (ai: number, si: number, imageUrl: string | undefined) =>
    setDrafts((prev) => prev?.map((a, i) => (i === ai ? { ...a, stations: a.stations.map((s, j) => (j === si ? { ...s, imageUrl } : s)) } : a)) ?? prev);

  const regenerate = async (si: number, instruction: string) => {
    const ai = activityIndex;
    const key = `${ai}:${si}`;
    setRegenerating(key);
    setActionError(null);
    try {
      const { draft } = await regenerateStation(request._id, ai, si, instruction);
      updateStation(ai, si, draft);
      if (selectionRef.current !== key) setUnseen((prev) => new Set(prev).add(key));
    } catch {
      setActionError(t.errorGeneric);
    } finally {
      setRegenerating(null);
    }
  };

  const save = async () => {
    if (!drafts) return;
    setBusy(true);
    setActionError(null);
    try {
      const { activityIds } = await saveRequest(request._id, drafts);
      setSavedIds(activityIds);
    } catch (err) {
      setActionError(saveErrorText(errorTexts, err));
    } finally {
      setBusy(false);
    }
  };

  const seriesGroups = audienceGroups({ sites: bankSites });
  const seriesUnits = seriesGroups.flatMap((group) => group.options.map((option) => option.value));
  const requestUnit = request.settings.audience ?? '';
  const seriesAudience = seriesUnit ?? (seriesUnits.includes(requestUnit) ? requestUnit : '');
  const needsUnit = seriesUnits.length > 0;

  const publishSeries = async () => {
    if (needsUnit && !seriesAudience) {
      setSeriesNote(t.seriesUnitRequired);
      return;
    }
    setScheduling(true);
    setSeriesNote(null);
    try {
      const { slots } = await scheduleSeries(request.bankKey, savedIds, seriesAudience || undefined);
      const first = slots[0] ? new Date(slots[0]).toLocaleDateString(undefined, { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric' }) : '';
      setSeriesNote(t.seriesScheduled.replace('{n}', String(slots.length)).replace('{date}', first));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setSeriesNote(code === 'plan_off' ? (seriesAudience ? t.seriesPlanOffUnit : t.seriesPlanOff) : code === 'unit_required' ? t.seriesUnitRequired : t.seriesFailed);
    }
    setScheduling(false);
  };

  const approve = async () => {
    if (!plan) return;
    setBusy(true);
    setActionError(null);
    try {
      await approvePlan(request._id, plan);
      setPlan(null);
      setPollKey((k) => k + 1);
    } catch {
      setActionError(t.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const resend = async (overrides: Parameters<typeof repeatRequest>[1] = {}) => {
    setBusy(true);
    setActionError(null);
    try {
      const { request: next } = await createRequest(repeatRequest(request, overrides));
      navigate(agentRequestUrl(next._id, next.bankKey));
    } catch {
      setActionError(t.errorGeneric);
      setBusy(false);
    }
  };

  const planStations = plan?.activities[activityIndex]?.stations ?? [];
  const changePlanStations = (stations: GenerationPlan['activities'][number]['stations']) =>
    setPlan((prev) => prev && { ...prev, activities: prev.activities.map((a, i) => (i === activityIndex ? { ...a, stations } : a)) });

  const runningPlan = request.plan?.activities[activityIndex]?.stations ?? [];
  const written = request.drafts[activityIndex]?.stations ?? [];

  let rows: ListRow[] = [];
  let skeleton = 0;
  if (activity) {
    rows = draftRows(t, activity, new Set([...unseen].filter((k) => k.startsWith(`${activityIndex}:`)).map((k) => Number(k.split(':')[1]))));
  } else if (awaiting) {
    rows = planStations.map((s, i) => ({ key: i, kind: s.kind, title: s.title, sub: `${kindLabel(t, s.kind)} · ${s.topic}` }));
  } else if (runningPlan.length > 0) {
    rows = runningPlan.map((p, i) => {
      const done = written[i];
      if (done) return { key: i, kind: done.kind, title: done.title, sub: [kindLabel(t, done.kind), stationSummary(t, done)].filter(Boolean).join(' · ') };
      return { key: i, kind: p.kind, title: p.title, sub: kindLabel(t, p.kind), state: request.status === 'writing' ? 'writing' : 'queued' };
    });
  } else if (running) {
    skeleton = request.settings.stationCount;
  }

  const station = activity && typeof selected === 'number' ? activity.stations[selected] ?? null : null;
  const plannedStation = awaiting && typeof selected === 'number' ? planStations[selected] ?? null : null;
  const sourceIds = station ? itemSourceIds(station, item) : plannedStation ? plannedStation.evidenceIds : [];
  const sourceEvidence = resolveEvidence(sourceIds, request.evidence);
  const reference = station ? itemReference(station, item) : plannedStation ? `${plannedStation.title} ${plannedStation.teaches}` : '';
  const sourceless = station ? SOURCELESS_KINDS.includes(station.kind) : plannedStation ? SOURCELESS_KINDS.includes(plannedStation.kind) : false;
  const message = activity && (selected === 'intro' || selected === 'outro') ? selected : null;

  const title = activity?.title ?? plan?.activities[activityIndex]?.title ?? request.plan?.activities[activityIndex]?.title ?? null;
  const stationTotal = activity?.stations.length ?? (awaiting ? planStations.length : runningPlan.length);
  const meta = running || awaiting ? [statusLabel(t, request.status)] : [t.metaStations.replace('{n}', String(stationTotal))];

  const errorText = request.error ? (t[`err_${request.error}` as keyof Texts] ?? t.errorGeneric) : null;
  const stopText = request.stopReason ? t[`stop_${request.stopReason}` as keyof Texts] : null;
  const usableTopics = request.coverage.filter((c) => c.status !== 'missing');

  const webWasOff = request.settings.webSearch === 'off';
  const noMaterial = request.status === 'failed' && request.error === 'no_material';
  const documentsRead = new Set(request.evidence.filter((e) => e.kind === 'bank').map((e) => e.documentId ?? e.documentTitle)).size;

  const gapNotes = gaps.length > 0 && !running && (
    <GapNote>
      <UiIcon name="warn" size={16} />
      <div>
        <div style={{ fontWeight: 600 }}>{t.gapsTitle}</div>
        <ul style={{ margin: '4px 0 0', paddingInlineStart: 18 }}>
          {gaps.map((g) => <li key={g.topic}>{g.topic}</li>)}
        </ul>
        {webWasOff
          ? <LinkButton type="button" disabled={busy} onClick={() => resend({ webSearch: 'gaps' })} style={{ marginTop: 6 }}>{t.fillFromWeb}</LinkButton>
          : <div style={{ color: '#7a4b00', marginTop: 4 }}>{t.gapWebTried}</div>}
      </div>
    </GapNote>
  );

  const planFooter = awaiting && (
    <>
      <AddRow>
        <SelectInput value={newKind} onChange={(e) => setNewKind(e.target.value as StationKind)} aria-label={t.stationKinds}>
          {STATION_KINDS.map((k) => <option key={k} value={k}>{kindLabel(t, k)}</option>)}
        </SelectInput>
        {usableTopics.length > 0 && (
          <SelectInput value={newTopic} onChange={(e) => setNewTopic(e.target.value)} aria-label={t.coverageTitle}>
            {usableTopics.map((c) => <option key={c.topic} value={c.topic}>{c.topic}</option>)}
          </SelectInput>
        )}
        <Button
          type="button"
          $small
          onClick={() => {
            const coverage = usableTopics.find((c) => c.topic === newTopic);
            changePlanStations([...planStations, { kind: newKind, title: kindLabel(t, newKind), teaches: newTopic, topic: newTopic, evidenceIds: coverage?.evidenceIds ?? [] }]);
          }}
        >
          <UiIcon name="plus" size={14} />
          {t.addStation}
        </Button>
      </AddRow>
      {gapNotes}
    </>
  );

  return (
    <>
      {general
        ? <CompanyCrumbs root={{ label: t.agentHome, to: AGENT_URL }} current={t.requestCrumb} />
        : <CompanyCrumbs trail={[{ label: bankName ?? '', to: companyUrl(request.bankKey, 'schedule') }]} current={t.requestCrumb} />}
      <Strip>
        <StripPrompt title={request.prompt}><b>{t.requestLabel}</b>{request.prompt}</StripPrompt>
        {(running || awaiting) && (
          <Chip $tone={statusTone(request.status)}>
            {running && <PulseDot aria-hidden />}
            {statusLabel(t, request.status)}
          </Chip>
        )}
        {request.status === 'failed' ? (
          <>
            {general && <Button type="button" onClick={() => navigate(companyUrl(request.bankKey, 'agent'))}>{t.newRequest}</Button>}
            {!noMaterial && (
              <Button type="button" $variant="primary" disabled={busy} onClick={() => resend()}>
                <UiIcon name="refresh" size={16} />
                {t.resend}
              </Button>
            )}
          </>
        ) : saved ? (
          <>
            {playCode && (
              <Button type="button" onClick={() => window.open(`/play/${playCode}`, '_blank', 'noopener')}>
                <UiIcon name="play" size={16} />
                {t.playActivity}
              </Button>
            )}
            <Button type="button" $variant="primary" onClick={() => navigate(`/admin/activities/${savedIds[0]}`)}>
              {t.openActivity}
            </Button>
            {canSchedule && request.settings.series && savedIds.length > 1 && request.bankKey !== 'general' && (
              <>
                {needsUnit && (
                  <SelectInput value={seriesAudience} onChange={(e) => setSeriesUnit(e.target.value)} aria-label={t.seriesUnit} title={t.seriesUnit}>
                    <option value="" disabled>{t.seriesUnitPick}</option>
                    {seriesGroups.map((group) => (
                      <optgroup key={group.site} label={group.site}>
                        {group.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </optgroup>
                    ))}
                  </SelectInput>
                )}
                <Button type="button" disabled={scheduling || (needsUnit && !seriesAudience)} onClick={() => void publishSeries()}>
                  <UiIcon name="refresh" size={16} />
                  {scheduling ? t.seriesScheduling : t.seriesSchedule}
                </Button>
              </>
            )}
            {request.settings.englishVersion && <Chip>{t.englishSaved}</Chip>}
            {seriesNote && <Muted role="status">{seriesNote}</Muted>}
          </>
        ) : (
          <>
            {general && <Button type="button" onClick={() => navigate(companyUrl(request.bankKey, 'agent'))}>{t.newRequest}</Button>}
            {drafts && (
              <Button type="button" $variant="primary" disabled={busy || regenerating !== null} onClick={save}>
                <UiIcon name="save" size={17} />
                {busy ? t.saving : t.save}
              </Button>
            )}
          </>
        )}
      </Strip>

      {noMaterial ? (
        <NoticePanel>
          <h3>{errorText}</h3>
          <div>{t.searchedSummary.replace('{docs}', String(documentsRead)).replace('{n}', String(request.evidence.length))}</div>
          {gaps.length > 0 && <ul>{gaps.map((g) => <li key={g.topic}>{g.topic}</li>)}</ul>}
          <Row style={{ marginTop: 4 }}>
            {webWasOff && (
              <Button type="button" $variant="primary" disabled={busy} onClick={() => resend({ webSearch: 'gaps' })}>
                <UiIcon name="globe" size={16} />
                {t.fillFromWeb}
              </Button>
            )}
            <Button type="button" onClick={() => navigate(companyUrl(request.bankKey, 'files'))}>
              <UiIcon name="doc" size={16} />
              {t.addMaterial}
            </Button>
          </Row>
        </NoticePanel>
      ) : (
        errorText && <ErrorBox style={{ marginTop: 14 }}>{errorText}</ErrorBox>
      )}
      {stopText && <InfoBox style={{ marginTop: 14 }}>{stopText} {t.stoppedHint}</InfoBox>}
      {actionError && <ErrorBox style={{ marginTop: 14 }}>{actionError}</ErrorBox>}

      {request.status !== 'failed' && (
        <>
          {activityCount > 1 && (
            <Segments style={{ marginTop: 22 }}>
              {Array.from({ length: activityCount }, (_, i) => (
                <Segment key={i} type="button" $active={i === activityIndex} onClick={() => { setActivityIndex(i); setSelected(0); setItem(0); }}>
                  {activities[i]?.title || t.activityTab.replace('{n}', String(i + 1))}
                </Segment>
              ))}
            </Segments>
          )}

          <TitleRow>
            {title !== null ? (
              <TitleInput
                value={title}
                disabled={!activity || saved}
                aria-label={t.activityTitle}
                size={Math.max(8, title.length + 2)}
                onChange={(e) => updateActivity((a) => ({ ...a, title: e.target.value }))}
              />
            ) : (
              <SkeletonBar $width="280px" style={{ height: 22, alignSelf: 'center' }} />
            )}
            <TitleMeta>{meta.join(' · ')}</TitleMeta>
          </TitleRow>

          <Columns ref={columnsRef}>
            <StationList
              rows={rows}
              selected={running ? null : selected}
              onSelect={running ? undefined : select}
              onRemove={awaiting ? (i) => { changePlanStations(planStations.filter((_, j) => j !== i)); setSelected(0); } : undefined}
              skeleton={skeleton}
              footer={awaiting ? planFooter : gapNotes}
            />

            {running ? (
              <BuildProgress request={request} />
            ) : awaiting ? (
              <PlanPanel
                station={plannedStation}
                index={typeof selected === 'number' ? selected : 0}
                notes={plan?.notes ?? ''}
                coverage={request.coverage}
                count={plan?.activities.reduce((sum, a) => sum + a.stations.length, 0) ?? 0}
                sending={busy}
                failed={false}
                onApprove={approve}
                fromRef={fromRef}
              />
            ) : station && typeof selected === 'number' ? (
              <Stack>
              {ILLUSTRATED_KINDS.includes(station.kind) && (station.imageUrl || request.settings.images) && (
                <StationImagePanel
                  key={`image-${activityIndex}:${selected}`}
                  requestId={request._id}
                  activityIndex={activityIndex}
                  stationIndex={selected}
                  station={station}
                  readOnly={saved}
                  onImage={(imageUrl) => setStationImage(activityIndex, selected, imageUrl)}
                />
              )}
              <StationEditor
                key={`${activityIndex}:${selected}`}
                station={station}
                index={selected}
                item={item}
                onItem={setItem}
                readOnly={saved}
                regenerating={regenerating === `${activityIndex}:${selected}`}
                rewriteLocked={regenerating !== null || busy}
                onChange={(next) => updateStation(activityIndex, selected, next)}
                onRegenerate={(instruction) => regenerate(selected, instruction)}
                fromRef={fromRef}
              />
              </Stack>
            ) : message && activity ? (
              <EditorCard>
                <EditorHead>
                  <KindBadge $ink="#8d86a3" $bg="#f4f2f9" $size={38}><UiIcon name="message" size={19} /></KindBadge>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#241f38' }}>{message === 'intro' ? t.openingCard : t.closingCard}</h3>
                    <Muted>{message === 'intro' ? t.messageHint : t.closingHint}</Muted>
                  </div>
                </EditorHead>
                <Field>
                  <FieldLabel>{t.f_content}</FieldLabel>
                  <TextArea rows={6} value={activity[message]} disabled={saved} onChange={(e) => updateActivity((a) => ({ ...a, [message]: e.target.value }))} />
                </Field>
              </EditorCard>
            ) : (
              <div />
            )}

            {!running && (station || plannedStation) ? (
              <SourceConnector fromRef={fromRef} toRef={toRef} containerRef={columnsRef} tick={layoutTick} />
            ) : (
              <div />
            )}

            {running ? (
              <FoundPassages evidence={request.evidence} />
            ) : station || plannedStation ? (
              <SourcePanel
                key={`${activityIndex}:${String(selected)}:${item}:${sourceIds.join(',')}`}
                evidence={sourceEvidence}
                reference={reference}
                sourceless={sourceless}
                matchRef={toRef}
                onLayoutChange={bumpLayout}
              />
            ) : (
              <div />
            )}
          </Columns>
        </>
      )}
    </>
  );
}
