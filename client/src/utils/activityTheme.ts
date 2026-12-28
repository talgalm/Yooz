import { useMemo, useSyncExternalStore } from 'react';
import { activityPalette, type ActivityPalette } from './activityPalette';

const KEY = 'yooz_activity_theme';

export interface ActivityTheme {
  code: string;
  theme?: string;
  mainColor?: string;
}

let known: ActivityTheme | null = null;
const listeners = new Set<() => void>();

export function parseActivityTheme(raw: string | null): ActivityTheme | null {
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<ActivityTheme> | null;
    if (!saved || typeof saved.code !== 'string') return null;
    return {
      code: saved.code,
      ...(typeof saved.theme === 'string' && { theme: saved.theme }),
      ...(typeof saved.mainColor === 'string' && { mainColor: saved.mainColor }),
    };
  } catch {
    return null;
  }
}

function readStored(): ActivityTheme | null {
  try {
    return parseActivityTheme(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function activityThemeOf(code: string | null | undefined): ActivityTheme | null {
  if (!code) return null;
  if (!known) known = readStored();
  return known?.code === code ? known : null;
}

export function rememberActivityTheme(code: string | undefined, theme?: string | null, mainColor?: string | null): void {
  if (!code) return;
  const before = activityThemeOf(code);
  if (before && (before.theme ?? '') === (theme ?? '') && (before.mainColor ?? '') === (mainColor ?? '')) return;
  known = { code, ...(theme && { theme }), ...(mainColor && { mainColor }) };
  try {
    localStorage.setItem(KEY, JSON.stringify(known));
  } catch {
  }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function paletteOfActivity(code: string | null | undefined): ActivityPalette | null {
  const saved = activityThemeOf(code);
  return saved && activityPalette(saved.theme, { mainColor: saved.mainColor });
}

export function useKnownActivityPalette(code: string | null | undefined): ActivityPalette | null {
  const saved = useSyncExternalStore(subscribe, () => activityThemeOf(code), () => null);
  return useMemo(() => saved && activityPalette(saved.theme, { mainColor: saved.mainColor }), [saved]);
}
