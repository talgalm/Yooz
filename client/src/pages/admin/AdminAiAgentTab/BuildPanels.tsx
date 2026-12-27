import type { RefObject } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { KindGlyph, UiIcon } from './AdminAiAgentTab.icons';
import { KIND_TONE, kindLabel } from './agentLabels';
import type { Evidence, GenerationRequest, PlannedStation, TopicCoverage } from './aiAgentApi';
import { evidenceName } from './SourcePanel';
import {
  Button,
  Chip,
  CoverageList,
  EditorCard,
  ErrorBox,
  FieldLabel,
  InfoBox,
  KindBadge,
  Muted,
  PlanStationBox,
  PulseDot,
  Row,
  SourceCard,
  SourceHead,
  SourceList,
  SourceListItem,
  SourceName,
  StepItem,
  StepList,
  StepMark,
} from './styled';

const STEP_ORDER = ['analyzing', 'searching', 'planning', 'writing', 'checking', 'images'];
const RECENT_PASSAGES = 6;

export function BuildProgress({ request }: { request: GenerationRequest }) {
  const t = useTranslations(texts);
  const index = STEP_ORDER.indexOf(request.progress.step);
  const current = index < 0 ? 0 : index;
  const { current: done, total } = request.progress;
  const labels = [
    t.stepAnalyze,
    t.stepSearch,
    t.stepPlan,
    request.progress.step === 'writing' && done && total
      ? t.stepWriteCount.replace('{current}', String(done)).replace('{total}', String(total))
      : t.stepWrite,
    t.stepCheck,
    ...(request.progress.step === 'images' ? [t.stepImages] : []),
  ];
  return (
    <EditorCard>
      <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#241f38' }}>{t.progressTitle}</h3>
      <StepList>
        {labels.map((label, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'todo';
          return (
            <StepItem key={i} $state={state} aria-current={state === 'active' ? 'step' : undefined}>
              <StepMark $state={state}>
                {state === 'done' && <UiIcon name="check" size={13} stroke={3} />}
                {state === 'active' && <PulseDot />}
              </StepMark>
              {label}
            </StepItem>
          );
        })}
      </StepList>
      <Muted>{t.progressHint}</Muted>
    </EditorCard>
  );
}

export function FoundPassages({ evidence }: { evidence: Evidence[] }) {
  const t = useTranslations(texts);
  return (
    <SourceCard>
      <SourceHead>
        <KindBadge $ink="#6b6580" $bg="#f1eff6" $size={34}><UiIcon name="doc" size={18} /></KindBadge>
        <SourceName>{t.foundPassages.replace('{n}', String(evidence.length))}</SourceName>
      </SourceHead>
      {evidence.length === 0 ? (
        <Muted>{t.searchingSource}</Muted>
      ) : (
        <SourceList style={{ borderTop: 'none', paddingTop: 0 }}>
          {evidence.slice(-RECENT_PASSAGES).reverse().map((e) => (
            <SourceListItem key={e.id} as="div" style={{ cursor: 'default' }}>
              <UiIcon name={e.kind === 'bank' ? 'doc' : 'globe'} size={15} />
              <span>{evidenceName(t, e)} · {e.kind === 'bank' && e.page ? t.pageN.replace('{n}', String(e.page)) : e.heading || e.text.slice(0, 48)}</span>
            </SourceListItem>
          ))}
        </SourceList>
      )}
    </SourceCard>
  );
}

interface PlanPanelProps {
  station: PlannedStation | null;
  index: number;
  notes: string;
  coverage: TopicCoverage[];
  count: number;
  sending: boolean;
  failed: boolean;
  onApprove: () => void;
  fromRef: RefObject<HTMLElement | null>;
}

export function PlanPanel({ station, index, notes, coverage, count, sending, failed, onApprove, fromRef }: PlanPanelProps) {
  const t = useTranslations(texts);
  const anchor = (el: HTMLElement | null) => {
    fromRef.current = el;
  };
  const tone = station ? KIND_TONE[station.kind] : null;
  return (
    <EditorCard>
      <div>
        <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#241f38' }}>{t.planTitle}</h3>
        <Muted style={{ display: 'block', marginTop: 4 }}>{t.planHint}</Muted>
      </div>

      {station && tone && (
        <PlanStationBox ref={anchor}>
          <KindBadge $ink={tone.ink} $bg={tone.bg}><KindGlyph kind={station.kind} size={17} /></KindBadge>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#241f38' }}>{station.title}</div>
            <div style={{ fontSize: 13, color: '#6f6886', marginTop: 2 }}>{kindLabel(t, station.kind)} · {t.stationNumber.replace('{n}', String(index + 1))}</div>
            {station.teaches && <div style={{ fontSize: 14, color: '#333', marginTop: 8, lineHeight: 1.6 }}>{station.teaches}</div>}
          </div>
        </PlanStationBox>
      )}

      {notes && (
        <div>
          <FieldLabel>{t.planNotes}</FieldLabel>
          <InfoBox style={{ marginTop: 6 }}>{notes}</InfoBox>
        </div>
      )}

      {coverage.length > 0 && (
        <div>
          <FieldLabel>{t.coverageTitle}</FieldLabel>
          <CoverageList style={{ marginTop: 8 }}>
            {coverage.map((c) => (
              <li key={c.topic}>
                <span>{c.topic}</span>
                <Chip $tone={c.status === 'missing' ? 'amber' : 'grey'}>{t[`cov_${c.status}`]}</Chip>
              </li>
            ))}
          </CoverageList>
        </div>
      )}

      {failed && <ErrorBox>{t.errorGeneric}</ErrorBox>}
      <Row style={{ justifyContent: 'space-between', paddingTop: 16, borderTop: '1px solid #f1eff6' }}>
        <Muted>{t.metaStations.replace('{n}', String(count))}</Muted>
        <Button type="button" $variant="primary" disabled={sending || count === 0} onClick={onApprove}>
          <UiIcon name="spark" size={16} />
          {t.continueWriting}
        </Button>
      </Row>
    </EditorCard>
  );
}
