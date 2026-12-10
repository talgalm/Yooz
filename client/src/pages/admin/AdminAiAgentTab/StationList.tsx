import type { ReactNode } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { KindGlyph, UiIcon } from './AdminAiAgentTab.icons';
import { KIND_TONE } from './agentLabels';
import type { StationKind } from './aiAgentApi';
import { Chip, IconButton, KindBadge, ListCard, PulseDot, RowNum, RowSub, RowText, RowTitle, SkeletonBar, StationRow } from './styled';

export type RowKey = 'intro' | 'outro' | number;

export interface ListRow {
  key: RowKey;
  kind?: StationKind;
  title: string;
  sub: string;
  state?: 'writing' | 'queued';
  flag?: 'changed' | 'review';
}

interface StationListProps {
  rows: ListRow[];
  selected: RowKey | null;
  onSelect?: (key: RowKey) => void;
  onRemove?: (index: number) => void;
  skeleton?: number;
  footer?: ReactNode;
}

const SKELETON_WIDTHS = ['72%', '58%', '80%', '64%', '70%', '52%'];

export default function StationList({ rows, selected, onSelect, onRemove, skeleton = 0, footer }: StationListProps) {
  const t = useTranslations(texts);

  return (
    <ListCard>
      {rows.map((row) => {
        const active = row.key === selected;
        const tone = row.kind ? KIND_TONE[row.kind] : { ink: '#6f6886', bg: '#f4f2f9' };
        const station = typeof row.key === 'number';
        return (
          <div key={String(row.key)} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <StationRow
              type="button"
              $active={active}
              $dim={row.state === 'queued'}
              disabled={!onSelect}
              aria-current={active ? 'true' : undefined}
              onClick={() => onSelect?.(row.key)}
            >
              <RowNum $active={active}>{station ? Number(row.key) + 1 : ''}</RowNum>
              <KindBadge $ink={tone.ink} $bg={tone.bg}>
                {row.kind ? <KindGlyph kind={row.kind} size={17} /> : <UiIcon name="message" size={16} />}
              </KindBadge>
              <RowText>
                <RowTitle $active={active}>{row.title}</RowTitle>
                <RowSub>
                  {row.state === 'writing' && <PulseDot aria-hidden />}
                  <span>{row.state === 'writing' ? t.writingRow : row.state === 'queued' ? t.queuedRow : row.sub}</span>
                </RowSub>
              </RowText>
              {row.flag && <Chip $tone="amber">{row.flag === 'changed' ? t.changed : t.needsReview}</Chip>}
            </StationRow>
            {onRemove && station && (
              <IconButton type="button" aria-label={t.removeFromPlan} onClick={() => onRemove(Number(row.key))}>
                <UiIcon name="close" size={14} />
              </IconButton>
            )}
          </div>
        );
      })}
      {Array.from({ length: skeleton }, (_, i) => (
        <StationRow key={`skeleton-${i}`} as="div" style={{ cursor: 'default' }}>
          <RowNum>{rows.length + i + 1}</RowNum>
          <KindBadge $ink="#c9c3d8" $bg="#f4f2f9" />
          <RowText>
            <SkeletonBar $width={SKELETON_WIDTHS[i % SKELETON_WIDTHS.length]} />
            <SkeletonBar $width="38%" style={{ height: 9, marginTop: 6 }} />
          </RowText>
        </StationRow>
      ))}
      {footer}
    </ListCard>
  );
}
