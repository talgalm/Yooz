import { answerQuestion, advanceQuestion, createGame, placePiece, baseAt, scoreGame } from "./game.mjs";
import { acceptsDrop, createJigsaw, displayRatio, fittedAt, hitPiece, imageHeight, imageWidth, makePiece, mismatchEdge, renderBoardArt, renderCover, targetAt } from "./jigsaw.mjs";
import { setupSounds } from "./sounds.mjs";
import { bankStars, burstAt, centerOf, clearAccents, dealPile, flyReward, flyBack, landEvidence, lightSeam, showMismatch } from "./effects.mjs";

const byId = id => document.getElementById(id);
const welcome = byId("welcome");
const play = byId("play");
const startButton = byId("start-game");
const coverImage = byId("cover-image");
const coverGrid = byId("cover-grid");
const coverPieces = byId("cover-pieces");
const board = byId("board");
const boardCanvas = byId("board-art");
const boardFrame = board.closest(".board-frame");
const slots = byId("slots");
const boardMessage = byId("board-message");
const boardPrompt = byId("board-prompt");
const trayPanel = byId("tray-panel");
const tray = byId("tray");
const question = byId("question-text");
const questionPanel = byId("question-panel");
const quizProgress = byId("quiz-progress");
const quizTrail = byId("quiz-trail");
const quizStepCurrent = byId("quiz-step-current");
const quizStepTotal = byId("quiz-step-total");
const answers = byId("answers");
const assembly = byId("assembly");
const continueQuiz = byId("continue-quiz");
const timer = byId("q-clock");
const win = byId("win");
const confetti = byId("confetti");
const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
const motionField = byId("game-motion");
try {
  const saved = localStorage.getItem("puzzle-motion");
  if (["full", "reduced"].includes(saved)) motionField.value = saved;
} catch {}
function syncMotion() {
  const reduced = motionField.value === "auto" ? systemMotion.matches : motionField.value === "reduced";
  document.documentElement.dataset.motion = reduced ? "reduced" : "full";
  return reduced;
}
let reduceMotion = syncMotion();
const sound = setupSounds();
const pile = new Map();
const pileSpots = [
  [.32, .42, -16], [.59, .52, 15], [.72, .42, -10],
  [.23, .56, 9], [.49, .57, -15], [.76, .58, 9],
  [.46, .4, 11], [.36, .59, -12], [.61, .39, 14],
  [.6, .61, 7], [.21, .43, -15], [.81, .45, -12],
];
let labels;
let depth = 0;
const pieceButtons = new Map();
const fittedOffsets = new Map();
const flights = new Map();
const dragThreshold = 2;
const fineDistance = 14;
let config;
let puzzle;
let game;
let dragging;
let flash;
let frame;
let skipPieceClick = false;

let deadline;
let tick;
let autoAdvance;
let paused;
const dialog = byId("settings-dialog");
const soundField = byId("sounds-enabled");
function notify(type, data) {
  window.parent.postMessage({ type: "yooz:jigsaw:" + type, ...data }, location.origin);
}
function publishAudio() {
  soundField.checked = sound.isEnabled();
  notify("audio", { muted: !sound.isEnabled() });
}
function setAudio(enabled) {
  sound.setEnabled(enabled);
  publishAudio();
}
byId("settings").addEventListener("click", () => {
  pauseClock(true);
  dialog.showModal();
});
soundField.addEventListener("change", () => setAudio(soundField.checked));
dialog.addEventListener("close", () => pauseClock(document.hidden));

function pauseClock(freeze) {
  if (!game) return;
  if (freeze && !paused) {
    paused = Date.now();
    clearTimeout(autoAdvance);
  } else if (!freeze && paused) {
    const interval = Date.now() - paused;
    if (deadline) deadline += interval;
    if (game.phase === "quiz") game.questionStarted += interval;
    if (!game.completed) game.started += interval;
    paused = 0;
    if (game.feedback) scheduleAdvance();
    updateClock();
  }
}

function updateScore() {
  if (!game) return;
  const value = game.completed?.result.score ?? baseAt(game);
  const score = byId("score");
  if (score.textContent !== String(value) && !reduceMotion) {
    score.closest(".stat").animate?.([{ transform: "scale(1)" }, { transform: "scale(1.16)" },
      { transform: "scale(1)" }], { duration: 340 });
  }
  score.textContent = value;
}

function updateClock() {
  if (!game || paused || game.completed) return;
  const now = Date.now();
  const time = Math.max(0, Math.floor((now - game.started) / 1000));
  const elapsed = String(Math.floor(time / 60)).padStart(2, "0") + ":" + String(time % 60).padStart(2, "0");
  if (byId("elapsed").textContent !== elapsed) byId("elapsed").textContent = elapsed;
  if (!deadline || game.feedback || game.phase !== "quiz") return;
  const ms = Math.max(0, deadline - now);
  const seconds = Math.ceil(ms / 1000);
  if (byId("remaining").textContent !== String(seconds)) byId("remaining").textContent = seconds;
  timer.classList.toggle("urgent", seconds <= 5);
  byId("clock-fill").style.transform = "scaleX(" + ms / ((game.queue[0].timeLimitSeconds ?? 10) * 1000) + ")";
  if (!ms) submitAnswer();
}

