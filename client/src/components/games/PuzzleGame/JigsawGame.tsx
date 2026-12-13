import { useEffect, useMemo, useRef, useState } from 'react';
import { styled } from '@mui/material/styles';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import {
  useActivityPlayingHeaderHostActive, useRegisterActivityGameHeader, type ActivityGameHeaderPhase,
} from '../../../context/activityPlayingHeaderContext';
import type { GameProps } from '../types';
import { jigsawConfig, jigsawResult, jigsawRoot } from './jigsaw';
import { texts } from './JigsawGame.i18n';

const Frame = styled('iframe')({
  display: 'block',
  width: '100%',
  height: '100%',
  minHeight: 0,
  flex: '1 0 0',
  background: '#073436',
  border: 0,
  borderRadius: 12,
});

export default function JigsawGame({ game, onComplete }: GameProps) {
  const { lang, dir } = useLang();
  const copy = useTranslations(texts);
  const frame = useRef<HTMLIFrameElement>(null);
  const submitted = useRef(false);
  const [phase, setPhase] = useState<ActivityGameHeaderPhase>('intro');
  const [muted, setMuted] = useState(false);
  const settings = useMemo(() => jigsawConfig(game.name, game.settings), [game.name, game.settings]);
  const send = (type: string, payload = {}) => {
    frame.current?.contentWindow?.postMessage({ type: 'yooz:jigsaw:' + type, ...payload }, window.location.origin);
  };
  useRegisterActivityGameHeader(useActivityPlayingHeaderHostActive(), phase, muted, () => send('toggle'));

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (!frame.current || event.origin !== window.location.origin || event.source !== frame.current.contentWindow) return;
      const message = event.data;
      if (message?.type === 'yooz:jigsaw:audio' && typeof message.muted === 'boolean') {
        setMuted(message.muted);
      } else if (message?.type === 'yooz:jigsaw:phase' && ['intro', 'playing', 'finish'].includes(message.phase)) {
        setPhase(message.phase);
      } else if (message?.type === 'yooz:jigsaw:complete' && !submitted.current) {
        const result = jigsawResult(settings, message);
        if (!result) return;
        submitted.current = true;
        onComplete(result);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onComplete, settings]);

  if (settings.mode === 'trivia' && !settings.questions.length) return <p role="alert">{copy.error}</p>;
  return (
    <Frame
      ref={frame}
      title={game.name || copy.puzzle}
      src={jigsawRoot + '/index.html'}
      onLoad={() => send('configure', { lang, dir, copy, settings })}
    />
  );
}
