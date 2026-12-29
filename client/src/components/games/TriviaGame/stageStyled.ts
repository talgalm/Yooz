import { styled, keyframes } from '@mui/material/styles';
import { TriviaContainer, TriviaMainScroll, QuestionBox, AnswerGrid } from './styled';

const pulseMotion = keyframes`50%{box-shadow:0 0 22px #ff527f}`;
const floatMotion = keyframes`0%,100%{transform:translateY(-1%) rotate(-2deg)} 50%{transform:translateY(2%) rotate(2deg)}`;
const shineMotion = keyframes`55%{transform:translateX(-110%)} 85%,100%{transform:translateX(110%)}`;
const answerInMotion = keyframes`from{opacity:0;transform:translateY(11px) scale(.95)}`;
const noMotion = keyframes`25%,75%{transform:translateX(-5px) rotate(.4deg)} 50%{transform:translateX(5px) rotate(-.4deg)}`;
const popMotion = keyframes`40%{transform:scale(1.055)}`;

export const StageBackdrop = styled('div')`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: #060649 url(/assets/games/trivia-stage/stage.webp) center / cover no-repeat;
  @media (orientation: portrait) {
    background-image: url(/assets/games/trivia-stage/mobile.webp);
    &[data-playing="true"] { background-color: #070430ad; background-blend-mode: multiply; }
  }
`;

export const Welcome = styled('section')`
  --pop: cubic-bezier(.25,1.55,.5,1);
  color: var(--game-text, white);
  font-family: Rubik, Arial, sans-serif;
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  text-align: center;
  width: 100%;
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px 16px 40px;
  box-sizing: border-box;
  & > * {
    flex-shrink: 0;
    max-width: 100%;
  }
  & > img {
    width: min(38svh, 66vw, 390px);
    margin-top: auto;
    filter: drop-shadow(0 16px 22px #05023fc9);
    animation: ${floatMotion} 4.8s ease-in-out infinite;
  }
  & h1 {
    margin-bottom: 0;
    font-size: clamp(1.8rem, min(9svh, 9.5vw), 5rem);
    font-weight: 900;
    line-height: 1.1;
    letter-spacing: -.045em;
    position: relative;
    transform: rotate(-3.5deg);
    color: #fffdfa;
    paint-order: stroke fill;
    overflow-wrap: anywhere;
    margin-top: -.52em;
    -webkit-text-stroke: .085em #181260;
    padding-inline: .09em;
    text-shadow: 0 .031em #d7f3ff,0 .061em #8fb5fa,0 .089em #4657cf,0 .11em .024em #160853;
    filter: drop-shadow(0 .045em #100345) drop-shadow(0 .055em .045em #07032ec4);
    text-wrap: balance;
  }
  & > div {
    display: grid;
    gap: 8px;
    margin: 28px 0;
    font-size: clamp(1rem,2.45svh,1.45rem);
    text-shadow: 0 2px 5px #050329;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
  & p {
    white-space: pre-line;
    margin: 0;
  }
  & button {
    border-radius: 50px;
    margin-bottom: auto;
    min-width: min(244px,100%);
  }
  @media (prefers-reduced-motion: reduce) { &, & *, & *::after { animation: none !important; } }
`;

export const GoldButton = styled('button')`
  font-family: inherit;
  cursor: pointer;
  touch-action: manipulation;
  background: linear-gradient(#fff599 0%,#ffdc4c 46%,#ffcc26 49%,#ffb41c 98%);
  box-shadow: inset 0 2px 1px #ffffd6,inset 0 -3px 0 #f19708,0 5px 0 #c8600e,0 7px 0 #742b20,0 11px 20px #060129a3;
  border: 2px solid #fff2a2;
  border-radius: 22px;
  min-height: 58px;
  padding: .5em 1.4em;
  position: relative;
  font-weight: 850;
  font-size: 1.36rem;
  color: #281448;
  text-shadow: 0 1px 1px #fff7af;
  overflow: hidden;
  &:disabled {
    filter: saturate(.2);
    opacity: .62;
  }
  &::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(115deg,transparent 40%,#fff9 50%,transparent 60%);
    transform: translateX(-110%);
  }
  &:not(:disabled)::after {
    animation: ${shineMotion} 4.2s infinite;
  }
  width: min(100%, 360px);
  display: block;
  margin-inline: auto;
`;

