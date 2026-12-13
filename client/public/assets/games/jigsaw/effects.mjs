const flightDuration = 720;

export function centerOf(element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function burstAt({ x, y }, kind, radius) {
  const burst = document.createElement("span");
  burst.className = "effect-burst " + kind;
  burst.setAttribute("aria-hidden", "true");
  burst.style.left = x + "px";
  burst.style.top = y + "px";
  for (let index = 0; index < 6; index++) {
    const spark = document.createElement("i");
    const angle = index * Math.PI / 3 + .27;
    const reach = radius * (index % 2 === 0 ? 1 : .68);
    spark.style.setProperty("--spark-x", Math.cos(angle) * reach + "px");
    spark.style.setProperty("--spark-y", Math.sin(angle) * reach + "px");
    spark.style.setProperty("--spark-delay", index * 14 + "ms");
    burst.append(spark);
  }
  document.body.append(burst);
  setTimeout(() => burst.remove(), 440);
}

// Animate artwork separately so layout and pointer targets never shift.
export function dealPile(tray) {
  const middle = centerOf(tray);
  const pieces = [...tray.children];
  const positions = pieces.map(centerOf);
  pieces.forEach((piece, i) => {
    const dx = (middle.x - positions[i].x) * .86;
    const dy = middle.y - positions[i].y;
    const side = i % 2 ? 1 : -1;
    piece.firstElementChild.animate?.([
      { opacity: 0, translate: dx + "px " + (dy - 28) + "px", rotate: side * 19 + "deg", scale: .81 },
      { opacity: 1, offset: .22 },
      { translate: -dx * .04 + "px 2px", rotate: -side * 2 + "deg", scale: 1.04, offset: .76 },
      { translate: "0 0", rotate: "0deg", scale: 1 },
    ], { duration: 385, delay: i * Math.min(29, 266 / pieces.length), fill: "backwards", easing: "cubic-bezier(.2,.67,.35,1)" });
  });
}

export function landEvidence(photo) {
  if (photo.hidden) return;
  photo.animate?.([
    { translate: "7% -8%", rotate: "-11deg", scale: 1.07, opacity: .3 },
    { translate: "0 1%", rotate: "2deg", scale: .98, opacity: 1, offset: .66 },
    { translate: "0 0", rotate: "0deg", scale: 1 },
  ], { duration: 350, easing: "cubic-bezier(.18,.7,.22,1)" });
}

function animateOnce(node, frames, timing) {
  const animation = node.animate?.(frames, timing);
  if (!animation) { node.remove(); return; }
  animation.finished.then(() => node.remove(), () => node.remove());
}

export function bankStars(origin, counter) {
  const goal = centerOf(counter);
  for (let i = 0; i < 3; i++) {
    const star = document.createElement("i");
    star.className = "badge star score-token";
    star.setAttribute("aria-hidden", "true");
    document.body.append(star);
    const bend = (i - 1) * Math.min(innerWidth * .085, 54);
    const frames = Array.from({ length: 18 }, (_, n) => {
      const t = n / 17;
      const p = t * t * (3 - 2 * t);
      const arc = Math.sin(Math.PI * p);
      const x = origin.x + (goal.x - origin.x) * p + bend * arc;
      const y = origin.y + (goal.y - origin.y) * p - 40 * arc;
      const size = .42 + .64 * Math.sin(t * Math.PI);
      return {
        transform: "translate3d(" + x + "px," + y + "px,0) translate(-50%, -50%) rotate(" + (p * 142 - 45) + "deg) scale(" + size + ")",
        opacity: Math.min(1, t * 9, (1 - t) * 9),
      };
    });
    animateOnce(star, frames, { delay: 35 + i * 68, duration: 565, fill: "both" });
  }
  counter.animate?.([{ scale: 1 }, { scale: 1.34, rotate: "16deg" }, { scale: 1, rotate: "0deg" }],
    { duration: 245, delay: 570, easing: "ease-out" });
}

// A single painted cut edge sweeps with light without redrawing the full puzzle each frame.
export function lightSeam(board, puzzle, slot) {
  const piece = puzzle.pieces[slot];
  const pad = 80;
  const gleam = document.createElement("canvas");
  gleam.className = "seam-light";
  gleam.setAttribute("aria-hidden", "true");
  gleam.width = Math.ceil(puzzle.width + pad * 2);
  gleam.height = Math.ceil(puzzle.height + pad * 2);
  const w = puzzle.width * puzzle.columns;
  const h = puzzle.height * puzzle.rows;
  gleam.style.left = ((piece.x - pad) / w * 100) + "%";
  gleam.style.top = ((piece.y - pad) / h * 100) + "%";
  gleam.style.width = (gleam.width / w * 100) + "%";
  const ctx = gleam.getContext("2d");
  ctx.translate(pad - piece.x, pad - piece.y);
  ctx.clip(piece.path);
  ctx.fillStyle = "#ffed913b";
  ctx.fill(piece.path);
  ctx.shadowBlur = 23;
  ctx.shadowColor = "#ffc02a";
  ctx.strokeStyle = "#fffdb9";
  ctx.lineWidth = 13;
  ctx.lineJoin = "round";
  ctx.stroke(piece.path);
  board.append(gleam);
  animateOnce(gleam, [
    { opacity: 0, maskPosition: "95% 50%" },
    { opacity: 1, maskPosition: "70% 50%", offset: .32 },
    { opacity: .9, maskPosition: "34% 50%", offset: .68 },
    { opacity: 0, maskPosition: "5% 50%" },
  ], { duration: 520, delay: 64, fill: "both" });
}

function glint(x, y, serial) {
  const dot = document.createElement("i");
  dot.className = "fly-glint";
  dot.setAttribute("aria-hidden", "true");
  dot.style.left = (x + Math.sin(serial * 2.3) * 17 - 6) + "px";
  dot.style.top = (y + Math.cos(serial * 2.3) * 11 - 6) + "px";
  document.body.append(dot);
  dot.onanimationend = dot.onanimationcancel = () => dot.remove();
  setTimeout(() => dot.remove(), 440);
}

export function clearAccents() {
  for (const node of document.querySelectorAll(".score-token, .seam-light, .fly-glint, .effect-burst")) {
    node.getAnimations?.().forEach(animation => animation.cancel());
    node.remove();
  }
}

// This temporary layer can sit over an occupied cell without changing the board.
export function showMismatch(art, edge, origin, landing, reduced, onMiss, onReturn) {
  const stage = document.createElement("div");
  stage.className = "drop-preview";
  stage.setAttribute("aria-hidden", "true");
  stage.style.width = landing.width + "px";
  stage.style.left = landing.x + "px";
  stage.style.top = landing.y + "px";
  const mark = document.createElement("div");
  mark.className = "drop-error";
  mark.append(edge);
  art.getAnimations?.().forEach(animation => animation.cancel());
  art.className = "";
  art.removeAttribute("style");
  stage.append(art, mark);
  document.body.append(stage);

  let cue;
  if (reduced) {
    onMiss();
  } else {
    const shift = Math.min(7, landing.width * .04);
    const pose = (offset, x, y, angle, scale = 1) => ({
      offset, transform: "translate(-50%, -50%) translate3d(" + x + "px," + y + "px,0) rotate(" + angle + "deg) scale(" + scale + ")",
    });
    stage.animate([
      pose(0, origin.x - landing.x, origin.y - landing.y, 0, origin.width / landing.width),
      pose(.15, 0, 1, 0, .975), pose(.23, 0, 0, 0),
      pose(.31, -shift, 0, -3.5), pose(.41, shift, 0, 3),
      pose(.51, -shift * .72, 0, -2), pose(.61, shift * .45, 0, 1.25),
      pose(.72, 0, 0, 0), pose(1, 0, 0, 0),
    ], { duration: 580, easing: "linear" });
    mark.animate([
      { opacity: 0 }, { opacity: 1, offset: .12 },
      { opacity: 1, offset: .82 }, { opacity: 0 },
    ], { duration: 445, delay: 135, fill: "both" });
    cue = setTimeout(onMiss, 135);
  }

  const timer = setTimeout(() => {
    clear();
    onReturn();
  }, reduced ? 460 : 580);
  function clear() {
    clearTimeout(cue);
    clearTimeout(timer);
    stage.remove();
  }
  return clear;
}

// Carry the released piece back to its actual spot, even if the player rearranged the pile.
export function flyBack(art, origin, target, tilt, onFinish) {
  const end = target.getBoundingClientRect();
  const dx = end.left + end.width / 2 - origin.x;
  const dy = end.top + end.height / 2 - origin.y;
  const scale = end.width / origin.width;
  const duration = Math.min(345, 218 + Math.hypot(dx, dy) * .18);
  art.className = "drag-ghost";
  art.style.width = origin.width + "px";
  art.style.left = origin.x + "px";
  art.style.top = origin.y + "px";
  if (!art.isConnected) document.body.append(art);
  art.getAnimations().forEach(motion => motion.cancel());
  target.classList.add("returning");

  const frame = (x, y, size, angle) => ({
    transform: "translate(-50%, -50%) translate3d(" + x + "px," + y + "px,0) rotate(" + angle + ") scale(" + size + ")",
  });
  const animation = art.animate([
    frame(0, 0, 1, art.style.getPropertyValue("--tilt") || "0deg"),
    { ...frame(dx * .16, dy * .1 - 15, 1.025, tilt * .35 + "deg"), offset: .2 },
    { ...frame(dx, dy + 3, scale * .97, tilt + "deg"), offset: .88 },
    frame(dx, dy, scale, tilt + "deg"),
  ], { duration, easing: "cubic-bezier(.28,.02,.32,1)", fill: "both" });

  let done = false;
  function finish() {
    if (done) return;
    done = true;
    animation.cancel();
    art.remove();
    target.classList.remove("returning");
    onFinish();
  }
  animation.finished.then(finish, finish);
  return finish;
}

export function flyReward(pieceArt, target, origin, onFinish) {
  const firstBounds = target.getBoundingClientRect();
  const initialWidth = firstBounds.width;
  const from = { x: origin.x + window.scrollX, y: origin.y + window.scrollY };
  const tilt = Number.parseFloat(target.style.getPropertyValue("--tilt")) || 0;
  let frame;
  let fallback;
  let finished = false;
  let lastSpark = -1;

  target.disabled = true;
  target.classList.add("reward-pending");
  pieceArt.className = "reward-piece";
  pieceArt.style.width = initialWidth + "px";
  document.body.append(pieceArt);
  burstAt(origin, "reward", 31);

  function finish(landed = false) {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    clearTimeout(fallback);
    pieceArt.remove();
    target.disabled = false;
    target.classList.remove("reward-pending");
    const visible = landed && !document.hidden && target.isConnected && target.getBoundingClientRect().width > 0;
    if (visible) {
      target.classList.add("reward-landed");
      burstAt(centerOf(target), "reward", 36);
      const art = target.firstElementChild;
      function clearLanding() {
        target.classList.remove("reward-landed");
        art.removeEventListener("animationend", clearLanding);
        art.removeEventListener("animationcancel", clearLanding);
      }
      art.addEventListener("animationend", clearLanding);
      art.addEventListener("animationcancel", clearLanding);
    }
    onFinish(visible);
  }

  const started = performance.now();
  function draw(now) {
    if (!target.isConnected) {
      finish();
      return;
    }
    const rect = target.getBoundingClientRect();
    if (!rect.width) {
      finish();
      return;
    }
    const progress = Math.max(0, Math.min(1, (now - started) / flightDuration));
    if (progress === 1) {
      finish(true);
      return;
    }
    const x = from.x - window.scrollX;
    const y = from.y - window.scrollY;
    const targetX = rect.left + rect.width / 2;
    const targetY = rect.top + rect.height / 2;
    const reveal = Math.min(1, progress / .22);
    const approach = Math.max(0, (progress - .18) / .82);
    const travel = approach * approach * (3 - 2 * approach);
    const arc = Math.sin(Math.PI * approach);
    const swing = (targetX > x ? 1 : -1) * Math.min(innerWidth * .12, 78);
    const lift = Math.min(y * .35, Math.max(75, Math.min(136, Math.hypot(targetX - x, targetY - y) * .34)));
    const edge = Math.min(innerWidth / 2, rect.width * .55);
    const flyX = Math.max(edge, Math.min(innerWidth - edge, x + (targetX - x) * travel + arc * swing));
    const flyY = y + (targetY - y) * travel - arc * lift - 22 * Math.sin(Math.PI * reveal);
    const angle = tilt * travel - arc * 31 - 12 * Math.sin(Math.PI * reveal);
    const scale = (.32 + .52 * reveal + .16 * travel + .31 * arc) * rect.width / initialWidth;
    const spark = Math.floor(approach * 13);
    if (spark !== lastSpark && approach > 0 && approach < .94) {
      glint(flyX, flyY, spark);
      lastSpark = spark;
    }
    pieceArt.style.transform = "translate3d(" + flyX + "px," + flyY + "px,0) translate(-50%, -50%) rotate("
      + angle + "deg) scale(" + scale + ")";
    pieceArt.style.opacity = String(Math.min(1, progress * 9));
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  fallback = setTimeout(() => finish(true), flightDuration + 140);
  return finish;
}
