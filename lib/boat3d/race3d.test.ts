import { describe, expect, it } from "vitest";
import { DRAG_STEER_PX, dragSteer } from "@/components/boat/input";
import { TRACKS } from "@/lib/boat/tracks";
import { FRAME_LIMIT_MS, RATIO_MIN, RATIO_STEP, createFrameGuard, stepFrameGuard } from "./perf";
import { RACE_THEMES, raceTheme } from "./theme";
import { MIN_HFOV, fovForAspect, horizontalFov, verticalFovFor } from "./view";
import { DAY_ENV, DAY_SKY, HORIZON, SUN_DIR } from "./water";

describe("코스 테마", () => {
  it("모든 코스의 테마에 색이 정해져 있다", () => {
    for (const tr of TRACKS) expect(raceTheme(tr.theme).id).toBe(tr.theme);
  });

  it("day는 테마가 생기기 전의 색 그대로다", () => {
    const d = RACE_THEMES.day;
    expect(d.sunDir).toBe(SUN_DIR);
    expect(d.sky).toBe(DAY_SKY);
    expect(d.env).toBe(DAY_ENV);
    expect(d.fog).toBe(HORIZON);
    expect(d.water).toMatchObject({ deep: 0x0a4f7d, shallow: 0x1fb5c9, sky: 0x8fcdf5, sparkAmount: 1, foam: 0xffffff, foamAmount: 0.28 });
    expect(d.water.spark.toArray()).toEqual([1, 0.95, 0.82]);
    expect(d.hemi).toEqual({ sky: 0xcfe9ff, ground: 0x2a6a8a, intensity: 0.9 });
    expect(d.sun).toEqual({ color: 0xfff1d6, intensity: 2.6 });
    expect(d.exposure).toBe(1.05);
    expect([d.tint, d.shallows, d.glow]).toEqual([0xffffff, 0xffffff, 0]);
    expect(DAY_SKY).toMatchObject({ top: 0x2f86d8, horizon: HORIZON, disc: 3, halo: 0.18, cloudAmount: 0.85, bandAmount: 0, stars: 0 });
    expect(DAY_SKY.sun.toArray()).toEqual([1, 0.92, 0.75]);
    expect(DAY_SKY.cloud.toArray()).toEqual([1, 1, 1]);
  });

  it("먼 바다·안개 색이 하늘의 수평선 색과 같아 경계가 드러나지 않는다", () => {
    for (const th of Object.values(RACE_THEMES)) {
      expect(th.fog, th.id).toBe(th.sky.horizon);
      expect(th.sky.sunDir, th.id).toBe(th.sunDir);
      expect(th.env.sunDir, th.id).toBe(th.sunDir);
      expect(th.sunDir.length(), th.id).toBeCloseTo(1, 6);
      expect(th.sunDir.y, th.id).toBeGreaterThan(0); // 해·달은 수평선 위
    }
  });

  it("노을은 해가 낮고, 저녁은 가장 어두우며 게이트·부표가 가장 빛난다", () => {
    const { day, sunset, dusk } = RACE_THEMES;
    expect(sunset.sunDir.y).toBeLessThan(0.3);
    expect(sunset.sunDir.y).toBeLessThan(day.sunDir.y);
    expect(dusk.sun.intensity).toBeLessThan(sunset.sun.intensity);
    expect(dusk.sky.stars).toBeGreaterThan(0);
    expect(dusk.glow).toBeGreaterThan(sunset.glow);
    expect(sunset.glow).toBeGreaterThan(day.glow);
  });
});

