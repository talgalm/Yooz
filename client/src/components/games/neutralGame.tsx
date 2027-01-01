import { css, Global } from '@emotion/react';

const neutralStyles = css`
.neutral-game {
  --n-paper: var(--game-paper, #ffffff);
  --n-print: var(--game-text, var(--game-ink, #16324b));
  --n-brand: var(--game-accent-fill, #146e79);
  --n-rim: var(--game-accent-border, #094856);
  --n-button-text: var(--game-button-text, #ffffff);
  --game-bar-ink: var(--n-print);
}

.neutral-game .archive-sign {
  box-sizing: border-box;
  padding: 10px 18px;
  background: var(--n-paper);
  border: 3px solid var(--n-brand);
  border-radius: 18px;
  box-shadow: 0 5px var(--n-rim), 0 12px 24px rgb(var(--game-shadow, 0 28 56) / 27%);
  color: var(--n-print);
  font: 800 calc(clamp(22px, 6vw, 32px) * var(--round-title-scale, 1))/1.2 Rubik, sans-serif;
  text-shadow: none;
  -webkit-text-stroke: 0;
  overflow-wrap: anywhere;
}

.neutral-game .archive-paper,
.neutral-game .archive-meter,
.neutral-game .archive-feedback {
  background: var(--n-paper);
  border: 2px solid var(--n-brand);
  border-radius: 16px;
  box-shadow: 0 4px var(--n-rim), 0 10px 20px rgb(var(--game-shadow, 0 28 56) / 19%);
  color: var(--n-print);
  text-shadow: none;
}

.neutral-game .archive-paper > *,
.neutral-game .archive-feedback > * { color: var(--n-print); }

.neutral-game .archive-meter {
  border-radius: 14px;
  box-shadow: 0 3px var(--n-rim);
  font-weight: 700;
}

.neutral-game .archive-row {
  border-width: 2px;
  border-radius: 14px;
  font-weight: 700;
}

.neutral-game .archive-row > :first-child { border-radius: 50%; }
.neutral-game .archive-row .archive-card-text { color: inherit; }

.neutral-game .archive-row[data-state="neutral"] {
  background: var(--n-paper);
  border-color: var(--n-brand);
  box-shadow: 0 4px var(--n-rim);
  color: var(--n-print);
}

.neutral-game .archive-row[data-state="neutral"] > :first-child {
  background: var(--n-brand);
  border-color: var(--n-rim);
  color: var(--n-button-text);
}

.neutral-game .archive-row[data-state="neutral"] > :last-child { color: var(--n-brand); }

.neutral-game .archive-row[data-state="selected"] {
  background: #fff4c4;
  border-color: #f0a500;
  box-shadow: 0 4px #b97800, 0 0 0 2px #f0a500;
  color: #3a2600;
}

.neutral-game .archive-row[data-state="correct"] {
  background: linear-gradient(#2f8f5b, #1d6b42);
  border-color: #9be2b5;
  box-shadow: 0 4px #124a2d;
  color: #ffffff;
}

.neutral-game .archive-row[data-state="incorrect"] {
  background: linear-gradient(#c0503a, #8e3122);
  border-color: #ffb3a3;
  box-shadow: 0 4px #5e1d13;
  color: #ffffff;
}

.neutral-game .archive-row:is([data-state="correct"], [data-state="incorrect"]) > :first-child {
  background: #ffffff2e;
  border-color: #ffffff8c;
  color: #ffffff;
}

.neutral-game .archive-action {
  background: linear-gradient(var(--n-brand), var(--n-rim));
  color: var(--n-button-text);
  padding: 12px 28px;
  min-height: 54px;
  max-width: 100%;
  margin-bottom: 9px;
  border: 2px solid #ffffffd9;
  border-radius: 16px;
  font-weight: 800;
  text-shadow: none;
  box-shadow: inset 0 2px #ffffff45, 0 5px var(--game-button-base, #04303a), 0 9px 18px rgb(var(--game-shadow, 0 28 56) / 40%);
  transition: transform 120ms ease-out, box-shadow 120ms ease-out;
}
.neutral-game .archive-action::after { display: none; }
.neutral-game .archive-action:disabled { filter: grayscale(.7); opacity: .75; }
.neutral-game .archive-action:enabled:active {
  transform: translateY(4px);
  box-shadow: inset 0 2px #ffffff45, 0 1px var(--game-button-base, #04303a);
  transition-duration: 55ms;
}
.neutral-game .archive-action:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }

.neutral-game .archive-score {
  background: var(--n-brand);
  border-color: var(--n-rim);
}
.neutral-game .archive-score::before { background: var(--n-paper); }
.neutral-game .archive-score > svg { display: none; }

.neutral-game section > h1.archive-sign {
  transform: none;
  margin-top: 6px;
  filter: none;
}
.neutral-game section > .archive-paper {
  padding: 16px;
  max-width: min(100%, 480px);
}
`;

export function NeutralStyles() {
  return <Global styles={neutralStyles} />;
}
