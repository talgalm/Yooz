import { useState } from 'react';
import FileUploadButton from '../../../components/FileUploadButton';
import { useTranslations } from '../../../context/LanguageContext';
import { AddButtonMt8, PopupAudiencePill, PopupCard, PopupSelect, PopupTitleInput, SectionLabel } from '../styled';
import { texts } from './EvidenceBoardSection.i18n';
import {
  Block, BlockTitle, Editor, EnableLabel, EvidenceList, EvidenceRow, FieldLabel, FieldPair, Fields, Hint, LongText, Missing,
  PageRow, Picture, PictureColumn, PlacePills, RowButton, RowButtons, RowDetails, RowText, RowTitle, SuspectBox, SuspectGrid, Thumb,
} from './EvidenceBoardSection.styled';
import {
  EVIDENCE_PAGES_MAX, EVIDENCE_SUSPECTS_MAX, missingParts, moved, newEvidence, newPage, newSuspect, stationOf, withoutPage, withoutSuspect,
  type BoardDraft, type EvidenceDraft, type PageDraft, type SuspectDraft,
} from './evidenceDraft';
import { itemDisplayName, type ModuleItem } from './types';

interface EvidenceBoardSectionProps {
  board: BoardDraft;
  items: ModuleItem[];
  onChange: (change: (board: BoardDraft) => BoardDraft) => void;
}

function changed<T extends { id: string }>(list: T[], id: string, change: Partial<T>): T[] {
  return list.map((entry) => (entry.id === id ? { ...entry, ...change } : entry));
}