for (const surface of [byId("main"), document.querySelector(".game-actions")]) {
  surface.addEventListener("contextmenu", event => event.preventDefault());
}

function setConfig(newConfig) {
  config = newConfig;
  puzzle = createJigsaw(config.pieceCount, config.gridRows);
  refreshCover(puzzle, config.image);
  byId("welcome-title").textContent = config.name || labels.puzzle;
  byId("case-name").textContent = config.name;
  byId("case-caption").hidden = !config.name && !config.instructions;
  byId("mission").textContent = config.instructions;
  const expanded = config.instructions.length > 46 || config.name.length > 12;
  byId("mission").hidden = !config.instructions || expanded;
  byId("case-name").hidden = !config.name || config.name.length > 12;
  byId("read-intro").hidden = !expanded;
  byId("intro-name").textContent = config.name || labels.instructions;
  byId("intro-text").textContent = config.instructions;
  startButton.classList.toggle("long-label", config.startButtonText.length > 12);
  byId("win-title").classList.toggle("long-label", config.endTitle.length > 23);
  byId("play-again").classList.toggle("long-label", config.endButtonText.length > 12);
  document.title = config.name || labels.puzzle;
  byId("start-label").textContent = config.startButtonText || labels.start;
  byId("win-title").textContent = config.endTitle || labels.complete;
  byId("play-again").textContent = config.endButtonText || labels.proceed;
  showWelcome(false);
}

function refreshCover(layout, image) {
  coverPieces.replaceChildren();
  renderCover(coverGrid, layout);
  byId("beacon").hidden = image !== "/assets/games/jigsaw/harbor.webp";
  coverImage.src = image;
  coverImage.decode().then(() => {
    if (puzzle !== layout) return;
    const corners = layout.pieces.length > 3 ? [0, layout.pieces.length - 1] : [];
    coverPieces.style.setProperty("--cover-width", displayRatio(layout) * 100 + "%");
    coverPieces.style.setProperty("--end-column", (1 - 1 / layout.columns) * 100 + "%");
    coverPieces.style.setProperty("--end-row", (1 - 1 / layout.rows) * 100 + "%");
    coverPieces.replaceChildren(...corners.map(index => makePiece(coverImage, layout, index)));
    renderCover(coverGrid, layout, corners);
  }, () => {});
}

window.addEventListener("message", event => {
  if (window.parent === window || event.source !== window.parent || event.origin !== location.origin) return;
  if (event.data?.type === "yooz:jigsaw:toggle" && config) setAudio(!sound.isEnabled());
  if (event.data?.type !== "yooz:jigsaw:configure" || config) return;
  const { lang, dir, copy, settings } = event.data;
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  labels = copy;
  for (const node of document.querySelectorAll("[data-text]")) node.textContent = labels[node.dataset.text];
  for (const node of document.querySelectorAll("[data-label]")) node.setAttribute("aria-label", labels[node.dataset.label]);
  for (const node of document.querySelectorAll("[data-alt]")) node.alt = labels[node.dataset.alt];
  byId("settings").hidden = false;
  publishAudio();
  setConfig(settings);
});

function showWelcome(focus = true) {
  clearTimeout(autoAdvance);
  clearInterval(tick);
  deadline = paused = 0;
  byId("stats").hidden = true;
  clearDrag()?.ghost?.remove();
  clearAccents();
  stopPieceFlights();
  confetti.replaceChildren();
  game = null;
  notify("phase", { phase: "intro" });
  play.hidden = true;
  byId("home").hidden = true;
  welcome.hidden = false;
  if (focus) byId("welcome-title").focus();
}

