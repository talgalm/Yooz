import { createContext, useCallback, useContext, useEffect, type RefObject } from 'react';

const StageTopInsetContext = createContext(0);

export const StageTopInsetProvider = StageTopInsetContext.Provider;

export function useStageTopInset(): number {
  return useContext(StageTopInsetContext);
}

export function useFrameTopInset(frame: RefObject<HTMLIFrameElement | null>, messageType: string) {
  const top = useContext(StageTopInsetContext);
  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: messageType, top }, window.location.origin);
  }, [frame, messageType, top]);
  useEffect(send, [send]);
  return send;
}
