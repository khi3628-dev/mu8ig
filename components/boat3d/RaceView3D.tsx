"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { RaceScreenProps } from "@/components/boat/BoatApp";
import { ghostPose } from "@/lib/boat/ghost";
import { FISH, LAPS, TRACK_HALF, createRace, fishCoins, fishValue, legendCatchActive, raceResult, splitNow, standings, updateRace, type RaceState } from "@/lib/boat/race";
import {
  RIDER_AIM, RIDER_EYE, RIVAL_STYLES, createBuoys, createFish, createGate, createIsland, createJetSki, createSailYacht, createSuperyacht,
  disposeObject, disposeSharedMaterials,
} from "@/lib/boat3d/models";
import { chop, createHop, stepHop } from "@/lib/boat3d/bounce";
import { sfxEvents, sfxSnapshot } from "@/lib/boat3d/sfx";
import { RaceAudio, readMuted, writeMuted } from "./raceAudio";
import RaceHud, { type Hud, type TouchFlag } from "./RaceHud";
import { music } from "@/components/boat/music";
import { keyName, onInputLost } from "@/components/boat/input";
import { skinById } from "@/lib/boat/meta";
import { getLocale, racerName } from "@/lib/boat/i18n";
import { boundaryPoints } from "@/lib/boat3d/track";
import { HORIZON, SUN_DIR, createOceanEnvironment, createSky, createWater, waveHeight } from "@/lib/boat3d/water";

const FISH_COLORS = [0xc7ced6, 0x3fa3a0, 0x1e4a8a, 0xffd34a];
const FISH_SIZE = [1.1, 1.4, 2.2, 2.8];
const GATE = 0xff6a1f; // 부표와 같은 주황
const NEXT_GATE = 0xffc928; // 다음 게이트는 금색으로 강조
const LAMP = 0xbff4ff;
const NEXT_LAMP = 0xfff3b0;
const RIDE_HEIGHT = 0.1; // 선체 기준점이 수면에서 뜨는 높이
const TAG_NEAR = 6; // 이름표는 이 거리(m) 사이에서만 보인다
const TAG_FAR = 150;
const WAKE_POINTS = 44; // 항적 리본의 마디 수
const WAKE_STEP = 1.6; // 마디 간격 (m)
const WAKE_LIFE = 3.2; // 항적이 사라지기까지 (초)

// 수면 위에 깔리는 것들(항적·그림자·부스트 패드): 물 바로 다음, 다른 물체보다 먼저 그린다.
// 깊이 검사를 꺼서 출렁이는 수면 격자에 파묻히지 않고, 뒤이어 그리는 선체·부표가 자연스럽게 그 위를 가린다.
// (투명 재질로 두면 맨 나중에 그려져 선체를 덮으므로, 불투명 순서에 넣고 섞기만 켠다)
const SURFACE = { transparent: false, blending: THREE.CustomBlending, depthTest: false, depthWrite: false } as const;
const WATER_ORDER = -0.5;
const SURFACE_ORDER = -0.3;

