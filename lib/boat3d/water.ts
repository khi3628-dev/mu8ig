// 바다·하늘 셰이더. 파도는 월드 좌표 기준이라 JS의 waveHeight와 같은 식으로 배·부표를 띄운다.
import * as THREE from "three";

const WAVE_GLSL = /* glsl */ `
float waveH(vec2 p, float t) {
  return sin(p.x * 0.12 + t * 1.1) * 0.5 + sin(p.y * 0.09 + t * 0.9) * 0.5 + sin((p.x + p.y) * 0.2 + t * 1.7) * 0.25;
}
vec2 waveG(vec2 p, float t) {
  float c = cos((p.x + p.y) * 0.2 + t * 1.7) * 0.05;
  return vec2(cos(p.x * 0.12 + t * 1.1) * 0.06 + c, cos(p.y * 0.09 + t * 0.9) * 0.045 + c);
}
`;

export const SUN_DIR = new THREE.Vector3(0.4, 0.55, -0.45).normalize();
export const HORIZON = 0xcfe9f7;

// 셰이더에 선형 값 그대로 넣는 색 (0xRRGGBB로 쓰면 sRGB로 읽혀 값이 달라진다)
export const linear = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);

export function waveHeight(x: number, z: number, t: number, freq = 1, amp = 0.35) {
  const px = x * freq, pz = z * freq;
  const h =
    Math.sin(px * 0.12 + t * 1.1) * 0.5 +
    Math.sin(pz * 0.09 + t * 0.9) * 0.5 +
    Math.sin((px + pz) * 0.2 + t * 1.7) * 0.25;
  return h * amp;
}

export interface WaterOptions {
  amp: number;
  freq: number;
  ripple: number;
  rippleFreq: number; // 잔물결 주파수 (파라다이스는 작은 스케일이라 높게)
  foam: number; // 파도 마루 거품 세기
  spark: number; // 태양 반사 세기
  deep: number;
  shallow: number;
  fogNear: number;
  fogFar: number;
  natural?: boolean; // 잔물결을 여러 방향으로 섞고 멀리서는 잦아들게 한다 (넓은 바다에서 격자무늬가 보이지 않게)
  // 아래는 코스 테마용. 비워 두면 맑은 낮 색이다
  sky?: number; // 수면에 비치는 하늘색
  horizon?: number; // 멀리서 섞여 드는 수평선 색
  sunDir?: THREE.Vector3;
  sunColor?: THREE.Color; // 태양 반사 색 (선형 값)
  foamColor?: number;
}