export default function EvidenceBoardSection({ board, items, onChange }: EvidenceBoardSectionProps) {
  const t = useTranslations(texts);
  const [editing, setEditing] = useState<string | null>(null);

  const editSuspect = (id: string, change: Partial<SuspectDraft>) => onChange((b) => ({ ...b, suspects: changed(b.suspects, id, change) }));
  const editPage = (id: string, change: Partial<PageDraft>) => onChange((b) => ({ ...b, pages: changed(b.pages, id, change) }));
  const editEvidence = (id: string, change: Partial<EvidenceDraft>) => onChange((b) => ({ ...b, evidence: changed(b.evidence, id, change) }));

  const addEvidence = () => {
    const added = newEvidence();
    onChange((b) => ({ ...b, evidence: [...b.evidence, added] }));
    setEditing(added.id);
  };

  const pickPage = (e: EvidenceDraft, id: string) => editEvidence(e.id, { page: e.page === id ? '' : id, suspects: [] });
  const pickSuspect = (e: EvidenceDraft, id: string) => editEvidence(e.id, {
    page: '',
    suspects: e.suspects.includes(id) ? e.suspects.filter((s) => s !== id) : [...e.suspects, id],
  });

  const stationName = (index: number) => t.autoSource(index + 1, itemDisplayName(items[index]));
  const placeName = (e: EvidenceDraft) => board.pages.find((p) => p.id === e.page)?.title
    || board.suspects.filter((s) => e.suspects.includes(s.id)).map((s) => s.name).join(', ');

  const picture = (image: string, onImage: (url: string) => void, wide = false) => (
    <PictureColumn>
      <Picture data-wide={wide}>{image ? <img src={image} alt="" /> : t.picture}</Picture>
      <FileUploadButton accept="image/*" onUploaded={onImage} label={image ? t.change : t.upload} uploadingLabel={t.uploading} />
    </PictureColumn>
  );

  const suspectsBlock = (
    <Block>
      <BlockTitle>{t.suspects}</BlockTitle>
      <Hint>{t.suspectsHint}</Hint>
      <SuspectGrid>
        {board.suspects.map((s) => (
          <SuspectBox key={s.id}>
            {picture(s.image, (image) => editSuspect(s.id, { image }))}
            <Fields>
              <PopupTitleInput aria-label={t.name} placeholder={t.name} value={s.name} maxLength={80} onChange={(e) => editSuspect(s.id, { name: e.target.value })} />
              <PopupTitleInput aria-label={t.role} placeholder={t.role} value={s.role} maxLength={80} onChange={(e) => editSuspect(s.id, { role: e.target.value })} />
              <PopupSelect aria-label={t.gender} value={s.gender} onChange={(e) => editSuspect(s.id, { gender: e.target.value === 'female' ? 'female' : 'male' })}>
                <option value="male">{t.male}</option>
                <option value="female">{t.female}</option>
              </PopupSelect>
              <RowButton type="button" danger onClick={() => onChange((b) => withoutSuspect(b, s.id))}>{t.remove}</RowButton>
            </Fields>
          </SuspectBox>
        ))}
      </SuspectGrid>
      {board.suspects.length < EVIDENCE_SUSPECTS_MAX && (
        <AddButtonMt8 type="button" onClick={() => onChange((b) => ({ ...b, suspects: [...b.suspects, newSuspect()] }))}>+ {t.addSuspect}</AddButtonMt8>
      )}
    </Block>
  );

  const pagesBlock = (
    <Block>
      <BlockTitle>{t.pages}</BlockTitle>
      <Hint>{t.pagesHint}</Hint>
      {board.pages.map((p) => (
        <PageRow key={p.id}>
          <PopupTitleInput aria-label={t.pageTitle} placeholder={t.pageTitle} value={p.title} maxLength={80} onChange={(e) => editPage(p.id, { title: e.target.value })} />
          <RowButton type="button" danger onClick={() => onChange((b) => withoutPage(b, p.id))}>{t.remove}</RowButton>
        </PageRow>
      ))}
      {board.pages.length < EVIDENCE_PAGES_MAX && (
        <AddButtonMt8 type="button" onClick={() => onChange((b) => ({ ...b, pages: [...b.pages, newPage()] }))}>+ {t.addPage}</AddButtonMt8>
      )}
    </Block>
  );

  const editor = (e: EvidenceDraft) => {
    const station = stationOf(e, items);
    const suspects = board.suspects.filter((s) => s.name.trim());
    const pages = board.pages.filter((p) => p.title.trim());
    return (
      <Editor>
        {picture(e.image, (image) => editEvidence(e.id, { image }), true)}
        <Fields>
          <PopupTitleInput aria-label={t.evidenceTitle} placeholder={t.evidenceTitle} value={e.title} maxLength={160} onChange={(event) => editEvidence(e.id, { title: event.target.value })} />
          <LongText aria-label={t.evidenceText} placeholder={t.evidenceText} value={e.text} maxLength={5000} onChange={(event) => editEvidence(e.id, { text: event.target.value })} />
          <FieldPair>
            <FieldLabel>
              {t.station}
              <PopupSelect value={station >= 0 ? items[station].uid : ''} onChange={(event) => editEvidence(e.id, { itemUid: event.target.value || undefined })}>
                <option value="">{t.chooseStation}</option>
                {items.map((item, i) => <option key={item.uid ?? i} value={item.uid}>{`${i + 1}. ${itemDisplayName(item)}`}</option>)}
              </PopupSelect>
            </FieldLabel>
            <FieldLabel>
              {t.source}
              <PopupTitleInput placeholder={station >= 0 ? stationName(station) : ''} value={e.source} maxLength={160} onChange={(event) => editEvidence(e.id, { source: event.target.value })} />
            </FieldLabel>
          </FieldPair>
          <FieldLabel as="div">{t.place}</FieldLabel>
          {suspects.length + pages.length === 0 ? <Hint>{t.noPlace}</Hint> : (
            <>
              <PlacePills role="group" aria-label={t.place}>
                {suspects.map((s) => (
                  <PopupAudiencePill key={s.id} type="button" selected={e.suspects.includes(s.id)} aria-pressed={e.suspects.includes(s.id)} onClick={() => pickSuspect(e, s.id)}>{s.name}</PopupAudiencePill>
                ))}
                {pages.map((p) => (
                  <PopupAudiencePill key={p.id} type="button" selected={e.page === p.id} aria-pressed={e.page === p.id} onClick={() => pickPage(e, p.id)}>{p.title}</PopupAudiencePill>
                ))}
              </PlacePills>
              <Hint>{t.placeHint}</Hint>
            </>
          )}
        </Fields>
      </Editor>
    );
  };

  const evidenceBlock = (
    <Block>
      <BlockTitle>{t.evidence}{board.evidence.length > 0 && ` (${board.evidence.length})`}</BlockTitle>
      <Hint>{board.evidence.length > 0 ? t.evidenceHint : t.noEvidence}</Hint>
      <EvidenceList>
        {board.evidence.map((e, i) => {
          const missing = missingParts(e, board, items);
          const station = stationOf(e, items);
          const isOpen = editing === e.id;
          return (
            <PopupCard key={e.id}>
              <EvidenceRow>
                <Thumb data-wide>{e.image && <img src={e.image} alt="" />}</Thumb>
                <RowText>
                  <RowTitle>{e.title.trim() || t.untitled}</RowTitle>
                  <RowDetails>{[station >= 0 && stationName(station), placeName(e)].filter(Boolean).join(' | ')}</RowDetails>
                  {missing.length > 0 && <Missing>{t.missing(missing.map((part) => t.part[part]).join(', '))}</Missing>}
                </RowText>
                <RowButtons>
                  <RowButton type="button" aria-label={t.up} title={t.up} disabled={i === 0} onClick={() => onChange((b) => ({ ...b, evidence: moved(b.evidence, i, -1) }))}>↑</RowButton>
                  <RowButton type="button" aria-label={t.down} title={t.down} disabled={i === board.evidence.length - 1} onClick={() => onChange((b) => ({ ...b, evidence: moved(b.evidence, i, 1) }))}>↓</RowButton>
                  <RowButton type="button" aria-expanded={isOpen} onClick={() => setEditing(isOpen ? null : e.id)}>{isOpen ? t.done : t.edit}</RowButton>
                  <RowButton type="button" danger onClick={() => onChange((b) => ({ ...b, evidence: b.evidence.filter((other) => other.id !== e.id) }))}>{t.remove}</RowButton>
                </RowButtons>
              </EvidenceRow>
              {isOpen && editor(e)}
            </PopupCard>
          );
        })}
      </EvidenceList>
      <AddButtonMt8 type="button" onClick={addEvidence}>+ {t.addEvidence}</AddButtonMt8>
    </Block>
  );

  return (
    <div>
      <SectionLabel>{t.title}</SectionLabel>
      <EnableLabel>
        <input type="checkbox" checked={board.enabled} onChange={(e) => onChange((b) => ({ ...b, enabled: e.target.checked }))} />
        {t.enable}
      </EnableLabel>
      <Hint>{t.hint}</Hint>
      {board.enabled && (
        <>
          {suspectsBlock}
          {pagesBlock}
          {evidenceBlock}
        </>
      )}
    </div>
  );
}
