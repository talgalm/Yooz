import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, type BufferGeometry, type Material, type Mesh } from 'three';
import { seededRandom } from '../../utils/arGame';
import {
  CABINETS,
  CABINET_COUNT,
  CABINET_FRONT_Z,
  CABINET_HEIGHT_M,
  DRAWERS_PER_CABINET,
  FALLEN_CABINET_SPOT,
} from '../../utils/worldLayout';

export const CABINET_WIDTH = (CABINETS.maxX - CABINETS.minX) / CABINET_COUNT;
export const CABINET_DEPTH = CABINET_FRONT_Z - CABINETS.minZ - 0.02;
export const DRAWER_PITCH = (CABINET_HEIGHT_M - 0.05) / DRAWERS_PER_CABINET;
export const TRAY_WIDTH = CABINET_WIDTH - 0.12;
export const TRAY_DEPTH = CABINET_DEPTH - 0.06;
export const TRAY_BOTTOM = -(DRAWER_PITCH - 0.03) / 2 + 0.01;
export const FILES_PER_DRAWER = 14;
export const FILE_GAP = (TRAY_DEPTH - 0.06) / FILES_PER_DRAWER;
export const RED_FILE_SLOT = 4;
export const FIRST_FILE_Z = -0.05;
const DRAWER_TRAVEL_M = 0.42;
const SEARCHED_GAP_M = 0.03;
const DRAWER_EASE_RATE = 6.5;
const DRAWER_STILL_M = 0.0015;
const FILE_HEIGHT = 0.26;
const FLOOR_FILE_WIDTH = 0.34;
const FLOOR_FILE_DEPTH = 0.25;
const FLOOR_FILE_COUNT = 9;
const FLOOR_SHEET_COUNT = 7;
const MANILA = [0xc4a466, 0xb89a5c, 0xcfb27a, 0xa8905a, 0xbfa070];
const PAPER = 0xe8e0c8;

type Triple = [number, number, number];

export interface SceneKit {
  geo: <T extends BufferGeometry>(geometry: T) => T;
  mat: <T extends Material>(material: T) => T;
  batch: (mesh: InstancedMesh) => InstancedMesh;
  box: (w: number, h: number, d: number, material: Material | Material[], x: number, y: number, z: number, parent?: Object3D, cast?: boolean) => Mesh;
  plane: (w: number, h: number, material: Material, x: number, y: number, z: number, parent?: Object3D) => Mesh;
}

export interface CabinetSkin {
  metal: Material;
  handle: Material;
  label: Material;
  paper: Material[];
}

interface Drawer {
  group: Group;
  files: InstancedMesh;
  travel: number;
  goal: number;
}

export interface FilingCabinets {
  drawers: Group[];
  open: (index: number) => void;
  close: () => void;
  update: (dt: number) => boolean;
}

function createBoxPile(kit: SceneKit) {
  const parts: Array<{ matrix: Matrix4; color: number }> = [];
  const piece = new Object3D();
  return {
    put(base: Object3D, size: Triple, offset: Triple, color: number, tilt: Triple = [0, 0, 0]) {
      base.updateMatrixWorld(true);
      piece.position.set(...offset);
      piece.rotation.set(...tilt);
      piece.scale.set(...size);
      piece.updateMatrix();
      parts.push({ matrix: new Matrix4().multiplyMatrices(base.matrixWorld, piece.matrix), color });
    },
    build(parent: Object3D): InstancedMesh {
      const mesh = kit.batch(new InstancedMesh(kit.geo(new BoxGeometry(1, 1, 1)), kit.mat(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })), parts.length));
      parts.forEach((part, index) => {
        mesh.setMatrixAt(index, part.matrix);
        mesh.setColorAt(index, new Color(part.color));
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    },
  };
}

