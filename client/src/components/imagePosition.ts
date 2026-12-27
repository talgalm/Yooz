import type { CSSProperties } from 'react';

export const MAX_IMAGE_ZOOM = 3;

const POSITION_RE = /^(\d{1,3})% (\d{1,3})%(?: ([1-3](?:\.\d{1,2})?))?$/;

export interface ImageCrop {
  x: number;
  y: number;
  zoom: number;
}

export interface ImageRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

const CENTRE: ImageCrop = { x: 50, y: 50, zoom: 1 };

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function parseImagePosition(value: unknown): ImageCrop {
  const match = typeof value === 'string' ? POSITION_RE.exec(value.trim()) : null;
  if (!match) return CENTRE;
  const x = Number(match[1]);
  const y = Number(match[2]);
  if (x > 100 || y > 100) return CENTRE;
  return { x, y, zoom: clamp(Number(match[3] ?? 1), 1, MAX_IMAGE_ZOOM) };
}

export function formatImagePosition({ x, y, zoom }: ImageCrop): string {
  const position = `${Math.round(clamp(x, 0, 100))}% ${Math.round(clamp(y, 0, 100))}%`;
  const rounded = Math.round(clamp(zoom, 1, MAX_IMAGE_ZOOM) * 100) / 100;
  return rounded === 1 ? position : `${position} ${rounded}`;
}

export function imageCropStyle(value: unknown): CSSProperties | undefined {
  const { x, y, zoom } = parseImagePosition(value);
  if (x === 50 && y === 50 && zoom === 1) return undefined;
  const position = `${x}% ${y}%`;
  return {
    objectPosition: position,
    ...(zoom > 1 && { transform: `scale(${zoom})`, transformOrigin: position }),
  };
}

export function visibleRegion(
  imageWidth: number,
  imageHeight: number,
  frameAspect: number,
  value: unknown
): ImageRegion {
  if (!(imageWidth > 0 && imageHeight > 0 && frameAspect > 0)) {
    return { left: 0, top: 0, width: 1, height: 1 };
  }
  const { x, y, zoom } = parseImagePosition(value);
  const imageAspect = imageWidth / imageHeight;
  const width = (imageAspect > frameAspect ? frameAspect / imageAspect : 1) / zoom;
  const height = (imageAspect < frameAspect ? imageAspect / frameAspect : 1) / zoom;
  return { left: (1 - width) * (x / 100), top: (1 - height) * (y / 100), width, height };
}

export function moveRegion(value: unknown, region: ImageRegion, left: number, top: number): string {
  const crop = parseImagePosition(value);
  const percent = (offset: number, size: number, current: number) =>
    size > 0.999 ? current : (offset / (1 - size)) * 100;
  return formatImagePosition({
    zoom: crop.zoom,
    x: percent(left, region.width, crop.x),
    y: percent(top, region.height, crop.y),
  });
}
