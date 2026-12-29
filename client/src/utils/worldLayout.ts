export interface FloorSpot {
  x: number;
  z: number;
}

export interface FloorRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const ROOM: FloorRect & { height: number } = { minX: -4, maxX: 4, minZ: -10, maxZ: 0, height: 3.2 };
export const EYE_HEIGHT_M = 1.6;
export const PLAYER_RADIUS_M = 0.35;

export const START: FloorSpot & { yaw: number } = { x: 1.4, z: -1, yaw: 0 };

export const COUNTER: FloorRect = { minX: 3, maxX: 3.6, minZ: -5.1, maxZ: -1.3 };
export const DESK: FloorRect = { minX: 2.3, maxX: 3.9, minZ: -7.3, maxZ: -6.5 };
export const CELL: FloorRect = { minX: -4, maxX: -2.2, minZ: -10, maxZ: -6 };
export const CABINETS: FloorRect = { minX: 0.84, maxX: 1.96, minZ: -10, maxZ: -9.36 };
export const FALLEN_CABINET_SPOT: FloorSpot & { yaw: number } = { x: 0.05, z: -9, yaw: 0.25 };
export const FALLEN_CABINET: FloorRect = { minX: -0.7, maxX: 0.68, minZ: -9.8, maxZ: -8.4 };
export const BOXES: FloorRect = { minX: 2.5, maxX: 4, minZ: -10, maxZ: -9.2 };

export const CABINET_CENTER_X = 1.4;
export const CABINET_FRONT_Z = CABINETS.maxZ;
export const CABINET_HEIGHT_M = 1.15;
export const CABINET_COUNT = 2;
export const DRAWERS_PER_CABINET = 3;
export const DRAWER_COUNT = CABINET_COUNT * DRAWERS_PER_CABINET;
export const CABINET_STAND: FloorSpot = { x: CABINET_CENTER_X, z: -7.9 };
export const CABINET_NEAR_M = 6;
export const CABINET_ARRIVE_M = 1.3;
export const WALK_DISTANCE_M = Math.hypot(CABINET_STAND.x - START.x, CABINET_STAND.z - START.z);

export const OBSTACLES: FloorRect[] = [COUNTER, DESK, CELL, CABINETS, FALLEN_CABINET, BOXES];

export function randomDrawer(random: () => number = Math.random): number {
  return Math.min(DRAWER_COUNT - 1, Math.floor(random() * DRAWER_COUNT));
}

function insideRect(spot: FloorSpot, rect: FloorRect, margin: number): boolean {
  return spot.x > rect.minX - margin && spot.x < rect.maxX + margin && spot.z > rect.minZ - margin && spot.z < rect.maxZ + margin;
}

export function isWalkable(spot: FloorSpot, margin = PLAYER_RADIUS_M): boolean {
  const inRoom = spot.x >= ROOM.minX + margin && spot.x <= ROOM.maxX - margin && spot.z >= ROOM.minZ + margin && spot.z <= ROOM.maxZ - margin;
  return inRoom && OBSTACLES.every((rect) => !insideRect(spot, rect, margin));
}

export function stepToward(from: FloorSpot, to: FloorSpot, maxStep: number, margin = PLAYER_RADIUS_M): FloorSpot {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return from;
  const scale = Math.min(1, maxStep / distance);
  const next = { x: from.x + dx * scale, z: from.z + dz * scale };
  if (isWalkable(next, margin)) return next;
  const slideX = { x: next.x, z: from.z };
  if (Math.abs(dx * scale) > 1e-6 && isWalkable(slideX, margin)) return slideX;
  const slideZ = { x: from.x, z: next.z };
  if (Math.abs(dz * scale) > 1e-6 && isWalkable(slideZ, margin)) return slideZ;
  return from;
}

const PATH_SAMPLE_M = 0.05;

export function lineIsClear(from: FloorSpot, to: FloorSpot, margin = PLAYER_RADIUS_M): boolean {
  const samples = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / PATH_SAMPLE_M));
  for (let i = 1; i <= samples; i += 1) {
    const t = i / samples;
    if (!isWalkable({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }, margin)) return false;
  }
  return true;
}

export function yawToward(from: FloorSpot, to: FloorSpot): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

export function movementScale(realMeters: number): number {
  return WALK_DISTANCE_M / Math.max(1, realMeters);
}

export function distanceBetween(a: FloorSpot, b: FloorSpot): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