export function createWater(o: WaterOptions, size: number, segments: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: o.amp },
      uFreq: { value: o.freq },
      uRipple: { value: o.ripple },
      uRipFreq: { value: o.rippleFreq },
      uFoam: { value: o.foam },
      uSpark: { value: o.spark },
      uDeep: { value: new THREE.Color(o.deep) },
      uShallow: { value: new THREE.Color(o.shallow) },
      uSky: { value: new THREE.Color(o.sky ?? 0x8fcdf5) },
      uHorizon: { value: new THREE.Color(o.horizon ?? HORIZON) },
      uSunDir: { value: o.sunDir ?? SUN_DIR },
      uSunCol: { value: o.sunColor ?? linear(1.0, 0.95, 0.82) },
      uFoamCol: { value: new THREE.Color(o.foamColor ?? 0xffffff) },
      uFogNear: { value: o.fogNear },
      uFogFar: { value: o.fogFar },
      uNatural: { value: o.natural ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uAmp, uFreq;
      varying vec3 vWorld;
      varying float vH;
      ${WAVE_GLSL}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        float h = waveH(w.xz * uFreq, uTime);
        w.y += h * uAmp;
        vWorld = w.xyz;
        vH = h;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAmp, uFreq, uRipple, uRipFreq, uFoam, uSpark, uFogNear, uFogFar, uNatural;
      uniform vec3 uDeep, uShallow, uSky, uHorizon, uSunDir, uSunCol, uFoamCol;
      varying vec3 vWorld;
      varying float vH;
      ${WAVE_GLSL}
      void main() {
        vec2 p = vWorld.xz * uFreq;
        vec2 g = waveG(p, uTime) * uAmp * uFreq;
        vec2 q = vWorld.xz * uRipFreq;
        float d = length(cameraPosition - vWorld);
        vec2 r = vec2(
          sin(q.x * 1.3 + uTime * 2.0) + sin(q.y * 1.7 - uTime * 1.6),
          sin(q.x * 1.9 - uTime * 1.8) + sin(q.y * 1.1 + uTime * 2.2)
        ) * 0.035 * uRipple;
        if (uNatural > 0.5) {
          // 서로 엇갈린 네 방향의 잔물결 (법선만 흔든다. 파도 높이는 그대로)
          r = vec2(0.80, 0.60) * cos(dot(q, vec2(0.80, 0.60)) * 1.9 + uTime * 2.1)
            + vec2(-0.45, 0.89) * cos(dot(q, vec2(-0.45, 0.89)) * 2.7 - uTime * 1.7)
            + vec2(0.97, -0.26) * cos(dot(q, vec2(0.97, -0.26)) * 1.3 + uTime * 1.3)
            + vec2(0.28, 0.96) * cos(dot(q, vec2(0.28, 0.96)) * 3.7 - uTime * 2.6) * 0.6;
          r *= 0.032 * uRipple * (1.0 - 0.85 * smoothstep(40.0, 260.0, d));
        }
        vec3 N = normalize(vec3(-g.x - r.x, 1.0, -g.y - r.y));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 col = mix(uDeep, uShallow, clamp(0.45 + vH * 0.45, 0.0, 1.0));
        col = mix(col, uSky, fres * 0.8);
        vec3 H = normalize(normalize(uSunDir) + V);
        col += uSunCol * pow(max(dot(N, H), 0.0), 220.0) * 1.6 * uSpark;
        col = mix(col, uFoamCol, smoothstep(0.62, 1.0, vH) * uFoam);
        col = mix(col, uHorizon, smoothstep(uFogNear, uFogFar, d));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

// 환경맵에 그려 넣는 하늘·바다 색
export interface EnvLook {
  top: number;
  haze: number;
  sea: number;
  deep: number;
  sun: THREE.Color; // 태양(저녁에는 달)의 밝기. 화면에 보이는 것보다 훨씬 세게 넣는다
  cloud: THREE.Color;
  sunDir: THREE.Vector3;
}

export const DAY_ENV: EnvLook = {
  top: 0x2a7fd6, haze: 0xdff1fb, sea: 0x1aa3b8, deep: 0x06324f,
  sun: new THREE.Color(60, 54, 42), cloud: new THREE.Color(1.5, 1.5, 1.5), sunDir: SUN_DIR,
};

// 레이스용 환경맵: 맑은 하늘 + 눈부신 태양 + 뭉게구름 + 바다. 유광 선체에 수평선과 태양이 비쳐 보인다
export function createOceanEnvironment(renderer: THREE.WebGLRenderer, look: EnvLook = DAY_ENV) {
  const scene = new THREE.Scene();
  const dome = new THREE.SphereGeometry(60, 48, 32);
  const pos = dome.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(look.top), haze = new THREE.Color(look.haze), sea = new THREE.Color(look.sea), deep = new THREE.Color(look.deep);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 60;
    if (y >= 0) c.copy(haze).lerp(top, Math.pow(y, 0.45)).multiplyScalar(1.15);
    else c.copy(sea).lerp(deep, Math.pow(-y, 0.5)).multiplyScalar(0.8);
    c.toArray(col, i * 3);
  }
  dome.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // 태양은 화면에 보이는 밝기보다 훨씬 세게 넣어야 흐려진 뒤에도 반짝임이 남는다
  const sun = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: look.sun }));
  sun.position.copy(look.sunDir).multiplyScalar(50);
  scene.add(sun);
  const cloud = new THREE.MeshBasicMaterial({ color: look.cloud });
  const blob = new THREE.SphereGeometry(1, 12, 8);
  for (let k = 0; k < 14; k++) {
    const a = k * 2.399 + 0.6, h = 0.1 + ((k * 37) % 10) * 0.035;
    const m = new THREE.Mesh(blob, cloud);
    m.position.set(Math.cos(a) * 50, h * 50, Math.sin(a) * 50);
    m.scale.set(6 + (k % 4) * 2.5, 2.2 + (k % 3), 6 + (k % 5) * 2);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.03, 0.1, 200).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return env;
}