async function startGame() {
  if (game || startButton.disabled) return;
  sound.unlock();
  startButton.disabled = true;
  try {
    await coverImage.decode();
  } catch {
    welcome.hidden = true;
    byId("load-error").hidden = false;
    return;
  } finally {
    startButton.disabled = false;
  }

  game = createGame(config);
  notify("phase", { phase: "playing" });
  byId("stats").hidden = false;
  byId("elapsed").textContent = "00:00";
  flash = undefined;
  welcome.hidden = true;
  play.hidden = false;
  play.dataset.mode = game.mode;
  byId("home").hidden = false;
  win.hidden = true;
  trayPanel.hidden = false;
  board.classList.remove("complete", "has-selection");
  boardMessage.textContent = "";
  slots.style.setProperty("--columns", puzzle.columns);
  slots.style.setProperty("--rows", puzzle.rows);
  const trayRatio = (puzzle.width + 152) / (puzzle.height + 152);
  tray.style.setProperty("--tray-ratio", trayRatio);
  tray.style.setProperty("--pile-width", Math.min(55, 105 / Math.sqrt(config.pieceCount)) + "%");
  slots.replaceChildren();
  tray.replaceChildren();
  pile.clear();
  fittedOffsets.clear();
  depth = 0;
  pieceButtons.clear();
  for (let slot = 0; slot < config.pieceCount; slot++) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "slot";
    cell.dataset.slot = slot;
    cell.setAttribute("aria-label", labels.slot + " " + (slot + 1));
    const surface = document.createElement("div");
    surface.className = "slot-surface";
    cell.disabled = game.placed.has(slot);
    surface.classList.toggle("fitted", cell.disabled);
    surface.append(cell);
    slots.append(surface);
  }
  renderPhase();
  if (!reduceMotion && game.mode === "puzzle") dealPile(tray);
  draw();
  tick = setInterval(updateClock, 125);
  sound.play("start");
  byId("play-title").focus({ preventScroll: true });
}

function draw(now = performance.now()) {
  frame = undefined;
  if (!game) return;
  let settling;
  if (flash) {
    const elapsed = Math.max(0, (now - flash.start) / 205);
    if (elapsed < 1) {
      const remaining = (1 - elapsed) ** 3;
      settling = {
        slot: flash.slot,
        x: flash.x * remaining,
        y: flash.y * remaining,
        scale: 1 + .045 * (1 - elapsed) ** 2 * Math.cos(8 * elapsed),
      };
      queueDraw();
    } else {
      flash = undefined;
    }
  }
  renderBoardArt(boardCanvas, coverImage, puzzle, {
    placed: game.placed,
    offsets: fittedOffsets,
    held: dragging?.fitted && dragging.ghost ? dragging.piece : undefined,
    settling,
  });
}

function queueDraw() {
  if (frame === undefined) frame = requestAnimationFrame(draw);
}

function showFlash(slot, releasePoint) {
  if (!reduceMotion) {
    const piece = puzzle.pieces[slot];
    flash = {
      slot, start: performance.now(),
      x: releasePoint ? releasePoint.x * imageWidth - piece.centerX : 0,
      y: releasePoint ? releasePoint.y * imageHeight - piece.centerY : 0,
    };
  }
  queueDraw();
}

function pieceButton(piece) {
  if (pieceButtons.has(piece)) return pieceButtons.get(piece);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "piece";
  button.dataset.piece = piece;
  button.append(makePiece(coverImage, puzzle, piece));
  pieceButtons.set(piece, button);
  return button;
}

function stackPiece(piece, x, y, tilt) {
  pile.delete(piece);
  const point = { x, y, tilt, depth: ++depth };
  pile.set(piece, point);
  return point;
}

function positionPiece(button, point) {
  button.style.setProperty("--x", (point.x * 100) + "%");
  button.style.setProperty("--y", (point.y * 100) + "%");
  button.style.setProperty("--tilt", (point.tilt ?? 0) + "deg");
  button.style.setProperty("--depth", point.depth ?? 0);
}

function syncPieces() {
  for (const piece of game.placed) pieceButtons.get(piece)?.remove();
  for (const [index, piece] of game.earned.entries()) {
    if (game.placed.has(piece)) continue;
    const button = pieceButton(piece);
    const spot = game.mode === "trivia" && pile.size === 0 ? [.5, .5, -7] : pileSpots[index];
    positionPiece(button, pile.get(piece) ?? stackPiece(piece, ...spot));
    button.setAttribute("aria-label", labels.piece + " " + (index + 1));
    if (button.parentElement !== tray) tray.append(button);
  }
  boardPrompt.hidden = game.placed.size > 0;
  boardPrompt.textContent = game.earned.length ? labels.drag : labels.assemble;
  updateSelection();
  updateScore();
}

function updateSelection() {
  const selected = game.selected;
  for (const [piece, button] of pieceButtons) {
    button.setAttribute("aria-pressed", String(piece === selected));
  }
  board.classList.toggle("has-selection", selected !== null);
}

function selectPiece(piece) {
  flights.get(piece)?.();
  game.selected = game.selected === piece ? null : piece;
  updateSelection();
  if (game.selected !== null) {
    const resting = pile.get(piece);
    if (resting) positionPiece(pieceButtons.get(piece), stackPiece(piece, resting.x, resting.y, resting.tilt));
    boardMessage.textContent = labels.choose;
    sound.play("pick");
  }
}

