import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

export type Rand = () => number;

export interface WorldLabels {
  sign: string;
  wanted: string;
  secret: string;
  found: string;
  documentLabel: string;
  fontFamily: string;
}

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new CanvasTexture(canvas);
  if (color) texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function repeating(texture: CanvasTexture, x: number, y: number): CanvasTexture {
  const copy = texture.clone();
  copy.wrapS = RepeatWrapping;
  copy.wrapT = RepeatWrapping;
  copy.repeat.set(x, y);
  copy.needsUpdate = true;
  return copy;
}

function speckle(ctx: CanvasRenderingContext2D, rand: Rand, width: number, height: number, count: number, colors: string[], maxSize: number) {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const size = 0.5 + rand() * maxSize;
    ctx.fillRect(rand() * width, rand() * height, size, size);
  }
}

function blotch(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, rgb: string, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  gradient.addColorStop(0.6, `rgba(${rgb}, ${alpha * 0.45})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function crack(ctx: CanvasRenderingContext2D, rand: Rand, x: number, y: number, length: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1 + rand();
  ctx.beginPath();
  ctx.moveTo(x, y);
  let angle = rand() * Math.PI * 2;
  let px = x;
  let py = y;
  for (let travelled = 0; travelled < length; travelled += 6) {
    angle += (rand() - 0.5) * 1.1;
    px += Math.cos(angle) * 6;
    py += Math.sin(angle) * 6;
    ctx.lineTo(px, py);
  }
  ctx.stroke();
}

export function floorTexture(rand: Rand): CanvasTexture {
  const size = 512;
  const tiles = 4;
  const tile = size / tiles;
  return paint(size, size, (ctx) => {
    for (let row = 0; row < tiles; row += 1) {
      for (let col = 0; col < tiles; col += 1) {
        const dark = (row + col) % 2 === 1;
        const shade = Math.floor((rand() - 0.5) * 18);
        const base = dark ? [58 + shade, 62 + shade, 60 + shade] : [196 + shade, 188 + shade, 168 + shade];
        ctx.fillStyle = `rgb(${base[0]}, ${base[1]}, ${base[2]})`;
        ctx.fillRect(col * tile, row * tile, tile, tile);
        for (let s = 0; s < 3; s += 1) blotch(ctx, col * tile + rand() * tile, row * tile + rand() * tile, 10 + rand() * 30, dark ? '20, 22, 20' : '120, 100, 70', 0.18);
      }
    }
    speckle(ctx, rand, size, size, 5000, ['rgba(0,0,0,0.18)', 'rgba(255,255,255,0.08)', 'rgba(90,70,40,0.2)'], 2);
    ctx.strokeStyle = 'rgba(25, 22, 18, 0.9)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= tiles; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, size);
      ctx.moveTo(0, i * tile);
      ctx.lineTo(size, i * tile);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i += 1) crack(ctx, rand, rand() * size, rand() * size, 40 + rand() * 80, 'rgba(20, 16, 12, 0.55)');
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    for (let i = 0; i < 30; i += 1) {
      ctx.lineWidth = 0.6;
      const x = rand() * size;
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 70, y + (rand() - 0.5) * 20);
      ctx.stroke();
    }
  });
}

export function grimeTexture(rand: Rand): CanvasTexture {
  const size = 1024;
  return paint(size, size, (ctx) => {
    for (let i = 0; i < 90; i += 1) blotch(ctx, rand() * size, rand() * size, 30 + rand() * 120, rand() < 0.7 ? '30, 24, 16' : '150, 140, 120', 0.12 + rand() * 0.22);
    const edge = ctx.createLinearGradient(0, 0, 0, size);
    edge.addColorStop(0, 'rgba(150, 140, 120, 0.35)');
    edge.addColorStop(0.08, 'rgba(150, 140, 120, 0)');
    edge.addColorStop(0.92, 'rgba(150, 140, 120, 0)');
    edge.addColorStop(1, 'rgba(150, 140, 120, 0.35)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
    const side = ctx.createLinearGradient(0, 0, size, 0);
    side.addColorStop(0, 'rgba(150, 140, 120, 0.35)');
    side.addColorStop(0.08, 'rgba(150, 140, 120, 0)');
    side.addColorStop(0.92, 'rgba(150, 140, 120, 0)');
    side.addColorStop(1, 'rgba(150, 140, 120, 0.35)');
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 14; i += 1) {
      const x = 300 + rand() * 420;
      const y = 120 + rand() * 780;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 16, 10, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

export function wallTexture(rand: Rand): CanvasTexture {
  const width = 1024;
  const height = 820;
  const band = height * (1 - 1.1 / 3.2);
  return paint(width, height, (ctx) => {
    ctx.fillStyle = '#b9b093';
    ctx.fillRect(0, 0, width, band);
    ctx.fillStyle = '#34514a';
    ctx.fillRect(0, band, width, height - band);
    ctx.fillStyle = '#1f2f2b';
    ctx.fillRect(0, band - 6, width, 9);
    speckle(ctx, rand, width, height, 9000, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.06)', 'rgba(80,60,30,0.12)'], 2.5);
    for (let i = 0; i < 26; i += 1) blotch(ctx, rand() * width, rand() * height, 30 + rand() * 110, '60, 48, 28', 0.1 + rand() * 0.14);
    for (let i = 0; i < 16; i += 1) {
      const x = rand() * width;
      const length = 60 + rand() * 340;
      const streak = ctx.createLinearGradient(0, 0, 0, length);
      streak.addColorStop(0, 'rgba(70, 52, 28, 0.38)');
      streak.addColorStop(1, 'rgba(70, 52, 28, 0)');
      ctx.fillStyle = streak;
      ctx.fillRect(x, 0, 2 + rand() * 7, length);
    }
    for (let i = 0; i < 7; i += 1) {
      const cx = rand() * width;
      const cy = rand() * band * 0.95;
      const radius = 10 + rand() * 26;
      ctx.beginPath();
      for (let a = 0; a <= 14; a += 1) {
        const angle = (a / 14) * Math.PI * 2;
        const r = radius * (0.6 + rand() * 0.5);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r * 0.8;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(214, 205, 182, 0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 50, 30, 0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (let i = 0; i < 6; i += 1) crack(ctx, rand, rand() * width, rand() * height, 60 + rand() * 160, 'rgba(30, 24, 14, 0.5)');
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, 'rgba(10, 8, 4, 0.45)');
    shade.addColorStop(0.18, 'rgba(10, 8, 4, 0)');
    shade.addColorStop(0.88, 'rgba(10, 8, 4, 0)');
    shade.addColorStop(1, 'rgba(10, 8, 4, 0.5)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  });
}

export function ceilingTexture(rand: Rand): CanvasTexture {
  const size = 512;
  const tiles = 4;
  const tile = size / tiles;
  return paint(size, size, (ctx) => {
    ctx.fillStyle = '#a9a594';
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, rand, size, size, 6000, ['rgba(0,0,0,0.14)', 'rgba(255,255,255,0.08)'], 1.6);
    for (let i = 0; i < 6; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 40;
      blotch(ctx, x, y, r, '120, 90, 40', 0.32);
      ctx.strokeStyle = 'rgba(100, 70, 30, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#5c5a50';
    ctx.lineWidth = 5;
    for (let i = 0; i <= tiles; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, size);
      ctx.moveTo(0, i * tile);
      ctx.lineTo(size, i * tile);
      ctx.stroke();
    }
  });
}

export function cobwebTexture(rand: Rand, hubX: number, hubY: number): CanvasTexture {
  const size = 512;
  return paint(size, size, (ctx) => {
    const hub = { x: size * hubX, y: size * hubY };
    const anchors: Array<{ x: number; y: number }> = [];
    const spokes = 15;
    for (let i = 0; i < spokes; i += 1) {
      const angle = Math.PI * (-0.08 + (i / (spokes - 1)) * 1.16) + (rand() - 0.5) * 0.08;
      const reach = size * (0.4 + rand() * 0.1);
      anchors.push({
        x: Math.min(size - 2, Math.max(2, hub.x + Math.cos(angle) * reach)),
        y: Math.min(size - 2, Math.max(2, hub.y + Math.sin(angle) * reach)),
      });
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(232, 232, 226, 0.75)';
    ctx.lineWidth = 1.6;
    for (const anchor of anchors) {
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(anchor.x, anchor.y);
      ctx.stroke();
    }
    ctx.lineWidth = 1.1;
    for (let ring = 0.07; ring < 0.95; ring += 0.045 + rand() * 0.03) {
      ctx.strokeStyle = `rgba(232, 232, 226, ${0.65 - ring * 0.35})`;
      ctx.beginPath();
      for (let i = 0; i < anchors.length; i += 1) {
        const a = anchors[i];
        const point = { x: hub.x + (a.x - hub.x) * ring, y: hub.y + (a.y - hub.y) * ring };
        if (i === 0) ctx.moveTo(point.x, point.y);
        else {
          const prev = anchors[i - 1];
          const prevPoint = { x: hub.x + (prev.x - hub.x) * ring, y: hub.y + (prev.y - hub.y) * ring };
          const mid = { x: (point.x + prevPoint.x) / 2, y: (point.y + prevPoint.y) / 2 };
          const sag = 0.9;
          ctx.quadraticCurveTo(hub.x + (mid.x - hub.x) * sag, hub.y + (mid.y - hub.y) * sag, point.x, point.y);
        }
        if (rand() < 0.06) {
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(point.x, point.y);
        }
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(232, 232, 226, 0.45)';
    for (let i = 0; i < 5; i += 1) {
      const a = anchors[Math.floor(rand() * anchors.length)];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(a.x + (rand() - 0.5) * 60, a.y + 60 + rand() * 80, a.x + (rand() - 0.5) * 30, a.y + 110 + rand() * 90);
      ctx.stroke();
    }
  });
}

export function dustTexture(): CanvasTexture {
  return paint(64, 64, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
}

export function glowTexture(rgb: string): CanvasTexture {
  return paint(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, `rgba(${rgb}, 0.95)`);
    gradient.addColorStop(0.3, `rgba(${rgb}, 0.4)`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export function sparkleTexture(): CanvasTexture {
  return paint(64, 64, (ctx) => {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
    glow.addColorStop(0.25, 'rgba(255, 236, 170, 0.75)');
    glow.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(32, 1);
    ctx.quadraticCurveTo(35, 29, 63, 32);
    ctx.quadraticCurveTo(35, 35, 32, 63);
    ctx.quadraticCurveTo(29, 35, 1, 32);
    ctx.quadraticCurveTo(29, 29, 32, 1);
    ctx.fill();
  });
}

export function raysTexture(): CanvasTexture {
  return paint(256, 256, (ctx) => {
    ctx.translate(128, 128);
    for (let i = 0; i < 18; i += 1) {
      ctx.rotate((Math.PI * 2) / 18);
      const gradient = ctx.createLinearGradient(0, 0, 0, -128);
      gradient.addColorStop(0, 'rgba(255, 230, 150, 0.9)');
      gradient.addColorStop(1, 'rgba(255, 210, 90, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(-14, -128);
      ctx.lineTo(14, -128);
      ctx.lineTo(5, 0);
      ctx.fill();
    }
  });
}

export function beamTexture(rand: Rand): CanvasTexture {
  return paint(256, 256, (ctx) => {
    for (let x = 0; x < 256; x += 2) {
      const strength = 0.4 + rand() * 0.6;
      const gradient = ctx.createLinearGradient(0, 0, 0, 256);
      gradient.addColorStop(0, `rgba(255, 255, 255, ${0.9 * strength})`);
      gradient.addColorStop(0.7, `rgba(255, 255, 255, ${0.25 * strength})`);
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x, 0, 2, 256);
    }
    const sides = ctx.createLinearGradient(0, 0, 256, 0);
    sides.addColorStop(0, 'rgba(0, 0, 0, 1)');
    sides.addColorStop(0.2, 'rgba(0, 0, 0, 0)');
    sides.addColorStop(0.8, 'rgba(0, 0, 0, 0)');
    sides.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = sides;
    ctx.fillRect(0, 0, 256, 256);
  });
}

function agedPaper(ctx: CanvasRenderingContext2D, rand: Rand, width: number, height: number) {
  ctx.fillStyle = '#e6dcc3';
  ctx.fillRect(0, 0, width, height);
  speckle(ctx, rand, width, height, Math.floor(width * height * 0.02), ['rgba(90,70,30,0.12)', 'rgba(255,255,255,0.18)'], 1.5);
  for (let i = 0; i < 4; i += 1) blotch(ctx, rand() * width, rand() * height, 20 + rand() * 60, '150, 110, 50', 0.16);
  const edge = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.3, width / 2, height / 2, Math.max(width, height) * 0.75);
  edge.addColorStop(0, 'rgba(120, 80, 30, 0)');
  edge.addColorStop(1, 'rgba(120, 80, 30, 0.45)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);
}

function textLines(ctx: CanvasRenderingContext2D, rand: Rand, x: number, y: number, width: number, rows: number, gap: number) {
  ctx.fillStyle = 'rgba(40, 36, 30, 0.55)';
  for (let row = 0; row < rows; row += 1) {
    const length = width * (row === rows - 1 ? 0.45 + rand() * 0.3 : 0.82 + rand() * 0.18);
    ctx.fillRect(x + width - length, y + row * gap, length, gap * 0.32);
  }
}

export function paperTexture(rand: Rand): CanvasTexture {
  return paint(256, 332, (ctx) => {
    agedPaper(ctx, rand, 256, 332);
    ctx.fillStyle = 'rgba(40, 36, 30, 0.75)';
    ctx.fillRect(140, 26, 92, 12);
    textLines(ctx, rand, 24, 64, 208, 14, 17);
    if (rand() < 0.5) {
      ctx.strokeStyle = 'rgba(110, 70, 30, 0.35)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(70 + rand() * 120, 220 + rand() * 60, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, family: string) {
  ctx.font = `${weight} ${size}px ${family}, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, size: number, family: string) {
  let current = size;
  setFont(ctx, weight, current, family);
  while (current > 10 && ctx.measureText(text).width > maxWidth) {
    current -= 2;
    setFont(ctx, weight, current, family);
  }
}

function stamp(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, radius: number, angle: number, family: string, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = radius * 0.09;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = radius * 0.035;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  fitText(ctx, text, radius * 1.45, 900, radius * 0.5, family);
  ctx.fillText(text, 0, radius * 0.04);
  ctx.restore();
}

export function folderCoverTexture(rand: Rand, labels: WorldLabels): CanvasTexture {
  return paint(512, 400, (ctx) => {
    ctx.fillStyle = '#a3241d';
    ctx.fillRect(0, 0, 512, 400);
    speckle(ctx, rand, 512, 400, 5000, ['rgba(0,0,0,0.15)', 'rgba(255,255,255,0.06)'], 2);
    for (let i = 0; i < 8; i += 1) blotch(ctx, rand() * 512, rand() * 400, 30 + rand() * 70, '40, 10, 6', 0.25);
    ctx.fillStyle = '#efe6cf';
    ctx.fillRect(96, 70, 320, 120);
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 4;
    ctx.strokeRect(104, 78, 304, 104);
    ctx.fillStyle = '#1e1a16';
    fitText(ctx, labels.documentLabel, 280, 900, 64, labels.fontFamily);
    ctx.fillText(labels.documentLabel, 256, 132);
    ctx.globalAlpha = 0.85;
    stamp(ctx, labels.secret, 360, 292, 74, -0.28, labels.fontFamily, '#f2e6c8');
    ctx.globalAlpha = 1;
  });
}

export function insidePageTexture(rand: Rand, labels: WorldLabels): CanvasTexture {
  return paint(512, 400, (ctx) => {
    agedPaper(ctx, rand, 512, 400);
    ctx.fillStyle = '#1e1a16';
    fitText(ctx, labels.documentLabel, 300, 900, 46, labels.fontFamily);
    ctx.fillText(labels.documentLabel, 300, 52);
    ctx.fillStyle = '#2b2620';
    ctx.fillRect(40, 92, 150, 190);
    ctx.fillStyle = '#5a5248';
    ctx.beginPath();
    ctx.arc(115, 160, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(115, 262, 62, 50, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#9a9a9a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(70, 80);
    ctx.lineTo(70, 120);
    ctx.stroke();
    textLines(ctx, rand, 220, 100, 260, 9, 22);
    textLines(ctx, rand, 40, 310, 440, 3, 22);
    stamp(ctx, labels.found, 380, 300, 70, -0.22, labels.fontFamily, 'rgba(178, 30, 30, 0.88)');
  });
}

export function signTexture(rand: Rand, labels: WorldLabels): CanvasTexture {
  return paint(1024, 256, (ctx) => {
    ctx.fillStyle = '#163059';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#d9d2bd';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);
    ctx.fillStyle = '#d9d2bd';
    ctx.beginPath();
    ctx.moveTo(900, 52);
    ctx.lineTo(962, 74);
    ctx.lineTo(956, 150);
    ctx.lineTo(900, 206);
    ctx.lineTo(844, 150);
    ctx.lineTo(838, 74);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#163059';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 40 : 17;
      const x = 900 + Math.cos(angle) * r;
      const y = 128 + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ece6d2';
    fitText(ctx, labels.sign, 720, 900, 120, labels.fontFamily);
    ctx.fillText(labels.sign, 440, 134);
    speckle(ctx, rand, 1024, 256, 6000, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.05)'], 2.5);
    for (let i = 0; i < 12; i += 1) blotch(ctx, rand() * 1024, rand() * 256, 20 + rand() * 70, '60, 40, 20', 0.35);
    for (let i = 0; i < 4; i += 1) crack(ctx, rand, rand() * 1024, rand() * 256, 80 + rand() * 120, 'rgba(10, 10, 10, 0.6)');
  });
}

export function wantedTexture(rand: Rand, labels: WorldLabels): CanvasTexture {
  return paint(256, 340, (ctx) => {
    agedPaper(ctx, rand, 256, 340);
    ctx.fillStyle = '#2a1e14';
    fitText(ctx, labels.wanted, 210, 900, 54, labels.fontFamily);
    ctx.fillText(labels.wanted, 128, 46);
    ctx.fillStyle = '#3a3128';
    ctx.fillRect(48, 82, 160, 170);
    ctx.fillStyle = '#17120e';
    ctx.beginPath();
    ctx.arc(128, 150, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(128, 252, 70, 58, 0, Math.PI, 0);
    ctx.fill();
    textLines(ctx, rand, 30, 270, 196, 3, 20);
  });
}

export function corkTexture(rand: Rand): CanvasTexture {
  return paint(256, 256, (ctx) => {
    ctx.fillStyle = '#8a6239';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, rand, 256, 256, 9000, ['#6e4b28', '#a37a4c', '#5a3d20'], 2.2);
  });
}

export function nightWindowTexture(): CanvasTexture {
  return paint(256, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#2b4372');
    sky.addColorStop(1, '#0b1428');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 256);
    const moon = ctx.createRadialGradient(170, 70, 0, 170, 70, 120);
    moon.addColorStop(0, 'rgba(235, 240, 255, 1)');
    moon.addColorStop(0.12, 'rgba(220, 230, 255, 0.9)');
    moon.addColorStop(0.3, 'rgba(160, 185, 240, 0.35)');
    moon.addColorStop(1, 'rgba(120, 150, 220, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    for (let i = 0; i < 6; i += 1) ctx.fillRect(i * 50, 0, 3, 256);
  });
}

export function clockTexture(): CanvasTexture {
  return paint(256, 256, (ctx) => {
    ctx.fillStyle = '#e9e3d2';
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d1b18';
    for (let i = 0; i < 12; i += 1) {
      ctx.save();
      ctx.translate(128, 128);
      ctx.rotate((i * Math.PI) / 6);
      ctx.fillRect(-4, -112, 8, i % 3 === 0 ? 26 : 14);
      ctx.restore();
    }
    const hand = (angle: number, length: number, width: number) => {
      ctx.save();
      ctx.translate(128, 128);
      ctx.rotate(angle);
      ctx.fillRect(-width / 2, -length, width, length + 12);
      ctx.restore();
    };
    hand(((4 + 47 / 60) * Math.PI) / 6, 62, 10);
    hand((47 * Math.PI) / 30, 92, 6);
    const glass = ctx.createLinearGradient(0, 0, 256, 256);
    glass.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
    glass.addColorStop(0.5, 'rgba(120, 100, 60, 0.25)');
    glass.addColorStop(1, 'rgba(60, 40, 20, 0.45)');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function screenTexture(rand: Rand): CanvasTexture {
  return paint(128, 96, (ctx) => {
    ctx.fillStyle = '#0e1a14';
    ctx.fillRect(0, 0, 128, 96);
    const glow = ctx.createRadialGradient(64, 48, 0, 64, 48, 70);
    glow.addColorStop(0, 'rgba(70, 140, 100, 0.35)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 96);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    for (let y = 0; y < 96; y += 3) ctx.fillRect(0, y, 128, 1);
    speckle(ctx, rand, 128, 96, 300, ['rgba(120,200,150,0.2)'], 1);
  });
}
