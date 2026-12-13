function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

function shuffleOptions(question, randomize) {
  if (!question) return;
  if (!randomize) {
    question.optionOrder = question.options.map((_, index) => index);
    return;
  }
  const previousPosition = question.optionOrder?.indexOf(question.correct);
  const order = shuffle(question.options.map((_, index) => index));
  const correctPosition = order.indexOf(question.correct);
  if (correctPosition === previousPosition) {
    const offset = 1 + Math.floor(Math.random() * (order.length - 1));
    const swapPosition = (correctPosition + offset) % order.length;
    [order[correctPosition], order[swapPosition]] = [order[swapPosition], order[correctPosition]];
  }
  question.optionOrder = order;
}

export function createGame(config) {
  const { mode } = config;
  const pieces = shuffle(Array.from({ length: config.pieceCount }, (_, index) => index));
  const questions = config.questions.map(question => ({ ...question }));
  const queue = mode === "trivia" ? [...questions] : [];
  shuffleOptions(queue[0], config.shuffleAnswers !== false);
  return {
    mode,
    phase: mode === "trivia" ? "quiz" : "board",
    rules: config.scoring,
    randomize: config.shuffleAnswers !== false,
    retryGap: config.retryGap ?? 0,
    attempts: [],
    started: Date.now(),
    completed: null,
    pieces,
    questions,
    queue,
    earned: mode === "trivia" ? [] : [...pieces],
    placed: new Set(),
    selected: null,
    feedback: null,
  };
}

export function answerQuestion(game, answer) {
  const question = game.queue[0];
  if (!question || game.feedback || game.earned.length === game.pieces.length) return null;
  game.attempts.push({ index: question.index, answer, timeSpentMs: Math.max(0, Date.now() - game.questionStarted) });
  game.feedback = { answer, correct: answer === question.correct, timedOut: answer === null };
  if (game.feedback.correct) game.earned.push(game.pieces[game.earned.length]);
  return game.feedback;
}

export function advanceQuestion(game) {
  if (!game.feedback) return;
  const previous = game.queue.shift();
  if (!game.feedback.correct) {
    if (game.retryGap > 0) game.queue.splice(game.retryGap, 0, previous);
    else game.queue.push(previous);
  }
  if (!game.queue.length && game.earned.length < game.pieces.length) game.queue.push(...game.questions);
  game.feedback = null;
  shuffleOptions(game.queue[0], game.randomize);
}

export function placePiece(game, piece, slot) {
  if (!game.earned.includes(piece) || game.placed.has(piece) || game.placed.has(slot)) return "unavailable";
  if (piece !== slot) return "mismatch";
  game.placed.add(piece);
  game.selected = null;
  return game.placed.size === game.pieces.length ? "complete" : "placed";
}

// Award the difference between cumulative totals so all turns sum to the base for every supported size.
export function baseAt(game, count = game.mode === "trivia" ? game.earned.length : game.placed.size) {
  return Math.round(game.rules.basePoints * count / game.pieces.length);
}

export function scoreGame(game, now = Date.now()) {
  if (game.completed) return game.completed;
  const { basePoints, speedBonusMax, timeLimitSeconds } = game.rules;
  const durationMs = Math.max(0, now - game.started);
  const seconds = Math.floor(durationMs / 1000);
  const bonus = Math.round(Math.max(0, 1 - seconds / timeLimitSeconds) * speedBonusMax);
  const score = basePoints + bonus;
  const result = { score, maxPossibleScore: basePoints + speedBonusMax, durationMs };
  game.completed = { result, bonus, accuracy: game.attempts.length ? Math.round(100 * game.earned.length / game.attempts.length) : null };
  return game.completed;
}
