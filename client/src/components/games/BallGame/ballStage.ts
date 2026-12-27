export const BALL_STAGE = { width: 390, height: 792, floor: 752, top: 72 } as const;

const DESKTOP_MIN_WIDTH = 768;
const MAX_WIDTH_SHARE = 0.92;
const PHONE_SIDE_WALL = 5;

export function ballStageScale(viewportWidth: number, viewportHeight: number): number | null {
  if (viewportWidth < DESKTOP_MIN_WIDTH) return null;
  const byHeight = (viewportHeight - BALL_STAGE.top) / BALL_STAGE.floor;
  const byWidth = (viewportWidth * MAX_WIDTH_SHARE) / BALL_STAGE.width;
  return Math.max(0.1, Math.min(byHeight, byWidth));
}

export function roomSideWall(viewportWidth: number, scale: number | null): number {
  if (scale === null) return PHONE_SIDE_WALL;
  const stageShare = (BALL_STAGE.width * scale * 100) / viewportWidth;
  return 50 - stageShare * (0.5 - PHONE_SIDE_WALL / 100);
}