// 하늘 색. 띠(band)는 노을·저녁에 수평선 위로 깔리는 빛이고, 낮에는 쓰지 않는다
export interface SkyLook {
  top: number;
  horizon: number;
  sunDir: THREE.Vector3;
  sun: THREE.Color; // 태양 빛깔 (선형 값)
  disc: number; // 태양 원반 밝기
  halo: number; // 태양 둘레로 번지는 빛
  cloud: THREE.Color;
  cloudAmount: number;
  band: number; // 수평선 위 빛 띠의 색과 세기 (0이면 없음)
  bandAmount: number;
  bandHeight: number; // 띠가 가장 짙은 높이 (0 = 수평선, 1 = 머리 위)
  stars: number; // 별 밝기 (0이면 없음)
}

export const DAY_SKY: SkyLook = {
  top: 0x2f86d8, horizon: HORIZON, sunDir: SUN_DIR, sun: linear(1.0, 0.92, 0.75), disc: 3, halo: 0.18,
  cloud: linear(1, 1, 1), cloudAmount: 0.85, band: 0xffffff, bandAmount: 0, bandHeight: 0.05, stars: 0,
};

export function createSky(look: SkyLook = DAY_SKY) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(look.top) },
      uHorizon: { value: new THREE.Color(look.horizon) },
      uSunDir: { value: look.sunDir },
      uSunCol: { value: look.sun },
      uDisc: { value: look.disc },
      uHalo: { value: look.halo },
      uCloudCol: { value: look.cloud },
      uCloud: { value: look.cloudAmount },
      uBandCol: { value: new THREE.Color(look.band) },
      uBand: { value: look.bandAmount },
      uBandAt: { value: look.bandHeight },
      uStars: { value: look.stars },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDisc, uHalo, uCloud, uBand, uBandAt, uStars;
      uniform vec3 uTop, uHorizon, uSunDir, uSunCol, uCloudCol, uBandCol;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.0; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 dir = normalize(vDir);
        float up = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(up, 0.55));
        float sun = max(dot(dir, normalize(uSunDir)), 0.0);
        if (uBand > 0.0) {
          // 수평선 위 uBandAt 높이에서 가장 짙고 위로 갈수록 옅어지는 빛 띠. 해가 있는 쪽이 더 짙다
          float band = smoothstep(0.0, uBandAt, up) * (1.0 - smoothstep(uBandAt, uBandAt + 0.5, up));
          col = mix(col, uBandCol, uBand * band * (0.6 + 0.4 * sun));
        }
        col += uSunCol * (pow(sun, 600.0) * uDisc + pow(sun, 14.0) * uHalo);
        vec2 uv = dir.xz / (dir.y + 0.18) * 0.7 + uTime * 0.01;
        float c = smoothstep(0.5, 0.82, fbm(uv)) * smoothstep(0.02, 0.22, dir.y);
        if (uStars > 0.0) {
          // 별: 하늘을 칸으로 나눠 몇 칸에만 하나씩. 구름 뒤와 수평선 근처에서는 보이지 않는다
          vec2 sp = dir.xz / (dir.y + 0.4) * 46.0;
          vec2 cell = floor(sp);
          float pick = hash(cell);
          vec2 at = fract(sp) - 0.5 - (vec2(hash(cell + 7.3), hash(cell + 19.1)) - 0.5) * 0.6;
          float star = smoothstep(0.11, 0.0, length(at)) * step(0.9, pick) * (0.65 + 0.35 * sin(uTime * 2.2 + pick * 90.0));
          col += vec3(0.82, 0.9, 1.0) * star * uStars * smoothstep(0.08, 0.45, dir.y) * (1.0 - c);
        }
        col = mix(col, uCloudCol, c * uCloud);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
