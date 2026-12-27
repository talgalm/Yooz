import { applyDesign } from '../embeddedDesign.mjs';

const machineMode = new URLSearchParams(location.search).get('mode') === 'trueFalse';
let rounds = [];
let labels;
let muted = false;
let volumeControl;
let questionStarted;
const attempts = [];
const sides = row => row.options.length === 3 ? ['left', 'center', 'right'] : ['left', 'right'];
const threeChoices = row => row.options.length === 3;

const conveyorDuration = 980;
const latchDuration = 560;
const correctFeedbackDuration = 1100;
const readingTimePerCharacter = 60;
const longestReadingTime = 8000;
const laneTilt = { left: -1, center: 0, right: 1 };
const lanes = {
  left: {
    curve: [[42, 52.2], [30, 54.8], [22, 59.7], [19.45, 70.4]],
    door: [19.24, 77.25],
    hatch: [[8.16, 73.15], [30.33, 73.15], [33.36, 78.84], [4.63, 78.84]],
  },
  right: {
    curve: [[58, 52.2], [70, 54.8], [78, 59.7], [79.3, 70.4]],
    door: [80, 77.25],
    hatch: [[68.7, 73.15], [90.75, 73.15], [94.95, 78.84], [65.67, 78.84]],
  },
};

const binaryRoutes = { intake: [50, 45.5], junction: [50, 51.2], lanes };
const threeRoutes = {
  intake: [50, 44.9],
  junction: [50, 49.8],
  lanes: {
    left: {
      curve: [[44, 51.3], [33, 54.9], [25, 60], [21, 67.5]],
      door: [21, 74.4],
      hatch: [[11.6, 70.3], [32.2, 70.3], [31.8, 75.6], [8.7, 75.6]],
    },
    center: {
      curve: [[50, 53.7], [50, 57.8], [50, 62], [50, 67.5]],
      door: [50, 74.4],
      hatch: [[39.9, 70.3], [60.4, 70.3], [61.1, 75.6], [39, 75.6]],
    },
    right: {
      curve: [[56, 51.3], [67, 54.9], [75, 60], [79, 67.5]],
      door: [79.5, 74.4],
      hatch: [[68, 70.3], [87.9, 70.3], [91.2, 75.6], [69.2, 75.6]],
    },
  },
};

const byId = id => document.getElementById(id);
const game = byId('game');
const title = byId('headline');
const detail = byId('detail');
const floorLabel = byId('floor-label');
const world = byId('lift-world');
const floors = byId('lift-floors');
const platform = byId('platform');
const sorterTwo = platform.querySelector('.sorter-two');
const sorterThree = platform.querySelector('.sorter-three');
const deckLight = platform.querySelector('.lift-deck-light');
const liftMist = byId('lift-mist');
const liftMistFar = byId('lift-mist-far');
const [mistFar, mistFarFollowing] = liftMistFar.querySelectorAll('.lift-mist-far');
const [mistMid, mistMidFollowing] = liftMist.querySelectorAll('.lift-mist-mid');
const [mistNear, mistNearFollowing] = liftMist.querySelectorAll('.lift-mist-near');
const liftTracks = byId('lift-tracks');
const trackLight = liftTracks.querySelector('.lift-track-light');
const dossier = byId('dossier');
const dossierImage = byId('dossier-image');
const floorSpacing = 126;
function createScene(round, level) {
  const landing = document.createElement('div');
  landing.className = 'lift-floor';
  landing.style.top = -level * floorSpacing + '%';

  const image = document.createElement('img');
  image.className = 'lift-room';
  image.alt = '';
  image.draggable = false;
  image.decoding = 'async';
  if (level > 0) image.fetchPriority = 'low';
  const fallback = './art/' + round.scene + '.webp';
  const archive = stationCopy.investigationTheme === 'case47';
  if (round.imageUrl) image.addEventListener('error', () => {
    if (archive) image.src = fallback;
    else image.hidden = true;
  }, { once: true });
  if (level > 1) image.loading = 'lazy';
  if (round.imageUrl || archive) {
    image.src = round.imageUrl || fallback;
  } else {
    image.hidden = true;
  }

  const plaque = document.createElement('span');
  plaque.className = 'lift-plaque';
  plaque.textContent = labels.floor + ' ' + (level + 1);
  landing.append(image, plaque);
  floors.append(landing);
  return image;
}
let scenes = [];
const evidence = byId('evidence');
const outcomeNote = byId('outcome-note');
const evidenceImage = evidence.querySelector('img');
const celebration = byId('celebration');
const progress = byId('progress');
const progressNumber = byId('progress-number');
const progressLevels = byId('progress-levels');
let levelStops = [];
function createStop(_, level) {
  const stop = document.createElement('span');
  stop.className = 'progress-level';
  stop.style.setProperty('--level', (level + 1) * 100 / rounds.length + '%');
  progressLevels.append(stop);
  return stop;
}
const start = byId('start');
const answers = byId('answers');
const choiceButtons = { left: byId('yes'), center: byId('center'), right: byId('no') };
const retry = byId('retry');
const replay = byId('replay');
const announcement = byId('announcement');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const fullAscentRequested = new URLSearchParams(window.location.search).get('motion') === 'full';
let phase = 'start';
let index = 0;
let audio;
let noise;
let openLanes = [];
let routes = binaryRoutes;

