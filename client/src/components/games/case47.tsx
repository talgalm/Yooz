import { css, Global } from '@emotion/react';

const archiveStyles = css`
.case47-game {
  --rim: linear-gradient(155deg, #ffdfa0, #9c5d26 21%, #eabb75 46%, #723a16 68%, #e7aa62 87%, #49270f);
  --paper: radial-gradient(ellipse at 14% 16%, #fff4d578, transparent 62%),
    linear-gradient(116deg, #eed7a9, #f3dfb7 52%, #ead1a2);
  --raised: inset 0 0 0 1px #ffe8b3, inset 0 0 0 3px #a474432d,
    inset 0 0 16px #8a592730, 0 4px 8px #160c08a1;
}

.case47-game .archive-blocks {
  width: min(100%, 420px);
  filter: drop-shadow(0 16px 22px #0b0603d0);
}

.case47-game .archive-sign,
.case47-game .archive-choice,
.case47-game .archive-helper,
.case47-game .archive-meter,
.case47-game .archive-row,
.case47-game .archive-paper {
  background: var(--paper);
  border: 2px solid #996633;
  border-radius: 8px;
  box-shadow: var(--raised);
  color: #302013;
}

.case47-game .archive-paper > * { color: inherit; }

.case47-game .archive-sign {
  box-sizing: border-box;
  padding: 10px 16px;
  background: linear-gradient(#503629, #211711) padding-box, var(--rim) border-box;
  border: 3px solid transparent;
  box-shadow: inset 0 0 0 2px #190f09, 0 4px 10px #100907ad;
  color: #fff2ce;
  font: 800 calc(clamp(24px, 6vw, 34px) * var(--round-title-scale, 1))/1.15 Rubik, sans-serif;
  text-shadow: 0 2px 2px #120904;
  -webkit-text-stroke: 0;
  overflow-wrap: anywhere;
}

.case47-game .archive-meter { border-width: 1px; }
.case47-game .archive-feedback { background: var(--paper); }
.case47-game .archive-row > :first-child {
  border-radius: 50%;
  border-color: #9c6b31;
}

.case47-game .archive-row[data-state="neutral"] > :first-child {
  background: linear-gradient(#6f4426, #301a0e);
  color: #ffe7ac;
}

.case47-game .archive-row .archive-card-text { color: inherit; }
.case47-game .archive-row[data-state="neutral"] > :last-child { color: #fff1cd; opacity: .9; }
.case47-game .archive-row[data-state="neutral"],
.case47-game .archive-choice {
  background: linear-gradient(#275369, #102d3c) padding-box, var(--rim) border-box;
  border: 3px solid transparent;
  box-shadow: inset 0 0 0 2px #101d22, inset 0 -5px 4px #0005, 0 3px 0 #26170d;
  color: #fff2ce;
  font-weight: 700;
}

.case47-game .archive-choice[aria-pressed="true"]:enabled,
.case47-game .archive-row[data-state="selected"] {
  background: linear-gradient(#ffe9a3, #e5a04a);
  color: #241307;
  border-color: #fff0be;
  box-shadow: inset 0 2px 5px #64321599, 0 0 0 2px #77380e;
}

.case47-game .archive-choice:is(.right, .missed) {
  background: linear-gradient(#326239, #143e21);
  color: #fff7dc;
  border-color: #a7e790;
  box-shadow: 0 3px #16351b;
}
.case47-game .archive-choice.wrong {
  background: linear-gradient(#9f422c, #621d15);
  color: #fff7dc;
  border-color: #ffa895;
  box-shadow: 0 3px #451610;
}
.case47-game .archive-row[data-state="correct"] {
  background: linear-gradient(#205c4d, #10392e);
  color: #edfff1;
  border-color: #387349;
}
.case47-game .archive-row[data-state="incorrect"] {
  background: linear-gradient(#854333, #51261e);
  color: #fff3de;
  border-color: #a23320;
}

.case47-game .archive-action {
  background: linear-gradient(#fff4a6, #ffd14c 35%, #ffa600);
  color: #371900;
  padding: 12px 28px;
  min-height: 54px;
  max-width: 100%;
  margin-bottom: 9px;
  border: none;
  border-radius: 999px;
  font-weight: 900;
  box-shadow: inset 0 2px 3px #fffcdc, inset 0 -2px 3px #e89101, 0 6px #a75104, 0 9px 10px #10060080;
  transition: transform 120ms ease-out, box-shadow 120ms ease-out;
}
.case47-game .archive-action:disabled { filter: grayscale(.8); }
.case47-game .archive-action:enabled:active {
  transform: translateY(5px);
  box-shadow: inset 0 2px 4px #d18206, 0 1px #a75104;
  transition-duration: 55ms;
}
.case47-game .archive-choice:focus-visible,
.case47-game .archive-action:focus-visible { outline: 3px solid #fff2ce; }

.case47-game .archive-score {
  background: var(--rim);
  border-color: #482711;
}
.case47-game .archive-score::before { background: var(--paper); }
.case47-game .archive-score > svg { display: none; }

.case47-game .archive-hud {
  flex-shrink: 0;
  padding: 6px 10px;
  color: #ffedc2;
  background: linear-gradient(#40291bf5, #1d130ff5) padding-box, var(--rim) border-box;
  border: 2px solid transparent;
  border-radius: 12px;
  text-shadow: 0 2px 3px #160d07;
  box-shadow: inset 0 0 0 2px #1b0e07, 0 4px 8px #160c08a1;
}
.case47-game .archive-hud .trail i { background: #886241; }
.case47-game .archive-hud .trail :is(i.done, b) {
  background: #90c596;
  box-shadow: none;
}
.case47-game .archive-hud .trail i.current { background: #ffce69; }
.case47-game .archive-hud .dial {
  --track: #60391f;
  box-shadow: 0 0 0 2px #98602f, 0 2px 6px #0f0904;
}
.case47-game .archive-hud .dial:not(.urgent) { --ring: #ffd67d; }
.case47-game .archive-hud .dial strong {
  background: radial-gradient(#563624, #1d130e);
  box-shadow: inset 0 2px 6px #110803;
}

.case47-game .archive-question::before { display: none; }
.case47-game .archive-paper.archive-question > * { color: var(--game-card-ink, #352013); }
.case47-game .archive-choice:not(.wrong, .right, .missed) > span:first-child {
  background: linear-gradient(#ffe3a3, #bf813c);
  box-shadow: inset 0 0 0 1px #ffe5af, 0 2px 3px #130900;
  color: #301d10;
}
.case47-game .archive-caption {
  color: #fff2ce;
  background: #20140ee6;
  border-radius: 6px;
  padding: 6px;
  box-sizing: border-box;
}
.case47-game section > h1.archive-sign {
  transform: none;
  margin-top: 6px;
  filter: none;
}
.case47-game section > .archive-paper {
  padding: 16px;
  text-shadow: none;
  max-width: min(100%, 480px);
}
.case47-game .archive-action::after { display: none; }
`;

export function ArchiveStyles() {
  return <Global styles={archiveStyles} />;
}
