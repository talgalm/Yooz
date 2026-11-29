import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  Scene,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  type CanvasTexture,
  type Material,
} from 'three';
import { seededRandom } from '../../utils/arGame';
import { CABINETS, CABINET_CENTER_X, CABINET_FRONT_Z, CABINET_HEIGHT_M, ROOM, isWalkable } from '../../utils/worldLayout';
import {
  beamTexture,
  ceilingTexture,
  clockTexture,
  cobwebTexture,
  corkTexture,
  dustTexture,
  floorTexture,
  folderCoverTexture,
  glowTexture,
  grimeTexture,
  insidePageTexture,
  nightWindowTexture,
  paperTexture,
  raysTexture,
  repeating,
  screenTexture,
  signTexture,
  sparkleTexture,
  wallTexture,
  wantedTexture,
  type Rand,
  type WorldLabels,
} from './worldTextures';

export const REVEAL_RISE_S = 0.6;
export const REVEAL_FLY_S = 0.85;
export const REVEAL_OPEN_AT_S = 1.5;
export const REVEAL_OPEN_S = 0.65;
export const REVEAL_STAMP_AT_S = 2.2;
export const REVEAL_DONE_AT_S = 4.2;
const DRAWER_OPEN_S = 0.8;
const DRAWER_AJAR_M = 0.035;
const DRAWER_TRAVEL_M = 0.42;
const COVER_OPEN_RAD = 2.55;
const MOTE_COUNT = 650;
const BURST_COUNT = 70;
const BURST_LIFE_S = 1.4;
const MAX_PIXEL_RATIO = 1.75;
const FLASHLIGHT_INTENSITY = 13;
const GLINT_PERIOD_S = 2.6;
const GLINT_FLASH_S = 0.5;
const PORTRAIT_FOV = 80;
const LANDSCAPE_FOV = 62;
const DOC_WIDTH = 0.4;
const DOC_HEIGHT = 0.3;