function finish() {
  fittedOffsets.clear();
  queueDraw();
  const { result, bonus, accuracy } = scoreGame(game);
  clearInterval(tick);
  updateScore();
  byId("final-score").textContent = result.score + " " + labels.points;
  byId("score-detail").textContent = [
    game.rules.speedBonusMax > 0 ? labels.bonus + " " + bonus : "",
    accuracy === null ? "" : labels.accuracy + " " + accuracy + "%",
  ].filter(Boolean).join(" · ");
  byId("score-detail").hidden = !byId("score-detail").textContent;
  sound.play("finish");
  board.classList.add("complete");
  questionPanel.hidden = true;
  play.classList.remove("quiz-active");
  trayPanel.hidden = true;
  win.hidden = false;
  byId("home").hidden = true;
  notify("phase", { phase: "finish" });
  byId("win-title").focus({ preventScroll: true });
  if (reduceMotion) return;

  const colors = ["#ffdb57", "#20e7c1", "#ff7049", "#fff1b7", "#54caff", "#fa9bbb"];
  const particles = document.createDocumentFragment();
  for (let index = 0; index < 78; index++) {
    const direction = index % 2 === 0 ? 1 : -1;
    const bit = document.createElement("i");
    const inset = 7 + Math.random() * 8;
    bit.style.setProperty("--x", (direction === 1 ? inset : 100 - inset) + "%");
    bit.style.setProperty("--drift", direction * (12 + Math.random() * 53) + "vw");
    bit.style.setProperty("--rise", -(22 + Math.random() * 45) + "dvh");
    bit.style.setProperty("--spin", direction * (280 + Math.random() * 520) + "deg");
    bit.style.setProperty("--delay", ((index >= 50 ? 390 : 0) + Math.random() * 230) + "ms");
    bit.style.setProperty("--duration", 1200 + Math.random() * 600 + "ms");
    bit.style.setProperty("--confetti", colors[Math.floor(index / 2) % colors.length]);
    bit.addEventListener("animationend", () => bit.remove(), { once: true });
    particles.append(bit);
  }
  confetti.replaceChildren(particles);
}

function tryPlacement(piece, slot, releasePoint) {
  if (slot === null || slot < 0) return;
  const outcome = placePiece(game, piece, slot);
  if (outcome !== "placed" && outcome !== "complete") return;
  pile.delete(piece);
  const surface = slots.children[slot];
  surface.firstElementChild.disabled = true;
  surface.classList.add("fitted");
  sound.play("snap");
  showFlash(slot, releasePoint);
  syncPieces();
  boardMessage.textContent = labels.matched;
  if (!reduceMotion) {
    lightSeam(board, puzzle, slot);
    const extent = surface.getBoundingClientRect();
    burstAt(centerOf(surface), "snap", Math.min(90, Math.min(extent.width, extent.height) * .64));
  }
  if (outcome === "complete") {
    finish();
  } else {
    if (!releasePoint) (tray.querySelector("button:enabled") || nextQuestionFallback()).focus({ preventScroll: true });
  }
}

function nextQuestionFallback() {
  if (!questionPanel.hidden) return question;
  return continueQuiz.hidden ? byId("play-title") : continueQuiz;
}

function renderQuizProgress() {
  const total = game.pieces.length;
  const earned = game.earned.length;
  const answeredCorrectly = game.feedback?.correct === true;
  const step = Math.min(total, earned + (answeredCorrectly ? 0 : 1));

  quizProgress.max = total;
  quizProgress.value = earned;
  quizProgress.setAttribute("aria-valuetext", earned + " " + labels.of + " " + total + " " + labels.pieces);
  quizStepCurrent.textContent = String(step);
  quizStepTotal.textContent = "/" + total;
  quizTrail.classList.toggle("many", total > 16);
  if (quizTrail.children.length !== total) {
    const stops = Array.from({ length: total }, () => {
      const stop = document.createElement("span");
      stop.className = "quiz-stop";
      return stop;
    });
    quizTrail.replaceChildren(...stops);
    quizTrail.style.setProperty("--quiz-total", total);
  }
  const reachesNext = earned;
  quizTrail.style.setProperty("--quiz-fill", (100 * reachesNext / total) + "%");
  for (const [index, stop] of [...quizTrail.children].entries()) {
    stop.classList.toggle("completed", index < earned);
    stop.classList.toggle("current", !answeredCorrectly && index === step - 1);
  }
}

function renderPhase() {
  clearAccents();
  const quiz = game.phase === "quiz";
  questionPanel.hidden = !quiz;
  assembly.hidden = quiz;
  play.classList.toggle("quiz-active", quiz);
  continueQuiz.hidden = quiz || game.mode !== "trivia" || game.earned.length === game.pieces.length;
  if (quiz) {
    stopPieceFlights();
    renderQuestion();
    game.questionStarted = Date.now();
    if (!reduceMotion) landEvidence(byId("evidence"));
    const duration = (game.queue[0].timeLimitSeconds ?? 10) * 1000;
    deadline = duration ? Date.now() + duration : 0;
    timer.hidden = !duration;
    question.focus({ preventScroll: true });
  } else {
    deadline = 0;
    syncPieces();
  }
  updateScore();
  updateClock();
}