export const StageContainer = styled(TriviaContainer)`
  --pop: cubic-bezier(.25,1.55,.5,1);
  color: var(--game-text, white);
  font-family: Rubik, Arial, sans-serif;
  & button {
    font-family: inherit;
    cursor: pointer;
    touch-action: manipulation;
  }
  & button:disabled {
    cursor: default;
  }
  @media (prefers-reduced-motion: reduce) { &, & *, & *::after { animation: none !important; } }
`;

export const Hud = styled('div')`
  position: relative;
  width: 100%;
  box-sizing: border-box;
  min-height: 56px;
  display: grid;
  grid-template-columns: minmax(0,1fr) auto minmax(0,1fr);
  align-items: center;
  padding-inline: 1%;
  font-size: 1.32rem;
  text-shadow: 0 2px 5px #04014f;
  & .progress {
    display: grid;
    gap: 7px;
    width: min(88%,200px);
  }
  & .progress strong {
    font-weight: 750;
  }
  & .trail {
    display: flex;
    gap: 4px;
    height: 8px;
  }
  & .trail i {
    flex: 1;
    border-radius: 10px;
    background: #b4c5ff52;
  }
  & .trail i.done, & .trail b {
    background: #39e7ff;
    box-shadow: 0 0 8px #169ffa;
    border-radius: 10px;
  }
  & .trail i.current {
    background: #ffdc4c;
    box-shadow: 0 0 8px #f7a32d66;
  }
  & .score {
    display: flex;
    align-items: center;
    justify-self: end;
    gap: .32em;
    font-weight: 650;
    position: relative;
  }
  & .dial {
    --diameter: clamp(66px,9vh,92px);
    --rim: 5px;
    width: var(--diameter);
    height: var(--diameter);
    border-radius: 50%;
    font-size: clamp(1.5rem,3.45svh,2.25rem);
    --ring: #5defff;
    box-shadow: 0 0 0 2px #838fff61,0 0 17px #166ffc6b;
    position: relative;
  }
  & .dial strong {
    position: absolute;
    inset: var(--rim);
    line-height: 1;
    display: grid;
    place-items: center;
    background: linear-gradient(#202a80,#080942);
    box-shadow: inset 0 3px 9px #040138;
    border-radius: 50%;
    font-variant-numeric: tabular-nums;
  }
  & .dial.urgent {
    --ring: #ff657a;
    color: #ffdedf;
    animation: ${pulseMotion} 1s infinite;
  }
  @media (max-width: 767px) {
    font-size: .95rem;
    & .dial { --diameter: 54px; --rim: 4px; }
  }
`;

export const StageScroll = styled(TriviaMainScroll)`
  gap: 18px;
  padding: 10px 8px 16px;
  @media (max-width: 767px) {
    padding-bottom: 8px;
    &[data-with-picture="true"] {
      --beside-picture: 640px;
      gap: 12px;
      & > button { margin-block: 0; }
      & img { max-height: clamp(110px, calc(100svh - var(--beside-picture)), 300px); }
      & .archive-question { padding-block: .7rem; gap: .4rem; min-height: 0; }
      & .archive-choice { min-height: 52px; }
    }
    &[data-with-picture="true"]:has([data-side-by-side="true"]) { --beside-picture: 530px; }
  }
`;

