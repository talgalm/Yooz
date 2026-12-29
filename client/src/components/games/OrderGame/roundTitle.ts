import type { CSSProperties } from 'react';

const CHARACTERS_AT_FULL_SIZE = 60;
const SMALLEST_TITLE = 0.66;

export function roundTitleScale(title: string): number {
  const scale = Math.sqrt(CHARACTERS_AT_FULL_SIZE / Math.max(title.trim().length, 1));
  return Math.max(SMALLEST_TITLE, Math.min(1, Number(scale.toFixed(2))));
}

export function roundTitleStyle(title: string): CSSProperties {
  return { '--round-title-scale': roundTitleScale(title) } as CSSProperties;
}