function renderQuestion() {
  const current = game.queue[0];
  question.textContent = current.prompt;
  byId("evidence").hidden = !current.media && !current.illustration;
  const art = byId("clue-art");
  const photo = byId("clue-photo");
  art.hidden = photo.hidden = true;
  photo.removeAttribute("src");
  if (current.illustration) {
    const index = current.illustration - 1;
    art.style.backgroundPosition = index % 3 * 50 + "% " + Math.floor(index / 3) * 100 / 3 + "%";
    art.setAttribute("aria-label", labels.clues[index]);
    art.hidden = false;
  } else if (current.media) {
    photo.src = current.media;
    photo.hidden = false;
  }
  questionPanel.classList.toggle("long", current.prompt.length > 106 || current.options.some(text => text.length > 24));
  answers.replaceChildren();
  for (const [position, index] of current.optionOrder.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "answer";
    const text = document.createElement("span");
    text.textContent = current.options[index];
    text.dir = "auto";
    const label = document.createElement("b");
    label.setAttribute("aria-hidden", "true");
    label.textContent = labels.letters[position];
    button.append(label, text);
    button.dataset.answer = index;
    answers.append(button);
  }
  renderAnswerResult();
}

// Only change the ink on the existing buttons. Keep the photo, text and hit areas fixed.
function renderAnswerResult() {
  const { feedback } = game;
  renderQuizProgress();
  const result = feedback ? (feedback.correct ? "correct" : "incorrect") : "";
  questionPanel.dataset.result = result;
  if (feedback) {
    for (const button of answers.children) {
      button.disabled = true;
      if (feedback.answer === Number(button.dataset.answer)) button.classList.add(result);
    }
  }
  byId("answer-message-text").textContent = feedback?.correct ? labels.won
    : feedback?.timedOut ? labels.timeout : feedback ? labels.wrong : "";
  byId("gained").hidden = !feedback?.correct;
  if (feedback?.correct) {
    const previous = baseAt(game, game.earned.length - 1);
    byId("award").textContent = "+" + (baseAt(game) - previous);
  }
}

byId("read-intro").addEventListener("click", () => byId("intro-info").showModal());
byId("intro-close").addEventListener("click", () => byId("intro-info").close());
startButton.addEventListener("click", startGame);
byId("home").addEventListener("click", () => showWelcome());
byId("play-again").addEventListener("click", () => {
  if (!game?.completed) return;
  byId("play-again").disabled = true;
  notify("complete", { durationMs: game.completed.result.durationMs, attempts: game.attempts });
});
byId("retry-load").addEventListener("click", () => {
  byId("load-error").hidden = true;
  setConfig(config);
});

function stopPieceFlights() {
  for (const cancel of flights.values()) cancel();
}

function awardPiece(piece, origin) {
  syncPieces();
  if (reduceMotion) {
    sound.play("reward");
    return;
  }
  const target = pieceButtons.get(piece);
  const cancel = flyReward(makePiece(coverImage, puzzle, piece), target, origin, landed => {
    flights.delete(piece);
    if (landed) sound.play("reward");
  });
  flights.set(piece, cancel);
}

answers.addEventListener("click", event => {
  const button = event.target.closest("[data-answer]");
  if (!button || button.disabled) return;
  submitAnswer(button);
});

function scheduleAdvance() {
  clearTimeout(autoAdvance);
  autoAdvance = setTimeout(showNextPhase, game.feedback.timedOut ? 1250 : 1000);
}

function submitAnswer(button = null) {
  if (!game || game.feedback || game.phase !== "quiz" || paused) return;
  const expired = deadline && Date.now() >= deadline;
  const feedback = answerQuestion(game, button && !expired ? Number(button.dataset.answer) : null);
  if (!feedback) return;
  deadline = 0;
  timer.hidden = true;
  sound.play(feedback.correct ? "correct" : "miss");
  renderAnswerResult();
  updateScore();
  if (feedback.correct && !reduceMotion) {
    const origin = centerOf(button);
    burstAt(origin, "reward", 48);
    bankStars(origin, byId("score").closest(".score").querySelector(".star"));
  }
  scheduleAdvance();
}

function showNextPhase() {
  if (!game?.feedback || paused) return;
  clearTimeout(autoAdvance);
  const won = game.feedback.correct;
  // The reward starts where the evidence photo was, above the stable tray.
  const origin = won ? centerOf(byId("evidence").hidden ? question : byId("evidence")) : null;
  advanceQuestion(game);
  game.phase = won ? "board" : "quiz";
  renderPhase();
  if (won) {
    awardPiece(game.earned.at(-1), origin);
    byId("play-title").focus({ preventScroll: true });
  }
}