function drawerFiles(kit: SceneKit, parent: Object3D, seed: number, emptySlot: number, count = FILES_PER_DRAWER): InstancedMesh {
  const rand = seededRandom(seed);
  const pile = createBoxPile(kit);
  const slot = new Object3D();
  for (let i = 0; i < count; i += 1) {
    const lean = (rand() - 0.5) * 0.12;
    const tabX = (rand() - 0.5) * (TRAY_WIDTH - 0.15);
    if (i === emptySlot) continue;
    slot.position.set(0, TRAY_BOTTOM + 0.005 + FILE_HEIGHT / 2, FIRST_FILE_Z - i * FILE_GAP);
    slot.rotation.x = lean;
    pile.put(slot, [TRAY_WIDTH - 0.03, FILE_HEIGHT, 0.006], [0, 0, 0], MANILA[(i + seed) % MANILA.length]);
    pile.put(slot, [0.08, 0.03, 0.006], [tabX, FILE_HEIGHT / 2 + 0.01, 0], MANILA[(i + seed + 2) % MANILA.length]);
    if (i % 3 === 0) pile.put(slot, [TRAY_WIDTH - 0.07, 0.03, 0.002], [0, FILE_HEIGHT / 2 + 0.004, -0.006], PAPER);
  }
  return pile.build(parent);
}

function buildCabinet(kit: SceneKit, skin: CabinetSkin, slotBlack: Material, parent: Object3D): Group[] {
  const { box, plane } = kit;
  box(CABINET_WIDTH - 0.04, CABINET_HEIGHT_M, CABINET_DEPTH, skin.metal, 0, CABINET_HEIGHT_M / 2, -CABINET_DEPTH / 2, parent);
  return Array.from({ length: DRAWERS_PER_CABINET }, (_, index) => {
    const y = CABINET_HEIGHT_M - 0.035 - DRAWER_PITCH / 2 - index * DRAWER_PITCH;
    plane(CABINET_WIDTH - 0.1, DRAWER_PITCH - 0.035, slotBlack, 0, y, 0.002, parent);
    const drawer = new Group();
    drawer.position.set(0, y, 0);
    parent.add(drawer);
    box(CABINET_WIDTH - 0.08, DRAWER_PITCH - 0.03, 0.025, skin.metal, 0, 0, 0.0125, drawer);
    box(0.15, 0.024, 0.035, skin.handle, 0, 0.03, 0.04, drawer);
    plane(0.1, 0.05, skin.label, 0, 0.1, 0.026, drawer);
    const wall = DRAWER_PITCH - 0.06;
    box(TRAY_WIDTH, 0.01, TRAY_DEPTH, skin.metal, 0, TRAY_BOTTOM, -TRAY_DEPTH / 2, drawer);
    for (const side of [-1, 1]) box(0.01, wall, TRAY_DEPTH, skin.metal, (side * TRAY_WIDTH) / 2, TRAY_BOTTOM + wall / 2, -TRAY_DEPTH / 2, drawer);
    return drawer;
  });
}

function buildFallenCabinet(kit: SceneKit, skin: CabinetSkin, slotBlack: Material, scene: Object3D) {
  const rand = seededRandom(29);
  const fallen = new Group();
  fallen.userData.kind = 'fallen';
  fallen.position.set(FALLEN_CABINET_SPOT.x, 0, FALLEN_CABINET_SPOT.z);
  fallen.rotation.y = FALLEN_CABINET_SPOT.yaw;
  scene.add(fallen);
  const onItsSide = new Group();
  onItsSide.position.set(-CABINET_HEIGHT_M / 2, CABINET_WIDTH / 2 - 0.02, 0);
  onItsSide.rotation.z = -Math.PI / 2;
  fallen.add(onItsSide);
  const [ajar, spilled] = buildCabinet(kit, skin, slotBlack, onItsSide);
  ajar.position.z = 0.07;
  ajar.rotation.y = 0.05;
  spilled.position.z = DRAWER_TRAVEL_M + 0.04;
  spilled.rotation.x = 0.04;
  drawerFiles(kit, spilled, 5, RED_FILE_SLOT, 5);

  const pile = createBoxPile(kit);
  const file = new Object3D();
  for (let i = 0; i < FLOOR_FILE_COUNT; i += 1) {
    const spread = ((i + 0.4) / FLOOR_FILE_COUNT) ** 0.8;
    const angle = -0.15 + rand() * 1.9;
    const heap = 1 - spread;
    file.position.set(0.2 + Math.cos(angle) * spread * 0.34, 0.008 + heap * 0.12 * rand() + (FLOOR_FILE_COUNT - i) * 0.0045, 0.3 + Math.sin(angle) * spread * 0.62);
    file.rotation.set((rand() - 0.5) * (0.06 + heap * 0.7), rand() * Math.PI * 2, (rand() - 0.5) * (0.06 + heap * 0.7));
    const color = MANILA[i % MANILA.length];
    const spine = -FLOOR_FILE_DEPTH / 2;
    const wideOpen = i % 4 === 1;
    const lift = wideOpen ? 2.95 : 0.04 + rand() * 0.16;
    pile.put(file, [FLOOR_FILE_WIDTH, 0.003, FLOOR_FILE_DEPTH], [0, 0, 0], color);
    pile.put(file, [0.09, 0.003, 0.03], [(rand() - 0.5) * 0.2, 0, FLOOR_FILE_DEPTH / 2 + 0.012], color);
    pile.put(
      file,
      [FLOOR_FILE_WIDTH, 0.003, FLOOR_FILE_DEPTH],
      [0, 0.004 + (Math.sin(lift) * FLOOR_FILE_DEPTH) / 2, spine + (Math.cos(lift) * FLOOR_FILE_DEPTH) / 2],
      MANILA[(i + 1) % MANILA.length],
      [-lift, 0, 0],
    );
    pile.put(file, [0.29, 0.004, 0.21], [(rand() - 0.5) * 0.05, 0.004, 0.012 + rand() * 0.03], PAPER, [0, (rand() - 0.5) * 0.25, 0]);
  }
  pile.build(fallen);
  for (let i = 0; i < FLOOR_SHEET_COUNT; i += 1) {
    const spread = 0.4 + rand() * 0.7;
    const angle = -0.1 + rand() * 2.3;
    const sheet = kit.plane(0.21, 0.28, skin.paper[i % skin.paper.length], 0.14 + Math.cos(angle) * spread * 0.42, 0.007 + i * 0.0006, 0.36 + Math.sin(angle) * spread * 0.85, fallen);
    sheet.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.12, rand() * Math.PI * 2);
  }
}

