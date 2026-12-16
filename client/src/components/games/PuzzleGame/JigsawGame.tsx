import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { styled } from '@mui/material/styles';
import { useLang, useTranslations } from '../../../context/LanguageContext';
import {
  useActivityPlayingHeaderHostActive, useRegisterActivityGameHeader, type ActivityGameHeaderPhase,
} from '../../../context/activityPlayingHeaderContext';
import type { GameProps } from '../types';
import { jigsawConfig, jigsawResult, jigsawRoot } from './jigsaw';
import { puzzleRules, puzzleMaxScore } from './puzzleScoring';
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

const Recovery = styled('section')({
  margin: 'auto', textAlign: 'center', background: '#073436', color: '#fff', padding: 20, borderRadius: 12,
  '& button': { padding: '12px 18px', borderRadius: 12, background: '#ffde92', color: '#183339', border: 0, cursor: 'pointer', font: 'inherit', margin: 6 },
});

export default function JigsawGame({ game, onComplete }: GameProps) {
  const { lang, dir } = useLang();
  const copy = useTranslations(texts);
  const frame = useRef<HTMLIFrameElement>(null);
  const submitted = useRef(false);
  const [phase, setPhase] = useState<ActivityGameHeaderPhase>('intro');
  const [rejected, setRejected] = useState(false);
  const [muted, setMuted] = useState(false);
  const settings = useMemo(() => jigsawConfig(game.name, game.settings), [game.name, game.settings]);
  const send = useCallback((type: string, payload = {}) => {
    frame.current?.contentWindow?.postMessage({ type: 'yooz:jigsaw:' + type, ...payload }, window.location.origin);
  }, []);
  const configure = useCallback(() => send('configure', { lang, dir, copy, settings }), [lang, dir, copy, settings, send]);
  useEffect(configure, [configure]);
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
        if (!result) {
          setRejected(true);
          return;
        }
        submitted.current = true;
        onComplete(result);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onComplete, settings]);

  const skip = () => {
    if (submitted.current) return;
    submitted.current = true;
    onComplete({ score: 0, maxPossibleScore: puzzleMaxScore(puzzleRules(settings.scoring)), durationMs: 0, hintUsed: false });
  };

  if (rejected || (settings.mode === 'trivia' && !settings.questions.length)) {
    return (
      <Recovery>
        <p role="alert">{rejected ? copy.invalidResult : copy.noQuestions}</p>
        {rejected && <button type="button" onClick={() => setRejected(false)}>{copy.restart}</button>}
        <button type="button" onClick={skip}>{copy.skip}</button>
      </Recovery>
    );
  }
  return (
    <Frame
      ref={frame}
      title={game.name || copy.puzzle}
      src={jigsawRoot + '/index.html'}
      onLoad={configure}
    />
  );
}