continueQuiz.addEventListener("click", () => {
  if (!game || !game.queue.length || game.phase !== "board" || dragging) return;
  sound.play("drop");
  game.phase = "quiz";
  game.selected = null;
  renderPhase();
});

function pieceFromEvent(event) {
  const candidate = event.target.closest("[data-piece]");
  if (event.type === "click" && !event.detail) return candidate;
  if (!tray.contains(event.target)) return null;
  for (const [piece, point] of [...pile].reverse()) {
    const button = pieceButtons.get(piece);
    if (!button.disabled && hitPiece(boardCanvas, puzzle, piece, button, event.clientX, event.clientY, point.tilt)) return button;
  }
  return null;
}

play.addEventListener("click", event => {
  const button = pieceFromEvent(event);
  if (button && (!skipPieceClick || !event.detail)) selectPiece(Number(button.dataset.piece));
});

board.addEventListener("click", event => {
  if (pieceFromEvent(event) || (skipPieceClick && event.detail) || dragging?.ghost) return;
  const button = event.target.closest("[data-slot]");
  if ((!button && !event.detail) || game.selected === null) return;
  const area = (event.detail ? boardCanvas : button).getBoundingClientRect();
  const point = event.detail ? targetAt(boardCanvas, puzzle, event.clientX, event.clientY)
    : targetAt(boardCanvas, puzzle, area.left + area.width / 2, area.top + area.height / 2);
  if (point) attemptDrop(game.selected, point);
});

function updateMotion() {
  const next = syncMotion();
  if (next === reduceMotion) return;
  reduceMotion = next;
  clearAccents();
  for (const target of document.querySelectorAll(".piece canvas, .drag-ghost, #evidence, .stat, .stat .star")) {
    target.getAnimations?.().forEach(animation => animation.cancel());
  }
  stopPieceFlights();
  flash = undefined;
  confetti.replaceChildren();
  queueDraw();
}
systemMotion.addEventListener("change", updateMotion);
motionField.addEventListener("change", () => {
  try { localStorage.setItem("puzzle-motion", motionField.value); } catch {}
  updateMotion();
});

function rotateGrip(x, y, angle) {
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

play.addEventListener("pointerdown", event => {
  if (!game || !event.isPrimary || event.button !== 0) return;
  if (dragging) endDrag(null, false);
  // The first interaction takes precedence over staging the pile.
  if (tray.contains(event.target)) {
    stopPieceFlights();
    for (const art of tray.querySelectorAll("canvas")) art.getAnimations?.().forEach(animation => animation.cancel());
  }
  const button = pieceFromEvent(event);
  const fitted = !button && board.contains(event.target)
    ? fittedAt(boardCanvas, puzzle, game.placed, fittedOffsets, event.clientX, event.clientY) : undefined;
  if (!button && fitted === undefined) return;
  sound.unlock();
  const piece = button ? Number(button.dataset.piece) : fitted;
  const rect = (button ?? slots.children[piece]).getBoundingClientRect();
  const area = boardCanvas.getBoundingClientRect();
  const offset = fittedOffsets.get(piece);
  const centerX = rect.left + rect.width / 2 + (offset?.x ?? 0) * area.width / imageWidth;
  const centerY = rect.top + rect.height / 2 + (offset?.y ?? 0) * area.height / imageHeight;
  const restTilt = pile.get(piece)?.tilt ?? 0;
  dragging = {
    id: event.pointerId,
    button,
    piece,
    fitted: fitted !== undefined,
    position: pile.get(piece),
    x: event.clientX,
    y: event.clientY,
    sourceWidth: button ? rect.width : area.width * displayRatio(puzzle),
    grip: rotateGrip(centerX - event.clientX, centerY - event.clientY, -restTilt),
    restTilt,
    tilt: restTilt,
    lift: event.pointerType === "touch" ? 14 : 4,
  };
  captureDrag(dragging, button ?? board);
});

function captureDrag(state, element) {
  try {
    element.setPointerCapture(state.id);
    state.capture = element;
  } catch {
    // Window listeners still handle the release if capture is unavailable.
  }
}

function clearDrag() {
  const previous = dragging;
  dragging = null;
  if (previous) {
    previous.button?.classList.remove("drag-source");
    if (previous.capture?.hasPointerCapture(previous.id)) {
      previous.capture.releasePointerCapture(previous.id);
    }
  }
  board.classList.remove("drop-target");
  return previous;
}

function moveGhost(state, x, y) {
  const area = boardCanvas.getBoundingClientRect();
  const distance = Math.hypot(
    Math.max(0, area.left - x, x - area.right),
    Math.max(0, area.top - y, y - area.bottom),
  );
  const approach = Math.max(0, 1 - distance / 38);
  const liftedWidth = state.sourceWidth * 1.08;
  state.width = liftedWidth + (area.width * displayRatio(puzzle) - liftedWidth) * approach;
  const tilt = state.tilt * (1 - approach);
  const grip = rotateGrip(state.grip.x, state.grip.y, tilt);
  const scale = state.width / state.sourceWidth;
  state.anchorX = x + grip.x * scale;
  state.restY = y + grip.y * scale;
  state.anchorY = state.restY - state.lift * (1 - approach * .6);
  state.ghost.style.setProperty("--tilt", tilt + "deg");
  state.ghost.style.width = state.width + "px";
  state.ghost.style.left = state.anchorX + "px";
  state.ghost.style.top = state.anchorY + "px";
  board.classList.toggle("drop-target", distance === 0);
}

function liftPiece(state, event, capture = true) {
  if (state.ghost) return true;
  if (Math.hypot(event.clientX - state.x, event.clientY - state.y) < dragThreshold) return false;
  state.ghost = makePiece(coverImage, puzzle, state.piece);
  state.ghost.className = "drag-ghost";
  state.button?.classList.add("drag-source");
  if (game.selected !== null) {
    game.selected = null;
    updateSelection();
  }
  if (state.fitted) {
    board.querySelectorAll(".seam-light").forEach(gleam => gleam.remove());
    trayPanel.hidden = false;
    queueDraw();
  }
  document.body.append(state.ghost);
  if (!reduceMotion) {
    state.ghost.animate?.([{ scale: .97 }, { scale: 1.035 }, { scale: 1 }], { duration: 165, easing: "ease-out" });
  }
  if (capture) captureDrag(state, play);
  sound.play("pick");
  return true;
}

window.addEventListener("pointermove", event => {
  if (!dragging || dragging.id !== event.pointerId) return;
  if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
    endDrag(event, Boolean(dragging.ghost));
    return;
  }
  if (!liftPiece(dragging, event)) return;
  const velocity = event.clientX - (dragging.lastX ?? dragging.x);
  const tilt = Math.max(-29, Math.min(29, velocity * .25 - 3));
  const travel = Math.hypot(event.clientX - dragging.x, event.clientY - dragging.y);
  const wobble = Math.min(1, travel / 36);
  dragging.tilt = dragging.restTilt + (tilt - dragging.restTilt) * wobble;
  dragging.lastX = event.clientX;
  dragging.lastY = event.clientY;
  moveGhost(dragging, event.clientX, event.clientY);
}, true);

