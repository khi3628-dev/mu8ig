// 섬 보드(components/boat/IsoBoard.tsx)에 올리는 시설 9종의 3D 모델. scripts/build-tiles.mjs가 그림으로 찍는다.
// 1 단위 = 보드 한 칸의 한 변. +x는 화면 오른쪽 아래, +z는 화면 왼쪽 아래, +y가 위다 (카메라는 +x·+z 쪽에서 본다).
// y = 0이 모래(또는 수면)이고 그 아래는 그리지 않는다. 바닥에 닿는 부분은 칸의 94%(±0.47) 안에 둔다.
// 칸을 덮는 바닥판(빌라·풀·바)은 86%로 만든다: 보드가 시설 밑에 그리는 판매 표시(칸의 90%)의 테두리가 둘레로 보이게.
import * as THREE from "three";
import { CATALOG, type ItemId } from "@/lib/boat/paradise";
import {
  Parts, ballG, boxG, createSailYacht, createSuperyacht, glow, islandPalm, lump, paint, place, std, strip,
} from "@/lib/boat3d/models";

const WHITE = 0xf7f8fa;
const GOLD = 0xd4a93a;
const TEAL = 0x2fd0e6;
const NAVY = 0x10213f;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const cylG = (rTop: number, rBottom: number, h: number, seg = 12) => new THREE.CylinderGeometry(rTop, rBottom, h, seg);
// 네모뿔대: 아래 반변 h0(높이 y0) → 위 반변 h1(높이 y1). 변이 칸의 변과 나란하다
const frustumG = (h0: number, y0: number, h1: number, y1: number) =>
  place(new THREE.CylinderGeometry(h1 * Math.SQRT2, h0 * Math.SQRT2, y1 - y0, 4), 0, (y0 + y1) / 2, 0, 0, Math.PI / 4, 0);

const wall = () => std(WHITE, { rough: 0.62 });
// 금색 포인트. 레이스의 금속 칠(paint)은 하늘이 비치지 않는 면에서 올리브색으로 찍혀서, 스스로 조금 빛나는 밝은 금색을 쓴다
const gold = () => std(0xeab93f, { metal: 0.3, rough: 0.4, emissive: 0x4a3606 });
const water = () => std(0x19c3dc, { emissive: 0x0b7e96, rough: 0.3 }); // 수영장 물: 하늘이 비쳐 허옇게 뜨지 않도록 조금 거칠게
const pane = () => std(0x22bcd2, { metal: 0.35, rough: 0.12, emissive: 0x0a4f66 }); // 청록 유리창

// 그림자를 드리우지 않는 것(불빛)에 붙인다 — scripts/tiles/render.ts가 그림자를 만들 때 빼고 찍는다
const noShadow = <T extends THREE.Object3D>(o: T) => {
  o.userData.noShadow = true;
  return o;
};

// 그림을 다시 만들어도 같은 결과가 나오게 하는 난수
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- 모래 위 시설

// 야자수: 키 큰 한 그루와 작은 한 그루. 레이스 풍경의 야자수(islandPalm)를 줄기만 굵게 해서 쓴다
function palm() {
  const S = 0.076; // islandPalm은 미터 단위(나무 높이 8~15m)라 칸 크기로 줄인다
  const trunks = new Parts(), leaves = new Parts(), extra = new Parts();
  const rand = seeded(5);
  const nut = std(0x5b3d20, { rough: 0.7 });
  // [x, z, 높이, 기우는 방향, 기우는 정도, 줄기 굵기]. 큰 나무는 화면 왼쪽으로, 작은 나무는 오른쪽으로 기운다
  const trees = [[1.6, 1.0, 14.6, 2.45, 3.8, 0.72], [-2.1, -1.8, 9.4, 5.6, 2.8, 0.62]];
  for (const [x, z, h, yaw, bend, r] of trees) {
    // islandPalm이 처음 뽑는 두 난수(방향·기운 정도)만 정해 주고 잎 모양은 난수에 맡긴다
    const fixed = [yaw / (Math.PI * 2), (bend - 1.5) / 3.5];
    islandPalm(trunks, leaves, x, z, 1, h, () => fixed.shift() ?? rand(), r);
    const tx = x + Math.cos(yaw) * bend, tz = z + Math.sin(yaw) * bend;
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + yaw;
      extra.add(nut, place(ballG(0.5, 8), tx + Math.cos(a) * 0.5, h + 0.5, tz + Math.sin(a) * 0.5));
    }
  }
  // 발치의 수풀
  extra.add(std(0x2f8f45, { rough: 0.9, flat: true }), place(lump(1.7, 1, 0.62, 1, 0.22, 2.3), 3.5, 0.3, -2.1));
  extra.add(std(0x3fa152, { rough: 0.9, flat: true }), place(lump(1.3, 1, 0.6, 1, 0.22, 4.1), -3.3, 0.22, 2.4));
  const g = new THREE.Group();
  trunks.into(g);
  leaves.into(g);
  extra.into(g);
  g.scale.setScalar(S);
  return g;
}

