import { useGameDesign } from './useGameDesign';
import { ArchiveStyles } from '../components/games/case47';
import { NEUTRAL_ROOM, NeutralStyles } from '../components/games/neutralGame';
import { gameStyleOf } from '../utils/gameStyle';
import { ORDER_SCENE, rayColorOf } from '../utils/sceneRays';
import { useRayBackdrop } from './useRayBackdrop';

const ARCHIVE_ROOM = 'linear-gradient(#140c0699, #1c100626 55%, #100905ba), url("/assets/games/investigation/art/archive.webp") center / cover no-repeat';

const FIXED_COLORS = {};

export function useActivityGameDesign(settings: Record<string, unknown>, game: 'order' | 'trivia') {
  const gameStyle = gameStyleOf(settings);
  const isArchive = gameStyle === 'case47';
  const design = useGameDesign(isArchive ? FIXED_COLORS : settings);
  const neutralLook = gameStyle === 'neutral' && game === 'order';
  const classicOrder = game === 'order' && gameStyle === 'classic';
  const orderRays = useRayBackdrop(ORDER_SCENE, classicOrder ? rayColorOf(settings.design) : null);
  const room = isArchive ? ARCHIVE_ROOM : neutralLook ? NEUTRAL_ROOM : null;
  const backdrop = orderRays ?? design.backdrop ?? room;
  const style = backdrop ? { ...design.style, '--game-backdrop': backdrop } : design.style;
  return {
    style,
    backdrop,
    gameStyle,
    isArchive,
    isRedesigned: gameStyle !== 'classic',
    styles: isArchive ? <ArchiveStyles /> : neutralLook ? <NeutralStyles /> : null,
    className: isArchive ? 'case47-game' : neutralLook ? 'neutral-game' : undefined,
  };
}
