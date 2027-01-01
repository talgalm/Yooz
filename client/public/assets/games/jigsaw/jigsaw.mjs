export const imageWidth = 1200;
export const imageHeight = 900;

const padding = 76;


function seed(value) {
  return ((Math.imul(value + 1, 1597334677) >>> 11) & 1023) / 1023;
}

function cut(from, to, key, scale) {
  if (key === null) return [[from, from, to, to]];
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const direction = seed(key) < 0.5 ? 1 : -1;
  const depth = direction * scale * (0.84 + seed(key + 67) * 0.23);
  const offset = (seed(key + 29) - 0.5) * 0.105;
  const at = (x, y) => [from[0] + dx * x - dy * y * depth, from[1] + dy * x + dx * y * depth];
  const a = at(0.39 + offset, 0);
  const b = at(0.345 + offset, 0.107);
  const c = at(0.5 + offset, 0.204);
  const d = at(0.655 + offset, 0.107);
  const e = at(0.61 + offset, 0);
  return [
    [from, at(0.18, 0.012), at(0.29 + offset, -0.019), a],
    [a, at(0.47 + offset, 0.008), at(0.346 + offset, 0.043), b],
    [b, at(0.342 + offset, 0.166), at(0.405 + offset, 0.204), c],
    [c, at(0.595 + offset, 0.204), at(0.659 + offset, 0.165), d],
    [d, at(0.654 + offset, 0.043), at(0.53 + offset, 0.008), e],
    [e, at(0.71 + offset, -0.019), at(0.82, 0.012), to],
  ];
}

function trace(path, edge, backward = false) {
  const segments = backward ? [...edge].reverse() : edge;
  for (const segment of segments) {
    const [, a, b, end] = backward ? [...segment].reverse() : segment;
    path.bezierCurveTo(...a, ...b, ...end);
  }
}

export function createJigsaw(count, rows = Math.round(Math.sqrt(count))) {
  const columns = Math.ceil(count / rows);
  const height = imageHeight / rows;
  const width = imageWidth / Math.floor(count / rows);
  const cutSize = Math.min(imageWidth / columns, height, 295);
  const divisions = Array.from({ length: rows }, (_, row) => {
    const cells = Math.floor(count / rows) + (row < count % rows ? 1 : 0);
    return Array.from({ length: cells + 1 }, (_, i) => imageWidth * i / cells);
  });
  const seams = new Path2D();
  let key = count;
  function edge(a, b, border) {
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const line = cut(a, b, border || length < cutSize * .6 ? null : ++key, Math.min(1, cutSize / length));
    if (!border) {
      seams.moveTo(...a);
      trace(seams, line);
    }
    return line;
  }

  const horizontal = Array.from({ length: rows + 1 }, (_, row) => {
    const xs = [...new Set([...(divisions[row - 1] ?? []), ...(divisions[row] ?? [])])].sort((a, b) => a - b);
    const y = row * height;
    const edges = xs.slice(1).map((x, i) => edge([xs[i], y], [x, y], !row || row === rows));
    return (left, right) => edges.slice(xs.indexOf(left), xs.indexOf(right)).flat();
  });

  const pieces = divisions.flatMap((xs, row) => {
    const y = row * height;
    const vertical = xs.map(x => edge([x, y], [x, y + height], x === 0 || x === imageWidth));
    return xs.slice(1).map((right, col) => {
      const x = xs[col];
      const path = new Path2D();
      path.moveTo(x, y);
      trace(path, horizontal[row](x, right));
      trace(path, vertical[col + 1]);
      trace(path, horizontal[row + 1](x, right), true);
      trace(path, vertical[col], true);
      path.closePath();
      return { path, x, y, width: right - x, centerX: (x + right) / 2, centerY: y + height / 2 };
    });
  });
  return { columns, rows, width, height, pieces, seams };
}

export function drawPhoto(context, image) {
  const { naturalWidth: w, naturalHeight: h } = image;
  const scale = Math.min(w / imageWidth, h / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  context.drawImage(image, (w - width) / 2, (h - height) / 2, width, height, 0, 0, imageWidth, imageHeight);
}

function paintImage(context, image, path) {
  context.save();
  context.clip(path);
  drawPhoto(context, image);
  context.restore();
}

export function renderCover(canvas, puzzle, lifted = [], holeColor = "") {
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, imageWidth, imageHeight);
  context.lineJoin = "round";
  context.lineWidth = 8;
  context.strokeStyle = "#081f29b8";
  context.stroke(puzzle.seams);
  context.translate(0, 2);
  context.strokeStyle = "#fff2cb71";
  context.lineWidth = 2.5;
  context.stroke(puzzle.seams);
  context.resetTransform();
  for (const index of lifted) {
    const { path } = puzzle.pieces[index];
    context.save();
    context.fillStyle = holeColor || "#071d25f3";
    context.fill(path);
    context.clip(path);
    context.strokeStyle = "#120d20b8";
    context.lineWidth = 12;
    context.stroke(path);
    context.translate(0, 2);
    context.strokeStyle = "#eed0bc7a";
    context.lineWidth = 3;
    context.stroke(path);
    context.restore();
  }
}