// 선베드 하나. 머리 쪽(-x)이 세워져 있다
function lounger(p: Parts, cx: number, cz: number) {
  const frame = std(WHITE, { rough: 0.5 }), cushion = std(0x16aec4, { rough: 0.75 }), pillow = std(0xffffff, { rough: 0.85 });
  p.add(frame, place(boxG(0.58, 0.02, 0.21), cx - 0.005, 0.078, cz));
  for (const [dx, dz] of [[-0.25, -0.085], [-0.25, 0.085], [0.24, -0.085], [0.24, 0.085]]) {
    p.add(frame, place(boxG(0.024, 0.07, 0.024), cx + dx, 0.035, cz + dz));
  }
  p.add(cushion, place(boxG(0.36, 0.04, 0.185), cx + 0.09, 0.106, cz));
  p.add(cushion, place(boxG(0.24, 0.04, 0.185), cx - 0.189, 0.174, cz, 0, 0, -0.6)); // 등받이
  p.add(frame, place(boxG(0.25, 0.014, 0.21), cx - 0.2, 0.152, cz, 0, 0, -0.6));
  p.add(pillow, place(boxG(0.075, 0.032, 0.14), cx - 0.236, 0.242, cz, 0, 0, -0.6));
}

// 선베드: 흰색·금색 줄무늬 파라솔 아래 침대 둘
function sunbed() {
  const p = new Parts();
  lounger(p, 0.07, 0.22);
  lounger(p, 0.07, -0.14);
  // 파라솔: 여덟 조각 지붕과 처마 자락
  const px = -0.13, pz = 0.04, rim = 0.6, apex = 0.73, R = 0.38;
  const cloth = [0xffffff, 0xe9b535].map((c) => std(c, { rough: 0.85, side: THREE.DoubleSide, flat: true }));
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + Math.PI / 8, a1 = a0 + Math.PI / 4;
    const a = v(px + Math.cos(a0) * R, rim, pz + Math.sin(a0) * R), b = v(px + Math.cos(a1) * R, rim, pz + Math.sin(a1) * R);
    const top = v(px, apex, pz);
    p.add(cloth[i % 2], strip([[top, top.clone()], [a, b]]), strip([[a, b], [a.clone().setY(rim - 0.045), b.clone().setY(rim - 0.045)]]));
  }
  p.add(std(WHITE, { rough: 0.5 }), place(cylG(0.012, 0.012, apex, 8), px, apex / 2, pz));
  p.add(gold(), place(ballG(0.022, 8), px, apex + 0.016, pz));
  // 침대 사이 작은 탁자와 음료
  p.add(gold(), place(cylG(0.008, 0.008, 0.13, 6), 0.13, 0.065, 0.04), place(cylG(0.052, 0.052, 0.012, 12), 0.13, 0.136, 0.04));
  p.add(std(0xff9d2e, { rough: 0.3 }), place(cylG(0.016, 0.012, 0.045, 8), 0.13, 0.164, 0.04));
  return p.into(new THREE.Group());
}

