import type { CSSProperties } from 'react';
import { parseGameDesign, shadeHex } from './gameDesign';
import type { SceneColouring, Tone } from './recolour';

export interface RayScene {
  image: string;
  art?: string;
  topGlow?: boolean;
  colouring?: SceneColouring;
  toneFor?: (chosen: Tone) => Tone;
}

export const TRUE_FALSE_INTRO_SCENE: RayScene = {
  image: '/images/true-false-scene-bg.png',
  art: '/images/true-false-intro-art.webp',
  topGlow: true,
};

export const TRIVIA_INTRO_SCENE: RayScene = {
  image: '/images/trivia-welcome-bg.png',
  art: '/images/trivia-intro-art.webp',
};

export const RAYS_PLAY_SCENE: RayScene = { image: '/images/true-false-play-bg.png' };

export const PUZZLE_INTRO_SCENE: RayScene = {
  image: '/images/puzzle-bg.png',
  art: '/images/puzzle-intro-art.webp',
};

export const PUZZLE_PLAY_SCENE: RayScene = { image: '/images/puzzle-rest-bg.png' };

export const ORDER_SCENE: RayScene = { image: '/images/order-bg.webp' };

const PLAY_SCENES: Record<string, RayScene> = {
  trueFalse: RAYS_PLAY_SCENE,
  trivia: RAYS_PLAY_SCENE,
  order: ORDER_SCENE,
  puzzle: PUZZLE_PLAY_SCENE,
};

export function rayColorOf(rawDesign: unknown): string | null {
  const background = parseGameDesign(rawDesign).background;
  return background?.kind === 'color' ? background.color : null;
}

export function playSceneOf(gameType: string | undefined): RayScene | null {
  return (gameType && PLAY_SCENES[gameType]) || null;
}

export function withBackdrop(style: CSSProperties, backdrop: string | null): CSSProperties {
  return backdrop ? ({ ...style, '--game-backdrop': backdrop } as CSSProperties) : style;
}

export function rayBackground(scene: RayScene, color: string, recolouredUrl: string | null): string {
  const glow = scene.topGlow
    ? [
        'radial-gradient(ellipse 95% 55% at 50% -8%, #ffffff29 0%, transparent 55%)',
        `radial-gradient(ellipse 120% 80% at 50% 0%, ${color}38 0%, transparent 50%)`,
      ]
    : [];
  const image = recolouredUrl ? [`url(${JSON.stringify(recolouredUrl)}) center center / cover no-repeat`] : [];
  return [...glow, ...image, shadeHex(color, -0.35)].join(', ');
}
