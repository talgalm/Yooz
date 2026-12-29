import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from '../../context/LanguageContext';
import {
  SUSPECTS_PAGE, evidenceAbout, evidenceOnPage,
  type Evidence, type EvidenceBoardData, type EvidenceBoardMemory, type EvidenceSuspect,
} from '../../utils/evidenceBoard';
import { texts } from './EvidenceBoard.i18n';
import {
  Backdrop, Board, BoardHeader, CornerTag, Cropped, EmptyPage, EvidenceCard, EvidencePicture, EvidenceSource, EvidenceText,
  EvidenceTitle, HeaderCard, HeaderNote, HeaderTitle, HiddenSuspect, OpenButton, OpenCard, OpenPicture, OpenSource, OpenText,
  OpenTitle, OpinionBar, OpinionButton, OpinionButtons, OpinionLabel, PageCard, PageCount, PageList, PagePicture, PageText,
  PageTitle, Pin, RoundButton, Scroller, Shade, Stamp, SuspectAction, SuspectCard, SuspectGrid, SuspectName, SuspectPicture,
  SuspectRole, Tag, Unknown,
} from './styled';

const PAGE_TILTS = [-0.6, 0.6, -0.5, 0.5, -0.6];
const FACES_ON_PAGE_CARD = 4;

interface EvidenceBoardProps {
  board: EvidenceBoardData;
  evidence: Evidence[];
  memory: EvidenceBoardMemory;
  itemNames: string[];
  onOpenEvidence: (id: string) => void;
  onMarkSuspect: (id: string, cleared: boolean) => void;
  onClose: () => void;
}