function toHud(s: RaceState, canFish: boolean, reverse = false, firstPerson = false): Hud {
  const p = s.racers[0];
  return {
    time: s.time,
    lap: Math.min(p.lap + 1, LAPS),
    rank: standings(s).indexOf(p) + 1,
    speed: p.speed,
    fishCoins: fishCoins(s),
    canFish,
    legend: legendCatchActive(s) ? fishValue(s, FISH.length - 1) : 0,
    best: s.ghost?.time ?? null,
    split: splitNow(s),
    gear: reverse ? "R" : "D",
    boost: p.boost > 0,
    message: s.messageTimer > 0 ? s.message : "",
    firstPerson,
  };
}

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function canvasTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 가운데가 진하고 가장자리로 사라지는 둥근 점 (물보라 입자·수면 그림자)
function softCircle(core = 0) {
  const { c, g } = canvas2d(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  if (core > 0) grad.addColorStop(core, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return canvasTexture(c);
}

// 물보라 입자 그림 두 장을 나란히: 왼쪽은 잘게 흩어진 물방울 뭉치, 오른쪽은 부드러운 물안개
function sprayTexture() {
  const { c, g } = canvas2d(128, 64);
  const rnd = mulberry(5);
  const dot = (x: number, y: number, r: number, a: number, core: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(core, `rgba(255,255,255,${a * 0.8})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  dot(32, 32, 28, 0.2, 0.3);
  for (let i = 0; i < 11; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * 17;
    dot(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 3.5 + rnd() * 6.5, 0.8 + rnd() * 0.2, 0.55);
  }
  dot(96, 32, 30, 1, 0.3);
  return canvasTexture(c);
}

// 출발선 현수막: 체커 무늬에 남색·금색 테두리
function checkerTexture() {
  const { c, g } = canvas2d(512, 64);
  g.fillStyle = "#0c1a38";
  g.fillRect(0, 0, 512, 64);
  for (let x = 0; x < 32; x++) for (let y = 0; y < 3; y++) {
    g.fillStyle = (x + y) % 2 ? "#ffffff" : "#10131a";
    g.fillRect(x * 16, 8 + y * 16, 16, 16);
  }
  g.fillStyle = "#ffc928";
  g.fillRect(0, 5, 512, 3);
  g.fillRect(0, 56, 512, 3);
  return canvasTexture(c);
}

// 체크포인트 현수막: 아래를 가리키는 화살표 줄. 다음 게이트는 금색 바탕으로 눈에 띄게
function bannerTexture(next: boolean) {
  const { c, g } = canvas2d(512, 64);
  g.fillStyle = next ? "#ffc928" : "rgba(12,26,56,0.72)";
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = next ? "#0c1a38" : "#ffc928";
  g.fillRect(0, 0, 512, 4);
  g.fillRect(0, 60, 512, 4);
  g.strokeStyle = next ? "#0c1a38" : "rgba(255,255,255,0.92)";
  g.lineWidth = 7;
  g.lineJoin = "miter";
  for (let x = 16; x < 512; x += 32) {
    g.beginPath();
    g.moveTo(x - 10, 20);
    g.lineTo(x, 42);
    g.lineTo(x + 10, 20);
    g.stroke();
  }
  return canvasTexture(c);
}

// 아래는 진하고 위로 갈수록 사라지는 빛기둥
function pillarTexture() {
  const { c, g } = canvas2d(4, 64);
  const grad = g.createLinearGradient(0, 64, 0, 0);
  grad.addColorStop(0, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.3)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  return canvasTexture(c);
}

// 항적 거품: 가운데는 빽빽하고 가장자리로 갈수록 성긴 거품 덩어리. 길이 방향(세로)으로 이어 붙는다
function wakeTexture() {
  const W = 128, H = 256;
  const { c, g } = canvas2d(W, H);
  const rnd = mulberry(11);
  const blob = (x: number, y: number, r: number, a: number) => {
    for (const dy of [-H, 0, H]) {
      const grad = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
      grad.addColorStop(0, `rgba(255,255,255,${a})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y + dy - r, r * 2, r * 2);
    }
  };
  for (let i = 0; i < 520; i++) blob(W * (0.5 + (rnd() + rnd() + rnd() - 1.5) * 0.5), rnd() * H, 4 + rnd() * 10, 0.12 + rnd() * 0.3);
  for (const u of [0.13, 0.87]) for (let y = 0; y < H; y += 3) blob(W * u + Math.sin(y * 0.098) * 3, y, 3 + rnd() * 3, 0.25 + rnd() * 0.3);
  // 뿌연 얼룩을 또렷한 거품 무늬로: 짙은 곳만 남기고, 가운데일수록 잘 남게 문턱을 낮춘다
  const img = g.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, u = Math.abs(x / (W - 1) - 0.5) * 2;
    const a = img.data[i + 3] / 255, cut = 0.2 + 0.36 * u * u;
    const foam = THREE.MathUtils.smoothstep(a, cut, cut + 0.22) * (0.55 + 0.45 * a);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = 255 * foam * THREE.MathUtils.smoothstep(1 - u, 0, 0.14);
  }
  g.putImageData(img, 0, 0);
  const t = canvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 섬 둘레의 얕은 바다 (밝은 에메랄드빛이 바깥으로 사라진다)
function lagoonTexture() {
  const { c, g } = canvas2d(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(150,255,236,0.85)");
  grad.addColorStop(0.55, "rgba(120,245,230,0.7)");
  grad.addColorStop(0.8, "rgba(90,225,225,0.3)");
  grad.addColorStop(1, "rgba(90,225,225,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return canvasTexture(c);
}

// 이름표: 짙은 남색 알약 모양 바탕에 레이서 색 띠. 글자 길이에 맞춰 폭을 잡는다
function nameTag(name: string, color: string, height: number) {
  const font = "800 30px system-ui, -apple-system, 'Segoe UI', 'Noto Sans KR', sans-serif";
  const probe = canvas2d(8, 8).g;
  probe.font = font;
  const w = Math.ceil(probe.measureText(name).width) + 50, h = 48;
  const { c, g } = canvas2d(w, h);
  g.beginPath();
  g.roundRect(1.5, 1.5, w - 3, h - 3, 12);
  g.fillStyle = "rgba(9,19,43,0.84)";
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = "rgba(255,255,255,0.28)";
  g.stroke();
  g.beginPath();
  g.roundRect(10, 11, 7, h - 22, 3.5);
  g.fillStyle = color;
  g.fill();
  g.font = font;
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.fillText(name, 27, h / 2 + 2);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false }),
  );
  sprite.renderOrder = 10;
  return { sprite, w: (height * w) / h, h: height }; // 거리와 상관없이 화면에서 일정한 크기 (화면 높이 대비)
}

interface WakePoint {
  x: number;
  z: number;
  nx: number; // 진행 방향에 수직 (리본이 퍼지는 쪽)
  nz: number;
  born: number;
  power: number; // 0이면 끊긴 구간 (공중·정지)
  run: number; // 달려온 거리 (거품 무늬가 물 위에 고정되게)
}