// 비치 바: 두 단 초가 지붕 아래 네모난 바와 의자
function bar() {
  const p = new Parts();
  const deck = std(0xb98a55, { rough: 0.85 }), dark = std(0x7a5533, { rough: 0.9 }), bamboo = std(0xd9ae62, { rough: 0.7 });
  const thatch = [0xe2b95f, 0xcfa24a, 0xa87f35].map((c) => std(c, { rough: 1, flat: true }));
  p.add(deck, place(boxG(0.86, 0.035, 0.86), 0, 0.0175, 0));
  // 바: 대나무 몸통 + 금색 띠 + 흰 상판, 가운데 진열장
  p.add(bamboo, place(boxG(0.46, 0.2, 0.46), 0, 0.135, 0));
  p.add(gold(), place(boxG(0.468, 0.024, 0.468), 0, 0.15, 0));
  p.add(std(WHITE, { rough: 0.4 }), place(boxG(0.54, 0.026, 0.54), 0, 0.248, 0));
  p.add(dark, place(boxG(0.16, 0.28, 0.16), 0, 0.4, 0));
  for (const sx of [1, -1]) for (const sz of [1, -1]) p.add(dark, place(cylG(0.02, 0.024, 0.5, 8), 0.37 * sx, 0.285, 0.37 * sz));
  // 초가 지붕: 넓은 아랫단과 뾰족한 윗단, 단마다 짙은 처마 띠
  p.add(thatch[2], frustumG(0.475, 0.5, 0.455, 0.526));
  p.add(thatch[0], frustumG(0.46, 0.52, 0.2, 0.7));
  p.add(thatch[2], frustumG(0.275, 0.665, 0.255, 0.69));
  p.add(thatch[1], frustumG(0.255, 0.685, 0, 0.9));
  p.add(gold(), place(ballG(0.024, 8), 0, 0.905, 0));
  // 의자 (카메라 쪽 두 면)
  const seat = std(WHITE, { rough: 0.5 });
  for (const [x, z] of [[0.375, -0.13], [0.375, 0.13], [-0.13, 0.375], [0.13, 0.375]]) {
    p.add(gold(), place(cylG(0.009, 0.012, 0.13, 6), x, 0.1, z));
    p.add(seat, place(cylG(0.046, 0.04, 0.024, 10), x, 0.176, z));
  }
  // 상판 위 병과 잔
  const bottles: [number, number, number][] = [[0.2, 0.2, TEAL], [0.215, 0.1, 0xff9d2e], [0.1, 0.215, 0xf7f8fa], [0.215, -0.14, 0x3fae4f]];
  for (const [x, z, c] of bottles) p.add(std(c, { rough: 0.25, metal: 0.1 }), place(cylG(0.011, 0.016, 0.07, 8), x, 0.296, z));
  const g = p.into(new THREE.Group());
  // 처마 모서리의 등
  for (const [x, z] of [[0.44, 0.44], [0.44, -0.44], [-0.44, 0.44]]) {
    const lamp = new THREE.Mesh(ballG(0.026, 10), glow(0xffe08a));
    lamp.position.set(x, 0.47, z);
    g.add(lamp);
  }
  return g;
}

