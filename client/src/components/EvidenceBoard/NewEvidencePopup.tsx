import { useEffect, useRef } from 'react';
import { useTranslations } from '../../context/LanguageContext';
import type { Evidence } from '../../utils/evidenceBoard';
import { texts } from './EvidenceBoard.i18n';
import { NewLabel, NewPosition, NewRow, OpenButton, OpenCard, OpenPicture, OpenSource, OpenText, OpenTitle, Pin, Shade } from './styled';

const DOUBLE_TAP_MS = 350;

interface NewEvidencePopupProps {
  evidence: Evidence;
  position: number;
  total: number;
  pageTitle?: string;
  onConfirm: () => void;
}

export default function NewEvidencePopup({ evidence, position, total, pageTitle, onConfirm }: NewEvidencePopupProps) {
  const t = useTranslations(texts);
  const shownAt = useRef(0);

  useEffect(() => {
    shownAt.current = performance.now();
  }, [evidence.id]);

  const confirm = () => {
    if (performance.now() - shownAt.current < DOUBLE_TAP_MS) return;
    onConfirm();
  };

  return (
    <Shade role="dialog" aria-modal="true" aria-labelledby="new-evidence-title">
      <OpenCard key={evidence.id}>
        <Pin size={20} />
        <NewRow>
          <NewLabel>{t.newEvidence}</NewLabel>
          {total > 1 && <NewPosition>{t.position(position, total)}</NewPosition>}
        </NewRow>
        {evidence.image && <OpenPicture src={evidence.image} alt="" />}
        <OpenTitle id="new-evidence-title" dir="auto">{evidence.title}</OpenTitle>
        {evidence.text && <OpenText dir="auto">{evidence.text}</OpenText>}
        <OpenSource>{t.addedTo(pageTitle ?? t.suspects)}</OpenSource>
        <OpenButton type="button" onClick={confirm}>{position < total ? t.nextEvidence : t.confirm}</OpenButton>
      </OpenCard>
    </Shade>
  );
}
