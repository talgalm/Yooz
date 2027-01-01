import type { CSSProperties, ReactNode } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { usePaintedScene } from '../../../hooks/useRayBackdrop';
import { STAGE_CUBE, STAGE_CUP, stagePart, TALL_STAGE, WIDE_STAGE } from '../../../utils/newLookColors';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './TriviaGame.i18n';
import { GAME_CONSTANTS } from '../types';
import { GoldButton, Hud, StageBackdrop, Welcome } from './stageStyled';

const ARCHIVE_ART = '/assets/games/investigation/art/evidence.webp';

export function StageScene({ playing, color, style }: { playing: boolean; color: string | null; style: CSSProperties }) {
  const portrait = useMediaQuery('(orientation: portrait)', { noSsr: true });
  const painting = usePaintedScene(portrait ? TALL_STAGE : WIDE_STAGE, color);
  const picture = painting?.state === 'ready' ? { backgroundImage: `url(${JSON.stringify(painting.url)})` }
    : painting?.state === 'waiting' ? { backgroundImage: 'none' } : undefined;
  return <StageBackdrop aria-hidden data-playing={playing} style={{ ...style, ...picture }} />;
}

function StageArt({ finished, color }: { finished: boolean; color: string | null }) {
  const scene = finished ? STAGE_CUP : STAGE_CUBE;
  const painting = usePaintedScene(scene, color);
  return (
    <img
      src={painting?.state === 'ready' ? painting.url : scene.image}
      style={painting?.state === 'waiting' ? { visibility: 'hidden' } : undefined}
      alt=""
    />
  );
}

export function StageWelcome({ archive, color, title, finished = false, children, onClick, label }: {
  archive: boolean;
  color: string | null;
  title: string;
  finished?: boolean;
  children: ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <Welcome>
      {archive ? <img src={ARCHIVE_ART} alt="" /> : <StageArt finished={finished} color={color} />}
      <h1 className="archive-sign" dir="auto">{title}</h1>
      <div className="archive-paper">{children}</div>
      <GoldButton className="archive-action" type="button" onClick={onClick}>{label}</GoldButton>
    </Welcome>
  );
}

export function StageHud({ index, count, seconds, limit, score, children }: {
  index: number;
  count: number;
  seconds: number | null;
  limit: number;
  score: number;
  children: ReactNode;
}) {
  const t = useTranslations(texts);
  return (
    <Hud className="archive-hud">
      <div className="progress">
        <strong>{t.questionLabel} <bdi dir="ltr">{index + 1}/{count}</bdi></strong>
        <div className="trail" aria-hidden>
          {count > 14 ? <b style={{ width: `${100 * (index + 1) / count}%` }} /> :
            Array.from({ length: count }, (_, i) => (
              <i key={i} className={i < index ? 'done' : i === index ? 'current' : ''} />
            ))}
        </div>
      </div>
      {seconds !== null && limit > 0 ? (
        <div role="timer" className={seconds <= GAME_CONSTANTS.TIMER_WARNING_SECONDS ? 'dial urgent' : 'dial'}
          style={{ background: `conic-gradient(var(--ring) ${seconds / limit * 100}%, var(--track, ${stagePart('track')}) 0)` }}>
          <strong>{seconds}</strong>
        </div>
      ) : <span />}
      <div className="score"><span aria-hidden>⭐</span>{score} {t.points}{children}</div>
    </Hud>
  );
}
