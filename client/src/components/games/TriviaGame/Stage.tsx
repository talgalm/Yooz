import type { ReactNode } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './TriviaGame.i18n';
import { GAME_CONSTANTS } from '../types';
import { GoldButton, Hud, Welcome } from './stageStyled';

export function StageWelcome({ title, finished = false, children, onClick, label }: {
  title: string;
  finished?: boolean;
  children: ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <Welcome>
      <img src={`/assets/games/trivia-stage/${finished ? 'cup' : 'cube'}.webp`} alt="" />
      <h1 dir="auto">{title}</h1>
      <div>{children}</div>
      <GoldButton type="button" onClick={onClick}>{label}</GoldButton>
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
    <Hud>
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
          style={{ background: `conic-gradient(var(--ring) ${seconds / limit * 100}%, #303574 0)` }}>
          <strong>{seconds}</strong>
        </div>
      ) : <span />}
      <div className="score"><span aria-hidden>⭐</span>{score} {t.points}{children}</div>
    </Hud>
  );
}
