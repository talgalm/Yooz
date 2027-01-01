import { useEffect, useState } from 'react';
import { hexTone, recolourPixels } from '../utils/recolour';
import { rayBackground, type RayScene } from '../utils/sceneRays';

const MAX_SCENE_HEIGHT = 1536;
const SETTLE_MS = 150;

const recoloured = new Map<string, Promise<string>>();
let paintQueue: Promise<unknown> = Promise.resolve();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
}

async function paintScene(scene: RayScene, color: string): Promise<string> {
  const target = hexTone(color);
  if (!target) throw new Error(`Not a hex colour: ${color}`);
  const [image, art] = await Promise.all([loadImage(scene.image), scene.art ? loadImage(scene.art) : null]);
  const height = Math.min(MAX_SCENE_HEIGHT, image.naturalHeight);
  const width = Math.round((image.naturalWidth * height) / image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2d canvas');
  let artMask: Uint8ClampedArray | null = null;
  if (art) {
    context.drawImage(art, 0, 0, width, height);
    artMask = context.getImageData(0, 0, width, height).data;
    context.clearRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);
  const frame = context.getImageData(0, 0, width, height);
  recolourPixels(frame.data, scene.toneFor?.(target) ?? target, artMask, scene.colouring);
  context.putImageData(frame, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92));
  if (!blob) throw new Error('Could not encode the scene');
  return URL.createObjectURL(blob);
}

function sceneKey(scene: RayScene, color: string): string {
  return `${scene.image}|${color.toLowerCase()}`;
}

function recolouredScene(scene: RayScene, color: string): Promise<string> {
  const key = sceneKey(scene, color);
  const cached = recoloured.get(key);
  if (cached) return cached;
  const painting = paintQueue.then(() => paintScene(scene, color));
  paintQueue = painting.catch(() => undefined);
  recoloured.set(key, painting);
  painting.catch(() => recoloured.delete(key));
  return painting;
}

export type ScenePainting = { state: 'waiting' } | { state: 'failed' } | { state: 'ready'; url: string };

const WAITING: ScenePainting = { state: 'waiting' };

export function usePaintedScene(scene: RayScene, color: string | null): ScenePainting | null {
  const [painted, setPainted] = useState<{ key: string; painting: ScenePainting } | null>(null);
  const key = color ? sceneKey(scene, color) : null;

  useEffect(() => {
    if (!color) return;
    let live = true;
    const show = (painting: ScenePainting) => {
      if (live) setPainted({ key: sceneKey(scene, color), painting });
    };
    const paint = () =>
      recolouredScene(scene, color).then((url) => show({ state: 'ready', url }), () => show({ state: 'failed' }));
    const timer = recoloured.has(sceneKey(scene, color)) ? null : setTimeout(paint, SETTLE_MS);
    if (!timer) paint();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [scene, color]);

  if (!color) return null;
  return painted?.key === key ? painted.painting : WAITING;
}

export function useRayBackdrop(scene: RayScene, color: string | null): string | null {
  const painting = usePaintedScene(scene, color);
  if (!color) return null;
  return rayBackground(scene, color, painting?.state === 'ready' ? painting.url : null);
}