// 제트스키 뒤로 남는 흰 거품 항적. 선미에 붙은 맨 앞 마디가 따라 움직이고, 일정 거리마다 마디를 남긴다
function createWake(map: THREE.Texture) {
  const pos = new Float32Array(WAKE_POINTS * 6), col = new Float32Array(WAKE_POINTS * 8).fill(1), uv = new Float32Array(WAKE_POINTS * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  const idx: number[] = [];
  for (let k = 0; k < WAKE_POINTS - 1; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...SURFACE }));
  mesh.frustumCulled = false;
  mesh.renderOrder = SURFACE_ORDER;
  const trail: WakePoint[] = [];
  let run = 0;

  return {
    mesh,
    step(x: number, z: number, nx: number, nz: number, power: number, moved: number, t: number, waveAt: (x: number, z: number, t: number) => number) {
      run += moved;
      if (trail.length < 2 || Math.hypot(x - trail[1].x, z - trail[1].z) >= WAKE_STEP) {
        trail.unshift(trail.length >= WAKE_POINTS ? trail.pop()! : { x, z, nx, nz, born: t, power, run });
      }
      Object.assign(trail[0], { x, z, nx, nz, born: t, power, run });
      for (let k = 0; k < WAKE_POINTS; k++) {
        const p = trail[Math.min(k, trail.length - 1)];
        const age = t - p.born, left = 1 - age / WAKE_LIFE;
        const half = 0.5 + 1.9 * (1 - Math.exp(-age * 1.5));
        const alpha = k < trail.length && left > 0 ? p.power * left ** 1.3 : 0;
        for (const side of [0, 1]) {
          const s = side ? -1 : 1, i = k * 2 + side;
          const px = p.x + p.nx * half * s, pz = p.z + p.nz * half * s;
          pos.set([px, waveAt(px, pz, t), pz], i * 3);
          col[i * 4 + 3] = alpha;
          uv.set([side, p.run * 0.085], i * 2);
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true;
    },
  };
}

// 물보라 입자 (링 버퍼). 입자마다 크기와 불투명도가 다르다. 수면에 닿을 때는 흐려지며 사라져서
// 화면을 향한 사각형이 수면에 잘린 자국이 보이지 않는다
function createSpray(count: number, map: THREE.Texture) {
  const pos = new Float32Array(count * 3).fill(-9999), look = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const life = new Float32Array(count), span = new Float32Array(count).fill(1), floor = new Float32Array(count);
  const size = new Float32Array(count), grow = new Float32Array(count), alpha = new Float32Array(count), grav = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aLook", new THREE.BufferAttribute(look, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uScale: { value: 360 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aLook; // 크기(m), 불투명도, 그림(0 물방울 · 1 물안개)
      uniform float uScale; // 화면 세로 픽셀의 절반
      varying float vAlpha;
      varying float vKind;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(aLook.x * uScale * projectionMatrix[1][1] / max(-mv.z, 0.1), 140.0);
        // 카메라 코앞의 물보라가 화면을 덮지 않게 (큰 입자일수록 멀리서부터 흐려진다)
        vAlpha = aLook.y * smoothstep(0.8, 3.0 + aLook.x * 5.0, -mv.z);
        vKind = aLook.z;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vAlpha;
      varying float vKind;
      void main() {
        float a = texture2D(uMap, vec2((gl_PointCoord.x + vKind) * 0.5, gl_PointCoord.y)).a * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.8, 0.93, 1.0), vec3(1.0), a), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  let head = 0;

  return {
    points,
    setViewport(height: number) {
      material.uniforms.uScale.value = height / 2;
    },
    // y: 수면에서의 높이, surf: 그 자리 수면 높이, seconds: 수명, s: 처음 크기(m), g: 수명 동안 커지는 배수, a: 불투명도, soft: 물안개
    emit(x: number, y: number, z: number, surf: number, vx: number, vy: number, vz: number, seconds: number, s: number, g: number, a: number, soft = false, gravity = 9.8) {
      const i = head;
      head = (head + 1) % count;
      pos.set([x, surf + y, z], i * 3);
      vel.set([vx, vy, vz], i * 3);
      life[i] = span[i] = seconds;
      floor[i] = surf;
      size[i] = s;
      grow[i] = g;
      alpha[i] = a;
      grav[i] = gravity;
      look[i * 3 + 2] = soft ? 1 : 0;
    },
    update(dt: number) {
      const drag = Math.exp(-1.4 * dt); // 옆으로 퍼지는 속도는 공기 저항으로 금방 죽는다
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const k = i * 3;
        vel[k + 1] -= grav[i] * dt;
        vel[k] *= drag;
        vel[k + 2] *= drag;
        pos[k] += vel[k] * dt;
        pos[k + 1] += vel[k + 1] * dt;
        pos[k + 2] += vel[k + 2] * dt;
        const above = pos[k + 1] - floor[i];
        if (life[i] <= 0 || above < -0.2) {
          life[i] = 0;
          pos[k + 1] = -9999;
          look[i * 3 + 1] = 0;
          continue;
        }
        const f = life[i] / span[i], s = size[i] * (1 + grow[i] * (1 - f));
        look[i * 3] = s;
        look[i * 3 + 1] = alpha[i] * Math.min(1, f * 2.4) * Math.min(1, Math.max(0, (above + 0.08) / (0.45 * s)));
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aLook.needsUpdate = true;
    },
  };
}

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function RaceView3D({ stats, perks, ghost, skin, sfx, onFinish }: RaceScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const touchRef = useRef({ gas: false, brake: false, left: false, right: false, fish: false, gear: false, view: false });
  const [hud, setHud] = useState<Hud>(() => toHud(createRace(), false));

  // 마지막 랩이면 더 급한 곡으로
  useEffect(() => music.play(hud.lap === LAPS ? "race-final" : "race"), [hud.lap]);
  const [muted, setMuted] = useState(readMuted);
  const audioRef = useRef<RaceAudio | null>(null);
  const toggleMute = () =>
    setMuted((m) => {
      audioRef.current?.setMuted(!m);
      writeMuted(!m);
      music.setMuted(!m);
      return !m;
    });

  useEffect(() => {
    const canvas = canvasRef.current!;
    const mini = miniRef.current!.getContext("2d")!;
    // 터치 기기는 대체로 GPU가 약하다: 안티알리아스·그림자를 끄고 해상도·물 격자·입자 수를 낮춘다
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    renderer.toneMapping = THREE.NeutralToneMapping; // 선체·슈트의 원색이 탁해지지 않는다
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !coarse;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(HORIZON, 0.0008);
    scene.environment = createOceanEnvironment(renderer);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 4000);
    // 장면에 붙지 않은 텍스처·재질도 닫을 때 함께 버리도록 모아 둔다
    const trash: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(x: T) => {
      trash.push(x);
      return x;
    };
    const onSurface = <T extends THREE.Object3D>(o: T, order = SURFACE_ORDER) => {
      o.renderOrder = order;
      scene.add(o);
      return o;
    };

    const sky = createSky();
    scene.add(sky);
    const waterSegs = coarse ? 120 : 240, waterCell = 2200 / waterSegs;
    const water = createWater(
      { amp: 0.35, freq: 1, ripple: 1, rippleFreq: 1, foam: 0.28, spark: 1, deep: 0x0a4f7d, shallow: 0x1fb5c9, fogNear: 300, fogFar: 1300, natural: true },
      2200, waterSegs,
    );
    water.renderOrder = WATER_ORDER;
    scene.add(water);
    scene.add(new THREE.HemisphereLight(0xcfe9ff, 0x2a6a8a, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    if (!coarse) {
      // 그림자는 내 제트스키 둘레만 (물은 그림자를 받지 않으므로 선체·라이더끼리 드리우는 그림자)
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 170 });
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
    }
    scene.add(sun, sun.target);

    const state = createRace(Math.random, stats, perks, ghost);
    const rand = mulberry(7);
    const waveAt = (x: number, z: number, t: number) => waveHeight(x, z, t, 1, 0.35);

    // 코스: 경계 부표, 체크포인트 게이트, 부스트 패드
    const edgePts = boundaryPoints(state.course, TRACK_HALF);
    const edgeBuoys = createBuoys(edgePts.length);
    scene.add(edgeBuoys);

    const n = state.course.length;
    const startBanner = keep(new THREE.MeshBasicMaterial({ map: keep(checkerTexture()), side: THREE.DoubleSide }));
    const idleBanner = keep(new THREE.MeshBasicMaterial({ map: keep(bannerTexture(false)), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const nextBanner = keep(new THREE.MeshBasicMaterial({ map: keep(bannerTexture(true)), side: THREE.DoubleSide }));
    const gates = state.course.map((c, i) => {
      const prev = state.course[(i - 1 + n) % n];
      const next = state.course[(i + 1) % n];
      const accent = new THREE.MeshStandardMaterial({ color: GATE, roughness: 0.45 });
      const lamp = new THREE.MeshBasicMaterial({ color: LAMP });
      const gate = createGate(TRACK_HALF, accent, lamp, i === 0 ? startBanner : idleBanner);
      gate.group.position.set(c.x, 0, c.y);
      gate.group.rotation.y = -Math.atan2(next.y - prev.y, next.x - prev.x);
      scene.add(gate.group);
      return { ...gate, accent, lamp };
    });
    const markGate = (i: number, on: boolean) => {
      gates[i].accent.color.setHex(on ? NEXT_GATE : GATE);
      gates[i].lamp.color.setHex(on ? NEXT_LAMP : LAMP);
      if (i > 0) gates[i].flag.material = on ? nextBanner : idleBanner;
    };
    // 다음 게이트 표시: 기둥에서 솟는 빛기둥 두 개와 그 위에서 도는 금색 화살촉
    const marker = new THREE.Group();
    const pillarMat = new THREE.MeshBasicMaterial({ map: pillarTexture(), color: NEXT_GATE, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const pillarGeo = new THREE.CylinderGeometry(0.8, 0.8, 60, 14, 1, true);
    for (const side of [1, -1]) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(0, 42, TRACK_HALF * side);
      marker.add(pillar);
    }
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, 3.4, 4).rotateX(Math.PI),
      new THREE.MeshStandardMaterial({ color: NEXT_GATE, emissive: 0x7a5200, metalness: 0.3, roughness: 0.3, flatShading: true }),
    );
    marker.add(arrow);
    scene.add(marker);

    // 부스트 패드: 진행 방향으로 흐르는 화살 무늬
    const padMat = new THREE.ShaderMaterial({
      ...SURFACE,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float disc = smoothstep(1.0, 0.92, r);
          float ring = smoothstep(0.07, 0.0, abs(r - 0.9));
          float k = fract((p.x + abs(p.y) * 0.8) * 1.5 - uTime * 1.6);
          float chev = smoothstep(0.0, 0.07, k) * smoothstep(0.5, 0.4, k) * smoothstep(0.86, 0.7, r) * smoothstep(0.66, 0.56, abs(p.y));
          float pulse = 0.85 + 0.15 * sin(uTime * 5.0);
          vec3 col = mix(vec3(0.1, 0.82, 1.0), vec3(1.0), chev * 0.6 + ring * 0.35);
          gl_FragColor = vec4(col, (disc * 0.2 + chev * 0.85 + ring * 0.8) * pulse);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const padGeo = new THREE.PlaneGeometry(11.6, 11.6).rotateX(-Math.PI / 2);
    const pads = state.boostPads.map((p, j) => {
      const from = state.course[(j * 2 + 1) % n], to = state.course[(j * 2 + 2) % n];
      const m = onSurface(new THREE.Mesh(padGeo, padMat), SURFACE_ORDER - 0.05);
      m.position.set(p.x, 0, p.y);
      m.rotation.y = -Math.atan2(to.y - from.y, to.x - from.x);
      return m;
    });

    // 풍경: 먼 섬(둘레에 얕은 바다)과 요트
    const lagoonMat = new THREE.MeshBasicMaterial({ map: lagoonTexture(), ...SURFACE });
    const lagoonGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rand() * 0.4;
      const isl = createIsland(rand);
      isl.position.set(Math.cos(a) * (380 + rand() * 120), 0, Math.sin(a) * (300 + rand() * 100));
      isl.rotation.y = rand() * Math.PI * 2;
      const size = 0.9 + rand() * 0.9;
      isl.scale.setScalar(size);
      scene.add(isl);
      const lagoon = onSurface(new THREE.Mesh(lagoonGeo, lagoonMat), SURFACE_ORDER - 0.1);
      lagoon.position.copy(isl.position);
      lagoon.scale.setScalar(size * 78);
    }
    const boats: { obj: THREE.Group; phase: number }[] = [];
    for (let k = 0; k < 7; k++) {
      const sailing = k >= 4;
      const y = sailing ? createSailYacht() : createSuperyacht();
      const a = ((sailing ? k + 0.5 : k) / (sailing ? 3 : 4)) * Math.PI * 2 + rand() * 0.9; // 서로 겹치지 않게 방위를 나눠 놓는다
      const far = sailing ? 0.82 + rand() * 0.25 : 1;
      y.position.set(Math.cos(a) * 330 * far, 0, Math.sin(a) * 250 * far);
      y.rotation.y = rand() * Math.PI * 2;
      y.scale.setScalar(sailing ? 26 : 55);
      scene.add(y);
      boats.push({ obj: y, phase: rand() * 6 });
    }

    // 레이서 (내 제트스키는 고른 스킨 색). 제트스키마다 수면 그림자와 거품 항적이 따라붙는다
    const tagH = coarse ? 0.042 : 0.031;
    const blobTex = keep(softCircle(0.45));
    const wakeTex = keep(wakeTexture());
    const shadeGeo = new THREE.PlaneGeometry(8.6, 3.9).rotateX(-Math.PI / 2);
    const playerStyle = skinById(skin);
    const skis = state.racers.map((r, i) => {
      const s = createJetSki(i === 0 ? playerStyle : RIVAL_STYLES[i - 1]);
      s.group.scale.setScalar(1.5);
      const tag = i > 0 ? nameTag(racerName(getLocale(), r.name), r.color, tagH) : null;
      if (tag) {
        tag.sprite.position.set(0, 2.25, 0);
        s.group.add(tag.sprite);
      }
      scene.add(s.group);
      const shade = onSurface(new THREE.Mesh(shadeGeo, new THREE.MeshBasicMaterial({ map: blobTex, color: 0x012033, opacity: 0.55, ...SURFACE })), SURFACE_ORDER + 0.05);
      const wake = createWake(wakeTex);
      onSurface(wake.mesh);
      return { ...s, tag, shade, wake, hop: createHop(), roll: 0, prevHeading: r.heading, acc: 0 };
    });

    // 베스트 기록 고스트: 같은 제트스키를 반투명 하늘색으로
    let ghostSki: THREE.Group | null = null;
    let ghostTag: ReturnType<typeof nameTag> | null = null;
    if (state.ghost) {
      ghostSki = createJetSki(playerStyle).group;
      const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.3, depthWrite: false });
      ghostSki.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = ghostMat;
          o.castShadow = o.receiveShadow = false;
        }
      });
      ghostSki.scale.setScalar(1.5);
      ghostTag = nameTag(getLocale() === "ko" ? "베스트" : "BEST", "#7dd3fc", tagH);
      ghostTag.sprite.position.set(0, 2.25, 0);
      ghostSki.add(ghostTag.sprite);
      scene.add(ghostSki);
    }
    // 이름표는 가까이 있을 때만 보이고, 멀어질수록 작아지며 사라진다
    const showTag = (tag: ReturnType<typeof nameTag>, at: THREE.Vector3) => {
      const d = camera.position.distanceTo(at);
      tag.sprite.visible = d > TAG_NEAR && d < TAG_FAR;
      if (!tag.sprite.visible) return;
      const k = 1 - 0.32 * (d / TAG_FAR);
      tag.sprite.scale.set(tag.w * k, tag.h * k, 1);
      tag.sprite.material.opacity = Math.min(1, (TAG_FAR - d) / 45);
    };

    // 물보라: 잘게 튀는 물방울과, 그 사이를 채우는 옅은 물안개
    const detail = coarse ? 0.5 : 1;
    const spray = createSpray(coarse ? 1300 : 2800, keep(sprayTexture()));
    scene.add(spray.points);
    const drop = (x: number, y: number, z: number, surf: number, vx: number, vy: number, vz: number) =>
      spray.emit(x, y, z, surf, vx, vy, vz, 0.45 + Math.random() * 0.45, 0.3 + Math.random() * 0.35, 1.2, 0.95);
    const mist = (x: number, y: number, z: number, surf: number, vx: number, vy: number, vz: number) =>
      spray.emit(x, y, z, surf, vx, vy, vz, 0.7 + Math.random() * 0.5, 0.9 + Math.random() * 0.6, 1.2, 0.13, true, 2.5);

    // 낚시용 물고기
    const fishObjs = new Map<number, THREE.Group>();
    const ringGeo = new THREE.RingGeometry(1.2, 1.7, 28).rotateX(-Math.PI / 2);
    const ringPool: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];

    // 입력
    const keys = new Set<string>();
    let fishPressed = false;
    let reverse = false; // 기어 R
    // 1인칭: 조작은 가속·브레이크·좌우만. 기어는 D 고정, 낚시는 가까이 가면 자동
    let firstPerson = false;
    let autoCatch = false;
    const toggleView = () => {
      firstPerson = !firstPerson;
      reverse = false;
    };
    let audio: RaceAudio | null = null;
    try {
      audio = new RaceAudio(readMuted(), sfx);
    } catch {
      // Web Audio를 쓸 수 없는 환경이면 소리 없이 진행
    }
    audioRef.current = audio;
    let sfxPrev = { ...sfxSnapshot(state), count: 0 }; // 첫 프레임에 "3" 삐 소리가 나게
    let throttleOn = false;
    let shake = 0; // 충돌 직후 카메라 흔들림 (초)
    let seenContacts = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      const k = keyName(e);
      if ((k === " " || k === "f") && !e.repeat && !firstPerson) fishPressed = true;
      audio?.resume();
      if (k === "v" && !e.repeat) toggleView();
      if (k === "q" && !e.repeat && !firstPerson) {
        reverse = !reverse;
        audio?.play({ type: "gear" });
      }
      if (k === "m" && !e.repeat) toggleMute();
      if (k === " " || k.startsWith("arrow")) e.preventDefault();
      keys.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(keyName(e));
    const offInputLost = onInputLost(() => {
      keys.clear();
      Object.assign(touchRef.current, { gas: false, brake: false, left: false, right: false });
    });
    const onResize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      spray.setViewport(renderer.domElement.height);
    };
    onResize();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("resize", onResize);

    const dummy = new THREE.Object3D();
    const eye = new THREE.Vector3(), aim = new THREE.Vector3();
    const p0 = state.racers[0];
    let camHeading = p0.heading;
    let lastNext = -1;
    let last = performance.now();
    let hudTimer = 0;
    let raf = 0;
    let finished = false;

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const t = now / 1000;
      const on = (...ks: string[]) => ks.some((k) => keys.has(k));
      const touch = touchRef.current;
      if (touch.view) {
        toggleView();
        touch.view = false;
      }
      if (touch.gear && !firstPerson) {
        reverse = !reverse;
        audio?.play({ type: "gear" });
      }
      touch.gear = false;
      const throttle = (on("w", "arrowup") || touch.gas ? 1 : 0) - (on("s", "arrowdown") || touch.brake ? 1 : 0);
      throttleOn = throttle > 0;
      updateRace(state, dt, {
        throttle,
        steer: (on("d", "arrowright") || touch.right ? 1 : 0) - (on("a", "arrowleft") || touch.left ? 1 : 0),
        fish: firstPerson ? autoCatch : fishPressed || touch.fish,
        reverse,
      });
      fishPressed = false;
      touch.fish = false;

      (water.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      padMat.uniforms.uTime.value = t;
      // 물 격자를 한 칸 단위로만 옮겨, 따라 움직여도 파도 모양이 튀지 않게 한다
      water.position.set(Math.round(p0.x / waterCell) * waterCell, 0, Math.round(p0.y / waterCell) * waterCell);
      sky.position.copy(camera.position);
      sun.target.position.set(p0.x, 0, p0.y);
      sun.position.copy(SUN_DIR).multiplyScalar(90).add(sun.target.position);

      // 부표·패드·요트는 파도를 따라 출렁인다
      edgePts.forEach((p, i) => {
        const h = waveAt(p.x, p.y, t);
        dummy.position.set(p.x, h + 0.05, p.y);
        dummy.rotation.set(
          (waveAt(p.x, p.y + 1.5, t) - h) * 0.5 + Math.sin(t * 1.7 + i) * 0.045,
          i * 2.4,
          (h - waveAt(p.x + 1.5, p.y, t)) * 0.5 + Math.cos(t * 1.3 + i * 1.9) * 0.045,
        );
        dummy.updateMatrix();
        edgeBuoys.setMatrixAt(i, dummy.matrix);
      });
      edgeBuoys.instanceMatrix.needsUpdate = true;
      pads.forEach((m, i) => {
        const p = state.boostPads[i];
        m.position.y = waveAt(p.x, p.y, t);
      });
      for (const b of boats) {
        b.obj.position.y = Math.sin(t * 0.7 + b.phase) * 0.35;
        b.obj.rotation.z = Math.sin(t * 0.5 + b.phase) * 0.012;
      }

      if (p0.next !== lastNext) {
        if (lastNext >= 0) markGate(lastNext, false);
        lastNext = p0.next;
        markGate(lastNext, true);
        marker.position.copy(gates[lastNext].group.position);
        marker.rotation.y = gates[lastNext].group.rotation.y;
      }
      arrow.position.y = 17.5 + Math.sin(t * 2.4) * 0.7;
      arrow.rotation.y = t * 1.6;

      // 레이서
      state.racers.forEach((r, i) => {
        const ski = skis[i];
        const dirX = Math.cos(r.heading), dirZ = Math.sin(r.heading);
        const ahead = waveAt(r.x + dirX * 1.6, r.y + dirZ * 1.6, t);
        const behind = waveAt(r.x - dirX * 1.6, r.y - dirZ * 1.6, t);
        const speed = Math.abs(r.speed);
        const speedFrac = Math.min(speed / 30, 1.3);
        const surf = waveAt(r.x, r.y, t);
        // 통통 튀기: 빠르게 파도를 넘으면 떠올랐다가 착수한다
        const impact = stepHop(ski.hop, surf + chop(r.x, r.y, t) + RIDE_HEIGHT, dt, r.speed / 30);
        ski.group.position.set(r.x, ski.hop.y, r.y);
        if (ski.tag) showTag(ski.tag, ski.group.position);
        const nose = Math.atan2(ahead - behind, 3.2) + 0.07 * speedFrac + (ski.hop.airborne ? 0.1 : 0);
        ski.group.rotation.set(0, -r.heading, nose);
        if (i === 0 && impact > 0.8) audio?.splash(impact);
        const yawRate = dt > 0 ? angleDiff(r.heading, ski.prevHeading) / dt : 0;
        ski.prevHeading = r.heading;
        const targetRoll = THREE.MathUtils.clamp(yawRate * 0.25, -0.55, 0.55) * Math.min(speedFrac, 1);
        ski.roll += (targetRoll - ski.roll) * (1 - Math.exp(-6 * dt));
        ski.lean.rotation.x = ski.roll;

        // 수면 그림자: 태양 반대쪽으로 살짝 밀리고, 떠오르면 옅어진다
        const lift = Math.max(0, ski.hop.y - surf - RIDE_HEIGHT);
        const cast = (1.1 + lift) / SUN_DIR.y;
        ski.shade.position.set(r.x - SUN_DIR.x * cast, surf, r.y - SUN_DIR.z * cast);
        ski.shade.rotation.y = -r.heading;
        ski.shade.material.opacity = 0.55 / (1 + lift * 1.5);

        // 항적: 물에 닿아 달리는 동안만 남는다
        const planing = speed > 3 && !ski.hop.airborne;
        ski.wake.step(r.x - dirX * 2.5, r.y - dirZ * 2.5, -dirZ, dirX, planing ? Math.min((speed - 3) / 9, 1) : 0, speed * dt, t, waveAt);

        // 가까운 제트스키만 물보라를 뿜는다 (입자를 아낀다)
        if (!r.isPlayer && Math.hypot(r.x - p0.x, r.y - p0.y) > 170) return;
        const boost = r.boost > 0 ? 1.6 : 1;
        if (impact > 2) {
          // 착수 물보라: 사방으로 튀는 물방울과 물안개
          for (let k = Math.round((r.isPlayer ? 46 : 22) * detail); k > 0; k--) {
            const a = Math.random() * Math.PI * 2, out = 1.5 + Math.random() * 3.5;
            drop(
              r.x + Math.cos(a) * 1.2 + dirX * 0.8, 0.25, r.y + Math.sin(a) * 1.2 + dirZ * 0.8, surf,
              Math.cos(a) * out + dirX * speed * 0.45, 1.2 + impact * (0.35 + Math.random() * 0.8), Math.sin(a) * out + dirZ * speed * 0.45,
            );
          }
          for (let k = 0; k < 3; k++) mist(r.x + dirX * (k - 1), 0.7, r.y + dirZ * (k - 1), surf, dirX * speed * 0.4, 1.5, dirZ * speed * 0.4);
        }
        if (speed > 4 && !ski.hop.airborne) {
          ski.acc += speed * (r.isPlayer ? 10 : 5) * dt * boost * detail;
          while (ski.acc >= 1) {
            ski.acc -= 1;
            const pick = Math.random(), carry = speed * 0.5; // 물보라도 한동안 제트스키를 따라 나아간다
            if (pick < 0.48) {
              // 제트 물기둥: 선미에서 좁게 모여 뒤·위로 솟는다
              const side = (Math.random() - 0.5) * 0.7, up = (2.4 + speed * 0.1) * (0.7 + Math.random() * 0.55) * (boost > 1 ? 1.25 : 1);
              drop(
                r.x - dirX * 2.9 - dirZ * side, 0.3, r.y - dirZ * 2.9 + dirX * side, surf,
                dirX * carry - dirZ * side * 1.8, up, dirZ * carry + dirX * side * 1.8,
              );
            } else if (pick < 0.92) {
              // 선체 양옆으로 갈라지는 물보라 (도는 쪽 바깥이 더 세다)
              const side = Math.random() < 0.5 + ski.roll * 0.8 ? 1 : -1, along = -1 + Math.random() * 2.6, out = 1.8 + Math.random() * 3;
              drop(
                r.x + dirX * along - dirZ * side * 0.8, 0.2, r.y + dirZ * along + dirX * side * 0.8, surf,
                dirX * carry * 1.1 - dirZ * side * out, 1 + Math.random() * 2.6, dirZ * carry * 1.1 + dirX * side * out,
              );
            } else {
              mist(r.x - dirX * 3.2, 0.7, r.y - dirZ * 3.2, surf, dirX * carry * 0.8, 1.2 + Math.random() * 1.6, dirZ * carry * 0.8);
            }
          }
        }
      });

      // 소리: 엔진·물살은 매 프레임, 효과음은 상태가 바뀔 때
      if (audio) {
        // 가장 가까운 라이벌: 거리와 서로 다가오는 속도(도플러용)
        let near: (typeof state.racers)[number] | null = null;
        let nearD = Infinity;
        for (const r of state.racers) {
          const d = Math.hypot(r.x - p0.x, r.y - p0.y);
          if (!r.isPlayer && d < nearD) [near, nearD] = [r, d];
        }
        let rival = null;
        if (near && nearD > 0.1) {
          const ux = (p0.x - near.x) / nearD, uy = (p0.y - near.y) / nearD;
          const closing =
            (Math.cos(near.heading) * near.speed - Math.cos(p0.heading) * p0.speed) * ux +
            (Math.sin(near.heading) * near.speed - Math.sin(p0.heading) * p0.speed) * uy;
          rival = { dist: nearD, closing, speedFrac: near.speed / 30 };
        }
        audio.update({
          speedFrac: Math.min(Math.abs(p0.speed) / 30, 1.3),
          throttle: throttleOn && state.time >= 0,
          airborne: skis[0].hop.airborne,
          boosting: p0.boost > 0,
          rival,
        });
        const snap = sfxSnapshot(state);
        for (const ev of sfxEvents(sfxPrev, snap)) audio.play(ev);
        sfxPrev = snap;
      }

      spray.update(dt);

      // 물고기
      let canFish = false;
      const alive = new Set<number>();
      for (const f of state.fish) {
        alive.add(f.id);
        let o = fishObjs.get(f.id);
        if (!o) {
          o = createFish(FISH_COLORS[f.species], FISH_SIZE[f.species]);
          fishObjs.set(f.id, o);
          scene.add(o);
        }
        const phase = 1 - f.life / f.maxLife;
        const lift = Math.sin(phase * Math.PI) * 5;
        o.position.set(f.x, lift + 0.2, f.y);
        o.rotation.set(0, -(f.id * 1.7), Math.cos(phase * Math.PI) * 0.9);
        if (Math.hypot(f.x - p0.x, f.y - p0.y) <= state.stats.catchRadius) canFish = true;
      }
      autoCatch = canFish;
      for (const [id, o] of fishObjs) {
        if (!alive.has(id)) {
          scene.remove(o);
          disposeObject(o);
          fishObjs.delete(id);
        }
      }
      // 물고기가 뛰어오른 자리에 물결 링
      while (ringPool.length < state.fish.length) {
        ringPool.push(onSurface(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: 0.8, ...SURFACE }))));
      }
      ringPool.forEach((r, i) => {
        const f = state.fish[i];
        r.visible = !!f;
        if (!f) return;
        const near = Math.hypot(f.x - p0.x, f.y - p0.y) <= state.stats.catchRadius;
        const spread = 1 - f.life / f.maxLife;
        r.position.set(f.x, waveAt(f.x, f.y, t), f.y);
        r.scale.setScalar(1 + spread * 2);
        r.material.color.setHex(near ? 0xffd23a : 0xffffff);
        r.material.opacity = 0.85 * (1 - spread * 0.7);
      });

      if (ghostSki && state.ghost) {
        const g = ghostPose(state.ghost, Math.max(0, state.time));
        ghostSki.position.set(g.x, waveAt(g.x, g.y, t) + RIDE_HEIGHT, g.y);
        ghostSki.rotation.y = -g.heading;
        if (ghostTag) showTag(ghostTag, ghostSki.position);
      }

      // 추적 카메라
      camHeading += angleDiff(p0.heading, camHeading) * (1 - Math.exp(-4 * dt));
      const cx = Math.cos(camHeading), cz = Math.sin(camHeading);
      const intro = Math.max(0, -state.time) / 3;
      if (state.contacts > seenContacts) {
        shake = 0.3;
        // 범퍼카처럼 살짝 튀어 오른다
        const hop = skis[0].hop;
        hop.vy = Math.max(hop.vy, 2.4);
        hop.airborne = true;
      }
      seenContacts = state.contacts;
      shake = Math.max(0, shake - dt);
      const jolt = shake * 1.2;
      const me = skis[0].group;
      skis[0].body.visible = !firstPerson; // 1인칭에서는 카메라를 가리는 머리·몸통을 숨기고 팔과 핸들바만 남긴다
      if (firstPerson) {
        // 라이더 눈높이에서 핸들바 너머 앞을 본다. 제트스키의 출렁임·기울기를 그대로 따라간다
        me.updateMatrixWorld();
        me.localToWorld(eye.copy(RIDER_EYE));
        me.localToWorld(aim.copy(RIDER_AIM));
        camera.position.set(eye.x + (Math.random() - 0.5) * jolt * 0.3, eye.y + (Math.random() - 0.5) * jolt * 0.3, eye.z);
        camera.lookAt(aim);
        camera.near = 0.12;
      } else {
        camera.position.set(
          p0.x - cx * (10.5 + intro * 15) + (Math.random() - 0.5) * jolt,
          4.6 + intro * 9.3 + (Math.random() - 0.5) * jolt,
          p0.y - cz * (10.5 + intro * 15) + (Math.random() - 0.5) * jolt,
        );
        camera.lookAt(p0.x + cx * 9, 1.7, p0.y + cz * 9);
        camera.near = 0.5;
      }
      const fov = (firstPerson ? 74 : 62) + Math.min(Math.abs(p0.speed) / 30, 1.3) * 9 + (p0.boost > 0 ? 6 : 0);
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-5 * dt));
      camera.updateProjectionMatrix();

      renderer.render(scene, camera);
      drawMinimap(mini, state);

      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.1;
        setHud(toHud(state, canFish, reverse, firstPerson));
      }
      if (state.done && !finished) {
        finished = true;
        setTimeout(() => onFinish(raceResult(state)), 1200);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      audio?.close();
      audioRef.current = null;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      offInputLost();
      // 장면에 올린 형상·재질·텍스처를 모두 버린다 (공유 재질은 다음 화면에서 다시 올라간다)
      scene.traverse((o) => {
        const m = o as Partial<THREE.Mesh>;
        m.geometry?.dispose();
        for (const mat of m.material ? [m.material].flat() : []) {
          (mat as THREE.Material & { map?: THREE.Texture | null }).map?.dispose();
          mat.dispose();
        }
      });
      for (const x of trash) x.dispose();
      scene.environment?.dispose();
      sun.dispose();
      disposeSharedMaterials();
      renderer.dispose();
    };
  }, [onFinish, stats, perks, ghost, skin, sfx]);

  const setTouch = (k: TouchFlag, on: boolean) => {
    touchRef.current[k] = on;
  };
  const setSteer = (dir: number) => {
    touchRef.current.left = dir < 0;
    touchRef.current.right = dir > 0;
  };

  return (
    <div className="relative h-full w-full select-none text-white">
      <canvas ref={canvasRef} className="h-full w-full" />
      <RaceHud hud={hud} muted={muted} miniRef={miniRef} onToggleMute={toggleMute} onTouch={setTouch} onSteer={setSteer} />
    </div>
  );
}

function drawMinimap(ctx: CanvasRenderingContext2D, s: RaceState) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const scale = (w - 20) / 440;
  const mx = (x: number) => w / 2 + x * scale;
  const my = (y: number) => h / 2 + y * scale;
  ctx.strokeStyle = "rgba(125,211,252,0.8)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  s.course.forEach((c, i) => (i ? ctx.lineTo(mx(c.x), my(c.y)) : ctx.moveTo(mx(c.x), my(c.y))));
  ctx.closePath();
  ctx.stroke();
  for (const r of [...s.racers].reverse()) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(mx(r.x), my(r.y), r.isPlayer ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
