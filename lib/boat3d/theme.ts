// 코스 테마(낮·노을·저녁)별 하늘·바다·조명 색. day는 테마가 생기기 전 레이스 화면의 색 그대로다.
import * as THREE from "three";
import type { TrackTheme } from "@/lib/boat/tracks";
import { DAY_ENV, DAY_SKY, HORIZON, SUN_DIR, linear, type EnvLook, type SkyLook } from "./water";

export interface RaceTheme {
  id: TrackTheme;
  sunDir: THREE.Vector3; // 해(저녁에는 달)가 있는 쪽
  sky: SkyLook;
  env: EnvLook;
  fog: number; // 먼 물체가 섞여 드는 색 (하늘의 수평선 색과 같아야 경계가 보이지 않는다)
  water: { deep: number; shallow: number; sky: number; spark: THREE.Color; sparkAmount: number; foam: number; foamAmount: number };
  hemi: { sky: number; ground: number; intensity: number };
  sun: { color: number; intensity: number };
  exposure: number;
  tint: number; // 빛을 받지 않는 흰 것들(물보라·항적·물결 링)에 곱하는 색. 어두운 장면에서 혼자 하얗게 뜨지 않게
  shallows: number; // 섬 둘레 얕은 바다 무늬에 곱하는 색
  glow: number; // 게이트·부표·부스트 패드가 스스로 내는 빛 (0 = 없음, 1 = 저녁)
}

const sunAt = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

const day: RaceTheme = {
  id: "day",
  sunDir: SUN_DIR,
  sky: DAY_SKY,
  env: DAY_ENV,
  fog: HORIZON,
  water: { deep: 0x0a4f7d, shallow: 0x1fb5c9, sky: 0x8fcdf5, spark: linear(1.0, 0.95, 0.82), sparkAmount: 1, foam: 0xffffff, foamAmount: 0.28 },
  hemi: { sky: 0xcfe9ff, ground: 0x2a6a8a, intensity: 0.9 },
  sun: { color: 0xfff1d6, intensity: 2.6 },
  exposure: 1.05,
  tint: 0xffffff,
  shallows: 0xffffff,
  glow: 0,
};

// 노을: 수평선 가까이 내려온 해, 주황빛 수평선에서 분홍 띠를 지나 남보라로 올라가는 하늘
const SUNSET_SUN = sunAt(0.62, 0.16, -0.7);
const sunset: RaceTheme = {
  id: "sunset",
  sunDir: SUNSET_SUN,
  sky: {
    top: 0x2b2f82, horizon: 0xffa968, sunDir: SUNSET_SUN, sun: linear(1.0, 0.6, 0.28), disc: 5, halo: 0.6,
    cloud: linear(1.0, 0.55, 0.5), cloudAmount: 0.8, band: 0xe9608e, bandAmount: 0.72, bandHeight: 0.17, stars: 0,
  },
  env: {
    top: 0x333a96, haze: 0xffa968, sea: 0x2c6f96, deep: 0x0a2244,
    sun: new THREE.Color(60, 30, 11), cloud: new THREE.Color(1.5, 0.9, 0.78), sunDir: SUNSET_SUN,
  },
  fog: 0xffa968,
  water: { deep: 0x0e2c5c, shallow: 0x2b7ba0, sky: 0xdc8f9b, spark: linear(1.0, 0.66, 0.34), sparkAmount: 1.7, foam: 0xffe9dc, foamAmount: 0.26 },
  hemi: { sky: 0xffc7a6, ground: 0x2b4f86, intensity: 0.85 },
  sun: { color: 0xffa262, intensity: 2.5 },
  exposure: 1.05,
  tint: 0xffe6d8,
  shallows: 0xffd9c4,
  glow: 0.4,
};

// 저녁: 짙은 남색 하늘에 달과 별, 수평선에 남은 보랏빛. 장면이 어두운 만큼 게이트·부표·패드가 빛난다
const DUSK_MOON = sunAt(-0.42, 0.5, -0.62);
const dusk: RaceTheme = {
  id: "dusk",
  sunDir: DUSK_MOON,
  sky: {
    top: 0x070f2e, horizon: 0x34508f, sunDir: DUSK_MOON, sun: linear(0.8, 0.88, 1.0), disc: 2.4, halo: 0.07,
    cloud: linear(0.2, 0.25, 0.42), cloudAmount: 0.6, band: 0x8a5aa8, bandAmount: 0.5, bandHeight: 0.05, stars: 0.9,
  },
  env: {
    top: 0x0a1338, haze: 0x34508f, sea: 0x12407a, deep: 0x030818,
    sun: new THREE.Color(16, 19, 26), cloud: new THREE.Color(0.3, 0.36, 0.55), sunDir: DUSK_MOON,
  },
  fog: 0x34508f,
  water: { deep: 0x061a44, shallow: 0x14509a, sky: 0x41599f, spark: linear(0.72, 0.84, 1.0), sparkAmount: 1.3, foam: 0xa9bdf0, foamAmount: 0.22 },
  hemi: { sky: 0x7f97dc, ground: 0x0c1c44, intensity: 0.95 },
  sun: { color: 0xa8c0ff, intensity: 1.5 },
  exposure: 1.05,
  tint: 0xa3b6ee,
  shallows: 0x4a78b8,
  glow: 1,
};

export const RACE_THEMES: Record<TrackTheme, RaceTheme> = { day, sunset, dusk };

export const raceTheme = (id: TrackTheme): RaceTheme => RACE_THEMES[id] ?? day;
