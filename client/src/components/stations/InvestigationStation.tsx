import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { styled } from '@mui/material/styles';
import type { GameResult } from '../games/types';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { useActivityPlayingHeaderHostActive, useRegisterActivityGameHeader, type ActivityGameHeaderPhase } from '../../context/activityPlayingHeaderContext';
import { embeddedDesignVars } from '../../utils/embeddedGameDesign';
import { investigationForPlayer, investigationResult, validInvestigationRound } from '../../utils/investigationStation';
import { PrimaryButton } from '../styled';
import { texts } from './InvestigationStation.i18n';
import { useFrameTopInset } from '../../context/stageTopInsetContext';

const Frame = styled('iframe')({
  display: 'block',
  border: 0,
  width: '100%',
  height: '100%',
  minHeight: 0,
  flex: '1 0 0',
  background: '#10191a',
});

interface InvestigationStationProps {
  name: string;
  legacy?: boolean;
  settings?: Record<string, unknown>;
  onComplete: (result: GameResult) => void;
}

export default function InvestigationStation({ name, settings, legacy, onComplete }: InvestigationStationProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sendTopInset = useFrameTopInset(frame, 'yooz:investigation:inset');
  const submitted = useRef(false);
  const [openedAt] = useState(() => performance.now());
  const [rejected, setRejected] = useState(false);
  const [phase, setPhase] = useState<ActivityGameHeaderPhase>('intro');
  const [muted, setMuted] = useState(false);
  const { lang, dir } = useLang();
  const t = useTranslations(texts);
  const config = useMemo(() => investigationForPlayer(settings, legacy), [settings, legacy]);
  const send = useCallback((type: string, data = {}) => {
    frame.current?.contentWindow?.postMessage({ type: 'yooz:investigation:' + type, ...data }, window.location.origin);
  }, []);
  const configure = useCallback(() => send('configure', {
    config, labels: t, lang, dir, name, muted,
    designVars: embeddedDesignVars(config.investigationTheme, config.design),
  }),
    [send, config, t, lang, dir, name, muted]);
  useEffect(configure, [configure]);
  useRegisterActivityGameHeader(useActivityPlayingHeaderHostActive(), phase, muted, () => setMuted(value => !value));

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (!frame.current || event.origin !== window.location.origin || event.source !== frame.current.contentWindow || submitted.current) return;
      const data = event.data;
      if (data?.type === 'yooz:investigation:phase' && ['playing', 'finish'].includes(data.phase)) {
        setPhase(data.phase);
      }
      if (data?.type !== 'yooz:investigation:complete') return;
      const result = investigationResult(config, data.durationMs, data.attempts);
      if (!result) {
        setRejected(true);
        return;
      }
      submitted.current = true;
      onComplete(result);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [config, onComplete]);

  if (rejected || !config.rounds.length || !config.rounds.every(validInvestigationRound)) {
    return (
      <div role="alert">
        <p>{t.invalid}</p>
        <PrimaryButton type="button" onClick={() => {
          if (submitted.current) return;
          submitted.current = true;
          onComplete({ score: 0, maxPossibleScore: config.points, durationMs: Math.round(performance.now() - openedAt), hintUsed: false });
        }}>{t.skip}</PrimaryButton>
      </div>
    );
  }
  return <Frame ref={frame} title={name} src="/assets/games/investigation/index.html" onLoad={() => { configure(); sendTopInset(); }} />;
}
