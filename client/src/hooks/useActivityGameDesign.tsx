import { useGameDesign } from './useGameDesign';
import { ArchiveStyles } from '../components/games/case47';

export function useActivityGameDesign(settings: Record<string, unknown>) {
  const design = useGameDesign(settings);
  const isArchive = settings.archiveMode === true;
  const backdrop = isArchive && !design.backdrop
    ? 'linear-gradient(#140c0699, #1c100626 55%, #100905ba), url("/assets/games/investigation/art/archive.webp") center / cover no-repeat'
    : design.backdrop;
  const style = backdrop ? { ...design.style, '--game-backdrop': backdrop } : design.style;
  return { style, backdrop, isArchive, styles: isArchive ? <ArchiveStyles /> : null, className: isArchive ? 'case47-game' : undefined };
}