// 인피니티 풀: 흰 테두리 안의 청록 물. 오른쪽(+x) 면은 테두리 없이 물이 넘쳐흐른다
function pool() {
  const p = new Parts();
  const stone = std(0xf6f4ee, { rough: 0.7 });
  p.add(stone, place(boxG(0.9, 0.1, 0.9), 0, 0.05, 0));
  // 테두리(물보다 한 단 높다)
  p.add(stone, place(boxG(0.1, 0.022, 0.9), -0.4, 0.111, 0), place(boxG(0.8, 0.022, 0.085), 0.05, 0.111, 0.4075), place(boxG(0.8, 0.022, 0.085), 0.05, 0.111, -0.4075));
  p.add(water(), place(boxG(0.8, 0.006, 0.73), 0.05, 0.101, 0));
  // 넘쳐흐르는 면
  p.add(std(0x8fecf4, { emissive: 0x1a8fa3, rough: 0.15 }), place(boxG(0.008, 0.094, 0.73), 0.452, 0.053, 0));
  // 얕은 계단 (밝은 물)
  p.add(std(0x86eaf2, { emissive: 0x1f9fb0, rough: 0.15 }), place(boxG(0.2, 0.003, 0.22), -0.25, 0.1045, -0.255));
  p.add(std(0xb6f4f8, { emissive: 0x2aa9b8, rough: 0.15 }), place(boxG(0.1, 0.003, 0.22), -0.3, 0.106, -0.255));
  // 물결 무늬
  const ripple = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  for (const [x, z, len, ry] of [[0.02, 0.2, 0.2, 0.25], [0.25, 0.02, 0.16, -0.2], [-0.1, -0.02, 0.13, 0.3], [0.2, -0.26, 0.14, 0.15], [-0.18, 0.24, 0.1, -0.25]]) {
    p.add(ripple, place(boxG(len, 0.002, 0.014), x, 0.1055, z, 0, ry, 0));
  }
  // 금색 사다리 (왼쪽 앞 테두리)
  for (const x of [0.2, 0.275]) p.add(gold(), place(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), x, 0.12, 0.37, 0, Math.PI / 2, 0));
  // 물에 뜬 튜브: 흰색·금색 줄무늬
  const ring = [std(WHITE, { rough: 0.45 }), std(0xf2b632, { rough: 0.45 })];
  for (let i = 0; i < 8; i++) {
    p.add(ring[i % 2], place(new THREE.TorusGeometry(0.082, 0.031, 8, 4, Math.PI / 4).rotateZ((i * Math.PI) / 4), 0.14, 0.122, -0.1, Math.PI / 2, 0, 0));
  }
  const g = p.into(new THREE.Group());
  g.scale.set(0.86 / 0.9, 1, 0.86 / 0.9); // 위 치수는 한 변 0.9 기준 → 0.86으로
  return g;
}

// 화이트 빌라: 흰 2층 집. 층마다 금색 지붕선, 청록 유리창, 2층 옆 테라스
function villa() {
  const p = new Parts();
  const w = wall(), g = gold(), win = pane();
  p.add(std(0xe4e6ea, { rough: 0.8 }), place(boxG(0.86, 0.04, 0.86), 0, 0.02, 0)); // 바닥 테라스
  // 지붕 판과 그 둘레의 금색 선. x0..x1, z0..z1 범위에 높이 y로 얹는다
  const roof = (x0: number, x1: number, z0: number, z1: number, y: number) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = x1 - x0, lz = z1 - z0;
    p.add(w, place(boxG(lx, 0.028, lz), cx, y + 0.014, cz));
    p.add(g, place(boxG(lx + 0.02, 0.034, 0.014), cx, y + 0.017, z1 + 0.003), place(boxG(lx + 0.02, 0.034, 0.014), cx, y + 0.017, z0 - 0.003));
    p.add(g, place(boxG(0.014, 0.034, lz + 0.02), x1 + 0.003, y + 0.017, cz), place(boxG(0.014, 0.034, lz + 0.02), x0 - 0.003, y + 0.017, cz));
  };
  // 1층
  p.add(w, place(boxG(0.66, 0.32, 0.56), -0.1, 0.2, -0.15));
  roof(-0.45, 0.27, -0.45, 0.17, 0.36);
  p.add(win, place(boxG(0.3, 0.2, 0.012), 0.04, 0.17, 0.131), place(boxG(0.012, 0.17, 0.36), 0.231, 0.2, -0.15));
  p.add(w, place(boxG(0.014, 0.2, 0.016), 0.04, 0.17, 0.132), place(boxG(0.016, 0.17, 0.014), 0.232, 0.2, -0.15)); // 창살
  p.add(std(0xb8863a, { rough: 0.5, metal: 0.2 }), place(boxG(0.1, 0.24, 0.012), -0.28, 0.16, 0.131)); // 현관문
  p.add(g, place(ballG(0.01, 6), -0.25, 0.16, 0.14));
  // 2층: 왼쪽 앞(+z)으로 조금 내밀고, 오른쪽(+x)은 물려서 테라스를 둔다
  p.add(w, place(boxG(0.41, 0.295, 0.58), -0.225, 0.5355, -0.08));
  roof(-0.46, 0.01, -0.4, 0.25, 0.683);
  p.add(win, place(boxG(0.29, 0.19, 0.012), -0.225, 0.53, 0.211), place(boxG(0.012, 0.21, 0.3), -0.019, 0.5, -0.1));
  p.add(w, place(boxG(0.014, 0.19, 0.016), -0.225, 0.53, 0.212), place(boxG(0.016, 0.21, 0.014), -0.018, 0.5, -0.1));
  // 테라스 유리 난간과 금색 손잡이
  const rail = std(0x9fe8f2, { opacity: 0.5, rough: 0.1, metal: 0.2 });
  p.add(rail, place(boxG(0.008, 0.07, 0.6), 0.262, 0.423, -0.14), place(boxG(0.262, 0.07, 0.008), 0.135, 0.423, 0.162));
  p.add(g, place(boxG(0.012, 0.01, 0.61), 0.262, 0.462, -0.14), place(boxG(0.27, 0.01, 0.012), 0.132, 0.462, 0.162));
  // 옥상 채광창
  p.add(w, place(boxG(0.16, 0.05, 0.2), -0.25, 0.736, -0.12));
  p.add(win, place(boxG(0.13, 0.008, 0.17), -0.25, 0.764, -0.12));
  // 앞마당 화분
  const pot = std(WHITE, { rough: 0.5 });
  const leaf = std(0x35a04c, { rough: 0.9, flat: true });
  for (const [x, z, s] of [[0.36, 0.33, 1], [-0.37, 0.35, 0.85], [0.37, -0.36, 0.8]]) {
    p.add(pot, place(cylG(0.04 * s, 0.03 * s, 0.055 * s, 8), x, 0.04 + 0.0275 * s, z));
    p.add(leaf, place(lump(0.062 * s, 1, 1, 1, 0.18, x * 9), x, 0.04 + 0.11 * s, z));
  }
  return p.into(new THREE.Group());
}