export const StageQuestion = styled(QuestionBox)`
  border: 2px solid #75bbfa;
  border-radius: 30px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: .7rem;
  background: radial-gradient(ellipse at top,#4256cd 0%,#202b88 53%,#15175e 100%);
  position: relative;
  box-shadow: inset 0 4px 1px #ffffff26,inset 0 -4px 1px #06054773,0 0 0 4px #13114b,0 7px 0 #09073e,0 14px 27px #0301265c,0 -2px 24px #094de652;
  text-align: center;
  min-height: clamp(123px,17svh,177px);
  padding: 1.4rem 2.2rem;
  margin-bottom: 4px;
  &::before {
    position: absolute;
    content: "";
    height: 3px;
    background: linear-gradient(90deg,transparent,#95f7ff,#fff,#95f7ff,transparent);
    box-shadow: 0 -4px 15px 0 #81e5ff87;
    top: -2px;
    width: 62%;
    border-radius: 50%;
  }
  && > * {
    color: #fff;
    overflow-wrap: anywhere;
  }
  & > :first-child {
    font-size: clamp(1.25rem,3.75svh,2.45rem);
    line-height: 1.22;
  }
  @media (max-width: 767px) {
    min-height: 96px;
    padding: 1rem;
    & > :first-child { font-size: clamp(1.1rem, 5.4vw, 1.35rem); line-height: 1.3; }
  }
`;

export const StageAnswers = styled(AnswerGrid)`
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 18px 14px;
  @media (max-width: 767px) {
    &:not([data-side-by-side="true"]) { grid-template-columns: 1fr; gap: 14px; }
    &[data-side-by-side="true"] { gap: 14px 10px; }
  }
  &[data-side-by-side="true"] > :last-child:nth-of-type(odd) { grid-column: 1 / -1; }
`;

export const HelpersInButtonPlace = styled('div')`
  position: absolute;
  inset: 4px 0 max(10px, env(safe-area-inset-bottom, 10px));
  z-index: 1;
  display: grid;
  align-content: center;
  gap: 6px;
  & > * { margin: 0; }
`;

export const Choice = styled('button')`
  align-items: center;
  --size: clamp(38px,5.5svh,49px);
  position: relative;
  isolation: isolate;
  line-height: 1.18;
  border-radius: 23px;
  border: 2px solid #fff;
  background: linear-gradient(#fff,#e2edff);
  color: #19194e;
  font-weight: 750;
  font-size: clamp(1.26rem,2.9svh,1.8rem);
  display: grid;
  grid-template-columns: var(--size) minmax(0,1fr);
  text-align: center;
  overflow-wrap: anywhere;
  padding: .6em .62em;
  gap: 5px;
  min-height: clamp(72px,10svh,100px);
  box-shadow: inset 0 -3px 1px #b6c8fc,0 5px 0 #6377c7,0 8px 0 #13135a,0 11px 18px #03022e80;
  animation: ${answerInMotion} .32s backwards;
  & > span:first-child {
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    align-self: center;
    border-radius: 50%;
    background: linear-gradient(#5055d6,#262898);
    box-shadow: inset 0 1px 2px #ffffff74,inset 0 -2px #15186f50,0 2px 3px #0508572b;
    color: white;
    font-size: .86em;
    line-height: 1;
    font-weight: 750;
  }
  &[aria-pressed=true] {
    background: linear-gradient(#ffec87,#ffca34);
    border-color: #fff7a1;
    box-shadow: 0 5px #d98a23,0 9px 20px #0b042877;
  }
  &[aria-pressed=true] > span:first-child {
    background: #642e12;
  }
  &.right, &.missed {
    color: #063931;
    background: linear-gradient(#affcbe,#45eba8);
    border-color: #daffdb;
    box-shadow: 0 4px #1e9b6d,0 0 20px #32ff9980;
    animation: ${popMotion} .35s var(--pop);
  }
  &.missed {
    color: #063931;
    background: linear-gradient(#f4fff9,#cbf9e9);
    border-color: #45eba8;
    box-shadow: 0 4px #2bb889;
    animation: ${popMotion} .35s var(--pop);
  }
  &:is(.right,.missed) > span:first-child {
    background: #058753;
  }
  &.wrong {
    background: linear-gradient(#ffb5bb,#ff728e);
    box-shadow: 0 4px #ad375a;
    color: #5c0923;
    border-color: #ffd1dd;
    animation: ${noMotion} .32s ease-in-out;
  }
  &.wrong > span:first-child {
    background: #b5164b;
  }
  &.quiet {
    opacity: .67;
    animation: none;
  }
  @media (max-width: 767px) {
    --size: 28px;
    padding: 8px;
    font-size: 1.07rem;
    min-height: 60px;
  }
`;