describe("프레임 지키기", () => {
  const run = (frameMs: number, seconds: number, ratio: number, g = createFrameGuard()) => {
    const changes: number[] = [];
    for (let t = 0; t < seconds * 1000; t += frameMs) {
      const next = stepFrameGuard(g, frameMs, ratio);
      if (next !== ratio) changes.push((ratio = next));
    }
    return { ratio, changes };
  };

  it("60fps면 해상도를 건드리지 않는다", () => {
    expect(run(16.7, 30, 1.5)).toEqual({ ratio: 1.5, changes: [] });
    expect(run(FRAME_LIMIT_MS, 30, 1.5).changes).toEqual([]); // 기준과 같으면 느린 것이 아니다
  });

  it("느린 창이 2번 이어질 때마다 0.15씩 낮추고 0.75에서 멈춘다", () => {
    const g = createFrameGuard();
    expect(run(30, 1.9, 1.5, g).changes).toEqual([]); // 느린 창 한 번으로는 낮추지 않는다
    expect(run(30, 0.2, 1.5, g).changes).toEqual([1.35]);
    const long = run(30, 60, 1.5);
    expect(long.changes).toEqual([1.35, 1.2, 1.05, 0.9, 0.75]);
    expect(long.ratio).toBe(RATIO_MIN);
    expect(RATIO_STEP).toBe(0.15);
  });

  it("느린 창 사이에 빠른 창이 끼면 다시 센다", () => {
    const g = createFrameGuard();
    let ratio = 1;
    for (let k = 0; k < 6; k++) {
      ratio = run(30, 1, ratio, g).ratio; // 느린 1초
      ratio = run(10, 1, ratio, g).ratio; // 빠른 1초
    }
    expect(ratio).toBe(1);
  });

  it("다시 올리지 않고, 처음부터 최저보다 낮으면 그대로 둔다", () => {
    const g = createFrameGuard();
    const low = run(40, 10, 1, g).ratio;
    expect(low).toBe(0.75);
    expect(run(8, 30, low, g).ratio).toBe(0.75);
    expect(run(40, 10, 0.5).ratio).toBe(0.5);
  });

  it("탭을 숨겼다 돌아온 긴 프레임은 세지 않는다", () => {
    const g = createFrameGuard();
    let ratio = 1;
    for (let k = 0; k < 5; k++) {
      ratio = run(16, 0.9, ratio, g).ratio;
      ratio = stepFrameGuard(g, 20000, ratio);
    }
    expect(ratio).toBe(1);
    expect(stepFrameGuard(g, -5, 1)).toBe(1); // 첫 프레임의 음수·0 간격도 무시
    expect(stepFrameGuard(g, NaN, 1)).toBe(1);
  });
});

describe("세로 화면 시야각", () => {
  it("가로 화면은 원래 시야각 그대로다", () => {
    for (const aspect of [1, 4 / 3, 16 / 9, 844 / 390]) {
      expect(fovForAspect(62, 0, aspect)).toBe(62);
      expect(fovForAspect(74, 17.7, aspect)).toBeCloseTo(91.7, 9);
    }
  });

  it("세로 화면에서 가로 시야각이 55° 아래로 내려가지 않는다", () => {
    for (const aspect of [0.99, 0.75, 390 / 844, 375 / 667, 0.4, 0.3]) {
      for (const extra of [0, 9, 17.7]) {
        for (const base of [62, 74]) {
          const fov = fovForAspect(base, extra, aspect);
          expect(horizontalFov(fov, aspect), `${aspect} ${extra}`).toBeGreaterThanOrEqual(MIN_HFOV - 1e-9);
          expect(fov).toBeGreaterThanOrEqual(base + extra); // 넓히기만 한다
          expect(fov).toBeLessThan(140);
        }
      }
    }
    // 아이폰 세로(390×844): 62°로는 가로 31°밖에 안 나온다 → 약 97°로 넓힌다
    expect(horizontalFov(62, 390 / 844)).toBeLessThan(32);
    expect(fovForAspect(62, 0, 390 / 844)).toBeCloseTo(verticalFovFor(55, 390 / 844), 9);
    expect(fovForAspect(62, 0, 390 / 844)).toBeGreaterThan(96);
    // 속도가 붙으면 세로에서도 조금 더 넓어진다 (속도감)
    expect(fovForAspect(62, 17.7, 390 / 844)).toBeGreaterThan(fovForAspect(62, 0, 390 / 844));
  });

  it("화면비가 1을 지날 때 시야각이 튀지 않는다", () => {
    expect(Math.abs(fovForAspect(62, 0, 0.999) - fovForAspect(62, 0, 1))).toBeLessThan(0.01);
  });
});

describe("끌어서 조향", () => {
  it("누른 자리에서 끈 거리 / 70px, -1..1로 자른다", () => {
    expect(DRAG_STEER_PX).toBe(70);
    expect(dragSteer(0)).toBe(0);
    expect(dragSteer(35)).toBe(0.5);
    expect(dragSteer(-35)).toBe(-0.5);
    expect(dragSteer(70)).toBe(1);
    expect(dragSteer(300)).toBe(1);
    expect(dragSteer(-300)).toBe(-1);
  });
});
