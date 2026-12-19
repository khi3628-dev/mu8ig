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
      uSky: { value: new THREE.Color(0x8fcdf5) },
      uHorizon: { value: new THREE.Color(HORIZON) },
      uSunDir: { value: SUN_DIR },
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
      uniform vec3 uDeep, uShallow, uSky, uHorizon, uSunDir;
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
        col += vec3(1.0, 0.95, 0.82) * pow(max(dot(N, H), 0.0), 220.0) * 1.6 * uSpark;
        col = mix(col, vec3(1.0), smoothstep(0.62, 1.0, vH) * uFoam);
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

// 레이스용 환경맵: 맑은 하늘 + 눈부신 태양 + 뭉게구름 + 바다. 유광 선체에 수평선과 태양이 비쳐 보인다
export function createOceanEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const dome = new THREE.SphereGeometry(60, 48, 32);
  const pos = dome.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0x2a7fd6), haze = new THREE.Color(0xdff1fb), sea = new THREE.Color(0x1aa3b8), deep = new THREE.Color(0x06324f);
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
  const sun = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 54, 42) }));
  sun.position.copy(SUN_DIR).multiplyScalar(50);
  scene.add(sun);
  const cloud = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.5, 1.5) });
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

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x2f86d8) },
      uHorizon: { value: new THREE.Color(HORIZON) },
      uSunDir: { value: SUN_DIR },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTop, uHorizon, uSunDir;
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
        col += vec3(1.0, 0.92, 0.75) * (pow(sun, 600.0) * 3.0 + pow(sun, 14.0) * 0.18);
        vec2 uv = dir.xz / (dir.y + 0.18) * 0.7 + uTime * 0.01;
        float c = smoothstep(0.5, 0.82, fbm(uv)) * smoothstep(0.02, 0.22, dir.y);
        col = mix(col, vec3(1.0), c * 0.85);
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
