export interface ScreenSize {
  width: number;
  height: number;
}

export interface ScreenFit {
  width: number;
  scale: number;
}

export const DESIGN_SCREEN: ScreenSize = { width: 390, height: 664 };
export const SMALLEST_SCALE = 0.65;

const FIRST_DESKTOP_WIDTH = 768;

export function fitToDesign(screen: ScreenSize): ScreenFit | null {
  const isPhoneHeldUpright = screen.width > 0 && screen.width < FIRST_DESKTOP_WIDTH && screen.height > screen.width;
  if (!isPhoneHeldUpright) return null;
  const wanted = Math.min(screen.width / DESIGN_SCREEN.width, screen.height / DESIGN_SCREEN.height);
  if (wanted >= 1) return null;
  const width = Math.round(screen.width / Math.max(wanted, SMALLEST_SCALE));
  return width > screen.width ? { width, scale: screen.width / width } : null;
}

export function viewportContent(fit: ScreenFit): string {
  const scale = fit.scale.toFixed(4);
  return `width=${fit.width}, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, user-scalable=no, viewport-fit=cover`;
}
