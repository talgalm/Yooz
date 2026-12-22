import type { ReactNode } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './TriviaGame.i18n';
import './stage.css';

export function StageWelcome({ title, score, children, onClick, label }: {
  title: string;
  score?: number;
  children: ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <section className="trivia-stage welcome">
      <img className="mascot" src={`/assets/games/trivia-stage/${score ? 'cup' : 'cube'}.webp`} alt="" />
      <h1 className={title.length > 9 ? 'headline long' : 'headline'} dir="auto">{title}</h1>
      <div className="facts">{children}</div>
      <button className="gold" type="button" onClick={onClick}>{label}</button>
    </section>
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
    <div className="hud">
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
        <div role="timer" className={seconds <= 3 ? 'dial urgent' : 'dial'}
          style={{ background: `conic-gradient(var(--ring) ${seconds / limit * 100}%, #303574 0)` }}>
          <strong>{seconds}</strong>
        </div>
      ) : <span />}
      <div className="score"><span aria-hidden>⭐</span>{score} {t.points}{children}</div>
    </div>
  );
}
