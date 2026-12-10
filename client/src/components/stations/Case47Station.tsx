import { useEffect, useRef } from 'react';
import { styled } from '@mui/material/styles';
import type { GameResult } from '../games/types';
import { case47SettingsFrom } from '../../utils/case47Station';

const Frame = styled('iframe')({
  display: 'block',
  border: 0,
  borderRadius: 12,
  width: '100%',
  height: '100%',
  minHeight: 0,
  flex: '1 0 0',
  background: '#10191a',
});

interface Case47StationProps {
  name: string;
  settings?: Record<string, unknown>;
  onComplete: (result: GameResult) => void;
}

export default function Case47Station({ name, settings, onComplete }: Case47StationProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const submitted = useRef(false);
  const { points, ...copy } = case47SettingsFrom(settings);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const message = event.data;
      if (
        submitted.current ||
        message?.type !== 'yooz:case47:complete' ||
        typeof message.durationMs !== 'number' ||
        !Number.isFinite(message.durationMs) ||
        message.durationMs < 0
      ) return;

      submitted.current = true;
      onComplete({
        score: points,
        maxPossibleScore: points,
        durationMs: message.durationMs,
        hintUsed: false,
      });
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onComplete, points]);

  return (
    <Frame
      ref={frame}
      title={name}
      src="/assets/games/case47/index.html"
      onLoad={() => frame.current?.contentWindow?.postMessage(
        { type: 'yooz:case47:configure', copy },
        window.location.origin,
      )}
    />
  );
}
