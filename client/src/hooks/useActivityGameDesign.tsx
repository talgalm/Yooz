import { useMemo, type CSSProperties } from 'react';
import { useGameDesign } from './useGameDesign';
import { ArchiveStyles } from '../components/games/case47';
import { NeutralStyles } from '../components/games/neutralGame';
import { parseGameDesign } from '../utils/gameDesign';
import { gameStyleOf } from '../utils/gameStyle';
import { newLookDesign, roomBackdrop, stageDesign } from '../utils/newLookColors';
import { ORDER_SCENE, rayColorOf, withBackdrop } from '../utils/sceneRays';
import { useRayBackdrop } from './useRayBackdrop';

const ARCHIVE_ROOM = 'linear-gradient(#140c0699, #1c100626 55%, #100905ba), url("/assets/games/investigation/art/archive.webp") center / cover no-repeat';

const FIXED_COLORS = {};

export function useActivityGameDesign(settings: Record<string, unknown>, game: 'order' | 'trivia') {
  const gameStyle = gameStyleOf(settings);
  const isArchive = gameStyle === 'case47';
  const classicDesign = useGameDesign(isArchive ? FIXED_COLORS : settings);
  const isNew = gameStyle === 'neutral';
  const neutralLook = isNew && game === 'order';
  const newDesign = useMemo(() => {
    const own = parseGameDesign(settings.design);
    return game === 'order' ? { ...newLookDesign(own), floorColor: null } : stageDesign(own);
  }, [game, settings.design]);
  const design = isNew ? { backdrop: newDesign.backdrop, style: newDesign.cssVars as CSSProperties } : classicDesign;
  const classicOrder = game === 'order' && gameStyle === 'classic';
  const orderRays = useRayBackdrop(ORDER_SCENE, classicOrder ? rayColorOf(settings.design) : null);
  const ownRoom = isArchive ? ARCHIVE_ROOM : neutralLook ? roomBackdrop() : null;
  const backdrop = orderRays ?? design.backdrop ?? ownRoom;
  const style = useMemo(() => withBackdrop(design.style, backdrop), [design.style, backdrop]);
  return {
    style,
    backdrop,
    gameStyle,
    isArchive,
    stageColor: isNew ? newDesign.floorColor : null,
    isRedesigned: gameStyle !== 'classic',
    styles: isArchive ? <ArchiveStyles /> : neutralLook ? <NeutralStyles /> : null,
    className: isArchive ? 'case47-game' : neutralLook ? 'neutral-game' : undefined,
  };
}
