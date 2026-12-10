import { useEffect, useMemo, useState, type RefObject } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { UiIcon } from './AdminAiAgentTab.icons';
import type { Evidence } from './aiAgentApi';
import { highlightPassage } from './sourceHighlight';
import {
  FieldLabel,
  KindBadge,
  LinkButton,
  Mark,
  Muted,
  Passage,
  PlainSentence,
  Row,
  SourceCard,
  SourceHead,
  SourceList,
  SourceListItem,
  SourceName,
  SourceSub,
} from './styled';

type Texts = typeof texts.he;

const CONTEXT_SENTENCES = 1;
const UNMATCHED_SENTENCES = 3;

function hostname(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function evidenceName(t: Texts, e: Evidence): string {
  if (e.kind === 'bank') return e.documentTitle ?? t.knowledgeBankTitle;
  return e.title || hostname(e.url) || t.fromWeb;
}

function evidenceSub(t: Texts, e: Evidence): string {
  if (e.kind === 'bank') return [e.page ? t.pageN.replace('{n}', String(e.page)) : '', e.heading ?? ''].filter(Boolean).join(' · ');
  return e.kind === 'web' ? `${t.fromWeb} · ${hostname(e.url)}` : `${t.fromLink} · ${hostname(e.url)}`;
}

interface SourcePanelProps {
  evidence: Evidence[];
  reference: string;
  sourceless: boolean;
  matchRef: RefObject<HTMLElement | null>;
  onLayoutChange: () => void;
}

export default function SourcePanel({ evidence, reference, sourceless, matchRef, onLayoutChange }: SourcePanelProps) {
  const t = useTranslations(texts);
  const [activeId, setActiveId] = useState(evidence[0]?.id ?? null);
  const [expanded, setExpanded] = useState(false);
  const active = evidence.find((e) => e.id === activeId) ?? evidence[0] ?? null;
  const passage = useMemo(() => (active ? highlightPassage(active.text, reference) : null), [active, reference]);

  useEffect(() => {
    onLayoutChange();
  }, [activeId, expanded, reference, onLayoutChange]);

  const setTarget = (el: HTMLElement | null) => {
    matchRef.current = el;
  };

  if (!active || !passage) {
    return (
      <SourceCard ref={setTarget}>
        <Muted>{sourceless ? t.sourceless : t.noSourceFound}</Muted>
      </SourceCard>
    );
  }

  const before = expanded ? passage.before : passage.before.slice(-CONTEXT_SENTENCES);
  const after = passage.match
    ? expanded ? passage.after : passage.after.slice(0, CONTEXT_SENTENCES)
    : expanded ? passage.after : passage.after.slice(0, UNMATCHED_SENTENCES);
  const hidden = passage.before.length + passage.after.length - before.length - after.length;
  const others = evidence.filter((e) => e.id !== active.id);
  const sub = [evidenceSub(t, active), passage.section ? t.sectionN.replace('{n}', passage.section) : ''].filter(Boolean).join(' · ');

  return (
    <SourceCard>
      <SourceHead>
        <KindBadge $ink="#6b6580" $bg="#f1eff6" $size={34}>
          <UiIcon name={active.kind === 'bank' ? 'doc' : 'globe'} size={18} />
        </KindBadge>
        <div style={{ minWidth: 0 }}>
          <SourceName>{evidenceName(t, active)}</SourceName>
          {sub && <SourceSub>{sub}</SourceSub>}
        </div>
      </SourceHead>

      <Passage>
        {before.length > 0 && <p>{before.join(' ')}</p>}
        {passage.match ? (
          <p><Mark ref={setTarget}>{passage.match}</Mark></p>
        ) : (
          <p><PlainSentence ref={setTarget}>{after[0]}</PlainSentence></p>
        )}
        {(passage.match ? after : after.slice(1)).length > 0 && <p>{(passage.match ? after : after.slice(1)).join(' ')}</p>}
      </Passage>

      {(hidden > 0 || expanded || active.url) && (
        <Row style={{ justifyContent: 'space-between', fontSize: 13 }}>
          {(hidden > 0 || expanded) && (
            <LinkButton type="button" onClick={() => setExpanded((v) => !v)}>{expanded ? t.shortPassage : t.fullPassage}</LinkButton>
          )}
          {active.url && (
            <a href={active.url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#5b4bd6', fontWeight: 600, textDecoration: 'none' }}>
              {t.openSource}
              <UiIcon name="external" size={14} />
            </a>
          )}
        </Row>
      )}

      {others.length > 0 && (
        <SourceList>
          <FieldLabel style={{ marginBottom: 4 }}>{t.moreSources}</FieldLabel>
          {others.map((e) => (
            <SourceListItem key={e.id} type="button" onClick={() => { setActiveId(e.id); setExpanded(false); }}>
              <UiIcon name={e.kind === 'bank' ? 'doc' : 'globe'} size={15} />
              <span>{evidenceName(t, e)}{e.kind === 'bank' && e.page ? ` · ${t.pageN.replace('{n}', String(e.page))}` : ''}</span>
            </SourceListItem>
          ))}
        </SourceList>
      )}
    </SourceCard>
  );
}
