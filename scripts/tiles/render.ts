// 시설 모델(./models.ts)을 섬 보드와 같은 투영으로 찍어 투명 배경 그림으로 만든다.
// scripts/build-tiles.mjs가 이 파일을 묶어 헤드리스 브라우저에서 부른다 (window.Tiles).
//
// 투영: 직교 카메라, 방위 45°, 고도 30° → 바닥의 정사각형 한 칸이 가로:세로 2:1 마름모로 찍힌다 (IsoBoard의 TW:TH = 100:50).
// 그림자: 모델을 위에서 내려다본 윤곽을 해 반대쪽으로 눕혀 흐리게 만든 그림을 바닥에 깐다 (높은 부분일수록 옅어져 옆 칸을 넓게 덮지 않는다).
import * as THREE from "three";
import type { ItemId } from "@/lib/boat/paradise";
import { DAY_ENV, createOceanEnvironment } from "@/lib/boat3d/water";
import { TILE_IDS, tileModel } from "./models";

const FOOT = 0.94; // 시설 바닥이 칸 너비에서 차지하는 비율. IsoBoard.tsx의 FOOT과 같아야 한다
const VIEW = { side: 1.3, up: 1.86, down: 0.74 }; // 칸 중심에서 화면 좌우·위·아래로 찍는 범위 (칸 변 단위)
const GROUND = 1.6; // 그림자 그림이 덮는 바닥 범위: 칸 중심에서 ±GROUND
const GROUND_PX = 1024;

// 해가 있는 쪽: 화면 왼쪽 앞 위. 왼쪽 면(+z)이 밝고 오른쪽 면(+x)이 그늘지며, 그림자는 화면 오른쪽으로 떨어진다
const SUN = new THREE.Vector3(-0.32, 0.8, 0.52).normalize();
const ALPHA_MIN = 4; // 이보다 옅은 가장자리(그림자 끝자락)는 그림 크기에 넣지 않는다

export interface TileOptions {
  footW: number; // 그림 안에서 칸의 94%가 차지할 너비(px). 그림 배율을 정한다
  supersample: number; // 이 배수로 크게 찍은 뒤 줄여 가장자리를 매끈하게 한다
  quality: number; // WebP 품질 (0~1)
}

export interface TileShot {
  id: ItemId;
  w: number;
  h: number;
  footX: number;
  footY: number;
  footW: number;
  webp: string; // data URI
  png: string; // data URI (미리보기용 무손실)
}

function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D 캔버스를 만들지 못했습니다");
  return { c, ctx };
}

