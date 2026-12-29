import { useCallback, useMemo, useState } from 'react';
import {
  EMPTY_BOARD_MEMORY, addIds, discoveredEvidence, evidenceFrom, restoreBoardMemory,
  type EvidenceBoardData, type EvidenceBoardMemory,
} from '../utils/evidenceBoard';
import type { EvidenceBoardButtonState } from '../context/evidenceBoardContext';

export function useEvidenceBoard(board: EvidenceBoardData | undefined, finishedItems: number[]) {
  const [memory, setMemory] = useState<EvidenceBoardMemory>(EMPTY_BOARD_MEMORY);
  const [isOpen, setIsOpen] = useState(false);
  const [announcedLater, setAnnouncedLater] = useState<number | null>(null);
  const finishedKey = finishedItems.filter((index) => index !== announcedLater).join(',');

  const evidence = useMemo(() => (
    board && finishedKey ? discoveredEvidence(board, finishedKey.split(',').map(Number)) : []
  ), [board, finishedKey]);

  const open = useCallback(() => {
    setMemory((prev) => ({ ...prev, noticed: addIds(prev.noticed, evidence.map((e) => e.id)) }));
    setIsOpen(true);
  }, [evidence]);

  const close = useCallback(() => setIsOpen(false), []);

  const markOpened = useCallback((id: string) => {
    setMemory((prev) => ({ ...prev, opened: addIds(prev.opened, [id]) }));
  }, []);

  const markSuspect = useCallback((id: string, cleared: boolean) => {
    setMemory((prev) => ({ ...prev, cleared: cleared ? addIds(prev.cleared, [id]) : prev.cleared.filter((other) => other !== id) }));
  }, []);

  const holdUntilAnnounced = useCallback((itemIndex: number) => {
    if (board && evidenceFrom(board, itemIndex).length > 0) setAnnouncedLater(itemIndex);
  }, [board]);

  const announced = useCallback(() => setAnnouncedLater(null), []);

  const restore = useCallback((saved: unknown) => setMemory(restoreBoardMemory(saved)), []);

  const hasNew = evidence.some((e) => !memory.noticed.includes(e.id));
  const button = useMemo<EvidenceBoardButtonState | null>(() => (board ? { hasNew, open } : null), [board, hasNew, open]);

  return { evidence, memory, isOpen, button, close, markOpened, markSuspect, holdUntilAnnounced, announced, restore };
}
