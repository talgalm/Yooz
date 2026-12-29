import { createContext, useContext } from 'react';

export interface EvidenceBoardButtonState {
  hasNew: boolean;
  open: () => void;
}

export const EvidenceBoardContext = createContext<EvidenceBoardButtonState | null>(null);

export function useEvidenceBoardButton(): EvidenceBoardButtonState | null {
  return useContext(EvidenceBoardContext);
}