function settlePiece(piece) {
  game.selected = null;
  syncPieces();
  sound.play("drop");
  if (reduceMotion) return;
  const tilt = pile.get(piece)?.tilt ?? 0;
  pieceButtons.get(piece).firstElementChild.animate?.([
    { transform: "scale(1.06) rotate(" + (tilt - 4) + "deg)" },
    { transform: "scale(1) rotate(" + tilt + "deg)" },
  ], { duration: 190, easing: "ease-out" });
}

// A piece is either fitted in its own place or available in the pile.
// The moving canvas is visual only, so interrupting a return can never lose a piece.
function returnToPile(piece, point, drag) {
  if (game.placed.has(piece)) detachPiece(piece);
  game.selected = null;
  const last = pile.get(piece);
  if (last) stackPiece(piece, last.x, last.y, last.tilt);
  syncPieces();
  const button = pieceButtons.get(piece);
  boardMessage.textContent = point ? labels.miss : labels.returned;
  if (!drag) button.focus({ preventScroll: true });
  const reduced = reduceMotion || !button.animate;
  if (!point && reduced) return false;

  const area = boardCanvas.getBoundingClientRect();
  const width = area.width * displayRatio(puzzle);
  const origin = drag
    ? { x: drag.anchorX, y: drag.anchorY, width: drag.width }
    : { x: area.left + point.x * area.width, y: area.top + point.y * area.height, width };
  const art = drag?.ghost ?? makePiece(coverImage, puzzle, piece);
  const done = () => flights.delete(piece);
  const sendHome = from => {
    if (reduced) { done(); return; }
    const cancel = flyBack(art, from, button, pile.get(piece).tilt, done);
    flights.set(piece, cancel);
  };

  // Dropping outside the playing surface is a cancellation, not a mismatch.
  if (!point) {
    sound.play("return");
    sendHome(origin);
    return true;
  }

  const inset = (value, cells) => Math.max(.5 / cells, Math.min(1 - .5 / cells, value));
  const landing = {
    x: area.left + inset(point.x, puzzle.columns) * area.width,
    y: area.top + inset(point.y, puzzle.rows) * area.height,
    width,
  };
  button.classList.add("returning");
  if (!reduced) sound.play("drop");
  const clear = showMismatch(art, mismatchEdge(puzzle, piece), origin, landing, reduced,
    () => sound.play("return"), () => {
      button.classList.remove("returning");
      sendHome(landing);
    });
  flights.set(piece, () => {
    clear();
    button.classList.remove("returning");
    done();
  });
  return true;
}

