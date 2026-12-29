import { useEffect } from 'react';
import type { BrowserColors } from '../utils/browserColors';

const shown: BrowserColors[] = [];
let pageOwn: { body: string; metas: string[] } | null = null;

function themeColorMetas(): HTMLMetaElement[] {
  return Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
}

function paint(): void {
  const metas = themeColorMetas();
  if (!pageOwn) pageOwn = { body: document.body.style.backgroundColor, metas: metas.map((meta) => meta.content) };
  const current = shown[shown.length - 1];
  const { body, metas: ownMetas } = pageOwn;
  document.body.style.backgroundColor = current ? current.bottom : body;
  metas.forEach((meta, i) => { meta.content = current ? current.top : ownMetas[i]; });
}

export function useBrowserColors(colors: BrowserColors | null): void {
  const top = colors?.top;
  const bottom = colors?.bottom;

  useEffect(() => {
    if (!top || !bottom) return;
    const mine: BrowserColors = { top, bottom };
    shown.push(mine);
    paint();
    return () => {
      shown.splice(shown.indexOf(mine), 1);
      paint();
    };
  }, [top, bottom]);
}