export function makePiece(image, puzzle, index) {
  const piece = puzzle.pieces[index];
  const canvas = document.createElement("canvas");
  canvas.width = puzzle.width + padding * 2;
  canvas.height = puzzle.height + padding * 2;
  canvas.setAttribute("aria-hidden", "true");

  const context = canvas.getContext("2d");
  context.translate(canvas.width / 2 - piece.centerX, padding - piece.y);
  context.lineJoin = "round";
  context.fillStyle = "#35223f";
  context.shadowColor = "#080512bf";
  context.shadowOffsetY = 9;
  context.shadowBlur = 12;
  context.fill(piece.path);
  context.shadowBlur = 0;
  context.shadowColor = "transparent";
  paintImage(context, image, piece.path);

  context.save();
  context.clip(piece.path);
  const bevel = context.createLinearGradient(piece.x, piece.y, piece.x + puzzle.width * 0.6, piece.y + puzzle.height);
  bevel.addColorStop(0, "#fff9daaf");
  bevel.addColorStop(0.43, "#fff9da3d");
  bevel.addColorStop(1, "#140d23db");
  context.strokeStyle = bevel;
  context.lineWidth = 8;
  context.stroke(piece.path);
  context.restore();
  context.strokeStyle = "#160f2caa";
  context.lineWidth = 1.5;
  context.stroke(piece.path);
  return canvas;
}

export function mismatchEdge(puzzle, index) {
  const piece = puzzle.pieces[index];
  const edge = document.createElement("canvas");
  edge.width = puzzle.width + padding * 2;
  edge.height = puzzle.height + padding * 2;
  const ctx = edge.getContext("2d");
  ctx.translate(edge.width / 2 - piece.centerX, padding - piece.y);
  ctx.lineJoin = "round";
  ctx.fillStyle = "#b4152340";
  ctx.fill(piece.path);
  ctx.strokeStyle = "#9a1825";
  ctx.lineWidth = puzzle.width * .045;
  ctx.stroke(piece.path);
  ctx.strokeStyle = "#ff7961";
  ctx.lineWidth = puzzle.width * .023;
  ctx.stroke(piece.path);
  return edge;
}

function paintFitted(context, image, piece, scale, movement, lifted = false) {
  context.save();
  if (movement) context.translate(movement.x, movement.y);
  if (scale !== 1) {
    context.translate(piece.centerX, piece.centerY);
    context.scale(scale, scale);
    context.translate(-piece.centerX, -piece.centerY);
  }
  if (lifted) {
    context.shadowColor = "#120b2699";
    context.shadowBlur = 8;
    context.shadowOffsetY = 4;
    context.fill(piece.path);
    context.shadowColor = "transparent";
  }
  context.clip(piece.path);
  drawPhoto(context, image);

  const edge = context.createLinearGradient(piece.x, piece.y, 2 * piece.centerX - piece.x, 2 * piece.centerY - piece.y);
  edge.addColorStop(0, "#fff4d79c");
  edge.addColorStop(0.48, "#31203c46");
  edge.addColorStop(1, "#170e27ae");
  context.strokeStyle = edge;
  context.lineWidth = lifted ? 9 : 7;
  context.stroke(piece.path);
  context.restore();
}

export function renderBoardArt(canvas, image, puzzle, state) {
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, imageWidth, imageHeight);
  context.lineJoin = "round";
  const upper = state.settling?.slot;
  for (const index of state.placed) {
    if (index !== upper && index !== state.held) {
      paintFitted(context, image, puzzle.pieces[index], 1, state.offsets.get(index));
    }
  }
  if (state.placed.has(upper) && upper !== state.held) {
    paintFitted(context, image, puzzle.pieces[upper], state.settling.scale, state.settling, true);
  }
}

function boardCoordinates(canvas, clientX, clientY) {
  const area = canvas.getBoundingClientRect();
  if (!area.width || !area.height) return null;
  const x = (clientX - area.left) / area.width;
  const y = (clientY - area.top) / area.height;
  return x >= 0 && x < 1 && y >= 0 && y < 1 ? { x, y } : null;
}

export function targetAt(canvas, puzzle, clientX, clientY) {
  const point = boardCoordinates(canvas, clientX, clientY);
  if (!point) return null;
  const context = canvas.getContext("2d");
  const slot = puzzle.pieces.findIndex(piece => context.isPointInPath(piece.path, point.x * imageWidth, point.y * imageHeight));
  return { ...point, slot };
}

export function acceptsDrop(puzzle, index, position, pointer) {
  if (position?.slot === index) return true;

  const { centerX, centerY } = puzzle.pieces[index];
  const distance = point => point ? Math.hypot(
    (point.x * imageWidth - centerX) / puzzle.pieces[index].width,
    (point.y * imageHeight - centerY) / puzzle.height,
  ) : Infinity;
  const gap = distance(position);
  return gap <= .62 || (distance(pointer) <= .48 && (!position || gap <= .92));
}

export function fittedAt(canvas, puzzle, placed, offsets, clientX, clientY) {
  const point = boardCoordinates(canvas, clientX, clientY);
  if (!point) return undefined;
  const context = canvas.getContext("2d");
  return [...placed].reverse().find(index => {
    const offset = offsets.get(index);
    const x = point.x * imageWidth - (offset?.x ?? 0);
    const y = point.y * imageHeight - (offset?.y ?? 0);
    return context.isPointInPath(puzzle.pieces[index].path, x, y);
  });
}

export function displayRatio(puzzle) {
  return (puzzle.width + padding * 2) / imageWidth;
}

export function hitPiece(canvas, puzzle, index, button, clientX, clientY, angle = 0) {
  const rect = button.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  const piece = puzzle.pieces[index];
  const angleRad = angle * Math.PI / 180;
  const dx = clientX - rect.left - rect.width / 2;
  const dy = clientY - rect.top - rect.height / 2;
  const localX = (dx * Math.cos(angleRad) + dy * Math.sin(angleRad)) / rect.width;
  const localY = (dy * Math.cos(angleRad) - dx * Math.sin(angleRad)) / rect.height;
  const x = piece.centerX + localX * (puzzle.width + 2 * padding);
  const y = piece.centerY + localY * (puzzle.height + 2 * padding);
  return canvas.getContext("2d").isPointInPath(piece.path, x, y);
}