// 부드럽게 번지는 빛 그림 (가운데가 밝고 가장자리가 투명)
function glowTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D 캔버스를 만들지 못했습니다");
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 등대: 바위 받침 위 흰색·금색 줄무늬 탑, 난간 달린 전망대, 불 켜진 등실과 금색 지붕
function lighthouse() {
  const p = new Parts();
  const w = wall(), g = gold(), navy = std(NAVY, { metal: 0.2, rough: 0.4 });
  const stripe = std(0xe0ae32, { rough: 0.5, metal: 0.15 });
  p.add(std(0xb9b0a0, { rough: 0.95, flat: true }), place(cylG(0.31, 0.39, 0.09, 9), 0, 0.045, 0)); // 바위 받침
  p.add(w, place(cylG(0.25, 0.27, 0.05, 14), 0, 0.115, 0));
  // 탑: 위로 갈수록 가늘어지는 띠 다섯 단
  const y0 = 0.14, y1 = 1.25, bands = 5, r = (y: number) => THREE.MathUtils.lerp(0.2, 0.122, (y - y0) / (y1 - y0));
  for (let i = 0; i < bands; i++) {
    const a = y0 + ((y1 - y0) * i) / bands, b = y0 + ((y1 - y0) * (i + 1)) / bands;
    p.add(i % 2 ? stripe : w, place(cylG(r(b), r(a), b - a, 16), 0, (a + b) / 2, 0));
  }
  // 문(왼쪽 앞)과 창
  p.add(navy, place(boxG(0.085, 0.15, 0.03), 0, 0.215, 0.19));
  p.add(g, place(boxG(0.105, 0.016, 0.034), 0, 0.298, 0.19));
  for (const y of [0.63, 1.0]) p.add(navy, place(boxG(0.042, 0.075, 0.03), r(y) * 0.7, y, r(y) * 0.7, 0, Math.PI / 4, 0));
  // 전망대와 난간
  p.add(w, place(cylG(0.2, 0.165, 0.04, 16), 0, y1 + 0.02, 0));
  p.add(g, place(new THREE.TorusGeometry(0.2, 0.008, 6, 24), 0, y1 + 0.04, 0, Math.PI / 2, 0, 0));
  p.add(g, place(new THREE.TorusGeometry(0.19, 0.007, 6, 24), 0, y1 + 0.115, 0, Math.PI / 2, 0, 0));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    p.add(g, place(cylG(0.005, 0.005, 0.075, 5), Math.cos(a) * 0.19, y1 + 0.078, Math.sin(a) * 0.19));
  }
  // 등실: 빛나는 유리통과 흰 창살
  const lampY = y1 + 0.145;
  p.add(w, place(cylG(0.118, 0.118, 0.03, 12), 0, y1 + 0.055, 0));
  p.add(glow(0xfff0a6), place(cylG(0.098, 0.098, 0.17, 12), 0, lampY, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    p.add(w, place(boxG(0.014, 0.17, 0.014), Math.cos(a) * 0.1, lampY, Math.sin(a) * 0.1, 0, -a, 0));
  }
  // 금색 지붕과 꼭대기 장식
  p.add(w, place(cylG(0.15, 0.15, 0.018, 12), 0, y1 + 0.238, 0));
  p.add(g, place(new THREE.ConeGeometry(0.15, 0.16, 12), 0, y1 + 0.327, 0));
  p.add(g, place(ballG(0.026, 10), 0, y1 + 0.42, 0), place(cylG(0.004, 0.006, 0.09, 6), 0, y1 + 0.48, 0));
  const group = p.into(new THREE.Group());

  // 불빛: 등실 둘레로 번지는 빛과 양옆으로 뻗는 빛줄기. 항상 카메라를 보는 그림(Sprite)으로 얹는다
  const halo = glowTexture((ctx, s) => {
    const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,250,214,0.95)");
    grad.addColorStop(0.22, "rgba(255,236,150,0.6)");
    grad.addColorStop(0.55, "rgba(255,222,110,0.16)");
    grad.addColorStop(1, "rgba(255,214,90,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  });
  const beam = glowTexture((ctx, s) => {
    // 등실에서 양옆으로 퍼지며 사라지는 부채꼴 두 개. 흐리게 그려 가장자리가 끊겨 보이지 않게 한다
    const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.46);
    grad.addColorStop(0, "rgba(255,244,180,0.7)");
    grad.addColorStop(0.45, "rgba(255,236,150,0.26)");
    grad.addColorStop(0.8, "rgba(255,232,140,0.06)");
    grad.addColorStop(1, "rgba(255,230,130,0)");
    ctx.filter = "blur(5px)";
    ctx.fillStyle = grad;
    for (const dir of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(s / 2, s / 2 - 4);
      ctx.lineTo(s / 2 + dir * s * 0.47, s / 2 - 30);
      ctx.lineTo(s / 2 + dir * s * 0.47, s / 2 + 30);
      ctx.lineTo(s / 2, s / 2 + 4);
      ctx.fill();
    }
  });
  const sprite = (map: THREE.Texture, sx: number, sy: number, order: number) => {
    const s = noShadow(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })));
    s.position.set(0, lampY, 0);
    s.scale.set(sx, sy, 1);
    s.renderOrder = order;
    return s;
  };
  group.add(sprite(beam, 1.5, 1.5, 10), sprite(halo, 0.62, 0.62, 11));
  return group;
}