export default function EvidenceBoard({ board, evidence, memory, itemNames, onOpenEvidence, onMarkSuspect, onClose }: EvidenceBoardProps) {
  const t = useTranslations(texts);
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const pages = [
    ...(board.suspects.length > 0 ? [{ id: SUSPECTS_PAGE, title: t.suspects }] : []),
    ...board.pages,
  ];
  const onlyPage = pages.length === 1 ? pages[0].id : null;
  const [pageId, setPageId] = useState<string | null>(onlyPage);
  const [suspectId, setSuspectId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const page = pages.find((p) => p.id === pageId);
  const suspect = board.suspects.find((s) => s.id === suspectId);
  const opened = evidence.find((e) => e.id === openId);
  const isNew = (e: Evidence) => !memory.opened.includes(e.id);
  const sourceOf = (e: Evidence) => e.source || t.station(e.itemIndex + 1, itemNames[e.itemIndex] ?? '');

  const goBack = suspect ? () => setSuspectId(null) : page && !onlyPage ? () => setPageId(null) : null;

  const openEvidence = (id: string) => {
    onOpenEvidence(id);
    setOpenId(id);
  };

  useEffect(() => {
    const cameFrom = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus({ preventScroll: true });
    return () => cameFrom?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (openId) setOpenId(null);
      else onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [openId, onClose]);

  const pageCards = pages.map((p, i) => {
    const found = evidenceOnPage(evidence, p.id);
    const latest = found[found.length - 1];
    const isSuspects = p.id === SUSPECTS_PAGE;
    return (
      <PageCard key={p.id} type="button" tilt={PAGE_TILTS[i % PAGE_TILTS.length]} onClick={() => setPageId(p.id)}>
        <Pin size={18} />
        <PagePicture data-faces={isSuspects}>
          {isSuspects ? board.suspects.slice(0, FACES_ON_PAGE_CARD).map((s) => (
            s.image && evidenceAbout(evidence, s.id).length > 0
              ? <Cropped key={s.id} src={s.image} alt="" />
              : <Unknown key={s.id} size={30}>?</Unknown>
          )) : latest?.image ? <Cropped src={latest.image} alt="" /> : <Unknown size={58}>?</Unknown>}
        </PagePicture>
        <PageText>
          <PageTitle><bdi>{p.title}</bdi></PageTitle>
          <PageCount>{t.count(found.length)}</PageCount>
          {found.some(isNew) && <Tag>{t.hasNew}</Tag>}
        </PageText>
      </PageCard>
    );
  });

  const suspectCard = (s: EvidenceSuspect) => {
    const about = evidenceAbout(evidence, s.id);
    if (about.length === 0) return <HiddenSuspect key={s.id} role="img" aria-label={t.hiddenSuspect}>?</HiddenSuspect>;
    const cleared = memory.cleared.includes(s.id);
    return (
      <SuspectCard key={s.id} type="button" onClick={() => setSuspectId(s.id)}>
        <Pin />
        <SuspectPicture data-cleared={cleared}>
          {s.image ? <Cropped src={s.image} alt="" /> : <Unknown size={48}>?</Unknown>}
          {cleared && <Stamp>{t.notGuilty[s.gender]}</Stamp>}
        </SuspectPicture>
        <SuspectName><bdi>{s.name}</bdi></SuspectName>
        <SuspectRole><bdi>{s.role}</bdi></SuspectRole>
        <SuspectAction>{t.toEvidence(about.length)}</SuspectAction>
        {about.some(isNew) && <CornerTag>{t.isNew}</CornerTag>}
      </SuspectCard>
    );
  };

  const listed = suspect ? evidenceAbout(evidence, suspect.id) : page ? evidenceOnPage(evidence, page.id) : [];
  const showsSuspects = page?.id === SUSPECTS_PAGE && !suspect;
  const title = suspect?.name ?? page?.title ?? t.board;
  const note = !page ? t.choosePage : showsSuspects ? t.chooseSuspect : t.count(listed.length);

  return createPortal(
    <Backdrop>
      <Board ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <BoardHeader>
          {goBack && <RoundButton type="button" art="back" aria-label={t.back} onClick={goBack} />}
          <HeaderCard>
            <HeaderTitle id={titleId}><bdi>{title}</bdi></HeaderTitle>
            <HeaderNote>{note}</HeaderNote>
          </HeaderCard>
          <RoundButton type="button" art="close" aria-label={t.close} onClick={onClose} />
        </BoardHeader>

        {!page && <PageList key="pages">{pageCards}</PageList>}
        {showsSuspects && <SuspectGrid key="suspects">{board.suspects.map(suspectCard)}</SuspectGrid>}
        {page && !showsSuspects && (
          <Scroller key={suspect?.id ?? page.id}>
            {listed.length === 0 && <EmptyPage>{t.emptyPage}</EmptyPage>}
            {listed.map((e) => (
              <EvidenceCard key={e.id} type="button" onClick={() => openEvidence(e.id)}>
                <Pin />
                {e.image && <EvidencePicture><Cropped src={e.image} alt="" /></EvidencePicture>}
                <EvidenceText data-new={isNew(e)}>
                  <EvidenceTitle><bdi>{e.title}</bdi></EvidenceTitle>
                  <EvidenceSource><bdi>{sourceOf(e)}</bdi></EvidenceSource>
                </EvidenceText>
                {isNew(e) && <CornerTag>{t.isNew}</CornerTag>}
              </EvidenceCard>
            ))}
          </Scroller>
        )}

        {suspect && (
          <OpinionBar>
            <OpinionLabel>{t.yourOpinion}</OpinionLabel>
            <OpinionButtons>
              <OpinionButton type="button" means="suspect" aria-pressed={!memory.cleared.includes(suspect.id)} onClick={() => onMarkSuspect(suspect.id, false)}>
                {t.suspect[suspect.gender]}
              </OpinionButton>
              <OpinionButton type="button" means="clear" aria-pressed={memory.cleared.includes(suspect.id)} onClick={() => onMarkSuspect(suspect.id, true)}>
                {t.notGuilty[suspect.gender]}
              </OpinionButton>
            </OpinionButtons>
          </OpinionBar>
        )}
      </Board>

      {opened && (
        <Shade role="dialog" aria-modal="true" aria-labelledby={`${titleId}-open`} onClick={() => setOpenId(null)}>
          <OpenCard onClick={(event) => event.stopPropagation()}>
            <Pin size={20} />
            {opened.image && <OpenPicture src={opened.image} alt="" />}
            <OpenTitle id={`${titleId}-open`} dir="auto">{opened.title}</OpenTitle>
            {opened.text && <OpenText dir="auto">{opened.text}</OpenText>}
            <OpenSource dir="auto">{sourceOf(opened)}</OpenSource>
            <OpenButton type="button" onClick={() => setOpenId(null)}>{t.back}</OpenButton>
          </OpenCard>
        </Shade>
      )}
    </Backdrop>,
    document.body,
  );
}