function paintPolygon(polygon, points) {
  polygon.setAttribute('points', points.map(point => point.join(',')).join(' '));
}

function setHatchAngle(lane, fraction) {
  const [backLeft, backRight, frontRight, frontLeft] = lane.hatch;
  const projection = Math.cos(fraction * 1.45);
  const swing = (back, front) => [
    back[0] + (front[0] - back[0]) * projection,
    back[1] + (front[1] - back[1]) * projection,
  ];
  const left = swing(backLeft, frontLeft);
  const right = swing(backRight, frontRight);
  const thickness = fraction * .21;
  paintPolygon(lane.lid, [backLeft, backRight, right, left]);
  paintPolygon(lane.edge, [left, right, [right[0], right[1] + thickness], [left[0], left[1] + thickness]]);
}

function setLaneGeometry(side, lane) {
  lane.element = byId(side + '-hatch');
  lane.lid = lane.element.querySelector('.lid');
  lane.edge = lane.element.querySelector('.lid-edge');
  const [backLeft, backRight, frontRight, frontLeft] = lane.hatch;
  const insideLeft = [frontLeft[0] + 1.3, frontLeft[1]];
  const insideRight = [frontRight[0] - 1.3, frontRight[1]];
  paintPolygon(lane.element.querySelector('.pit'), lane.hatch);
  lane.signal = byId(side + '-signal');
  paintPolygon(lane.signal, lane.hatch);
  paintPolygon(lane.element.querySelector('.wall-left'), [backLeft, frontLeft, insideLeft]);
  paintPolygon(lane.element.querySelector('.wall-right'), [backRight, frontRight, insideRight]);
  setHatchAngle(lane, 0);
}

function selectRoutes(round) {
  const choices = Object.fromEntries(sides(round).map((side, i) => [side, round.options[i]]));
  routes = threeChoices(round) ? threeRoutes : binaryRoutes;
  sorterTwo.hidden = routes === threeRoutes;
  sorterThree.hidden = routes === binaryRoutes;
  byId('center-hatch').toggleAttribute('hidden', routes === binaryRoutes);
  byId('center-signal').toggleAttribute('hidden', routes === binaryRoutes);
  answers.dataset.choices = routes === threeRoutes ? 'three' : 'two';
  for (const [side, button] of Object.entries(choiceButtons)) {
    button.hidden = !Object.hasOwn(choices, side);
    const label = button.querySelector('.answer-label');
    label.classList.toggle('long', (choices[side]?.length || 0) > (threeChoices(round) ? 10 : 13));
    label.firstElementChild.textContent = choices[side] ?? '';
    button.disabled = false;
    button.classList.remove('selected');
  }
  for (const [side, lane] of Object.entries(routes.lanes)) setLaneGeometry(side, lane);
}