// ---------------------------------------------------------------- 물 위 시설

// 부두: 말뚝 넷 위의 나무 판자 바닥. 뒤쪽 말뚝은 등을 단 기둥이고, 구명튜브와 밧줄 타래가 놓여 있다
function dock() {
  const p = new Parts();
  const plank = [0xcda06a, 0xbd8d56].map((c) => std(c, { rough: 0.85 }));
  const dark = std(0x7a5533, { rough: 0.9 }), rope = std(0xf3ead6, { rough: 0.9 });
  for (let i = 0; i < 7; i++) p.add(plank[i % 2], place(boxG(0.112, 0.026, 0.86), -0.375 + i * 0.125, 0.14, 0)); // 판자
  for (const z of [0.3, -0.3]) p.add(dark, place(boxG(0.86, 0.04, 0.05), 0, 0.108, z)); // 판자 밑 가로대
  // 말뚝: 수면 아래에서 올라와 바닥 위로 솟는다. 흰 밧줄을 두 번 감았다
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = 0.415 * sx, z = 0.415 * sz, tall = sx < 0 && sz < 0;
    const top = tall ? 0.52 : 0.3;
    p.add(dark, place(cylG(0.036, 0.042, top + 0.1, 8), x, (top - 0.1) / 2, z));
    p.add(std(0x9a7448, { rough: 0.9 }), place(cylG(0.03, 0.036, 0.014, 8), x, top + 0.007, z));
    if (!tall) for (const y of [0.225, 0.25]) p.add(rope, place(new THREE.TorusGeometry(0.041, 0.009, 5, 10), x, y, z, Math.PI / 2, 0, 0));
  }
  // 뒤쪽 기둥의 등
  p.add(gold(), place(boxG(0.075, 0.014, 0.075), -0.415, 0.535, -0.415), place(new THREE.ConeGeometry(0.058, 0.05, 4), -0.415, 0.66, -0.415, 0, Math.PI / 4, 0));
  p.add(glow(0xffe9a0), place(boxG(0.058, 0.09, 0.058), -0.415, 0.587, -0.415));
  // 구명튜브(흰색·주황 줄무늬)와 밧줄 타래
  const buoy = [std(WHITE, { rough: 0.5 }), std(0xf0562c, { rough: 0.5 })];
  for (let i = 0; i < 8; i++) {
    p.add(buoy[i % 2], place(new THREE.TorusGeometry(0.07, 0.024, 8, 4, Math.PI / 4).rotateZ((i * Math.PI) / 4), -0.17, 0.176, -0.2, Math.PI / 2, 0, 0));
  }
  for (const [y, r] of [[0.163, 0.062], [0.181, 0.05]]) p.add(rope, place(new THREE.TorusGeometry(r, 0.012, 5, 12), 0.22, y, 0.2, Math.PI / 2, 0, 0));
  // 금색 계류 고리
  for (const [x, z, ry] of [[0.3, -0.25, 0], [-0.2, 0.33, Math.PI / 2]]) {
    p.add(gold(), place(boxG(0.022, 0.03, 0.022), x, 0.166, z), place(boxG(0.022, 0.014, 0.085), x, 0.186, z, 0, ry, 0));
  }
  return p.into(new THREE.Group());
}