function attemptDrop(piece, point, pointer = null, drag = null) {
  if (!acceptsDrop(puzzle, piece, point, pointer)) return returnToPile(piece, point, drag);
  tryPlacement(piece, piece, drag ? point : undefined);
  return false;
}

function dropInTray(state, dx, dy, fine) {
  const area = tray.getBoundingClientRect();
  const point = fine && !state.fitted
    ? { x: state.position.x + dx / area.width, y: state.position.y + dy / area.height }
    : { x: (state.anchorX - area.left) / area.width, y: (state.restY - area.top) / area.height };
  const x = Math.max(.13, Math.min(.87, point.x));
  const y = Math.max(.23, Math.min(.77, point.y));
  stackPiece(state.piece, x, y, fine && !state.fitted ? state.restTilt : state.tilt);
  settlePiece(state.piece);
  boardMessage.textContent = labels.moved;
}

function detachPiece(piece) {
  game.placed.delete(piece);
  fittedOffsets.delete(piece);
  if (flash?.slot === piece) flash = undefined;
  const surface = slots.children[piece];
  surface.firstElementChild.disabled = false;
  surface.classList.remove("fitted");
  board.classList.remove("complete");
  win.hidden = true;
  confetti.replaceChildren();
  queueDraw();
}

function finishFittedDrop(state, point, pointer, dx, dy, fine) {
  const area = boardCanvas.getBoundingClientRect();
  const piece = puzzle.pieces[state.piece];
  const previous = fittedOffsets.get(state.piece) ?? { x: 0, y: 0 };
  const offset = fine ? {
    x: previous.x + dx * imageWidth / area.width,
    y: previous.y + dy * imageHeight / area.height,
  } : {
    x: point.x * imageWidth - piece.centerX,
    y: point.y * imageHeight - piece.centerY,
  };
  const distance = Math.hypot(offset.x * area.width / imageWidth, offset.y * area.height / imageHeight);
  if (distance > fineDistance) {
    if (!acceptsDrop(puzzle, state.piece, point, pointer)) return returnToPile(state.piece, point, state);
    fittedOffsets.delete(state.piece);
    showFlash(state.piece, point);
    sound.play("snap");
    return false;
  }
  if (flash?.slot === state.piece) flash = undefined;
  fittedOffsets.set(state.piece, offset);
  sound.play("drop");
  queueDraw();
  return false;
}

function dropOnBoardEdge(x, y) {
  const area = boardCanvas.getBoundingClientRect();
  return targetAt(boardCanvas, puzzle,
    Math.max(area.left, Math.min(area.right - 1, x)),
    Math.max(area.top, Math.min(area.bottom - 1, y)));
}

function releasePiece(state, event) {
  const dx = event.clientX - state.x;
  const dy = event.clientY - state.y;
  const fine = Math.hypot(dx, dy) <= fineDistance;
  moveGhost(state, event.clientX, event.clientY);

  const target = document.elementFromPoint(event.clientX, event.clientY);
  if (target?.closest("#tray-panel")) {
    if (state.fitted) detachPiece(state.piece);
    dropInTray(state, dx, dy, fine);
    return false;
  }

  const position = targetAt(boardCanvas, puzzle, state.anchorX, state.restY);
  const pointer = targetAt(boardCanvas, puzzle, event.clientX, event.clientY);
  const point = position ?? pointer
    ?? targetAt(boardCanvas, puzzle, state.anchorX, state.anchorY)
    ?? (boardFrame.contains(target) ? dropOnBoardEdge(event.clientX, event.clientY) : null);
  if (!point) return returnToPile(state.piece, null, state);
  if (state.fitted) return finishFittedDrop(state, point, pointer, dx, dy, fine);
  return attemptDrop(state.piece, point, pointer, state);
}

function endDrag(event, released) {
  if (!dragging || (event?.pointerId !== undefined && dragging.id !== event.pointerId)) return;
  let returning = false;
  const state = dragging;
  try {
    if (released) liftPiece(state, event, false);
    clearDrag();
    if (!state.ghost) return;
    skipPieceClick = true;
    setTimeout(() => { skipPieceClick = false; }, 0);
    if (released) returning = releasePiece(state, event);
  } finally {
    if (dragging === state) clearDrag();
    board.classList.remove("drop-target");
    if (!returning) state.ghost?.remove();
    if (state.fitted && state.ghost) {
      trayPanel.hidden = !win.hidden;
      queueDraw();
    }
  }
}

window.addEventListener("pointerup", event => endDrag(event, true), true);
window.addEventListener("pointercancel", event => endDrag(event, false), true);
window.addEventListener("lostpointercapture", event => {
  if (event.target === dragging?.capture || event.target === document) endDrag(event, false);
}, true);
window.addEventListener("blur", () => endDrag(null, false));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) endDrag(null, false);
  pauseClock(document.hidden || byId("settings-dialog").open);
});
