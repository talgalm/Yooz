import { useLayoutEffect } from 'react';
import { fitToDesign, viewportContent, type ScreenFit, type ScreenSize } from '../utils/screenFit';

const TYPING = 'input, textarea, [contenteditable="true"]';

let screensShown = 0;
let ownContent: string | null = null;
let applied: ScreenFit | null = null;
let fittedFor: ScreenSize | null = null;
let ignoredByBrowser = false;

export function currentScreenScale(): number {
  return applied?.scale ?? 1;
}

function viewportMeta(): HTMLMetaElement | null {
  return document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
}

function heightWithBrowserBars(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height || window.innerHeight;
}

function deviceScreen(): ScreenSize {
  const scale = currentScreenScale();
  return { width: Math.round(document.documentElement.clientWidth * scale), height: Math.round(heightWithBrowserBars() * scale) };
}

function restore(): void {
  const meta = viewportMeta();
  if (meta && ownContent !== null) meta.content = ownContent;
  applied = null;
}

function giveUpIfIgnored(): void {
  if (!applied || Math.abs(document.documentElement.clientWidth - applied.width) <= 2) return;
  ignoredByBrowser = true;
  restore();
}

function fit(): void {
  const meta = viewportMeta();
  if (!meta || ignoredByBrowser) return;
  const screen = deviceScreen();
  const isSameScreen = fittedFor && Math.abs(fittedFor.width - screen.width) <= 2 && Math.abs(fittedFor.height - screen.height) <= 2;
  if (isSameScreen && applied) return;
  fittedFor = screen;
  const wanted = fitToDesign(screen);
  if (!wanted) {
    restore();
    return;
  }
  ownContent ??= meta.content;
  applied = wanted;
  meta.content = viewportContent(wanted);
  window.setTimeout(giveUpIfIgnored, 500);
}

function refit(): void {
  if (document.activeElement?.matches(TYPING)) return;
  fit();
}

export function useScreenFit(): void {
  useLayoutEffect(() => {
    screensShown += 1;
    fit();
    window.addEventListener('resize', refit);
    return () => {
      screensShown -= 1;
      window.removeEventListener('resize', refit);
      window.setTimeout(() => { if (screensShown === 0) restore(); }, 0);
    };
  }, []);
}