// 배를 칸의 대각선(화면에서 가로)으로 놓는다. 선체는 x = -0.48·len ~ +0.52·len이라 가운데로 조금 당긴다
function moor(boat: THREE.Group, len: number, scale: number, yaw: number) {
  // 레이스용 재질 가운데 작은 그림에서 탁하게 찍히는 둘을 바꾼다: 해를 비스듬히 받아 회색이 되는 돛, 올리브색이 되는 금색 선
  const swap = new Map<THREE.Material, THREE.Material>([
    [std(0xffffff, { rough: 0.9, side: THREE.DoubleSide }), std(0xffffff, { rough: 0.9, side: THREE.DoubleSide, emissive: 0xa39f96 })],
    [paint(GOLD, { metal: 0.45, rough: 0.28 }), gold()],
  ]);
  boat.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = swap.get(o.material) ?? o.material;
  });
  boat.scale.setScalar(scale);
  boat.rotation.y = yaw;
  boat.position.set(-Math.cos(yaw) * 0.02 * len * scale, 0, Math.sin(yaw) * 0.02 * len * scale);
  const g = new THREE.Group();
  g.add(boat);
  return g;
}

// 요트: 레이스 풍경의 돛단배. 뱃머리가 화면 오른쪽을 본다
const yacht = () => moor(createSailYacht(), 0.95, 1.22, Math.PI / 4 - 0.14);

// 슈퍼요트: 레이스 풍경의 3층 요트. 뱃머리가 화면 왼쪽 뒤를 봐서, 해를 받는 옆면과 선미 갑판(수영장)이 보인다
const superyacht = () => moor(createSuperyacht(), 1.14, 1.2, Math.PI * 1.25 - 0.2);

// ----------------------------------------------------------------

export interface TileModel {
  ground: "sand" | "water"; // 그림자가 떨어지는 바닥 (물이면 거품도 그린다)
  build: () => THREE.Object3D;
}

const BUILD: Record<ItemId, () => THREE.Object3D> = { palm, sunbed, bar, pool, villa, lighthouse, dock, yacht, superyacht };

export const TILE_IDS = Object.keys(BUILD) as ItemId[];
export const tileModel = (id: ItemId): TileModel => ({ ground: CATALOG[id].on, build: BUILD[id] });