// 윤곽 찍기용 재질: 바닥으로 눕힌 모양을 검은색으로, 높이에 따라 옅게 칠한다. 겹친 곳은 더 짙은 값만 남긴다
function silhouetteMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uShear: { value: new THREE.Vector2() }, uFade: { value: new THREE.Vector2(0, 1) } },
    vertexShader: /* glsl */ `
      uniform vec2 uShear;
      varying float vH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vH = wp.y;
        wp.xz += max(wp.y, 0.0) * uShear;
        wp.y = 0.0;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec2 uFade;
      varying float vH;
      void main() {
        if (vH < 0.0) discard;
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - smoothstep(uFade.x, uFade.y, vH));
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}

let renderer: THREE.WebGLRenderer | null = null;
function getRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping; // 레이스 화면과 같은 톤
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]; // 모래·수면 아래는 그리지 않는다
  return renderer;
}

// 바닥에 까는 그림: 그림자(물 위라면 거품도). 위에서 본 윤곽을 색칠하고 흐려서 만든다
function groundDecal(r: THREE.WebGLRenderer, scene: THREE.Scene, onWater: boolean) {
  const top = new THREE.OrthographicCamera(-GROUND, GROUND, GROUND, -GROUND, 0.1, 20);
  top.position.set(0, 10, 0);
  top.up.set(0, 0, -1); // 그림의 오른쪽 = +x, 아래 = +z
  top.lookAt(0, 0, 0);
  const sil = silhouetteMaterial();
  const px = GROUND_PX / (GROUND * 2); // 칸 변 1 단위의 픽셀 수

  const shadows = r.shadowMap.enabled;
  r.shadowMap.enabled = false;
  r.setSize(GROUND_PX, GROUND_PX, false);
  scene.overrideMaterial = sil;
  const out = canvas2d(GROUND_PX, GROUND_PX);
  // 윤곽 한 겹: shear = 높이 1마다 밀리는 거리, fade = 이 높이 구간에서 옅어진다, blur = 번짐(칸 변 단위)
  const layer = (shear: [number, number], fade: [number, number], blur: number, color: string, alpha: number, repeat = 1) => {
    sil.uniforms.uShear.value.set(shear[0], shear[1]);
    sil.uniforms.uFade.value.set(fade[0], fade[1]);
    r.clear();
    r.render(scene, top);
    const tmp = canvas2d(GROUND_PX, GROUND_PX);
    tmp.ctx.filter = `blur(${(blur * px).toFixed(2)}px)`;
    for (let i = 0; i < repeat; i++) tmp.ctx.drawImage(r.domElement, 0, 0); // 여러 번 겹치면 번진 가장자리가 또렷해진다
    tmp.ctx.filter = "none";
    tmp.ctx.globalCompositeOperation = "source-in";
    tmp.ctx.fillStyle = color;
    tmp.ctx.fillRect(0, 0, GROUND_PX, GROUND_PX);
    out.ctx.globalAlpha = alpha;
    out.ctx.drawImage(tmp.c, 0, 0);
    out.ctx.globalAlpha = 1;
  };
  const cast: [number, number] = [(-SUN.x / SUN.y) * 0.7, (-SUN.z / SUN.y) * 0.7]; // 해 반대쪽. 실제보다 조금 짧게 눕힌다
  if (onWater) {
    layer(cast, [0.15, 0.9], 0.03, "#04304f", 0.34);
    layer([0, 0], [0.02, 0.3], 0.06, "#04304f", 0.3);
    layer([0, 0], [0.0, 0.05], 0.055, "#ffffff", 0.5, 2); // 넓게 번지는 물결
    layer([0, 0], [0.0, 0.04], 0.018, "#ffffff", 0.85, 3); // 물에 닿는 자리의 거품
  } else {
    layer(cast, [0.15, 0.9], 0.028, "#3a2636", 0.36);
    layer([0, 0], [0.02, 0.3], 0.055, "#3a2636", 0.3); // 바닥에 닿는 자리를 한 번 더 눌러 떠 보이지 않게
  }
  scene.overrideMaterial = null;
  r.shadowMap.enabled = shadows;
  sil.dispose();

  const map = new THREE.CanvasTexture(out.c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND * 2, GROUND * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.y = 0.0006;
  mesh.renderOrder = -1;
  return mesh;
}

export function renderTile(id: ItemId, o: TileOptions): TileShot {
  const model = tileModel(id);
  const onWater = model.ground === "water";
  const r = getRenderer();
  const ppu = o.footW / (FOOT * Math.SQRT2); // 칸 변 1 단위가 그림에서 차지하는 픽셀 수 (마름모 너비 = 변 × √2)
  const halfW = Math.ceil(VIEW.side * ppu), upPx = Math.ceil(VIEW.up * ppu), downPx = Math.ceil(VIEW.down * ppu);
  const W = halfW * 2, H = upPx + downPx;

  const scene = new THREE.Scene();
  // 반사에 비치는 하늘. 모래 위 시설은 아래쪽이 바다 대신 모래색이다.
  // 하늘을 굽는 동안에는 바닥 아래를 자르지 않는다 (잘리면 반사의 아래쪽 절반이 검게 빈다)
  const clip = r.clippingPlanes;
  r.clippingPlanes = [];
  const env = createOceanEnvironment(r, onWater ? { ...DAY_ENV, sunDir: SUN } : { ...DAY_ENV, sea: 0xf2dca4, deep: 0xd9b877, sunDir: SUN });
  r.clippingPlanes = clip;
  scene.environment = env;
  scene.environmentIntensity = 0.5;
  scene.add(new THREE.HemisphereLight(0xe6f1ff, onWater ? 0x8fcfdc : 0xf0d7a0, 1.05));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.7);
  sun.position.copy(SUN).multiplyScalar(6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -1.7;
  sc.right = sc.top = 1.7;
  sc.near = 0.5;
  sc.far = 14;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.003;
  scene.add(sun, sun.target);
  // 그늘진 오른쪽 면이 너무 어둡지 않게 받쳐 주는 빛
  const fill = new THREE.DirectionalLight(0xeef2ff, 0.75);
  fill.position.set(5, 2.5, -1.5);
  scene.add(fill);

  const obj = model.build();
  scene.add(obj);

  // 그림자·거품: 불빛처럼 그림자가 없는 것은 빼고 윤곽을 찍는다
  const lights: THREE.Object3D[] = [];
  obj.traverse((x) => {
    if (x.userData.noShadow) lights.push(x);
  });
  lights.forEach((x) => (x.visible = false));
  scene.add(groundDecal(r, scene, onWater));
  lights.forEach((x) => (x.visible = true));

  // 보드와 같은 방향에서 찍는다. 칸 중심(원점)은 그림의 (halfW, upPx)에 온다
  const cam = new THREE.OrthographicCamera(-halfW / ppu, halfW / ppu, upPx / ppu, -downPx / ppu, 0.1, 40);
  const az = Math.PI / 4, el = Math.PI / 6;
  cam.position.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(12);
  cam.lookAt(0, 0, 0);
  r.setSize(W * o.supersample, H * o.supersample, false);
  r.clear();
  r.render(scene, cam);

  // 줄이고, 그려진 부분만 잘라 낸다
  const full = canvas2d(W, H);
  full.ctx.imageSmoothingEnabled = true;
  full.ctx.imageSmoothingQuality = "high";
  full.ctx.drawImage(r.domElement, 0, 0, W, H);
  const data = full.ctx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] < ALPHA_MIN) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error(`${id}: 아무것도 그려지지 않았습니다`);
  if (x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === H - 1) throw new Error(`${id}: 모델이 찍는 범위(VIEW)를 벗어났습니다`);
  const pad = 2;
  x0 -= pad;
  y0 -= pad;
  const w = x1 + pad + 1 - x0, h = y1 + pad + 1 - y0;
  const cut = canvas2d(w, h);
  cut.ctx.drawImage(full.c, -x0, -y0);

  env.dispose();
  scene.traverse((x) => {
    if (x instanceof THREE.Mesh) x.geometry.dispose();
  });
  sun.shadow.map?.dispose();

  return { id, w, h, footX: halfW - x0, footY: upPx - y0, footW: o.footW, webp: cut.c.toDataURL("image/webp", o.quality), png: cut.c.toDataURL("image/png") };
}

// 미리보기: 그림들을 보드와 같은 식(k = TW·FOOT / footW)으로 모래·바다 칸 위에 올려 한 장에 늘어놓는다.
// 점선이 시설 바닥이 들어가야 할 범위(칸의 94%)다
export async function previewSheet(shots: TileShot[], cell = 190) {
  const cols = 3, rows = Math.ceil(shots.length / cols);
  const bw = cell * 1.7, bh = cell * 1.75;
  const { c, ctx } = canvas2d(Math.round(cols * bw), Math.round(rows * bh));
  ctx.fillStyle = "#1596c4";
  ctx.fillRect(0, 0, c.width, c.height);
  const diamond = (cx: number, cy: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - (cell / 4) * s);
    ctx.lineTo(cx + (cell / 2) * s, cy);
    ctx.lineTo(cx, cy + (cell / 4) * s);
    ctx.lineTo(cx - (cell / 2) * s, cy);
    ctx.closePath();
  };
  for (const [i, s] of shots.entries()) {
    const cx = ((i % cols) + 0.5) * bw, cy = Math.floor(i / cols) * bh + bh - cell * 0.42;
    if (tileModel(s.id).ground === "sand") {
      diamond(cx, cy, 1);
      ctx.fillStyle = "#f8e3b1";
      ctx.fill();
    }
    const img = new Image();
    img.src = s.webp;
    await img.decode();
    const k = (cell * FOOT) / s.footW;
    ctx.drawImage(img, cx - s.footX * k, cy - s.footY * k, s.w * k, s.h * k);
    diamond(cx, cy, FOOT);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "rgba(255,40,80,0.9)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    diamond(cx, cy, 1);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.stroke();
  }
  return c.toDataURL("image/png");
}

export { TILE_IDS };