function swingHatch(lane, opening) {
  if (opening) {
    lane.element.classList.add('is-open');
    lane.signal.classList.add('is-revealed');
  }
  const time = opening ? 325 : 225;
  const start = performance.now();
  const finish = () => {
    setHatchAngle(lane, Number(opening));
    if (!opening) {
      lane.element.classList.remove('is-open');
      lane.signal.classList.remove('is-revealed');
    }
  };

  return new Promise(resolve => {
    function frame(now) {
      const progress = Math.min(1, (now - start) / time);
      if (progress >= 1) {
        finish();
        resolve();
        return;
      }
      const eased = opening ? 1 - (1 - progress) ** 3 : progress ** 2;
      setHatchAngle(lane, opening ? eased : 1 - eased);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

async function closeRevealedHatches(delay = 0) {
  if (!openLanes.length) return;
  const closing = openLanes;
  openLanes = [];
  tone(96, 61, delay / 1000 + .12, .12, .10, 'triangle');
  mechanicalNoise(delay / 1000 + .12, .095, 590, .16);
  if (delay) await hold(delay);
  await Promise.all(closing.map(lane => swingHatch(lane, false)));
}

function audioReady() {
  if (machineMode) return; // The parent game manages sound and mute.
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    if (!audio) {
      audio = new Audio();
      volumeControl = audio.createGain();
      volumeControl.gain.value = muted ? 0 : 1;
      volumeControl.connect(audio.destination);
      noise = audio.createBuffer(1, Math.ceil(audio.sampleRate), audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}

function tone(frequency, end, startAt, duration, volume, shape = 'sine') {
  if (audio?.state !== 'running') return;
  const time = audio.currentTime + startAt;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = shape;
  oscillator.frequency.setValueAtTime(frequency, time);
  oscillator.frequency.exponentialRampToValueAtTime(end, time + duration);
  envelope.gain.setValueAtTime(.001, time);
  envelope.gain.linearRampToValueAtTime(volume, time + Math.min(.025, duration / 3));
  envelope.gain.exponentialRampToValueAtTime(.001, time + duration);
  oscillator.connect(envelope).connect(volumeControl);
  oscillator.start(time);
  oscillator.stop(time + duration);
}

function mechanicalNoise(startAt, length, frequency, volume) {
  if (audio?.state !== 'running' || !noise) return;
  const time = audio.currentTime + startAt;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const envelope = audio.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, time);
  filter.Q.value = .85;
  envelope.gain.setValueAtTime(.0001, time);
  envelope.gain.linearRampToValueAtTime(volume, time + Math.min(.021, length / 5));
  envelope.gain.exponentialRampToValueAtTime(.0001, time + length);
  source.connect(filter).connect(envelope).connect(volumeControl);
  source.start(time, 0, length);
}

function vibrate(pattern) {
  if (!reduced.matches) navigator.vibrate?.(pattern);
}

function conveyorSound() {
  tone(118, 76, 0, .085, .12, 'triangle');
  if (reduced.matches) return;
  mechanicalNoise(.055, .88, 975, .115);
  tone(62, 124, .07, .80, .065, 'triangle');
  for (const tick of [.11, .20, .30, .38, .45, .52, .59, .66, .75, .86]) {
    mechanicalNoise(tick, .032, 560, .10);
  }
}

function setPhase(value) {
  phase = value;
  game.dataset.phase = value;
  start.hidden = value !== 'start';
  progress.hidden = value === 'start' || value === 'results';
  answers.hidden = value !== 'question' && value !== 'moving';
  retry.hidden = value !== 'feedback' || game.dataset.correct !== 'false';
  replay.hidden = value !== 'results';
  dossier.hidden = value !== 'results';
}

function duration(ms) {
  return reduced.matches ? 1 : ms;
}

function placeEvidence(point, scale = 1, angle = 0) {
  return {
    left: point[0] + '%',
    top: point[1] + '%',
    transform: 'translate(-50%, -100%) rotate(' + angle + 'deg) scale(' + scale + ')',
  };
}

function setProgress(completed) {
  progressNumber.textContent = completed + '/' + rounds.length;
  progress.style.setProperty('--progress', completed * 100 / rounds.length + '%');
  progress.setAttribute('aria-valuenow', String(completed));
  for (const [i, stop] of levelStops.entries()) stop.classList.toggle('is-cleared', i < completed);
}

function floorName(i) {
  return [labels.floor + ' ' + (i + 1), rounds[i].location].filter(Boolean).join(' · ');
}

function questionLength(text) {
  if (text.length > 110) return 'long';
  return text.length > 70 ? 'medium' : 'short';
}

function feedbackDetail(round, correct) {
  const lines = [];
  if (!correct) {
    const solution = document.createElement('span');
    solution.className = 'solution';
    const answer = document.createElement('b');
    answer.textContent = round.options[round.correct];
    solution.append(labels.solution + ':', answer);
    lines.push(solution);
  }
  if (round.explanation) {
    const explanation = document.createElement('span');
    explanation.textContent = round.explanation;
    lines.push(explanation);
  }
  detail.replaceChildren(...lines);
  detail.hidden = !lines.length;
}

function readingTime(round) {
  if (!round.explanation) return correctFeedbackDuration;
  return Math.min(longestReadingTime, correctFeedbackDuration + round.explanation.length * readingTimePerCharacter);
}

function showRound(animateEvidence = true) {
  const round = rounds[index];
  game.removeAttribute('data-correct');
  floorLabel.hidden = false;
  floorLabel.textContent = floorName(index);
  selectRoutes(round);
  outcomeNote.hidden = true;
  title.textContent = round.question;
  title.dataset.length = questionLength(round.question);
  detail.textContent = '';
  detail.hidden = true;
  announcement.textContent = '';
  celebration.replaceChildren();
  evidence.hidden = false;
  Object.assign(evidence.style, placeEvidence(routes.intake));
  if (animateEvidence) {
    evidenceImage.animate(
      [{ opacity: .4, transform: 'translateY(-8%)' }, { opacity: 1, transform: 'none' }],
      { duration: duration(245), easing: 'ease-out' },
    );
  }
  if (index === rounds.length - 1) dossierImage.src = stationCopy.finishImageUrl || '/images/ar-suitcase-open.svg';
  questionStarted = performance.now();
  setPhase('question');
  title.focus({ preventScroll: true });
}

function throwConfetti([x, y]) {
  if (reduced.matches) return;
  const colors = ['#dcaf5b', '#fae197', '#94b5a2'];
  for (let i = 0; i < 14; i++) {
    const bit = document.createElement('i');
    bit.style.left = x + '%';
    bit.style.top = (y - 5) + '%';
    bit.style.background = colors[i % colors.length];
    celebration.append(bit);
    const land = (i - 6.5) * 12;
    const jump = -45 - (i % 4) * 13;
    const animation = bit.animate(
      [
        { transform: 'translate(0px, 0px) rotate(0deg)', opacity: 1 },
        { offset: .47, transform: 'translate(' + land * .65 + 'px, ' + jump + 'px) rotate(140deg)', opacity: 1 },
        { transform: 'translate(' + land + 'px, 12px) rotate(310deg)', opacity: 0 },
      ],
      { duration: 730 + (i % 4) * 90, easing: 'cubic-bezier(.15,.56,.63,1)' },
    );
    animation.finished.then(() => bit.remove()).catch(() => {});
  }
}

function smoothPoint(previous, start, end, next, t) {
  return start.map((a, axis) => {
    const b = end[axis];
    const inTangent = (b - previous[axis]) / 2;
    const outTangent = (next[axis] - a) / 2;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * a + (t ** 3 - 2 * t ** 2 + t) * inTangent
      + (-2 * t ** 3 + 3 * t ** 2) * b + (t ** 3 - t ** 2) * outTangent;
  });
}

function conveyorFrames(lane, sign, gentle) {
  const waypoints = [
    [0, routes.intake, 1, 0], [.20, routes.junction, 1.025, 0],
    [.31, lane.curve[0], 1.045, sign * 5], [.43, lane.curve[1], 1.06, sign * 9],
    [.58, lane.curve[2], 1.075, sign * 5], [.77, lane.curve[3], 1.08, 0],
    [1, lane.door, 1.06, 0],
  ];
  const frames = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [from, point, scale, tilt] = waypoints[i];
    const [to, target, targetScale, targetTilt] = waypoints[i + 1];
    const previous = waypoints[Math.max(0, i - 1)][1];
    const next = waypoints[Math.min(waypoints.length - 1, i + 2)][1];
    for (let step = 0; step < 5; step++) {
      const t = step / 5;
      frames.push({
        ...placeEvidence(smoothPoint(previous, point, target, next, t),
          gentle ? 1 : scale + (targetScale - scale) * t,
          gentle ? 0 : tilt + (targetTilt - tilt) * t),
        offset: from + (to - from) * t,
      });
    }
  }
  frames.push(placeEvidence(lane.door, gentle ? 1 : 1.06));
  return frames;
}

async function moveEvidence(lane, sign) {
  const gentle = reduced.matches;
  const frames = conveyorFrames(lane, sign, gentle);
  const landed = frames.at(-1);
  const travel = evidence.animate(frames, {
    duration: gentle ? 680 : conveyorDuration,
    easing: 'cubic-bezier(.37,.01,.57,1)',
    fill: 'forwards',
  });
  if (!gentle) {
    evidenceImage.animate(
      [{ transform: 'none' }, { offset: .18, transform: 'translateY(-3%) scale(1.02,.96)' },
        { offset: .46, transform: 'scale(.985,1.022)' }, { transform: 'none' }],
      { duration: conveyorDuration, easing: 'ease-out' },
    );
  }
  await travel.finished;
  Object.assign(evidence.style, landed);
  travel.cancel();
}

function hold(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function primeLatches() {
  if (reduced.matches) {
    await hold(245);
    return;
  }
  game.dataset.motion = 'latches';
  vibrate([18, 115, 15, 115, 24]);
  tone(96, 51, 0, .11, .17, 'triangle');
  mechanicalNoise(0, .14, 392, .22);
  for (const tick of [.11, .23, .34, .43]) {
    tone(155, 89, tick, .065, .088, 'triangle');
    mechanicalNoise(tick, .052, 1320, .21);
  }
  const jitter = evidenceImage.animate(
    [
      { transform: 'translateY(2%) scale(1.075,.925)' },
      { offset: .17, transform: 'translateY(-5%) rotate(-4deg)' },
      { offset: .29, transform: 'translateX(3%) rotate(4deg)' },
      { offset: .44, transform: 'translateX(-3%) rotate(-3deg)' },
      { offset: .56, transform: 'translateX(2.5%) rotate(3deg)' },
      { offset: .70, transform: 'translateX(-1.5%) rotate(-2deg)' },
      { offset: .83, transform: 'translateX(1.7%) rotate(1.6deg)' },
      { transform: 'none' },
    ],
    { duration: latchDuration, easing: 'linear' },
  );
  await jitter.finished;
  delete game.dataset.motion;
}

async function resolveDoor(selected, correct) {
  openLanes = correct ? Object.values(routes.lanes).filter(lane => lane !== selected) : [selected];
  vibrate(correct ? 24 : 38);
  mechanicalNoise(0, .15, 1520, .23);
  tone(120, 68, 0, .13, .14, 'triangle');
  await Promise.all(openLanes.map(lane => swingHatch(lane, true)));
  tone(72, 37, 0, .13, .14, 'triangle');

  if (correct) {
    throwConfetti(selected.door);
    tone(523, 522, .045, .145, .14, 'triangle');
    tone(659, 658, .13, .16, .13, 'triangle');
    tone(784, 783, .22, .19, .14, 'triangle');
    await hold(210);
    return;
  }

  tone(240, 70, 0, .36, .13, 'triangle');
  mechanicalNoise(.29, .15, 318, .27);
  tone(89, 37, .29, .17, .13, 'triangle');
  evidence.classList.add('falling');
  const fall = evidenceImage.animate(
    [
      { transform: 'none' },
      { offset: .34, transform: reduced.matches ? 'translateY(18%)' : 'translateY(18%) rotate(7deg) scale(.98)' },
      { transform: reduced.matches ? 'translateY(110%)' : 'translateY(125%) rotate(19deg) scale(.78)' },
    ],
    { duration: reduced.matches ? 260 : 390, easing: 'cubic-bezier(.45,.02,.75,1)', fill: 'forwards' },
  );
  await fall.finished;
  evidence.hidden = true;
  fall.cancel();
  evidence.classList.remove('falling');
}

async function animateChoice(chosen, correct) {
  const selected = routes.lanes[chosen];
  choiceButtons[chosen].classList.add('selected');
  for (const button of Object.values(choiceButtons)) button.disabled = true;
  setPhase('moving');
  announcement.textContent = labels.moving;
  vibrate(10);
  conveyorSound();
  await moveEvidence(selected, laneTilt[chosen]);
  await primeLatches();
  await resolveDoor(selected, correct);
}

async function choose(chosen) {
  const selected = routes.lanes[chosen];
  if (phase !== 'question' || !selected) return;
  if (machineMode) {
    setPhase('moving');
    sendAction('answer', index, chosen === 'left');
    return;
  }
  audioReady();
  const round = rounds[index];
  const answer = sides(round).indexOf(chosen);
  attempts.push({ index, answer, timeSpentMs: Math.round(performance.now() - questionStarted) });
  const correct = answer === round.correct;
  await animateChoice(chosen, correct);
  if (correct) setProgress(index + 1);

  announcement.textContent = '';
  game.dataset.correct = String(correct);
  title.textContent = correct ? labels.correct : labels.wrong;
  delete title.dataset.length;
  feedbackDetail(round, correct);
  setPhase('feedback');
  title.focus({ preventScroll: true });
  if (correct) {
    await hold(readingTime(round));
    await continueAfterFeedback();
  }
}

async function continueAfterFeedback() {
  if (phase !== 'feedback') return;
  const correct = game.dataset.correct === 'true';
  if (correct && index === rounds.length - 1) {
    celebration.replaceChildren();
    closeRevealedHatches();
    results();
    return;
  }
  setPhase('resetting');
  celebration.replaceChildren();
  if (correct) {
    await ascend();
    return;
  }
  await closeRevealedHatches();
  showRound();
}

function cameraAt(elevation) {
  return 'translateY(' + elevation + '%)';
}

function stopAtFloor(level) {
  world.style.transform = cameraAt(level * floorSpacing);
}

function travelCloud(layer, timing, { from, distance, drift, start, crest, end, strength }) {
  const opacitySteps = [
    [0, 0], [start, 0], [start + (crest - start) * .42, strength * .32], [crest, strength],
    [crest + (end - crest) * .48, strength * .77], [end, 0], [1, 0],
  ];
  const frames = opacitySteps.map(([offset, opacity]) => ({
    offset,
    opacity,
    transform: 'translate3d(' + (drift * offset) + 'cqw, ' + (from + distance * offset) + 'cqh, 0)',
  }));
  return layer.animate(frames, timing);
}

function playFullAscent(upper) {
  const timing = { duration: 1880, fill: 'both' };
  world.dataset.travelling = 'true';
  platform.dataset.travelling = 'true';
  liftMistFar.hidden = liftMist.hidden = liftTracks.hidden = false;

  const landing = upper * floorSpacing;
  const camera = world.animate([
    { transform: cameraAt(index * floorSpacing), easing: 'cubic-bezier(.42,.04,.27,1)' },
    { offset: .86, transform: cameraAt(landing + 1.5), easing: 'cubic-bezier(.16,.75,.4,1)' },
    { transform: cameraAt(landing) },
  ], timing);
  const carrier = platform.animate([
    { transform: 'translateY(0)', easing: 'ease-out' },
    { offset: .09, transform: 'translateY(1.1%)', easing: 'ease-in-out' },
    { offset: .34, transform: 'translateY(-8.2%)', easing: 'ease-out' },
    { offset: .60, transform: 'translateY(-6.8%)', easing: 'ease-in-out' },
    { offset: .82, transform: 'translateY(-1.15%)', easing: 'ease-in' },
    { offset: .90, transform: 'translateY(.9%)', easing: 'ease-out' },
    { transform: 'translateY(0)' },
  ], timing);
  const brackets = liftTracks.firstElementChild.animate(
    [{ transform: 'translateY(-45cqh)' }, { transform: 'translateY(113cqh)' }],
    { ...timing, easing: 'cubic-bezier(.42,.04,.27,1)' },
  );
  const rails = liftTracks.animate(
    [{ opacity: 0 }, { offset: .19, opacity: .88 }, { offset: .87, opacity: .88 }, { opacity: 0 }],
    timing,
  );
  const settling = { duration: 372, delay: timing.duration - 372, fill: 'both', easing: 'ease-in-out' };
  const deckGlint = deckLight.animate([
    { transform: 'translateX(-39cqw)', opacity: 0 },
    { offset: .52, transform: 'translateX(0)', opacity: .54 },
    { transform: 'translateX(39cqw)', opacity: 0 },
  ], settling);
  const railGlint = trackLight.animate([
    { transform: 'translateY(33cqh)', opacity: 0 },
    { offset: .54, transform: 'translateY(59cqh)', opacity: .66 },
    { transform: 'translateY(84cqh)', opacity: 0 },
  ], settling);
  const answer = sides(rounds[index])[rounds[index].correct];
  const suitcase = evidence.animate(
    conveyorFrames(routes.lanes[answer], laneTilt[answer], reduced.matches),
    { duration: 740, delay: 880, direction: 'reverse', easing: 'ease-in-out', fill: 'both' },
  );
  return [
    camera, carrier, brackets, rails, deckGlint, railGlint, suitcase,
    travelCloud(mistFar, timing, { from: -26, distance: 80, drift: 8, start: .01, crest: .24, end: .83, strength: .88 }),
    travelCloud(mistFarFollowing, timing, { from: -40, distance: 96, drift: -9, start: .24, crest: .59, end: .99, strength: .89 }),
    travelCloud(mistMid, timing, { from: -43, distance: 139, drift: -9, start: .04, crest: .30, end: .78, strength: .70 }),
    travelCloud(mistMidFollowing, timing, { from: -57, distance: 127, drift: 8, start: .25, crest: .63, end: .98, strength: .65 }),
    travelCloud(mistNear, timing, { from: -66, distance: 162, drift: 4, start: .09, crest: .33, end: .82, strength: .65 }),
    travelCloud(mistNearFollowing, timing, { from: -60, distance: 142, drift: -4, start: .33, crest: .68, end: .97, strength: .62 }),
  ];
}

async function playGentleAscent(upper) {
  liftMist.hidden = false;
  const timing = { duration: 960, fill: 'both' };
  const haze = travelCloud(mistMid, timing,
    { from: -9, distance: 24, drift: 0, start: .02, crest: .38, end: .92, strength: .78 });
  const followingHaze = travelCloud(mistMidFollowing, timing,
    { from: -6, distance: 18, drift: 0, start: .23, crest: .59, end: .98, strength: .58 });
  const exit = world.animate(
    [{ opacity: 1 }, { opacity: 0, transform: cameraAt(index * floorSpacing + 10) }],
    { duration: 390, easing: 'ease-in', fill: 'forwards' },
  );
  await exit.finished;
  stopAtFloor(upper);
  Object.assign(evidence.style, placeEvidence(routes.intake));
  const entry = world.animate(
    [{ opacity: 0, transform: cameraAt(upper * floorSpacing - 8) }, { opacity: 1 }],
    { duration: 455, easing: 'ease-out', fill: 'backwards' },
  );
  exit.cancel();
  await Promise.all([entry.finished, haze.finished, followingHaze.finished]);
  haze.cancel();
  followingHaze.cancel();
}

async function settleSorter(incoming, intake) {
  const duration = 270;
  if (!incoming.hidden || !incoming.complete || !incoming.naturalWidth) {
    await hold(duration);
    return;
  }

  const outgoing = incoming === sorterThree ? sorterTwo : sorterThree;
  const timing = { duration, easing: 'ease-in-out', fill: 'both' };
  const arrived = placeEvidence(intake);
  incoming.hidden = false;
  const animations = [
    outgoing.animate([{ opacity: 1 }, { offset: .24, opacity: 1 }, { opacity: 0 }], timing),
    incoming.animate([{ opacity: 0 }, { offset: .76, opacity: 1 }, { opacity: 1 }], timing),
    evidence.animate([placeEvidence(routes.intake), arrived], timing),
  ];

  await Promise.all(animations.map(animation => animation.finished));
  outgoing.hidden = true;
  Object.assign(evidence.style, arrived);
  for (const animation of animations) animation.cancel();
}

async function ascend() {
  const upper = index + 1;
  const floor = upper + 1;
  const destination = rounds[upper];
  const destinationRoutes = threeChoices(destination) ? threeRoutes : binaryRoutes;
  const destinationSorter = destinationRoutes === threeRoutes ? sorterThree : sorterTwo;
  const fullMotion = fullAscentRequested || !reduced.matches;
  setPhase('lifting');
  liftMist.dataset.motion = fullMotion ? 'full' : 'gentle';
  announcement.textContent = [labels.up + ' ' + floor, destination.location].filter(Boolean).join(' · ');

  scenes[upper].loading = 'eager';
  const pendingImages = [scenes[upper], destinationSorter].filter(image => !image.complete);
  if (pendingImages.length) {
    await Promise.race([Promise.allSettled(pendingImages.map(image => image.decode())), hold(240)]);
  }
  const closing = closeRevealedHatches(640);
  if (fullMotion) {
    const animations = playFullAscent(upper);
    mechanicalNoise(0, .37, 405, .085);
    tone(46, 103, .09, 1.45, .075, 'triangle');
    mechanicalNoise(.28, .86, 635, .079);
    mechanicalNoise(1.06, .65, 485, .077);
    vibrate([25, 115, 16]);
    await Promise.all([closing, ...animations.map(animation => animation.finished)]);
    stopAtFloor(upper);
    Object.assign(evidence.style, placeEvidence(routes.intake));
    for (const animation of animations) animation.cancel();
    delete world.dataset.travelling;
    delete platform.dataset.travelling;
  } else {
    await Promise.all([playGentleAscent(upper), closing]);
  }

  liftMistFar.hidden = liftMist.hidden = liftTracks.hidden = true;
  announcement.textContent = [labels.arrived + ' ' + floor, destination.location].filter(Boolean).join(' · ');
  tone(494, 492, 0, .19, .10, 'triangle');
  tone(740, 737, .11, .23, .11, 'triangle');
  vibrate(26);
  await settleSorter(destinationSorter, destinationRoutes.intake);
  index = upper;
  if (!machineMode) showRound(false);
}

let stationCopy;
let startedAt = 0;
let finishedAt = 0;

function notify(type, payload) {
  window.parent.postMessage({ type: 'yooz:investigation:' + type, ...payload }, location.origin);
}

function resultCopy() {
  floorLabel.hidden = false;
  floorLabel.textContent = labels.finishLabel;
  title.textContent = stationCopy.finishTitle || labels.finishTitle;
  delete title.dataset.length;
  outcomeNote.hidden = true;
  detail.textContent = stationCopy.finishText || labels.finishText;
  detail.hidden = false;
}

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  if (event.data?.type === 'yooz:investigation:inset' && Number.isFinite(event.data.top)) {
    document.documentElement.style.setProperty('--host-top', Math.max(0, event.data.top) + 'px');
    return;
  }
  if (machineMode || event.data?.type !== 'yooz:investigation:configure') return;
  const { config, labels: copy, lang, dir, name } = event.data;
  applyDesign(event.data.designVars);
  muted = event.data.muted;
  if (volumeControl) volumeControl.gain.value = muted ? 0 : 1;
  if (stationCopy && document.documentElement.lang === lang) return;
  labels = copy;
  stationCopy = config;
  rounds = config.rounds;
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  document.title = config.title || name || labels.title;
  progress.setAttribute('aria-label', labels.progress);
  start.querySelector('span').textContent = config.startLabel || labels.start;
  retry.querySelector('span').textContent = labels.retry;
  replay.querySelector('span').textContent = config.continueLabel || labels.proceed;
  if (phase !== 'start') {
    floors.querySelectorAll('.lift-plaque').forEach((el, i) => { el.textContent = labels.floor + ' ' + (i + 1); });
    if (phase === 'results') resultCopy();
    if (phase === 'question') {
      floorLabel.textContent = floorName(index);
      title.textContent = rounds[index].question;
      title.dataset.length = questionLength(rounds[index].question);
      selectRoutes(rounds[index]);
    }
    return;
  }
  floors.replaceChildren();
  progressLevels.replaceChildren();
  scenes = rounds.map(createScene);
  levelStops = rounds.map(createStop);
  floors.style.setProperty('--tower-top', -floorSpacing * (rounds.length - 1) + '%');
  progress.setAttribute('aria-valuemax', String(rounds.length));
  floorLabel.textContent = config.introLabel;
  floorLabel.hidden = !config.introLabel;
  title.textContent = document.title;
  detail.textContent = config.instructions || labels.instructions;
  evidenceImage.src = config.packageUrl || '/images/ar-suitcase.svg';
  selectRoutes(rounds[0]);
  Object.assign(evidence.style, placeEvidence(routes.intake));
  start.disabled = false;
});

for (const [image, fallback] of [[evidenceImage, 'ar-suitcase'], [dossierImage, 'ar-suitcase-open']]) {
  image.addEventListener('error', () => { image.src = '/images/' + fallback + '.svg'; }, { once: true });
}

function begin() {
  if (machineMode) {
    start.disabled = true;
    sendAction('start', index);
    return;
  }
  startedAt = performance.now();
  notify('phase', { phase: 'playing' });
  index = 0;
  stopAtFloor(index);
  audioReady();
  setProgress(0);
  showRound();
}

function results() {
  setPhase('results');
  dossier.animate(
    reduced.matches
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'translateY(5%) scale(.89)' }, { opacity: 1, transform: 'none' }],
    { duration: reduced.matches ? 200 : 660, easing: 'cubic-bezier(.22,.77,.28,1)' },
  );
  finishedAt = performance.now();
  notify('phase', { phase: 'finish' });
  resultCopy();
  title.focus({ preventScroll: true });
  mechanicalNoise(0, .24, 980, .15);
  tone(659, 657, 0, .22, .14, 'triangle');
  tone(880, 879, .16, .26, .14, 'triangle');
}

async function pressPrimary(button, action) {
  if (button.hidden || button.disabled || button.classList.contains('is-pressed')) return;
  audioReady();
  button.classList.add('is-pressed');
  tone(122, 83, 0, .068, .09, 'triangle');
  vibrate(10);
  await hold(110);
  button.classList.remove('is-pressed');
  await action();
}

start.addEventListener('click', () => pressPrimary(start, begin));
replay.addEventListener('click', () => {
  if (phase !== 'results' || replay.disabled) return;
  replay.disabled = true;
  if (machineMode) {
    sendAction('finish', index);
    return;
  }
  notify('complete', { durationMs: Math.round(finishedAt - startedAt), attempts });
});
for (const [side, button] of Object.entries(choiceButtons)) {
  button.addEventListener('click', () => choose(side));
}
let continueMachine;
retry.addEventListener('click', () => pressPrimary(retry, machineMode ? continueMachine : continueAfterFeedback));
const routeKeys = { ArrowLeft: 'left', ArrowDown: 'center', ArrowRight: 'right' };
document.addEventListener('keydown', event => {
  if (phase !== 'question' || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const side = routeKeys[event.key];
  if (!side || !routes.lanes[side]) return;
  event.preventDefault();
  choose(side);
});

// The host owns questions, scoring and timers. The machine owns animation timing.
function sendAction(action, index, answer) {
  window.parent.postMessage({ type: 'yooz:tf:action', action, index, answer }, location.origin);
}

async function playAnswer(state) {
  if (state.userAnswer !== null) {
    const side = state.userAnswer ? 'left' : 'right';
    rounds[index].correct = state.userAnswer ? 0 : 1;
    await animateChoice(side, state.isCorrect);
  } else {
    evidence.hidden = true;
  }
  announcement.textContent = '';
  setProgress(index + 1);
  game.dataset.correct = String(state.isCorrect);
  delete title.dataset.length;
  title.textContent = state.feedback;
  const lines = [!state.isCorrect && state.solution, state.explanation].filter(Boolean);
  detail.replaceChildren(...lines.map(line => {
    const row = document.createElement('span');
    row.textContent = line;
    return row;
  }));
  byId('sign').scrollTop = 0;
  detail.hidden = !lines.length;
  floorLabel.textContent = state.score;
  setPhase('feedback');
  retry.hidden = !state.explanation;
  retry.querySelector('.primary-label').textContent = state.next;
  title.focus({ preventScroll: true });
  if (state.explanation) await new Promise(resolve => { continueMachine = resolve; });
  else await hold(state.feedbackDuration);
  setPhase('resetting');
  celebration.replaceChildren();
  if (index + 1 < rounds.length) await ascend();
  else await closeRevealedHatches();
  sendAction('advance', state.index);
}

if (machineMode) {
  game.hidden = true;
  const photo = document.createElement('img');
  photo.className = 'statement-photo';
  photo.hidden = true;
  photo.alt = '';
  detail.after(photo);
  const zoom = document.createElement('dialog');
  zoom.className = 'photo-zoom';
  document.body.append(zoom);
  photo.tabIndex = 0;
  photo.setAttribute('role', 'button');
  photo.setAttribute('aria-label', 'הגדלת תמונה');
  photo.onclick = () => {
    zoom.replaceChildren(photo.cloneNode());
    zoom.showModal();
  };
  photo.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') photo.click();
  };
  zoom.onclick = () => zoom.close();

  let lastStage;
  window.addEventListener('message', event => {
    const state = event.data;
    if (event.origin !== location.origin || event.source !== window.parent ||
        state?.type !== 'yooz:tf:state') return;
    if (!rounds.length) {
      labels = state.labels;
      document.documentElement.lang = state.lang;
      document.documentElement.dir = state.dir;
      stationCopy = state.theme === 'neutral'
        ? { investigationTheme: 'neutral' }
        : { investigationTheme: 'case47', finishImageUrl: './art/dossier.webp' };
      evidenceImage.src = state.theme === 'neutral' ? '/images/ar-suitcase.svg' : './art/evidence.webp';
      const rooms = ['dock', 'maps', 'cells', 'archive'];
      rounds = Array.from({ length: state.count }, (_, i) => ({
        scene: rooms[i % rooms.length], options: [state.yes, state.no], correct: 0,
      }));
      scenes = rounds.map(createScene);
      levelStops = rounds.map(createStop);
      floors.style.setProperty('--tower-top', -floorSpacing * (rounds.length - 1) + '%');
      progress.setAttribute('aria-valuemax', String(rounds.length));
      progress.setAttribute('aria-label', labels.progress);
      game.setAttribute('aria-label', state.name);
      game.classList.add('true-false');
      game.hidden = false;
      document.title = state.name;
    }
    applyDesign(state.theme === 'neutral' ? state.designVars || {} : null);
    game.classList.toggle('custom-room', Boolean(state.backdrop));
    game.style.setProperty('--game-backdrop', state.backdrop || '');
    const stageKey = state.stage + state.index;
    const changed = lastStage !== stageKey;
    lastStage = stageKey;
    if (state.stage === 'intro' || state.stage === 'countdown') {
      floorLabel.textContent = state.countdown !== null ? state.ready : state.theme === 'neutral' ? '' : 'ארכיון 47';
      floorLabel.hidden = !floorLabel.textContent;
      title.textContent = state.countdown ?? state.name;
      detail.textContent = state.instructions;
      start.querySelector('.primary-label').textContent = state.start;
      start.hidden = state.stage === 'countdown';
      start.disabled = start.hidden;
    } else if (state.stage === 'question') {
      if (changed) {
        index = state.index;
        stopAtFloor(index);
        setProgress(index);
        rounds[index].question = state.question;
        showRound();
        detail.hidden = !state.instruction;
        detail.textContent = state.instruction || '';
        photo.hidden = !state.media;
        if (state.media) photo.src = state.media;
        byId('sign').scrollTop = 0;
      }
      floorLabel.textContent = state.score + (state.seconds === null ? '' : '  ·  ⏱ ' + state.seconds);
      floorLabel.hidden = false;
    } else if (state.stage === 'feedback' && changed) {
      zoom.close();
      photo.hidden = true;
      index = state.index;
      playAnswer(state);
    } else if (state.stage === 'results' && changed) {
      stationCopy = { finishTitle: state.endTitle, finishText: state.score };
      results();
      floorLabel.textContent = state.name;
      floorLabel.hidden = false;
      outcomeNote.hidden = true;
      replay.querySelector('.primary-label').textContent = state.finish;
    }
  });
  sendAction('ready', index);
}