export function buildFilingCabinets(kit: SceneKit, skin: CabinetSkin, scene: Object3D, hiddenDrawer: number): FilingCabinets {
  const { box, mat, plane } = kit;
  const slotBlack = mat(new MeshBasicMaterial({ color: 0x050505 }));
  const dust = mat(new MeshStandardMaterial({ color: 0x8f938a, roughness: 1 }));
  const row = new Group();
  row.userData.kind = 'cabinet';
  scene.add(row);
  const touch = mat(new MeshBasicMaterial({ visible: false }));
  const drawers: Drawer[] = [];
  for (let c = 0; c < CABINET_COUNT; c += 1) {
    const cabinet = new Group();
    cabinet.position.set(CABINETS.minX + CABINET_WIDTH * (c + 0.5), 0, CABINET_FRONT_Z);
    row.add(cabinet);
    box(CABINET_WIDTH - 0.03, 0.012, CABINET_DEPTH + 0.01, dust, 0, CABINET_HEIGHT_M + 0.006, -CABINET_DEPTH / 2, cabinet, false);
    for (const group of buildCabinet(kit, skin, slotBlack, cabinet)) {
      const index = drawers.length;
      group.userData.drawer = index;
      plane(CABINET_WIDTH, DRAWER_PITCH, touch, 0, 0, 0.06, group);
      const files = drawerFiles(kit, group, 11 + index, index === hiddenDrawer ? RED_FILE_SLOT : -1);
      files.visible = false;
      drawers.push({ group, files, travel: 0, goal: 0 });
    }
  }
  buildFallenCabinet(kit, skin, slotBlack, scene);

  const settle = (except: number) => drawers.forEach((drawer, index) => {
    if (index !== except && drawer.goal > SEARCHED_GAP_M) drawer.goal = SEARCHED_GAP_M;
  });

  return {
    drawers: drawers.map((drawer) => drawer.group),
    open(index) {
      settle(index);
      drawers[index].goal = DRAWER_TRAVEL_M;
    },
    close: () => settle(-1),
    update(dt) {
      let moving = false;
      for (const drawer of drawers) {
        const left = drawer.goal - drawer.travel;
        if (left === 0) continue;
        moving = true;
        drawer.travel = Math.abs(left) < DRAWER_STILL_M ? drawer.goal : drawer.travel + left * (1 - Math.exp(-DRAWER_EASE_RATE * dt));
        drawer.group.position.z = drawer.travel;
        drawer.files.visible = drawer.travel > SEARCHED_GAP_M + DRAWER_STILL_M;
      }
      return moving;
    },
  };
}
