// 코드로 만드는 3D 모델들. 1 단위 = 1m.
// 탈것은 +x가 앞, +y가 위, +z가 오른쪽이다.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const WHITE = 0xf7f8fa;
const GOLD = 0xd4a93a;
const CYAN = 0x35e6ff;

interface MatOpts {
  metal?: number;
  rough?: number;
  emissive?: number;
  opacity?: number;
  side?: THREE.Side;
  flat?: boolean; // 면마다 각지게 (바위)
  vertexColors?: boolean;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function std(color: number, o: MatOpts = {}) {
  const key = `${color}|${o.metal ?? 0}|${o.rough ?? 0.6}|${o.emissive ?? -1}|${o.opacity ?? 1}|${o.side ?? 0}|${o.flat ? 1 : 0}|${o.vertexColors ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      metalness: o.metal ?? 0,
      roughness: o.rough ?? 0.6,
      emissive: o.emissive ?? 0x000000,
      transparent: (o.opacity ?? 1) < 1,
      opacity: o.opacity ?? 1,
      side: o.side ?? THREE.FrontSide,
      flatShading: o.flat ?? false,
      vertexColors: o.vertexColors ?? false,
    });
    matCache.set(key, m);
  }
  return m;
}

interface PaintOpts {
  metal?: number;
  rough?: number;
  opacity?: number;
  side?: THREE.Side;
}

// 유광 도장: 색 위에 투명 코팅을 한 겹 올려 하늘과 태양이 선명하게 비친다
const paintCache = new Map<string, THREE.MeshPhysicalMaterial>();
export function paint(color: number, o: PaintOpts = {}) {
  const key = `${color}|${o.metal ?? 0}|${o.rough ?? 0.38}|${o.opacity ?? 1}|${o.side ?? 0}`;
  let m = paintCache.get(key);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({
      color,
      metalness: o.metal ?? 0,
      roughness: o.rough ?? 0.38,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      transparent: (o.opacity ?? 1) < 1,
      opacity: o.opacity ?? 1,
      side: o.side ?? THREE.FrontSide,
    });
    paintCache.set(key, m);
  }
  return m;
}

const glowCache = new Map<number, THREE.MeshBasicMaterial>();
export function glow(color: number) {
  let m = glowCache.get(color);
  if (!m) glowCache.set(color, (m = new THREE.MeshBasicMaterial({ color })));
  return m;
}

const white = () => std(WHITE, { metal: 0.15, rough: 0.3 });

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- 형상 도구

// 같은 재질의 조각들을 메시 하나로 합친다 (드로우콜을 줄이려고)
export class Parts {
  private byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(m: THREE.Material, ...geos: THREE.BufferGeometry[]) {
    const list = this.byMat.get(m);
    if (list) list.push(...geos);
    else this.byMat.set(m, geos);
    return this;
  }

  into<T extends THREE.Object3D>(parent: T) {
    for (const [m, list] of this.byMat) {
      const g = list.length > 1 ? mergeGeometries(list) : list[0];
      if (!g) throw new Error("모델 조각을 하나로 합치지 못했습니다");
      if (list.length > 1) list.forEach((x) => x.dispose());
      parent.add(mesh(g, m));
    }
    return parent;
  }
}

// 도형을 제자리에 옮겨 놓는다 (합치기 전에 위치·회전·크기를 형상에 굽는다)
export function place(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return g.applyMatrix4(
    new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), v(sx, sy, sz)),
  );
}
export const boxG = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const ballG = (r: number, seg = 16) => new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));

// 두 점을 잇는 캡슐. 양 끝 굵기가 달라도 되고(팔다리), wide로 옆으로 넓힐 수 있다(몸통)
function bone(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb = ra, wide = 1) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 3; k++) {
    const t = ((k / 3 - 1) * Math.PI) / 2;
    pts.push(new THREE.Vector2(Math.max(ra * Math.cos(t), 0), ra * Math.sin(t)));
  }
  for (let k = 0; k <= 3; k++) {
    const t = ((k / 3) * Math.PI) / 2;
    pts.push(new THREE.Vector2(Math.max(rb * Math.cos(t), 0), len + rb * Math.sin(t)));
  }
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return new THREE.LatheGeometry(pts, 10).applyMatrix4(new THREE.Matrix4().compose(a, q, v(1, 1, wide)));
}

// 두 마디(어깨→팔꿈치→손목)의 가운데 관절 위치. pole 쪽으로 굽는다
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const dist = Math.min(dir.length(), l1 + l2 - 1e-3);
  dir.normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const out = Math.sqrt(Math.max(l1 * l1 - along * along, 0));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return a.clone().addScaledVector(dir, along).addScaledVector(side, out);
}

// 조절점을 부드럽게 지나는 곡선 y = f(x)
function spline(keys: [number, number][]) {
  const n = keys.length;
  const slope = keys.map((_, i) => {
    const a = keys[Math.max(i - 1, 0)], b = keys[Math.min(i + 1, n - 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  return (x: number) => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (x > keys[i + 1][0]) i++;
    const [x0, y0] = keys[i], [x1, y1] = keys[i + 1];
    const h = x1 - x0, s = (x - x0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * h * slope[i] + (3 * s2 - 2 * s3) * y1 + (s3 - s2) * h * slope[i + 1];
  };
}

// 점 고리들을 차례로 이어 붙인 곡면 (loft). 고리마다 점 개수가 같아야 한다. 법선은 부드럽게 이어진다
export function strip(rings: THREE.Vector3[][], flip = false) {
  const n = rings.length, m = rings[0].length;
  const pos = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2);
  rings.forEach((ring, i) =>
    ring.forEach((p, j) => {
      pos.set([p.x, p.y, p.z], (i * m + j) * 3);
      uv.set([i / (n - 1), j / (m - 1)], (i * m + j) * 2);
    }),
  );
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = a + 1, c = a + m, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 길이(x) 방향으로 늘어놓은 오른쪽 절반 단면. 점은 [높이 y, 중심선에서의 거리 z]이고 용골 → 뱃전 → 윗면 중심 순서다
type P2 = [number, number];
interface Station {
  x: number;
  pts: P2[];
}

// 단면의 j0..j1 구간을 좌우 대칭 곡면으로 만든다. 구간을 나눠 만들면 그 경계가 각진 모서리가 된다
function loft(st: Station[], j0: number, j1: number) {
  const right = st.map((s) => s.pts.slice(j0, j1 + 1).map(([y, z]) => v(s.x, y, z)));
  const mirror = (p: THREE.Vector3) => v(p.x, p.y, -p.z);
  if (st.every((s) => s.pts[j1][1] < 1e-6)) {
    // 중심선에서 끝나면 좌우를 한 장으로 이어 가운데가 매끈하게
    return strip(right.map((r) => [...r, ...r.slice(0, -1).reverse().map(mirror)]), true);
  }
  const g = mergeGeometries([strip(right, true), strip(right.map((r) => r.map(mirror)), false)]);
  if (!g) throw new Error("단면을 곡면으로 잇지 못했습니다");
  return g;
}

// 단면 위 s번째 점(소수면 두 점 사이)을 표면 바깥으로 off만큼 띄운 점
function onSection(pts: P2[], s: number, off: number): P2 {
  const j = Math.min(Math.floor(s), pts.length - 2), f = s - j;
  const [y0, z0] = pts[j], [y1, z1] = pts[j + 1];
  const dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dy, dz) || 1;
  return [lerp(y0, y1, f) - (dz / len) * off, lerp(z0, z1, f) + (dy / len) * off];
}

// 선체 표면을 따라 흐르는 장식선·조명 띠. x0..x1 구간에서 단면의 across 위치들을 이어 붙이고 양 끝은 뾰족하게 모은다
function trim(st: Station[], x0: number, x1: number, across: [number, number][]) {
  const span = st.filter((s) => s.x >= x0 - 1e-6 && s.x <= x1 + 1e-6);
  const mid = across[Math.floor(across.length / 2)];
  const last = span.length - 1;
  return loft(
    span.map((s, i) => ({
      x: s.x,
      pts: across.map(([j, off]) => (i === 0 || i === last ? onSection(s.pts, mid[0], off * 0.5) : onSection(s.pts, j, off))),
    })),
    0,
    across.length - 1,
  );
}

// 단면 하나를 막는 평평한 뚜껑 (선미). facing이 -1이면 뒤(-x)를 본다
function cap(s: Station, facing: 1 | -1) {
  const ring = [...s.pts.map(([y, z]) => v(s.x, y, z)), ...s.pts.slice().reverse().map(([y, z]) => v(s.x, y, -z))];
  const cy = ring.reduce((a, p) => a + p.y, 0) / ring.length;
  const pos = [s.x, cy, 0, ...ring.flatMap((p) => [p.x, p.y, p.z])];
  const idx: number[] = [];
  for (let i = 1; i < ring.length; i++) idx.push(0, ...(facing < 0 ? [i, i + 1] : [i + 1, i]));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- 제트스키 + 라이더

export interface SkiStyle {
  deck: number;
  suit: number;
  helmet: number;
  visor: number;
  stripe: number;
}

export const PLAYER_STYLE: SkiStyle = { deck: WHITE, suit: WHITE, helmet: WHITE, visor: GOLD, stripe: GOLD };

export const RIVAL_STYLES: SkiStyle[] = [0xef4444, 0xf97316, 0x22c55e, 0xa855f7, 0x0ea5e9].map((c) => ({
  deck: c, suit: c, helmet: c, visor: 0x1b2430, stripe: WHITE,
}));

// 1인칭 카메라 자리와 바라보는 곳 (제트스키 기준 좌표). 핸들바 바로 뒤에서 뱃머리 너머를 본다
export const RIDER_EYE = new THREE.Vector3(-0.3, 1.46, 0);
export const RIDER_AIM = new THREE.Vector3(12, 0.35, 0);

// 선체 치수 곡선 (x: 선미 -1.85 → 뱃머리 +1.85)
const HULL = {
  beam: spline([[-1.85, 0.45], [-1.5, 0.5], [-0.7, 0.53], [0.1, 0.53], [0.7, 0.47], [1.2, 0.34], [1.55, 0.2], [1.78, 0.07], [1.85, 0.02]]),
  rail: spline([[-1.85, 0.2], [-0.4, 0.2], [0.5, 0.225], [1.2, 0.31], [1.85, 0.48]]), // 뱃전 높이: 뱃머리로 갈수록 들린다
  keel: spline([[-1.85, -0.18], [-0.5, -0.2], [0.5, -0.19], [1.0, -0.12], [1.4, 0.03], [1.68, 0.23], [1.85, 0.45]]),
  chineW: spline([[-1.85, 0.86], [0.5, 0.84], [1.3, 0.72], [1.85, 0.5]]),
  chineH: spline([[-1.85, 0.42], [0.5, 0.42], [1.3, 0.5], [1.85, 0.6]]),
  lip: spline([[-1.85, 0.035], [-1.38, 0.04], [-1.1, 0.1], [0.4, 0.11], [1.0, 0.08], [1.6, 0.04], [1.85, 0.01]]), // 뱃전 턱 높이
  well: spline([[-1.85, 0], [-1.42, 0], [-1.16, 1], [0.2, 1], [0.62, 0], [1.85, 0]]), // 발판이 파인 정도
  podTop: spline([[-1.42, 0.24], [-1.3, 0.36], [-1.15, 0.47], [-0.9, 0.5], [-0.15, 0.5], [0.1, 0.62], [0.28, 0.8], [0.42, 0.9], [0.56, 0.9], [0.78, 0.8], [1.05, 0.68], [1.35, 0.585], [1.62, 0.525], [1.85, 0.5]]),
  podBase: spline([[-1.42, 0], [-1.3, 0.16], [-1.1, 0.215], [-0.2, 0.215], [0.2, 0.28], [0.5, 0.36], [0.8, 0.42], [1.85, 0.42]]),
  podTopW: spline([[-1.42, 0], [-1.3, 0.11], [-1.1, 0.165], [-0.2, 0.165], [0.2, 0.19], [0.5, 0.2], [0.8, 0.23], [1.2, 0.185], [1.5, 0.115], [1.75, 0.04], [1.85, 0.01]]),
};

// 단면 점 번호: 용골 0 · 차인 3 · 뱃전 5~6 · 뱃전 턱 8 · 발판 9~10 · 몸체 어깨 12 · 윗면 중심 14
function hullSection(x: number): P2[] {
  const b = HULL.beam(x), r = HULL.rail(x), k = Math.min(HULL.keel(x), r - 0.02);
  const cz = b * HULL.chineW(x), cy = k + (r - k) * HULL.chineH(x);
  const sc = Math.min(1, b / 0.3); // 뱃머리에서는 뱃전 턱도 함께 좁아진다
  const lip = HULL.lip(x), wd = clamp01(HULL.well(x));
  const gy = r + lip; // 뱃전 윗면
  const fy = gy - wd * (lip + 0.045); // 발판 바닥
  const wellZ = b - (0.085 + 0.04 * wd) * sc;
  const top = Math.max(HULL.podTop(x), fy);
  const baseW = Math.min(Math.max(HULL.podBase(x), 0), wellZ);
  const topW = Math.min(Math.max(HULL.podTopW(x), 0), baseW * 0.85);
  const hs = clamp01((top - fy) / 0.15);
  return [
    [k, 0],
    [lerp(k, cy, 0.42), cz * 0.36],
    [lerp(k, cy, 0.8), cz * 0.74],
    [cy, cz],
    [lerp(cy, r, 0.55), lerp(cz, b, 0.72)],
    [r - 0.03, b],
    [r + 0.02, b],
    [r + lip * 0.8, b - 0.025 * sc],
    [gy, b - 0.085 * sc],
    [fy, wellZ],
    [fy, baseW],
    [lerp(fy, top, 0.5), lerp(baseW, topW, 0.55)],
    [top - 0.04 * hs, topW],
    [top - 0.01 * hs, topW * 0.55],
    [top, 0],
  ];
}

const SEAT = {
  w: spline([[-1.24, 0.05], [-1.16, 0.17], [-0.9, 0.2], [-0.78, 0.19], [-0.3, 0.18], [0.05, 0.15], [0.2, 0.12], [0.27, 0.05]]),
  top: spline([[-1.24, 0.5], [-1.16, 0.66], [-1.04, 0.715], [-0.9, 0.725], [-0.82, 0.71], [-0.74, 0.668], [-0.55, 0.655], [-0.2, 0.655], [0.0, 0.69], [0.15, 0.76], [0.27, 0.81]]),
};

function seatSection(x: number): P2[] {
  const w = SEAT.w(x), top = SEAT.top(x), base = Math.min(HULL.podTop(x) - 0.03, top - 0.02);
  return [
    [base, w * 1.02],
    [lerp(base, top, 0.62), w],
    [top - 0.03, w * 0.84],
    [top, w * 0.45],
    [top + 0.006, 0],
  ];
}

const GRIP = v(0.265, 0.99, 0.335);
// 장식선: 하늘빛만 비추는 순금속은 탁해 보여서, 색이 살아 있는 반금속 유광으로 칠한다
const trimPaint = (color: number) => paint(color, { metal: 0.45, rough: 0.28 }); // 오른쪽 손잡이 (왼쪽은 z 부호만 반대)

export function createJetSki(style: SkiStyle) {
  const group = new THREE.Group(); // 위치·방향·피치
  const lean = new THREE.Group(); // 코너링 롤
  group.add(lean);

  const hullPaint = paint(0x0b0d11, { rough: 0.3 });
  const deckPaint = paint(style.deck);
  const line = trimPaint(style.stripe);
  const matte = std(0x1c1f25, { rough: 0.92 });
  const seat = std(0x17191e, { rough: 0.68 });
  const rubber = std(0x0f1013, { rough: 0.85 });
  const steel = std(0x2b3038, { metal: 0.9, rough: 0.35 });
  const light = glow(CYAN);
  const hull = new Parts();

  const xs: number[] = [];
  for (let i = 0; i < 34; i++) xs.push(-1.85 + i * 0.1);
  xs.push(1.52, 1.6, 1.67, 1.73, 1.78, 1.82, 1.85);
  const st: Station[] = xs.map((x) => ({ x, pts: hullSection(x) }));

  // 선체: 검정 하부(V자 바닥 + 옆판) 위에 상판 색 갑판을 얹는다
  hull.add(hullPaint, loft(st, 0, 3), loft(st, 3, 6), cap(st[0], -1));
  hull.add(deckPaint, loft(st, 6, 8), loft(st, 8, 9), loft(st, 9, 10), loft(st, 10, 12), loft(st, 12, 14));
  // 미끄럼 방지 매트: 발판과 뒤 승선 발판
  hull.add(matte, trim(st, -1.12, 0.36, [[9.1, 0.004], [9.9, 0.004]]), trim(st, -1.8, -1.43, [[9.1, 0.004], [9.86, 0.004]]));
  // 뱃전을 한 바퀴 도는 장식선, 뱃머리 옆 라이트 띠, 후드 장식선과 통풍구
  hull.add(line, trim(st, -1.85, 1.85, [[5, 0], [5.25, 0.02], [5.75, 0.02], [6, 0]]));
  hull.add(line, place(boxG(0.03, 0.05, 0.9), -1.86, 0.195, 0));
  hull.add(line, trim(st, 0.25, 1.73, [[11.72, 0.006], [12, 0.008], [12.3, 0.006]]));
  hull.add(light, trim(st, 0.72, 1.73, [[4.3, 0.008], [4.82, 0.008]]));
  hull.add(matte, trim(st, 0.82, 1.4, [[12.45, 0.005], [13.5, 0.005]]));

  // 시트: 뒤가 한 단 높은 계단식
  const seatSt: Station[] = [];
  for (let i = 0; i <= 30; i++) {
    const x = -1.24 + (i * 1.51) / 30;
    seatSt.push({ x, pts: seatSection(x) });
  }
  // 시트 꼬리(뒤 덮개)는 상판 색, 앉는 자리는 검정
  hull.add(deckPaint, loft(seatSt.slice(0, 7), 0, 4));
  hull.add(seat, loft(seatSt.slice(6), 0, 4));
  hull.add(line, trim(seatSt, -0.93, 0.12, [[0.25, 0.004], [0.75, 0.006]]));

  // 계기판과 짧은 윈드스크린
  hull.add(rubber, place(boxG(0.05, 0.085, 0.2), 0.6, 0.945, 0, 0, 0, -0.6));
  for (const [dy, w] of [[0.02, 0.13], [0, 0.09], [-0.02, 0.05]]) {
    hull.add(light, place(boxG(0.006, 0.011, w), 0.574 + dy * 0.56, 0.955 + dy * 0.83, (0.13 - w) / 2, 0, 0, -0.6));
  }
  const screen: THREE.Vector3[][] = [];
  for (let i = 0; i <= 3; i++) {
    const f = i / 3, w = lerp(0.22, 0.16, f), row: THREE.Vector3[] = [];
    for (let j = -5; j <= 5; j++) {
      const q = (j / 5) ** 2;
      row.push(v(lerp(0.86, 0.73, f) - 0.12 * q, lerp(0.77, 0.985, f) - 0.03 * q * (1 - f), (w * j) / 5));
    }
    screen.push(row);
  }
  hull.add(paint(0x0a1826, { metal: 0.5, rough: 0.06, opacity: 0.5, side: THREE.DoubleSide }), strip(screen));

  // 조향축과 핸들바
  hull.add(steel, bone(v(0.44, 0.88, 0), v(0.375, 0.96, 0), 0.036, 0.03));
  hull.add(rubber, bone(v(0.362, 0.974, -0.085), v(0.362, 0.974, 0.085), 0.04));
  const bar = [0.4, 0.27, 0.13, 0, -0.13, -0.27, -0.4].map((z) => {
    const a = Math.abs(z);
    return v(a > 0.2 ? lerp(0.335, GRIP.x - 0.012, (a - 0.2) / 0.2) : lerp(0.362, 0.335, a / 0.2), a > 0.1 ? GRIP.y : 0.976, z);
  });
  hull.add(steel, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bar), 28, 0.014, 8));
  for (const s of [1, -1]) {
    hull.add(rubber, bone(v(GRIP.x + 0.008, GRIP.y, 0.265 * s), v(GRIP.x - 0.012, GRIP.y, 0.4 * s), 0.026));
    hull.add(line, place(ballG(0.03, 10), GRIP.x - 0.014, GRIP.y, 0.41 * s));
    hull.add(steel, bone(v(0.3, 0.985, 0.25 * s), v(GRIP.x + 0.05, GRIP.y - 0.012, 0.37 * s), 0.008)); // 레버
    hull.add(hullPaint, place(ballG(1, 14), 0.66, 0.845, 0.245 * s, 0, 0.35 * s, 0, 0.05, 0.036, 0.075)); // 사이드 미러
  }

  // 선미: 손잡이, 꼬리등, 제트 노즐
  const grab = [-0.16, -0.12, 0, 0.12, 0.16].map((z) => v(Math.abs(z) > 0.14 ? -1.29 : -1.37, Math.abs(z) > 0.14 ? 0.4 : 0.5, z));
  hull.add(line, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(grab), 16, 0.014, 6));
  hull.add(light, place(boxG(0.012, 0.03, 0.2), -1.345, 0.33, 0, 0, 0, 0.8));
  hull.add(steel, place(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 18), -1.88, -0.07, 0, 0, 0, Math.PI / 2));
  hull.add(light, place(new THREE.TorusGeometry(0.072, 0.013, 8, 22), -1.935, -0.07, 0, 0, Math.PI / 2, 0));
  for (const s of [1, -1]) hull.add(steel, place(boxG(0.55, 0.035, 0.03), -1.38, -0.03, 0.43 * s)); // 스폰슨
  hull.into(lean);

  const rider = createRider(style);
  lean.add(rider.body, rider.arms);
  // body: 1인칭에서 카메라를 가리는 머리·몸통·다리 (숨길 수 있게 따로 돌려준다)
  return { group, lean, body: rider.body };
}

function createRider(style: SkiStyle) {
  const suit = std(style.suit, { metal: 0.05, rough: 0.48 });
  const line = trimPaint(style.stripe);
  const gear = std(0x14161b, { metal: 0.1, rough: 0.55 });
  const core = new Parts(), arm = new Parts();

  // 앞으로 숙여 앉은 자세
  const hip = v(-0.5, 0.775, 0), mid = v(-0.378, 0.975, 0), chest = v(-0.215, 1.17, 0), headAt = v(-0.105, 1.385, 0);
  core.add(suit, bone(v(hip.x, hip.y, -0.075), v(hip.x, hip.y, 0.075), 0.118)); // 골반
  core.add(suit, bone(hip, mid, 0.118, 0.128, 1.22), bone(mid, chest, 0.128, 0.134, 1.36)); // 허리·가슴
  core.add(gear, bone(chest, headAt, 0.06)); // 목
  for (const s of [1, -1]) {
    // 옆선
    core.add(line, bone(v(hip.x, hip.y, 0.136 * s), v(mid.x, mid.y, 0.15 * s), 0.022), bone(v(mid.x, mid.y, 0.15 * s), v(chest.x, chest.y - 0.02, 0.172 * s), 0.022));

    const shoulder = v(-0.2, 1.158, 0.205 * s);
    const wrist = v(GRIP.x - 0.045, GRIP.y + 0.014, GRIP.z * s);
    const elbow = joint(shoulder, wrist, 0.29, 0.265, v(-0.1, -0.45, s));
    const out = v(0, 0.55, 0.83 * s);
    core.add(suit, place(ballG(0.074), shoulder.x, shoulder.y, shoulder.z), bone(shoulder, elbow, 0.064, 0.053));
    core.add(line, bone(shoulder.clone().addScaledVector(out, 0.056), elbow.clone().addScaledVector(out, 0.044), 0.015));
    arm.add(suit, bone(elbow, wrist, 0.053, 0.043));
    arm.add(line, bone(elbow.clone().lerp(wrist, 0.2).addScaledVector(out, 0.04), wrist.clone().addScaledVector(out, 0.031), 0.013));
    arm.add(gear, bone(wrist.clone().lerp(elbow, 0.1), v(GRIP.x - 0.008, GRIP.y + 0.012, GRIP.z * s), 0.05, 0.047)); // 장갑
    arm.add(gear, bone(v(GRIP.x, GRIP.y + 0.006, (GRIP.z - 0.042) * s), v(GRIP.x, GRIP.y + 0.006, (GRIP.z + 0.042) * s), 0.046));

    const hipJ = v(-0.47, 0.745, 0.1 * s);
    const ankle = v(-0.2, 0.275, 0.31 * s);
    const knee = joint(hipJ, ankle, 0.43, 0.43, v(1, 0.3, 0.35 * s));
    core.add(suit, bone(hipJ, knee, 0.094, 0.072), bone(knee, ankle, 0.068, 0.052));
    core.add(line, bone(hipJ.clone().addScaledVector(out, 0.08), knee.clone().addScaledVector(out, 0.062), 0.016));
    core.add(gear, place(ballG(0.062, 12), knee.x + 0.022, knee.y + 0.012, knee.z)); // 무릎 보호대
    core.add(gear, bone(knee.clone().lerp(ankle, 0.6), ankle, 0.06, 0.058), bone(ankle, v(0.04, 0.214, 0.325 * s), 0.058, 0.05)); // 부츠
  }

  // 풀페이스 헬멧
  const head = new THREE.Group();
  head.position.copy(headAt);
  head.rotation.z = -0.1;
  const helmet = paint(style.helmet);
  new Parts()
    .add(helmet, place(ballG(1, 28), 0, 0, 0, 0, 0, 0, 0.168, 0.152, 0.14))
    .add(helmet, place(ballG(1, 18), 0.07, -0.078, 0, 0, 0, 0, 0.122, 0.082, 0.12)) // 턱 보호대
    .add(paint(style.visor, { metal: 0.6, rough: 0.1 }), place(new THREE.SphereGeometry(1, 24, 10, Math.PI - 1.05, 2.1, 0.92, 0.72), 0, 0, 0, 0, 0, 0, 0.174, 0.157, 0.146))
    // 정수리를 넘어가는 띠: 구의 적도 띠를 옆으로 눕혀 헬멧 곡면에 붙인다
    .add(line, place(new THREE.SphereGeometry(1, 28, 3, 3.9, 2.95, Math.PI / 2 - 0.16, 0.32).rotateX(Math.PI / 2), 0, 0, 0, 0, 0, 0, 0.1705, 0.1545, 0.142))
    .into(head);

  const body = core.into(new THREE.Group());
  body.add(head);
  return { body, arms: arm.into(new THREE.Group()) };
}

// ---------------------------------------------------------------- 배

const NAVY = 0x10213f;
const glass = () => std(0x0d1b2a, { metal: 0.9, rough: 0.1 });

// 요트 선체: 뾰족하게 들린 뱃머리, 남색 하부 + 흰 상부 + 금색 선. y=0이 수면이고 x는 -0.48·len ~ +0.52·len
function yachtHull(parts: Parts, len: number, beam: number, deck: number, deckMat: THREE.Material) {
  const x0 = -len * 0.48, x1 = len * 0.52, at = (f: number) => lerp(x0, x1, f);
  const bw = spline([[x0, beam * 0.8], [at(0.25), beam], [at(0.58), beam], [at(0.8), beam * 0.68], [at(0.94), beam * 0.27], [x1, beam * 0.03]]);
  const dy = spline([[x0, deck], [at(0.5), deck], [at(0.82), deck * 1.14], [x1, deck * 1.4]]);
  const ky = spline([[x0, 0], [at(0.7), -0.012], [at(0.9), deck * 0.25], [x1, deck * 0.95]]);
  const st: Station[] = [];
  for (let i = 0; i <= 28; i++) {
    const x = at(i / 28), b = bw(x), d = dy(x), k = Math.min(ky(x), d - 0.012);
    const wl = lerp(k, d, 0.42), rim = 0.012 * Math.min(1, b / 0.04);
    st.push({ x, pts: [[k, 0], [lerp(k, wl, 0.6), b * 0.62], [wl, b * 0.9], [d, b], [d + 0.004, b - rim], [d + 0.007, 0]] });
  }
  parts.add(std(NAVY, { metal: 0.2, rough: 0.35 }), loft(st, 0, 2));
  parts.add(white(), loft(st, 2, 3), loft(st, 3, 4), cap(st[0], -1));
  parts.add(deckMat, loft(st, 4, 5));
  parts.add(trimPaint(GOLD), trim(st, x0, x1, [[2.8, 0.003], [3, 0.004]]));
  parts.add(glass(), trim(st, at(0.2), at(0.78), [[2.3, 0.002], [2.55, 0.002]]));
}

// 선실 한 층: 앞쪽이 비스듬히 누운 유선형 상자에 창문 띠를 두른다
function cabinTier(parts: Parts, x0: number, x1: number, y0: number, h: number, w: number, rake: number) {
  const st: Station[] = [];
  for (let i = 0; i <= 14; i++) {
    const x = lerp(x0, x1, i / 14), f = clamp01((x - (x1 - rake)) / rake);
    const ww = w * (1 - 0.68 * f ** 1.6), hh = h * (1 - 0.82 * f ** 1.4);
    st.push({ x, pts: [[y0, ww], [y0 + hh * 0.9, ww], [y0 + hh, ww - 0.008], [y0 + hh, 0]] });
  }
  parts.add(white(), loft(st, 0, 3), cap(st[0], -1), cap(st[14], 1));
  parts.add(glass(), trim(st, x0 + 0.02, x1 - 0.01, [[0.28, 0.002], [0.8, 0.002]]));
}

// 바람을 받아 볼록한 삼각 돛. 아래 변 foot[0]→foot[1], 꼭대기 head
function sail(foot: [THREE.Vector3, THREE.Vector3], head: THREE.Vector3, belly: number) {
  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, a = foot[0].clone().lerp(head, t), b = foot[1].clone().lerp(head, t), row: THREE.Vector3[] = [];
    for (let j = 0; j <= 4; j++) {
      const p = a.clone().lerp(b, j / 4);
      p.z += belly * Math.sin((j / 4) * Math.PI) * (1 - t * 0.8);
      row.push(p);
    }
    rings.push(row);
  }
  return strip(rings);
}

export function createSailYacht() {
  const parts = new Parts();
  yachtHull(parts, 0.95, 0.1, 0.115, std(0xc79a63, { rough: 0.75 }));
  cabinTier(parts, -0.2, 0.2, 0.12, 0.045, 0.058, 0.16);
  const spar = std(0xd8dde3, { metal: 0.8, rough: 0.3 });
  parts.add(spar, place(new THREE.CylinderGeometry(0.008, 0.01, 0.9, 8), 0.07, 0.56, 0));
  parts.add(spar, place(new THREE.CylinderGeometry(0.006, 0.006, 0.44, 6), -0.15, 0.24, 0, 0, 0, Math.PI / 2));
  const cloth = std(0xffffff, { rough: 0.9, side: THREE.DoubleSide });
  parts.add(cloth, sail([v(0.06, 0.25, 0), v(-0.36, 0.25, 0)], v(0.065, 0.99, 0), 0.05));
  parts.add(cloth, sail([v(0.47, 0.17, 0), v(0.1, 0.19, 0)], v(0.075, 0.93, 0), 0.045));
  parts.add(trimPaint(GOLD), place(ballG(0.014, 8), 0.07, 1.015, 0));
  return parts.into(new THREE.Group());
}

export function createSuperyacht() {
  const parts = new Parts();
  yachtHull(parts, 1.14, 0.135, 0.16, std(0xc79a63, { rough: 0.75 }));
  cabinTier(parts, -0.34, 0.33, 0.165, 0.08, 0.105, 0.22);
  cabinTier(parts, -0.28, 0.17, 0.25, 0.068, 0.088, 0.17);
  cabinTier(parts, -0.19, 0.03, 0.322, 0.044, 0.068, 0.1);
  // 층마다 뒤로 길게 뻗은 차양과 금색 테두리
  for (const [x, y, len, w] of [[-0.16, 0.249, 0.46, 0.24], [-0.15, 0.321, 0.34, 0.2], [-0.11, 0.369, 0.2, 0.156]]) {
    parts.add(white(), place(boxG(len, 0.007, w), x, y, 0));
    for (const s of [1, -1]) parts.add(trimPaint(GOLD), place(boxG(len, 0.009, 0.005), x, y, (w / 2) * s));
  }
  // 레이더 마스트
  for (const s of [1, -1]) parts.add(white(), place(boxG(0.014, 0.05, 0.012), -0.15, 0.398, 0.05 * s, 0, 0, 0.25));
  parts.add(white(), place(boxG(0.034, 0.009, 0.13), -0.158, 0.426, 0));
  for (const s of [1, -1]) parts.add(white(), place(ballG(0.016, 10), -0.158, 0.444, 0.034 * s));
  parts.add(std(0xd8dde3, { metal: 0.8 }), place(new THREE.CylinderGeometry(0.003, 0.004, 0.11, 6), -0.158, 0.485, 0));
  parts.add(trimPaint(GOLD), place(ballG(0.008, 8), -0.158, 0.542, 0));
  // 선미 수영장
  parts.add(std(0x2fd0e6, { emissive: 0x0a6a80, rough: 0.1, metal: 0.1 }), place(boxG(0.075, 0.004, 0.1), -0.44, 0.169, 0));
  return parts.into(new THREE.Group());
}

// ---------------------------------------------------------------- 레이스 소품

// 꼭짓점마다 색을 넣는다 (한 재질로 여러 색을 칠하려고)
function tint(g: THREE.BufferGeometry, colorAt: (x: number, y: number, z: number) => THREE.Color) {
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) colorAt(pos.getX(i), pos.getY(i), pos.getZ(i)).toArray(col, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// 코스 경계 부표: 주황 원뿔 몸통에 흰 반사 띠, 물에 잠기는 남색 부력통. 인스턴스 하나가 부표 하나.
// glow > 0이면 (노을·저녁 코스) 칠한 색 그대로 은은하게 빛나서 어두운 바다에서도 경계가 또렷하다
export function createBuoys(count: number, glow = 0) {
  const orange = new THREE.Color(0xff6a1f), band = new THREE.Color(0xf5f6f8), base = new THREE.Color(NAVY);
  const profile: [number, number, THREE.Color][] = [
    [0, -0.6, base], [0.7, -0.6, base], [0.98, -0.4, base], [1.02, -0.05, base], [0.98, 0.14, base],
    [0.84, 0.16, orange], [0.66, 0.95, orange], [0.66, 0.95, band], [0.585, 1.28, band], [0.585, 1.28, orange],
    [0.48, 1.72, orange], [0.43, 1.88, orange], [0.3, 2.0, orange], [0.14, 2.06, orange], [0, 2.07, orange],
  ];
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const col = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) profile[i % profile.length][2].toArray(col, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  if (glow <= 0) return new THREE.InstancedMesh(geo, std(0xffffff, { rough: 0.42, vertexColors: true }), count);
  // 발광에 꼭짓점 색을 곱한다 (주황 몸통은 주황으로, 흰 띠는 희게, 남색 부력통은 거의 빛나지 않는다)
  const lit = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, vertexColors: true, emissive: 0xffffff, emissiveIntensity: glow });
  lit.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;");
  };
  lit.customProgramCacheKey = () => "buoy-glow";
  return new THREE.InstancedMesh(geo, lit, count);
}

// 체크포인트 게이트: 물에 뜬 받침 위에 선 기둥 두 개와 그 사이 현수막. 기둥은 z = ±half에 선다.
// accent(띠)·lamp(꼭대기 등)는 게이트마다 따로 넘겨받아, 다음 게이트일 때 색을 바꿀 수 있게 한다
export function createGate(half: number, accent: THREE.Material, lamp: THREE.Material, banner: THREE.Material) {
  const parts = new Parts();
  const float = std(NAVY, { metal: 0.2, rough: 0.45 }), pole = paint(WHITE);
  for (const s of [1, -1]) {
    const z = half * s;
    parts.add(float, place(new THREE.CylinderGeometry(1.5, 1.7, 1.3, 20), 0, 0.05, z));
    parts.add(accent, place(new THREE.TorusGeometry(1.56, 0.17, 8, 24), 0, 0.62, z, Math.PI / 2));
    parts.add(pole, place(new THREE.CylinderGeometry(0.34, 0.52, 11.4, 16), 0, 6.3, z));
    for (const y of [2.4, 5.4, 8.4]) {
      const r = 0.55 - (y / 12) * 0.2;
      parts.add(accent, place(new THREE.CylinderGeometry(r, r + 0.03, 1.1, 16), 0, y, z));
    }
    parts.add(float, place(new THREE.CylinderGeometry(0.5, 0.42, 0.5, 16), 0, 12.1, z));
    parts.add(lamp, place(ballG(0.62, 16), 0, 12.75, z));
  }
  // 기둥 사이 가로대
  parts.add(float, place(boxG(0.3, 0.3, 2 * half), 0, 11.35, 0));
  const group = parts.into(new THREE.Group());
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2 * half - 1.4, 3.2), banner);
  flag.rotation.y = Math.PI / 2;
  flag.position.set(0, 9.55, 0);
  group.add(flag);
  return { group, flag };
}

export function createFish(color: number, size: number) {
  const parts = new Parts();
  const back = std(color, { metal: 0.3, rough: 0.25 });
  const belly = std(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.72).getHex(), { metal: 0.2, rough: 0.3 });
  const fin = std(new THREE.Color(color).multiplyScalar(0.72).getHex(), { metal: 0.2, rough: 0.4, side: THREE.DoubleSide });
  // 몸통: 주둥이는 뾰족하고 가운데가 통통하며 꼬리 자루로 갈수록 가늘다
  const tall = spline([[-0.78, 0.045], [-0.55, 0.1], [-0.15, 0.27], [0.2, 0.3], [0.52, 0.22], [0.72, 0.1], [0.8, 0.015]]);
  const st: Station[] = [];
  for (let i = 0; i <= 20; i++) {
    const x = -0.78 + (i * 1.58) / 20, h = tall(x), w = h * 0.52, c = 0.03 * Math.sin((x + 0.8) * 2);
    const pts: P2[] = [];
    for (let j = 0; j <= 8; j++) {
      const a = (j / 8 - 0.5) * Math.PI;
      pts.push([c + h * Math.sin(a), w * Math.cos(a)]);
    }
    pts[0][1] = pts[8][1] = 0;
    st.push({ x, pts });
  }
  parts.add(belly, loft(st, 0, 3));
  parts.add(back, loft(st, 3, 8));
  const flat = (pts: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
  parts.add(fin, flat([[-0.72, 0], [-1.2, 0.42], [-1.02, 0.02], [-1.2, -0.42]])); // 꼬리지느러미
  parts.add(fin, flat([[0.32, 0.27], [0.02, 0.56], [-0.34, 0.22]])); // 등지느러미
  parts.add(fin, flat([[-0.1, -0.24], [-0.3, -0.42], [-0.4, -0.2]]));
  for (const s of [1, -1]) {
    parts.add(fin, place(flat([[0, 0], [-0.3, 0.1], [-0.26, -0.12]]), 0.3, -0.08, 0.14 * s, 0.9 * s, 0.5 * s, 0)); // 가슴지느러미
    parts.add(white(), place(ballG(0.055, 10), 0.55, 0.07, 0.085 * s));
    parts.add(std(0x101418, { rough: 0.2 }), place(ballG(0.034, 8), 0.565, 0.07, 0.115 * s));
  }
  const g = parts.into(new THREE.Group());
  g.scale.setScalar(size);
  return g;
}

// ---------------------------------------------------------------- 풍경

// 울퉁불퉁한 덩어리 (수풀·바위 조각). 면이 각져 보이게 평면 셰이딩 재질과 함께 쓴다
export function lump(r: number, sx: number, sy: number, sz: number, rough: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 2.1 / r + seed) * Math.sin(y * 2.7 / r + seed * 1.7) * Math.sin(z * 2.3 / r + seed * 2.3)
      + 0.5 * Math.sin(x * 5.3 / r + seed * 3.1) * Math.sin(z * 4.7 / r + seed);
    const k = 1 + n * rough;
    pos.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
  }
  return g;
}

// 축을 중심으로 돌린 지형 (모래톱·바위 기둥). 반지름을 방향과 높이에 따라 흔들어 자연스럽게 만든다
function mound(profile: [number, number][], seg: number, wobble: (angle: number, f: number) => number) {
  const rings = profile.map(([r, y], i) => {
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, k = r * wobble(j === seg ? 0 : a, i / (profile.length - 1));
      row.push(v(Math.cos(a) * k, y, Math.sin(a) * k));
    }
    return row;
  });
  return strip(rings, true);
}

// trunkR: 줄기 굵기. 섬 보드 시설 그림(scripts/tiles)은 작게 찍혀도 보이도록 더 굵게 쓴다
export function islandPalm(trunks: Parts, leaves: Parts, x: number, z: number, y: number, h: number, rand: () => number, trunkR = 0.3) {
  const yaw = rand() * Math.PI * 2, bend = 1.5 + rand() * 3.5;
  const top = v(x + Math.cos(yaw) * bend, y + h, z + Math.sin(yaw) * bend);
  const curve = new THREE.QuadraticBezierCurve3(v(x, y - 1, z), v(x + Math.cos(yaw) * bend * 0.2, y + h * 0.6, z + Math.sin(yaw) * bend * 0.2), top);
  trunks.add(std(0x8a6a45, { rough: 0.9 }), new THREE.TubeGeometry(curve, 6, trunkR, 6));
  const dark = std(0x23803f, { rough: 0.8, side: THREE.DoubleSide }), bright = std(0x3fae4f, { rough: 0.8, side: THREE.DoubleSide });
  const count = 8;
  for (let i = 0; i < count; i++) {
    const len = 5 + rand() * 2.2, wid = 1.7, droop = 0.5 + rand() * 0.35, rise = 0.2 + rand() * 0.25;
    const rings: THREE.Vector3[][] = [];
    for (let k = 0; k <= 6; k++) {
      const u = k / 6, cx = len * (u - 0.1 * u * u), cy = len * (rise * u - droop * u * u);
      const hw = (wid / 2) * Math.sin(Math.PI * Math.min(u * 0.92 + 0.06, 1)) ** 0.7;
      rings.push([v(cx, cy - hw * 0.35, -hw), v(cx, cy, 0), v(cx, cy - hw * 0.35, hw)]);
    }
    leaves.add(i % 2 ? dark : bright, place(strip(rings), top.x, top.y, top.z, 0, (i / count) * Math.PI * 2 + rand() * 0.5, 0));
  }
}

function sandbar(parts: Parts, radius: number, height: number, rand: () => number, x = 0, z = 0) {
  const p1 = rand() * 6, p2 = rand() * 6;
  const sand = new THREE.Color(0xf6e2aa), wet = new THREE.Color(0xc9b27e);
  const geo = mound(
    [[1, -2.5], [0.93, -0.4], [0.84, 0.5], [0.66, height * 0.55], [0.4, height * 0.88], [0.15, height], [0, height]].map(([r, y]) => [r * radius, y] as [number, number]),
    28,
    (a) => 1 + 0.13 * Math.sin(a * 2 + p1) + 0.08 * Math.sin(a * 5 + p2),
  );
  tint(geo, (_x, y) => (y < 0.7 ? wet : sand));
  parts.add(std(0xffffff, { rough: 1, vertexColors: true }), place(geo, x, 0, z));
}

// 야자수가 우거진 모래섬
function palmIsland(rand: () => number) {
  const land = new Parts(), trunks = new Parts(), leaves = new Parts();
  sandbar(land, 46, 3.4, rand);
  const greens = [0x2f8f45, 0x3fa152, 0x27783a].map((c) => std(c, { rough: 0.9, flat: true }));
  // 가운데 언덕과 둘레의 수풀
  land.add(greens[0], place(lump(15 + rand() * 5, 1, 0.5 + rand() * 0.35, 1, 0.2, rand() * 9), (rand() - 0.5) * 8, 3, (rand() - 0.5) * 8));
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2, r = 6 + rand() * 14, s = 6 + rand() * 6;
    land.add(greens[i % 3], place(lump(s, 1, 0.5, 1, 0.22, i * 1.3 + rand() * 9), Math.cos(a) * r, 3 + s * 0.12, Math.sin(a) * r));
  }
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2, r = 9 + rand() * 20;
    islandPalm(trunks, leaves, Math.cos(a) * r, Math.sin(a) * r, 2.2, 10 + rand() * 6, rand);
  }
  const g = new THREE.Group();
  land.into(g);
  trunks.into(g);
  leaves.into(g);
  return g;
}

// 깎아지른 바위섬: 물가가 파이고 꼭대기에 수풀이 얹힌 석회암 기둥들
function rockIsland(rand: () => number) {
  const land = new Parts(), trunks = new Parts(), leaves = new Parts();
  const stone = std(0xffffff, { rough: 0.95, flat: true, vertexColors: true });
  const greens = [0x2f8f45, 0x3fa152, 0x27783a].map((c) => std(c, { rough: 0.9, flat: true }));
  const light = new THREE.Color(0xa59c8a), dark = new THREE.Color(0x5d574c), c = new THREE.Color();
  const towers = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < towers; i++) {
    const a = rand() * Math.PI * 2, d = i === 0 ? 0 : 16 + rand() * 16;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const r = (i === 0 ? 13 : 7) + rand() * 6, h = (i === 0 ? 50 : 22) + rand() * 30;
    const p1 = rand() * 6, p2 = rand() * 6, p3 = rand() * 6;
    const geo = mound(
      [[0.8, -3], [0.82, 0.6], [0.78, 1.8], [0.96, 4.5], [1.0, h * 0.3], [0.94, h * 0.55], [0.8, h * 0.78], [0.56, h * 0.93], [0.24, h], [0, h * 1.01]].map(([k, y]) => [k * r, y] as [number, number]),
      16,
      (ang, f) => 1 + 0.13 * Math.sin(ang * 3 + p1 + f * 4) + 0.08 * Math.sin(ang * 7 + p2 - f * 9) + 0.07 * Math.sin(f * 23 + p3 + ang),
    );
    tint(geo, (px, py, pz) => c.copy(dark).lerp(light, clamp01(0.25 + py / h) * (0.8 + 0.2 * Math.sin(px * 0.7 + pz * 0.9 + py * 0.5))));
    land.add(stone, place(geo, x, 0, z));
    // 꼭대기와 중턱의 수풀
    land.add(greens[i % 3], place(lump(r * 0.74, 1, 0.42, 1, 0.2, i * 2.1 + p1), x, h * 0.96, z));
    for (let k = 0; k < 3; k++) {
      const b = rand() * Math.PI * 2, hh = h * (0.45 + rand() * 0.35), s = r * (0.28 + rand() * 0.2);
      land.add(greens[(i + k + 1) % 3], place(lump(s, 1, 0.6, 1, 0.25, k + p2), x + Math.cos(b) * r * 0.82, hh, z + Math.sin(b) * r * 0.82));
    }
  }
  // 발치의 작은 모래톱과 야자수 몇 그루
  const a = rand() * Math.PI * 2;
  const bx = Math.cos(a) * 24, bz = Math.sin(a) * 24;
  sandbar(land, 20, 2, rand, bx, bz);
  for (let i = 0; i < 3; i++) islandPalm(trunks, leaves, bx + (rand() - 0.5) * 16, bz + (rand() - 0.5) * 16, 1.4, 9 + rand() * 5, rand);
  const g = new THREE.Group();
  land.into(g);
  trunks.into(g);
  leaves.into(g);
  return g;
}

// 먼 풍경용 섬 (반지름 약 45m). 야자수 모래섬과 바위섬이 섞여 나온다
export function createIsland(rand: () => number) {
  return rand() < 0.42 ? rockIsland(rand) : palmIsland(rand);
}

// 화면(렌더러)을 닫을 때 부른다. 공유 재질에 렌더러마다 붙는 dispose 리스너를 떼어,
// 닫힌 렌더러와 WebGL 컨텍스트가 모듈 캐시에 붙잡혀 쌓이지 않게 한다. 재질은 다음 화면에서 다시 올라간다
export function disposeSharedMaterials() {
  for (const m of matCache.values()) m.dispose();
  for (const m of paintCache.values()) m.dispose();
  for (const m of glowCache.values()) m.dispose();
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh) o.geometry.dispose();
  });
}