export type WorldPick = { kind: 'cabinet' } | { kind: 'folder' } | { kind: 'floor'; x: number; z: number };
export type WorldTarget = 'cabinet' | 'folder';

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface WorldScene {
  camera: PerspectiveCamera;
  setPose: (x: number, y: number, z: number, orientation: { x: number; y: number; z: number; w: number }) => void;
  resize: (width: number, height: number) => void;
  update: (time: number, dt: number) => void;
  render: () => void;
  pick: (x: number, y: number) => WorldPick | null;
  screenOf: (target: WorldTarget) => ScreenPoint | null;
  openDrawer: (time: number) => void;
  startReveal: (time: number) => void;
  revealAge: (time: number) => number;
  dispose: () => void;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

export function createWorldScene(canvas: HTMLCanvasElement, labels: WorldLabels): WorldScene {
  const rand: Rand = seededRandom(47);
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: CanvasTexture[] = [];
  const geo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const mat = <T extends Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const tex = (t: CanvasTexture): CanvasTexture => {
    textures.push(t);
    return t;
  };

  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  scene.fog = new FogExp2(0x0b0e15, 0.075);
  renderer.setClearColor(0x0b0e15);
  const camera = new PerspectiveCamera(LANDSCAPE_FOV, 1, 0.05, 40);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const wood = mat(new MeshStandardMaterial({ color: 0x5b4330, roughness: 0.82 }));
  const woodLight = mat(new MeshStandardMaterial({ color: 0x7a6047, roughness: 0.75 }));
  const woodDark = mat(new MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.8 }));
  const cabinetMetal = mat(new MeshStandardMaterial({ color: 0x6a7570, roughness: 0.55, metalness: 0.5 }));
  const cabinetSlot = mat(new MeshBasicMaterial({ color: 0x050505 }));
  const handleMetal = mat(new MeshStandardMaterial({ color: 0xb8b3a6, roughness: 0.35, metalness: 0.9 }));
  const barMetal = mat(new MeshStandardMaterial({ color: 0x2a2e31, roughness: 0.42, metalness: 0.85 }));
  const cardboard = mat(new MeshStandardMaterial({ color: 0x9a7246, roughness: 0.95 }));
  const cardboardDark = mat(new MeshStandardMaterial({ color: 0x7d5a35, roughness: 0.95 }));
  const beige = mat(new MeshStandardMaterial({ color: 0xb1a894, roughness: 0.6 }));
  const blackPlastic = mat(new MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.5 }));
  const fabric = mat(new MeshStandardMaterial({ color: 0x575c49, roughness: 1 }));
  const whiteLabel = mat(new MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.9 }));
  const ceramic = mat(new MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.4 }));
  const redPhone = mat(new MeshStandardMaterial({ color: 0x6b1a14, roughness: 0.45 }));
  const typewriterGreen = mat(new MeshStandardMaterial({ color: 0x2d3a32, roughness: 0.5, metalness: 0.3 }));
  const enamel = mat(new MeshStandardMaterial({ color: 0x2e4636, roughness: 0.45, metalness: 0.3, side: DoubleSide }));
  const manila = [0xc4a466, 0xb89a5c, 0xcfb27a, 0xa8905a, 0xbfa070].map((color) => mat(new MeshStandardMaterial({ color, roughness: 0.9 })));
  const paperMats = [0, 1, 2].map(() => mat(new MeshStandardMaterial({ map: tex(paperTexture(rand)), roughness: 0.95, side: DoubleSide })));

  const add = (mesh: Mesh, parent: Object3D = scene, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, material: Material | Material[], x: number, y: number, z: number, parent: Object3D = scene, cast = true) => {
    const mesh = new Mesh(geo(new BoxGeometry(w, h, d)), material);
    mesh.position.set(x, y, z);
    return add(mesh, parent, cast);
  };
  const cylinder = (rTop: number, rBottom: number, h: number, material: Material, x: number, y: number, z: number, parent: Object3D = scene, segments = 16) => {
    const mesh = new Mesh(geo(new CylinderGeometry(rTop, rBottom, h, segments)), material);
    mesh.position.set(x, y, z);
    return add(mesh, parent);
  };
  const plane = (w: number, h: number, material: Material, x: number, y: number, z: number, parent: Object3D = scene) => {
    const mesh = new Mesh(geo(new PlaneGeometry(w, h)), material);
    mesh.position.set(x, y, z);
    return add(mesh, parent, false);
  };

  const roomWidth = ROOM.maxX - ROOM.minX;
  const roomDepth = ROOM.maxZ - ROOM.minZ;
  const roomCenterZ = (ROOM.maxZ + ROOM.minZ) / 2;
  const floorBase = tex(floorTexture(rand));
  const floor = plane(roomWidth, roomDepth, mat(new MeshStandardMaterial({ map: tex(repeating(floorBase, roomWidth / 1.2, roomDepth / 1.2)), roughness: 0.78 })), 0, 0, roomCenterZ);
  floor.rotation.x = -Math.PI / 2;
  floor.userData.kind = 'floor';
  const grime = plane(roomWidth, roomDepth, mat(new MeshStandardMaterial({ map: tex(grimeTexture(rand)), transparent: true, depthWrite: false, roughness: 1 })), 0, 0.003, roomCenterZ);
  grime.rotation.x = -Math.PI / 2;
  grime.receiveShadow = true;
  grime.userData.kind = 'floor';
  const ceilingBase = tex(ceilingTexture(rand));
  const ceiling = plane(roomWidth, roomDepth, mat(new MeshStandardMaterial({ map: tex(repeating(ceilingBase, roomWidth / 2.4, roomDepth / 2.4)), roughness: 0.95 })), 0, ROOM.height, roomCenterZ);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.userData.kind = 'none';
  const wallBase = tex(wallTexture(rand));
  const wallMaterial = (length: number) => mat(new MeshStandardMaterial({ map: tex(repeating(wallBase, length / 4, 1)), roughness: 0.92 }));
  const walls: Array<[number, number, number, number, number]> = [
    [roomWidth, 0, ROOM.minZ, 0, 1],
    [roomWidth, 0, ROOM.maxZ, Math.PI, 1],
    [roomDepth, ROOM.minX, roomCenterZ, Math.PI / 2, 0],
    [roomDepth, ROOM.maxX, roomCenterZ, -Math.PI / 2, 0],
  ];
  for (const [length, x, z, ry] of walls) {
    const wall = plane(length, ROOM.height, wallMaterial(length), x, ROOM.height / 2, z);
    wall.rotation.y = ry;
    const base = box(length, 0.12, 0.025, woodDark, x, 0.06, z, scene, false);
    base.rotation.y = ry;
    base.translateZ(0.012);
  }

  const door = new Group();
  door.position.set(-0.6, 0, ROOM.maxZ - 0.03);
  scene.add(door);
  box(1.1, 0.08, 0.08, woodDark, 0, 2.18, 0, door);
  box(0.08, 2.2, 0.08, woodDark, -0.55, 1.1, 0, door);
  box(0.08, 2.2, 0.08, woodDark, 0.55, 1.1, 0, door);
  box(1.0, 2.12, 0.045, wood, 0, 1.06, -0.01, door);
  box(0.5, 0.4, 0.05, mat(new MeshStandardMaterial({ color: 0x1a2432, roughness: 0.65 })), 0, 1.6, -0.012, door);
  box(0.12, 0.03, 0.05, handleMetal, 0.36, 1.0, -0.04, door);

  const windowCenter = new Vector3(-1.0, 2.35, ROOM.minZ + 0.012);
  const windowWidth = 1.1;
  const windowHeight = 0.74;
  plane(windowWidth, windowHeight, mat(new MeshBasicMaterial({ map: tex(nightWindowTexture()), fog: false })), windowCenter.x, windowCenter.y, windowCenter.z);
  box(windowWidth + 0.12, 0.06, 0.08, barMetal, windowCenter.x, windowCenter.y + windowHeight / 2 + 0.03, windowCenter.z + 0.02, scene, false);
  box(windowWidth + 0.12, 0.08, 0.14, barMetal, windowCenter.x, windowCenter.y - windowHeight / 2 - 0.04, windowCenter.z + 0.05, scene, false);
  box(0.06, windowHeight, 0.08, barMetal, windowCenter.x - windowWidth / 2 - 0.03, windowCenter.y, windowCenter.z + 0.02, scene, false);
  box(0.06, windowHeight, 0.08, barMetal, windowCenter.x + windowWidth / 2 + 0.03, windowCenter.y, windowCenter.z + 0.02, scene, false);
  const windowBarGeometry = geo(new CylinderGeometry(0.014, 0.014, windowHeight, 8));
  for (let i = 1; i < 7; i += 1) {
    const bar = add(new Mesh(windowBarGeometry, barMetal));
    bar.position.set(windowCenter.x - windowWidth / 2 + (i * windowWidth) / 7, windowCenter.y, windowCenter.z + 0.05);
  }
  box(windowWidth, 0.03, 0.03, barMetal, windowCenter.x, windowCenter.y, windowCenter.z + 0.05);

  const moonSource = new Vector3(-1.35, 3.05, ROOM.minZ - 1.4);
  const moon = new SpotLight(0x9fb6ff, 95, 18, 0.5, 0.2, 1.6);
  moon.position.copy(moonSource);
  moon.target.position.set(0.25, 0, -6.4);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 0.5;
  moon.shadow.camera.far = 16;
  moon.shadow.bias = -0.0006;
  scene.add(moon, moon.target);
  const shadowMask = mat(new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  const maskSpan = 3;
  const maskZ = ROOM.minZ - 0.05;
  const maskPieces: Array<[number, number, number, number]> = [
    [maskSpan * 2, maskSpan, windowCenter.x, windowCenter.y + windowHeight / 2 + maskSpan / 2],
    [maskSpan * 2, maskSpan, windowCenter.x, windowCenter.y - windowHeight / 2 - maskSpan / 2],
    [maskSpan, windowHeight, windowCenter.x - windowWidth / 2 - maskSpan / 2, windowCenter.y],
    [maskSpan, windowHeight, windowCenter.x + windowWidth / 2 + maskSpan / 2, windowCenter.y],
  ];
  for (const [w, h, x, y] of maskPieces) {
    const piece = new Mesh(geo(new BoxGeometry(w, h, 0.02)), shadowMask);
    piece.position.set(x, y, maskZ);
    piece.castShadow = true;
    piece.userData.kind = 'none';
    scene.add(piece);
  }

  const corners = [
    new Vector3(windowCenter.x - windowWidth / 2, windowCenter.y + windowHeight / 2, windowCenter.z),
    new Vector3(windowCenter.x + windowWidth / 2, windowCenter.y + windowHeight / 2, windowCenter.z),
    new Vector3(windowCenter.x + windowWidth / 2, windowCenter.y - windowHeight / 2, windowCenter.z),
    new Vector3(windowCenter.x - windowWidth / 2, windowCenter.y - windowHeight / 2, windowCenter.z),
  ];
  const landing = corners.map((corner) => {
    const t = moonSource.y / (moonSource.y - corner.y);
    return new Vector3().subVectors(corner, moonSource).multiplyScalar(t).add(moonSource).setY(0.01);
  });
  const beamPositions: number[] = [];
  const beamUvs: number[] = [];
  for (let side = 0; side < 4; side += 1) {
    const a = corners[side];
    const b = corners[(side + 1) % 4];
    const c = landing[(side + 1) % 4];
    const d = landing[side];
    beamPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    beamUvs.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
  }
  const beamGeometry = geo(new BufferGeometry());
  beamGeometry.setAttribute('position', new BufferAttribute(new Float32Array(beamPositions), 3));
  beamGeometry.setAttribute('uv', new BufferAttribute(new Float32Array(beamUvs), 2));
  const beamMap = tex(beamTexture(rand));
  const beam = new Mesh(beamGeometry, mat(new MeshBasicMaterial({ map: beamMap, color: 0x8ea8ff, transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })));
  beam.userData.kind = 'none';
  scene.add(beam);
  const windowMid = new Vector3().addVectors(corners[0], corners[2]).multiplyScalar(0.5);
  const landingMid = landing.reduce((sum, point) => sum.add(point), new Vector3()).multiplyScalar(0.25);

  scene.add(new HemisphereLight(0x55648a, 0x18120c, 0.55));

  const lampAnchor = new Vector3(-0.4, ROOM.height, -4.9);
  const lamp = new Group();
  lamp.position.copy(lampAnchor);
  scene.add(lamp);
  cylinder(0.008, 0.008, 0.62, barMetal, 0, -0.31, 0, lamp, 6);
  const shade = new Mesh(geo(new CylinderGeometry(0.06, 0.27, 0.2, 28, 1, true)), enamel);
  shade.position.y = -0.7;
  add(shade, lamp);
  const bulbMaterial = mat(new MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc27a, emissiveIntensity: 2 }));
  const bulb = new Mesh(geo(new SphereGeometry(0.05, 16, 12)), bulbMaterial);
  bulb.position.y = -0.79;
  lamp.add(bulb);
  const bulbLight = new PointLight(0xffbf78, 3.2, 9, 1.7);
  bulbLight.position.set(lampAnchor.x, lampAnchor.y - 0.86, lampAnchor.z);
  scene.add(bulbLight);

  const flashlight = new SpotLight(0xfff0d8, FLASHLIGHT_INTENSITY, 15, 0.48, 0.7, 1.7);
  flashlight.position.set(0.12, -0.12, 0.05);
  flashlight.target.position.set(0, -0.08, -1);
  camera.add(flashlight, flashlight.target);

  const hole = plane(0.6, 0.6, mat(new MeshBasicMaterial({ color: 0x020202 })), -1.5, ROOM.height - 0.004, -3.6);
  hole.rotation.x = Math.PI / 2;
  hole.userData.kind = 'none';
  const fallenTile = box(0.6, 0.016, 0.6, mat(new MeshStandardMaterial({ color: 0x9a9585, roughness: 0.95 })), -1.3, 0.05, -3.95);
  fallenTile.rotation.set(0.12, 0.6, 0.05);

  const counter = new Group();
  counter.rotation.y = -Math.PI / 2;
  counter.position.set(0, 0, -5.3);
  scene.add(counter);
  box(3.8, 1.0, 0.6, wood, 2.1, 0.5, -3.3, counter);
  box(3.95, 0.05, 0.72, woodLight, 2.075, 1.025, -3.3, counter);
  for (let i = 0; i < 4; i += 1) box(0.85, 0.7, 0.012, woodDark, 0.65 + i * 0.95, 0.5, -2.995, counter, false);
  const monitor = new Group();
  monitor.position.set(3.0, 1.05, -3.35);
  monitor.rotation.y = 0.65;
  counter.add(monitor);
  box(0.2, 0.04, 0.2, beige, 0, 0.02, 0, monitor);
  box(0.42, 0.36, 0.4, beige, 0, 0.22, -0.02, monitor);
  const screenMaterial = mat(new MeshBasicMaterial({ map: tex(screenTexture(rand)) }));
  plane(0.3, 0.23, screenMaterial, 0, 0.23, 0.181, monitor);
  const phone = new Group();
  phone.position.set(1.45, 1.05, -3.2);
  phone.rotation.y = -0.4;
  counter.add(phone);
  box(0.2, 0.07, 0.22, redPhone, 0, 0.035, 0, phone);
  box(0.24, 0.045, 0.06, redPhone, 0, 0.095, -0.03, phone);
  cylinder(0.055, 0.055, 0.01, ceramic, 0, 0.074, 0.05, phone, 20);
  cylinder(0.04, 0.05, 0.03, handleMetal, 0.6, 1.065, -3.1, counter, 16);
  const bellTop = new Mesh(geo(new SphereGeometry(0.045, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), handleMetal);
  bellTop.position.set(0.6, 1.08, -3.1);
  add(bellTop, counter);
  cylinder(0.04, 0.035, 0.1, ceramic, 2.25, 1.1, -3.45, counter, 14);
  for (let i = 0; i < 5; i += 1) {
    const sheet = plane(0.21, 0.28, paperMats[i % 3], 1.9 + rand() * 0.8, 1.052 + i * 0.0015, -3.25 + (rand() - 0.5) * 0.25, counter);
    sheet.rotation.set(-Math.PI / 2, 0, (rand() - 0.5) * 1.2);
  }

  const chair = (x: number, z: number, ry: number, fallen: boolean) => {
    const group = new Group();
    group.position.set(x, 0, z);
    group.rotation.y = ry;
    scene.add(group);
    box(0.44, 0.05, 0.44, woodLight, 0, 0.46, 0, group);
    box(0.44, 0.42, 0.04, woodLight, 0, 0.72, -0.2, group);
    for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) box(0.035, 0.46, 0.035, woodDark, lx, 0.23, lz, group);
    if (fallen) {
      group.rotation.z = Math.PI / 2;
      group.position.y = 0.22;
    }
    return group;
  };
  chair(2.55, -2.3, -Math.PI / 2 + 0.25, false);
  chair(2.45, -5.95, 0.8, true);

  const desk = new Group();
  desk.position.set(1.3, 0, -0.7);
  scene.add(desk);
  box(1.6, 0.05, 0.8, wood, 1.8, 0.76, -6.2, desk);
  for (const [lx, lz] of [[1.05, -5.85], [1.05, -6.55]]) box(0.05, 0.74, 0.05, woodDark, lx, 0.37, lz, desk);
  box(0.42, 0.72, 0.76, wood, 2.35, 0.37, -6.2, desk);
  for (let i = 0; i < 3; i += 1) box(0.012, 0.18, 0.36, woodDark, 2.14, 0.6 - i * 0.22, -6.2, desk, false);
  const typewriter = new Group();
  typewriter.position.set(1.65, 0.785, -6.25);
  typewriter.rotation.y = 0.25;
  desk.add(typewriter);
  box(0.42, 0.1, 0.32, typewriterGreen, 0, 0.05, 0, typewriter);
  box(0.36, 0.06, 0.12, typewriterGreen, 0, 0.13, -0.08, typewriter);
  const roller = cylinder(0.025, 0.025, 0.44, blackPlastic, 0, 0.17, -0.1, typewriter, 12);
  roller.rotation.z = Math.PI / 2;
  for (let row = 0; row < 3; row += 1) box(0.3, 0.012, 0.03, ceramic, 0, 0.105 + row * 0.006, 0.05 + row * 0.04, typewriter, false);
  const lampBase = cylinder(0.07, 0.08, 0.02, enamel, 2.2, 0.795, -5.95, desk, 18);
  lampBase.rotation.z = 0.05;
  const lampArm = cylinder(0.01, 0.01, 0.42, handleMetal, 2.05, 0.83, -5.98, desk, 8);
  lampArm.rotation.set(0, 0.4, Math.PI / 2 - 0.12);
  const lampShade = new Mesh(geo(new CylinderGeometry(0.03, 0.1, 0.13, 20, 1, true)), enamel);
  lampShade.position.set(1.84, 0.86, -6.02);
  lampShade.rotation.set(0.3, 0, Math.PI / 2 + 0.4);
  add(lampShade, desk);
  for (let i = 0; i < 7; i += 1) {
    const onDesk = i < 4;
    const sheet = plane(0.21, 0.28, paperMats[i % 3], onDesk ? 1.4 + rand() * 0.6 : 0.6 + rand() * 1.4, onDesk ? 0.787 + i * 0.0015 : 0.006 + i * 0.0006, onDesk ? -6.0 - rand() * 0.35 : -5.4 + rand() * 0.6, desk);
    sheet.rotation.set(-Math.PI / 2, 0, rand() * Math.PI * 2);
  }

  const cell = new Group();
  scene.add(cell);
  const barGeometry = geo(new CylinderGeometry(0.018, 0.018, ROOM.height, 8));
  const cellX = -2.2;
  const cellZ = -6.0;
  for (let z = ROOM.minZ + 0.08; z <= cellZ; z += 0.15) {
    const bar = add(new Mesh(barGeometry, barMetal), cell);
    bar.position.set(cellX, ROOM.height / 2, z);
  }
  const doorHingeX = -2.5;
  const doorWidth = 0.8;
  for (let x = ROOM.minX + 0.08; x < doorHingeX - doorWidth - 0.02; x += 0.15) {
    const bar = add(new Mesh(barGeometry, barMetal), cell);
    bar.position.set(x, ROOM.height / 2, cellZ);
  }
  for (let x = doorHingeX + 0.15; x < cellX; x += 0.15) {
    const bar = add(new Mesh(barGeometry, barMetal), cell);
    bar.position.set(x, ROOM.height / 2, cellZ);
  }
  for (const y of [0.1, 1.15, 2.2, ROOM.height - 0.06]) {
    box(0.05, 0.05, cellZ - ROOM.minZ, barMetal, cellX, y, (cellZ + ROOM.minZ) / 2, cell);
    box(cellX - ROOM.minX, 0.05, 0.05, barMetal, (cellX + ROOM.minX) / 2, y, cellZ, cell);
  }
  const cellDoor = new Group();
  cellDoor.position.set(doorHingeX, 0, cellZ);
  cellDoor.rotation.y = 1.05;
  cell.add(cellDoor);
  const doorBarGeometry = geo(new CylinderGeometry(0.018, 0.018, 2.2, 8));
  for (let x = 0.05; x < doorWidth; x += 0.15) {
    const bar = add(new Mesh(doorBarGeometry, barMetal), cellDoor);
    bar.position.set(-x, 1.12, 0);
  }
  for (const y of [0.05, 1.12, 2.2]) box(doorWidth, 0.05, 0.05, barMetal, -doorWidth / 2, y, 0, cellDoor);
  box(0.06, 0.16, 0.08, barMetal, -doorWidth + 0.02, 1.0, 0, cellDoor);
  box(0.5, 0.06, 1.7, woodDark, -3.7, 0.46, -8.4, cell);
  box(0.46, 0.08, 1.6, fabric, -3.7, 0.53, -8.4, cell);
  for (const lz of [-7.65, -9.15]) box(0.05, 0.44, 0.05, barMetal, -3.55, 0.22, lz, cell);
  const bucket = cylinder(0.14, 0.11, 0.3, barMetal, -2.7, 0.15, -9.5, cell, 16);
  bucket.rotation.z = 0.08;

  const cabinetsGroup = new Group();
  cabinetsGroup.userData.kind = 'cabinet';
  scene.add(cabinetsGroup);
  const cabinetWidth = (CABINETS.maxX - CABINETS.minX) / 3;
  const cabinetDepth = CABINET_FRONT_Z - CABINETS.minZ - 0.02;
  const bodyZ = CABINET_FRONT_Z - cabinetDepth / 2;
  const drawerPitch = (CABINET_HEIGHT_M - 0.05) / 4;
  const drawerY = (index: number) => CABINET_HEIGHT_M - 0.035 - drawerPitch / 2 - index * drawerPitch;
  const targetDrawerIndex = 1;
  let targetDrawer = new Group();
  for (let c = 0; c < 3; c += 1) {
    const cx = CABINETS.minX + cabinetWidth * (c + 0.5);
    box(cabinetWidth - 0.04, CABINET_HEIGHT_M, cabinetDepth, cabinetMetal, cx, CABINET_HEIGHT_M / 2, bodyZ, cabinetsGroup);
    box(cabinetWidth - 0.03, 0.012, cabinetDepth + 0.01, mat(new MeshStandardMaterial({ color: 0x8f938a, roughness: 1 })), cx, CABINET_HEIGHT_M + 0.006, bodyZ, cabinetsGroup, false);
    for (let d = 0; d < 4; d += 1) {
      const isTarget = c === 1 && d === targetDrawerIndex;
      const y = drawerY(d);
      if (isTarget) {
        plane(cabinetWidth - 0.1, drawerPitch - 0.035, cabinetSlot, cx, y, CABINET_FRONT_Z + 0.002, cabinetsGroup);
        targetDrawer = new Group();
        targetDrawer.position.set(cx, y, CABINET_FRONT_Z + DRAWER_AJAR_M);
        targetDrawer.userData.kind = 'cabinet';
        cabinetsGroup.add(targetDrawer);
      }
      const holder = isTarget ? targetDrawer : cabinetsGroup;
      const ox = isTarget ? 0 : cx;
      const oy = isTarget ? 0 : y;
      const oz = isTarget ? 0 : CABINET_FRONT_Z;
      box(cabinetWidth - 0.08, drawerPitch - 0.03, 0.025, cabinetMetal, ox, oy, oz + 0.0125, holder);
      box(0.15, 0.024, 0.035, handleMetal, ox, oy + 0.04, oz + 0.04, holder);
      const card = plane(0.085, 0.04, whiteLabel, ox, oy + 0.1, oz + 0.026, holder);
      card.castShadow = false;
    }
  }
  const trayWidth = cabinetWidth - 0.12;
  const trayDepth = cabinetDepth - 0.06;
  const trayBottom = -(drawerPitch - 0.03) / 2 + 0.01;
  box(trayWidth, 0.01, trayDepth, cabinetMetal, 0, trayBottom, -trayDepth / 2, targetDrawer);
  box(0.01, drawerPitch - 0.06, trayDepth, cabinetMetal, -trayWidth / 2, trayBottom + (drawerPitch - 0.06) / 2, -trayDepth / 2, targetDrawer);
  box(0.01, drawerPitch - 0.06, trayDepth, cabinetMetal, trayWidth / 2, trayBottom + (drawerPitch - 0.06) / 2, -trayDepth / 2, targetDrawer);
  const folderGeometry = geo(new BoxGeometry(trayWidth - 0.03, 0.24, 0.006));
  const tabGeometry = geo(new BoxGeometry(0.08, 0.03, 0.006));
  const docSlot = 4;
  const folderGap = (trayDepth - 0.06) / 14;
  for (let i = 0; i < 14; i += 1) {
    if (i === docSlot) continue;
    const folder = add(new Mesh(folderGeometry, manila[i % manila.length]), targetDrawer);
    folder.position.set(0, trayBottom + 0.125, -0.05 - i * folderGap);
    folder.rotation.x = (rand() - 0.5) * 0.12;
    const tab = add(new Mesh(tabGeometry, manila[(i + 2) % manila.length]), targetDrawer);
    tab.position.set((rand() - 0.5) * (trayWidth - 0.15), trayBottom + 0.255, -0.05 - i * folderGap);
    tab.rotation.x = folder.rotation.x;
    if (i % 3 === 0) {
      const sheet = plane(trayWidth - 0.07, 0.04, paperMats[i % 3], 0, trayBottom + 0.25, -0.053 - i * folderGap, targetDrawer);
      sheet.rotation.x = folder.rotation.x;
    }
  }

  const docRed = mat(new MeshStandardMaterial({ color: 0xa3241d, roughness: 0.7, emissive: 0x3a0804, emissiveIntensity: 0.6 }));
  const coverFront = mat(new MeshStandardMaterial({ map: tex(folderCoverTexture(rand, labels)), roughness: 0.7, emissive: 0x2a0603, emissiveIntensity: 0.6 }));
  const pageFront = mat(new MeshStandardMaterial({ map: tex(insidePageTexture(rand, labels)), roughness: 0.92 }));
  const pageEdge = mat(new MeshStandardMaterial({ color: 0xe2d8bf, roughness: 0.95 }));
  const doc = new Group();
  const docRestY = trayBottom + DOC_HEIGHT / 2 + 0.055;
  doc.position.set(0, docRestY, -0.05 - docSlot * folderGap);
  doc.userData.kind = 'folder';
  targetDrawer.add(doc);
  box(DOC_WIDTH, DOC_HEIGHT, 0.004, docRed, 0, 0, -0.008, doc);
  box(DOC_WIDTH - 0.02, DOC_HEIGHT - 0.02, 0.01, [pageEdge, pageEdge, pageEdge, pageEdge, pageFront, pageEdge], 0, 0, 0, doc);
  const coverPivot = new Group();
  coverPivot.position.set(DOC_WIDTH / 2, 0, 0.008);
  doc.add(coverPivot);
  box(DOC_WIDTH, DOC_HEIGHT, 0.004, [docRed, docRed, docRed, docRed, coverFront, docRed], -DOC_WIDTH / 2, 0, 0, coverPivot);
  box(0.11, 0.035, 0.012, docRed, DOC_WIDTH / 2 - 0.08, DOC_HEIGHT / 2 + 0.017, -0.002, doc);
  const docHit = new Mesh(geo(new BoxGeometry(trayWidth, 0.22, 0.16)), mat(new MeshBasicMaterial({ visible: false })));
  docHit.position.set(0, DOC_HEIGHT / 2 - 0.05, 0);
  doc.add(docHit);
  const halo = new Sprite(mat(new SpriteMaterial({ map: tex(glowTexture('255, 186, 90')), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })));
  halo.scale.setScalar(0.62);
  halo.position.set(0, DOC_HEIGHT / 2 + 0.02, 0.01);
  doc.add(halo);
  const glint = new Sprite(mat(new SpriteMaterial({ map: tex(sparkleTexture()), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })));
  glint.visible = false;
  scene.add(glint);
  const drawerTop = (drawerPitch - 0.03) / 2;
  const leakMaterial = mat(new MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false }));
  const leak = new Mesh(geo(new PlaneGeometry(cabinetWidth - 0.12, 0.016)), leakMaterial);
  leak.position.set(CABINET_CENTER_X, drawerY(targetDrawerIndex) + drawerTop + 0.009, CABINET_FRONT_Z + 0.004);
  leak.userData.kind = 'none';
  scene.add(leak);
  const leakGlow = new Sprite(mat(new SpriteMaterial({ map: tex(glowTexture('255, 150, 60')), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })));
  leakGlow.scale.set(0.6, 0.16, 1);
  leakGlow.position.set(CABINET_CENTER_X, leak.position.y, CABINET_FRONT_Z + 0.05);
  scene.add(leakGlow);
  const drawerGlow = new PointLight(0xffb066, 0, 1.6, 2);
  drawerGlow.position.set(0, 0.2, -0.15);
  targetDrawer.add(drawerGlow);

  const cabinetHit = new Mesh(geo(new BoxGeometry(CABINETS.maxX - CABINETS.minX + 0.1, CABINET_HEIGHT_M + 0.3, cabinetDepth + 0.3)), mat(new MeshBasicMaterial({ visible: false })));
  cabinetHit.position.set(CABINET_CENTER_X, CABINET_HEIGHT_M / 2, bodyZ + 0.1);
  cabinetsGroup.add(cabinetHit);

  const signMesh = plane(2.0, 0.5, mat(new MeshStandardMaterial({ map: tex(signTexture(rand, labels)), roughness: 0.6, metalness: 0.2 })), CABINET_CENTER_X - 0.15, 2.45, ROOM.minZ + 0.03);
  signMesh.rotation.z = -0.06;
  box(2.04, 0.54, 0.02, woodDark, CABINET_CENTER_X - 0.15, 2.45, ROOM.minZ + 0.015, scene, false).rotation.z = -0.06;

  for (let i = 0; i < 7; i += 1) {
    const stackX = 2.75 + (i % 3) * 0.42;
    const level = Math.floor(i / 3);
    const archive = new Group();
    archive.position.set(stackX + (rand() - 0.5) * 0.05, level * 0.31, ROOM.minZ + 0.32 + (rand() - 0.5) * 0.06);
    archive.rotation.y = (rand() - 0.5) * 0.25;
    scene.add(archive);
    box(0.4, 0.29, 0.34, i % 2 ? cardboard : cardboardDark, 0, 0.145, 0, archive);
    box(0.42, 0.05, 0.36, cardboard, 0, 0.29, 0, archive);
    plane(0.14, 0.08, whiteLabel, 0, 0.16, 0.171, archive);
  }
  for (const [x, z, ry] of [[-1.7, -7.6, 0.4], [3.4, -7.9, -0.3]]) {
    const loose = new Group();
    loose.position.set(x, 0, z);
    loose.rotation.y = ry;
    scene.add(loose);
    box(0.4, 0.29, 0.34, cardboardDark, 0, 0.145, 0, loose);
    const lid = box(0.42, 0.05, 0.36, cardboard, 0.12, 0.05, 0.22, loose);
    lid.rotation.set(0.1, 0.5, 0.2);
  }

  const corkZ = -3.6;
  const cork = plane(1.3, 0.85, mat(new MeshStandardMaterial({ map: tex(corkTexture(rand)), roughness: 1 })), ROOM.minX + 0.015, 1.65, corkZ);
  cork.rotation.y = Math.PI / 2;
  box(0.008, 0.9, 1.36, woodDark, ROOM.minX + 0.004, 1.65, corkZ, scene, false);
  const pin = geo(new SphereGeometry(0.012, 8, 6));
  const pinMaterial = mat(new MeshStandardMaterial({ color: 0xb3261e, roughness: 0.4 }));
  for (let i = 0; i < 3; i += 1) {
    const poster = plane(0.27, 0.36, mat(new MeshStandardMaterial({ map: tex(wantedTexture(rand, labels)), roughness: 0.95 })), ROOM.minX + 0.022, 1.66 + (rand() - 0.5) * 0.1, corkZ - 0.42 + i * 0.42);
    poster.rotation.set(0, Math.PI / 2, (rand() - 0.5) * 0.12);
    const head = add(new Mesh(pin, pinMaterial));
    head.position.set(ROOM.minX + 0.03, poster.position.y + 0.16, poster.position.z);
  }
  const clock = cylinder(0.19, 0.19, 0.04, woodDark, ROOM.maxX - 0.03, 2.45, -7.6, scene, 32);
  clock.rotation.z = Math.PI / 2;
  const clockFace = plane(0.34, 0.34, mat(new MeshStandardMaterial({ map: tex(clockTexture()), transparent: true, roughness: 0.4 })), ROOM.maxX - 0.052, 2.45, -7.6);
  clockFace.rotation.y = -Math.PI / 2;

  const bin = new Mesh(geo(new CylinderGeometry(0.16, 0.13, 0.38, 18, 1, true)), mat(new MeshStandardMaterial({ color: 0x3d4a44, roughness: 0.6, metalness: 0.5, side: DoubleSide })));
  bin.position.set(-1.9, 0.16, -1.9);
  bin.rotation.set(0, 0.7, Math.PI / 2);
  add(bin);
  const crumple = geo(new IcosahedronGeometry(0.045, 0));
  for (let i = 0; i < 6; i += 1) {
    const ball = add(new Mesh(crumple, paperMats[i % 3]));
    ball.position.set(-1.65 + rand() * 0.6, 0.04, -1.75 + (rand() - 0.5) * 0.5);
    ball.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  }
  for (let i = 0; i < 34; i += 1) {
    let spot = { x: ROOM.minX + 0.5 + rand() * (roomWidth - 1), z: ROOM.minZ + 0.5 + rand() * (roomDepth - 1) };
    for (let tries = 0; tries < 6 && !isWalkable(spot, 0.1); tries += 1) spot = { x: ROOM.minX + 0.5 + rand() * (roomWidth - 1), z: ROOM.minZ + 0.5 + rand() * (roomDepth - 1) };
    const sheet = plane(0.21, 0.28, paperMats[i % 3], spot.x, 0.005 + i * 0.0003, spot.z);
    sheet.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.08, 0, rand() * Math.PI * 2);
    sheet.receiveShadow = true;
  }

  const webMaterial = (hubX: number, hubY: number) => mat(new MeshStandardMaterial({ map: tex(cobwebTexture(rand, hubX, hubY)), transparent: true, depthWrite: false, side: DoubleSide, roughness: 1, color: 0xdedcd2, emissive: 0x2a2a28 }));
  const cornerWeb = (cx: number, cz: number, size: number, top = ROOM.height) => {
    const dx = cx < 0 ? 1 : -1;
    const dz = cz < -5 ? 1 : -1;
    const web = plane(size, size, webMaterial(0.5, 0.04), cx + dx * size * 0.33, top - size * 0.42, cz + dz * size * 0.33);
    web.rotation.order = 'YXZ';
    web.rotation.y = Math.atan2(dx, dz);
    web.rotation.x = -0.45;
    web.userData.kind = 'none';
    return web;
  };
  cornerWeb(ROOM.minX, ROOM.minZ, 1.5);
  cornerWeb(ROOM.maxX, ROOM.minZ, 1.3);
  cornerWeb(ROOM.minX, ROOM.maxZ, 1.2);
  cornerWeb(ROOM.maxX, ROOM.maxZ, 1.4);
  const cabinetWeb = plane(0.7, 0.7, webMaterial(0.15, 0.08), CABINETS.maxX - 0.2, CABINET_HEIGHT_M + 0.28, ROOM.minZ + 0.25);
  cabinetWeb.rotation.set(-0.75, 0, 0);
  cabinetWeb.userData.kind = 'none';
  const barsWeb = plane(0.9, 0.9, webMaterial(0.12, 0.08), cellX + 0.01, ROOM.height - 0.5, cellZ - 0.5);
  barsWeb.rotation.y = Math.PI / 2;
  barsWeb.userData.kind = 'none';
  const deskWeb = plane(0.5, 0.5, webMaterial(0.1, 0.1), 2.35, 0.45, -7.23);
  deskWeb.rotation.y = 0.4;
  deskWeb.userData.kind = 'none';
  const strandPositions: number[] = [];
  for (let i = 0; i < 8; i += 1) {
    const sx = ROOM.minX + 0.4 + rand() * (roomWidth - 0.8);
    const sz = ROOM.minZ + 0.4 + rand() * (roomDepth - 0.8);
    const length = 0.25 + rand() * 0.6;
    strandPositions.push(sx, ROOM.height, sz, sx + (rand() - 0.5) * 0.08, ROOM.height - length, sz + (rand() - 0.5) * 0.08);
  }
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    strandPositions.push(lampAnchor.x + Math.cos(angle) * 0.26, lampAnchor.y - 0.79, lampAnchor.z + Math.sin(angle) * 0.26, lampAnchor.x + Math.cos(angle) * 0.6, ROOM.height, lampAnchor.z + Math.sin(angle) * 0.6);
  }
  const strandGeometry = geo(new BufferGeometry());
  strandGeometry.setAttribute('position', new BufferAttribute(new Float32Array(strandPositions), 3));
  const strands = new LineSegments(strandGeometry, mat(new LineBasicMaterial({ color: 0xbdbbb2, transparent: true, opacity: 0.2 })));
  scene.add(strands);

  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteColors = new Float32Array(MOTE_COUNT * 3);
  const moteHome = new Float32Array(MOTE_COUNT * 3);
  const motePhase = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i += 1) {
    const inBeam = i < MOTE_COUNT * 0.35;
    let x: number;
    let y: number;
    let z: number;
    if (inBeam) {
      const t = rand();
      x = windowMid.x + (landingMid.x - windowMid.x) * t + (rand() - 0.5) * 0.9;
      y = windowMid.y + (landingMid.y - windowMid.y) * t + (rand() - 0.5) * 0.5;
      z = windowMid.z + (landingMid.z - windowMid.z) * t + (rand() - 0.5) * 0.9;
    } else {
      x = ROOM.minX + 0.2 + rand() * (roomWidth - 0.4);
      y = 0.2 + rand() * (ROOM.height - 0.4);
      z = ROOM.minZ + 0.2 + rand() * (roomDepth - 0.4);
    }
    moteHome.set([x, y, z], i * 3);
    motePhase[i] = rand() * Math.PI * 2;
  }
  const moteGeometry = geo(new BufferGeometry());
  moteGeometry.setAttribute('position', new BufferAttribute(motePositions, 3));
  moteGeometry.setAttribute('color', new BufferAttribute(moteColors, 3));
  const motes = new Points(moteGeometry, mat(new PointsMaterial({ size: 0.02, map: tex(dustTexture()), vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true })));
  motes.frustumCulled = false;
  scene.add(motes);

  const burstPositions = new Float32Array(BURST_COUNT * 3);
  const burstVelocity = new Float32Array(BURST_COUNT * 3);
  const burstGeometry = geo(new BufferGeometry());
  burstGeometry.setAttribute('position', new BufferAttribute(burstPositions, 3));
  const burstMaterial = mat(new PointsMaterial({ size: 0.035, map: tex(glowTexture('255, 214, 120')), transparent: true, depthWrite: false, blending: AdditiveBlending, color: 0xffd27a, opacity: 0 }));
  const burst = new Points(burstGeometry, burstMaterial);
  burst.frustumCulled = false;
  scene.add(burst);
  const rays = new Sprite(mat(new SpriteMaterial({ map: tex(raysTexture()), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
  rays.visible = false;
  scene.add(rays);
  const flash = new PointLight(0xffd59a, 0, 3, 2);
  scene.add(flash);

  renderer.shadowMap.needsUpdate = true;

  let drawerOpenedAt = -1;
  let revealStart = -1;
  let detached = false;
  let burstAt = -1;
  const flyFrom = new Vector3();
  const flyFromQuat = new Quaternion();
  const scratch = new Vector3();
  const forward = new Vector3();
  const toMote = new Vector3();
  const beamAxis = new Vector3().subVectors(landingMid, windowMid);
  const beamLength = beamAxis.length();
  beamAxis.normalize();
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let viewWidth = 1;
  let viewHeight = 1;

  const kindOf = (object: Object3D | null): string | undefined => {
    for (let current = object; current; current = current.parent) {
      if (current.userData.kind) return current.userData.kind as string;
    }
    return undefined;
  };

  const docDistance = () => Math.min(1.15, Math.max(0.62, (DOC_WIDTH * 1.12) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)));

  return {
    camera,
    setPose(x, y, z, orientation) {
      camera.position.set(x, y, z);
      camera.quaternion.set(orientation.x, orientation.y, orientation.z, orientation.w);
    },
    resize(width, height) {
      viewWidth = Math.max(1, width);
      viewHeight = Math.max(1, height);
      renderer.setSize(viewWidth, viewHeight, false);
      camera.aspect = viewWidth / viewHeight;
      camera.fov = camera.aspect < 0.8 ? PORTRAIT_FOV : LANDSCAPE_FOV;
      camera.updateProjectionMatrix();
    },
    update(time, dt) {
      const flicker = Math.sin(time * 13) * 0.08 + Math.sin(time * 37.3) * 0.05;
      const dropout = Math.sin(time * 0.7) > 0.93 && Math.sin(time * 41) > 0 ? 0.25 : 1;
      bulbLight.intensity = 3.2 * (0.92 + flicker) * dropout;
      bulbMaterial.emissiveIntensity = 2 * (0.9 + flicker) * dropout;

      camera.getWorldDirection(forward);
      for (let i = 0; i < MOTE_COUNT; i += 1) {
        const phase = motePhase[i];
        const px = moteHome[i * 3] + Math.sin(time * 0.17 + phase) * 0.18;
        const py = moteHome[i * 3 + 1] + Math.sin(time * 0.11 + phase * 1.7) * 0.12;
        const pz = moteHome[i * 3 + 2] + Math.cos(time * 0.13 + phase * 0.6) * 0.18;
        motePositions[i * 3] = px;
        motePositions[i * 3 + 1] = py;
        motePositions[i * 3 + 2] = pz;
        toMote.set(px - camera.position.x, py - camera.position.y, pz - camera.position.z);
        const distance = toMote.length() || 1;
        const facing = toMote.dot(forward) / distance;
        const lit = smooth(0.86, 0.97, facing) * clamp01(1 - distance / 6.5);
        scratch.set(px - windowMid.x, py - windowMid.y, pz - windowMid.z);
        const along = scratch.dot(beamAxis);
        const off = scratch.addScaledVector(beamAxis, -along).length();
        const radius = 0.38 + 0.3 * clamp01(along / beamLength);
        const inBeam = along > 0 && along < beamLength ? 1 - smooth(radius * 0.55, radius, off) : 0;
        const twinkle = 0.75 + 0.25 * Math.sin(time * 2.3 + phase * 3);
        const brightness = (0.04 + 0.95 * Math.max(lit, inBeam * 0.85)) * twinkle;
        moteColors[i * 3] = brightness * 0.95;
        moteColors[i * 3 + 1] = brightness * 0.97;
        moteColors[i * 3 + 2] = brightness;
      }
      moteGeometry.attributes.position.needsUpdate = true;
      moteGeometry.attributes.color.needsUpdate = true;

      const openFor = drawerOpenedAt < 0 ? 0 : easeOutCubic(clamp01((time - drawerOpenedAt) / DRAWER_OPEN_S));
      targetDrawer.position.z = CABINET_FRONT_Z + DRAWER_AJAR_M + openFor * DRAWER_TRAVEL_M;
      const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
      drawerGlow.intensity = drawerOpenedAt < 0 ? 0.05 + pulse * 0.05 : 0.5 + pulse * 0.45;
      docRed.emissiveIntensity = 0.45 + pulse * 0.9;
      coverFront.emissiveIntensity = 0.3 + pulse * 0.6;
      halo.material.opacity = revealStart < 0 ? (drawerOpenedAt < 0 ? 0.25 : 0.55 + pulse * 0.35) : Math.max(0, halo.material.opacity - dt * 2);
      if (drawerOpenedAt >= 0 && time - drawerOpenedAt < DRAWER_OPEN_S + 0.1) renderer.shadowMap.needsUpdate = true;

      const leakTarget = drawerOpenedAt < 0 ? 0.75 + 0.25 * Math.sin(time * 2.1) : 0;
      leakMaterial.opacity += (leakTarget - leakMaterial.opacity) * Math.min(1, dt * 6);
      leak.visible = leakMaterial.opacity > 0.01;
      leakGlow.material.opacity = leakMaterial.opacity * 0.5;
      leakGlow.visible = leak.visible;

      const flashPhase = (time % GLINT_PERIOD_S) / GLINT_FLASH_S;
      const sparkle = flashPhase < 1 ? Math.sin(flashPhase * Math.PI) : 0;
      glint.visible = revealStart < 0 && sparkle > 0;
      if (glint.visible) {
        const settled = drawerOpenedAt >= 0 && time - drawerOpenedAt > DRAWER_OPEN_S;
        targetDrawer.updateMatrixWorld(true);
        if (settled) doc.localToWorld(glint.position.set(DOC_WIDTH / 2 - 0.06, DOC_HEIGHT / 2 + 0.035, 0.01));
        else targetDrawer.localToWorld(glint.position.set(0.12, drawerTop + 0.004, 0.03));
        glint.scale.setScalar(0.04 + 0.14 * sparkle);
        glint.material.opacity = sparkle;
        glint.material.rotation = time * 1.2;
      }

      if (revealStart >= 0) {
        const age = time - revealStart;
        flashlight.intensity = FLASHLIGHT_INTENSITY * (1 - 0.75 * smooth(0, REVEAL_RISE_S + REVEAL_FLY_S, age));
        if (age < REVEAL_RISE_S) {
          doc.position.y = docRestY + easeOutCubic(age / REVEAL_RISE_S) * 0.34;
        } else {
          if (!detached) {
            scene.attach(doc);
            flyFrom.copy(doc.position);
            flyFromQuat.copy(doc.quaternion);
            detached = true;
          }
          const k = easeInOut(clamp01((age - REVEAL_RISE_S) / REVEAL_FLY_S));
          scratch.copy(camera.position).addScaledVector(forward, docDistance());
          doc.position.lerpVectors(flyFrom, scratch, k);
          doc.position.y += Math.sin(k * Math.PI) * 0.12;
          doc.quaternion.slerpQuaternions(flyFromQuat, camera.quaternion, k);
          const openK = clamp01((age - REVEAL_OPEN_AT_S) / REVEAL_OPEN_S);
          coverPivot.rotation.y = easeOutBack(openK) * COVER_OPEN_RAD * (openK > 0 ? 1 : 0);
          if (age >= REVEAL_OPEN_AT_S && burstAt < 0) {
            burstAt = time;
            for (let i = 0; i < BURST_COUNT; i += 1) {
              burstPositions.set([doc.position.x, doc.position.y, doc.position.z], i * 3);
              const theta = rand() * Math.PI * 2;
              const lift = rand() * 2 - 1;
              const speed = 0.5 + rand() * 0.9;
              const ring = Math.sqrt(1 - lift * lift);
              burstVelocity.set([Math.cos(theta) * ring * speed, lift * speed + 0.4, Math.sin(theta) * ring * speed], i * 3);
            }
            rays.visible = true;
          }
        }
        if (burstAt >= 0) {
          const life = time - burstAt;
          const fade = clamp01(1 - life / BURST_LIFE_S);
          for (let i = 0; i < BURST_COUNT; i += 1) {
            burstVelocity[i * 3 + 1] -= 0.9 * dt;
            burstPositions[i * 3] += burstVelocity[i * 3] * dt;
            burstPositions[i * 3 + 1] += burstVelocity[i * 3 + 1] * dt;
            burstPositions[i * 3 + 2] += burstVelocity[i * 3 + 2] * dt;
          }
          burstGeometry.attributes.position.needsUpdate = true;
          burstMaterial.opacity = fade;
          flash.position.copy(doc.position).addScaledVector(forward, -0.25);
          flash.intensity = 2.5 * clamp01(1 - life / 0.9);
          rays.position.copy(doc.position).addScaledVector(forward, 0.06);
          rays.material.rotation += dt * 0.35;
          rays.material.opacity = Math.min(0.85, life * 2) * (0.85 + 0.15 * Math.sin(time * 3));
          rays.scale.setScalar(0.55 + Math.min(0.5, life * 0.7));
        }
      }
    },
    render() {
      renderer.render(scene, camera);
    },
    pick(x, y) {
      pointer.set((x / viewWidth) * 2 - 1, -(y / viewHeight) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(scene.children, true).filter((hit) => {
        const object = hit.object;
        if (!(object instanceof Mesh)) return false;
        const material = object.material as Material | Material[];
        const visible = Array.isArray(material) ? true : material.visible;
        return visible || Boolean(kindOf(object));
      });
      if (drawerOpenedAt >= 0 && hits.some((hit) => kindOf(hit.object) === 'folder')) return { kind: 'folder' };
      for (const hit of hits) {
        const kind = kindOf(hit.object);
        if (kind === 'none') continue;
        if (kind === 'folder') return drawerOpenedAt >= 0 ? { kind: 'folder' } : { kind: 'cabinet' };
        if (kind === 'cabinet') return { kind: 'cabinet' };
        return { kind: 'floor', x: hit.point.x, z: hit.point.z };
      }
      return null;
    },
    screenOf(target) {
      if (target === 'cabinet') scratch.set(CABINET_CENTER_X, CABINET_HEIGHT_M + 0.08, CABINET_FRONT_Z);
      else doc.localToWorld(scratch.set(0, DOC_HEIGHT / 2 + 0.04, 0));
      const inView = scratch.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
      scratch.project(camera);
      const x = ((scratch.x + 1) / 2) * viewWidth;
      const y = ((1 - scratch.y) / 2) * viewHeight;
      return { x, y, visible: inView && x > 0 && x < viewWidth && y > 0 && y < viewHeight };
    },
    openDrawer(time) {
      if (drawerOpenedAt < 0) drawerOpenedAt = time;
    },
    startReveal(time) {
      if (revealStart < 0) revealStart = time;
    },
    revealAge(time) {
      return revealStart < 0 ? -1 : time - revealStart;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
