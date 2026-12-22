import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TRACK_HALF, createCourse, distanceToCourse } from "@/lib/boat/race";
import { TRACKS } from "@/lib/boat/tracks";
import { PLAYER_STYLE, createBuoys, createJetSki } from "./models";
import { chop, createHop, stepHop } from "./bounce";
import { boundaryPoints, clearOfCourse, fitCourse } from "./track";
import { waveHeight } from "./water";

describe("3D 모델", () => {
  it("제트스키는 앞(+x)으로 긴 모양이다", () => {
    const { group } = createJetSki(PLAYER_STYLE);
    const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(size.z * 2);
  });
});

describe("파도", () => {
  it("높이가 진폭 범위를 넘지 않고 시간에 따라 변한다", () => {
    for (let i = 0; i < 200; i++) {
      expect(Math.abs(waveHeight(i * 7.3, i * 3.1, i * 0.4))).toBeLessThanOrEqual(1.25 * 0.35 + 1e-9);
    }
    expect(Math.abs(waveHeight(10, 10, 0) - waveHeight(10, 10, 2.5))).toBeGreaterThan(0.05);
  });
});

describe("코스 경계 부표", () => {
  const pts = boundaryPoints(createCourse(), TRACK_HALF);

  it("코스 폭만큼 떨어진 곳에 충분한 개수가 놓인다", () => {
    expect(pts.length).toBeGreaterThan(40);
  });

  it("부표는 코스 안쪽 주행 구간을 침범하지 않는다", async () => {
    const { distanceToCourse } = await import("@/lib/boat/race");
    const course = createCourse();
    for (const p of pts) {
      const d = distanceToCourse(course, p.x, p.y);
      expect(d).toBeGreaterThanOrEqual(TRACK_HALF - 0.51);
      expect(d).toBeLessThanOrEqual(TRACK_HALF + 0.01);
    }
  });

  it("부표 사이 간격이 일정 이상 유지된다", () => {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThanOrEqual(14);
      }
    }
  });
});

describe("코스마다 달라지는 것들", () => {
  it("어느 코스에서든 경계 부표가 충분히 놓이고 주행 구간을 침범하지 않는다", () => {
    for (const tr of TRACKS) {
      const pts = boundaryPoints(tr.points, TRACK_HALF);
      expect(pts.length, tr.id).toBeGreaterThan(40);
      for (const p of pts) {
        const d = distanceToCourse(tr.points, p.x, p.y);
        expect(d, tr.id).toBeGreaterThanOrEqual(TRACK_HALF - 0.51);
        expect(d, tr.id).toBeLessThanOrEqual(TRACK_HALF + 0.01);
      }
    }
  });

  it("미니맵 배율: 코스와 코스 폭이 여백 안에 들어오고, 가로세로 어느 한쪽은 꽉 찬다", () => {
    const W = 160, H = 104, PAD = 10;
    for (const tr of TRACKS) {
      const fit = fitCourse(tr.points, W, H, PAD, TRACK_HALF);
      const xs = tr.points.flatMap((p) => [fit.ox + (p.x - TRACK_HALF) * fit.scale, fit.ox + (p.x + TRACK_HALF) * fit.scale]);
      const ys = tr.points.flatMap((p) => [fit.oy + (p.y - TRACK_HALF) * fit.scale, fit.oy + (p.y + TRACK_HALF) * fit.scale]);
      expect(Math.min(...xs), tr.id).toBeGreaterThanOrEqual(PAD - 1e-6);
      expect(Math.max(...xs), tr.id).toBeLessThanOrEqual(W - PAD + 1e-6);
      expect(Math.min(...ys), tr.id).toBeGreaterThanOrEqual(PAD - 1e-6);
      expect(Math.max(...ys), tr.id).toBeLessThanOrEqual(H - PAD + 1e-6);
      const fillX = (Math.max(...xs) - Math.min(...xs)) / (W - PAD * 2), fillY = (Math.max(...ys) - Math.min(...ys)) / (H - PAD * 2);
      expect(Math.max(fillX, fillY), tr.id).toBeCloseTo(1, 6);
      // 지도 한가운데 = 코스 경계 상자의 한가운데
      expect((Math.min(...xs) + Math.max(...xs)) / 2, tr.id).toBeCloseTo(W / 2, 6);
      expect((Math.min(...ys) + Math.max(...ys)) / 2, tr.id).toBeCloseTo(H / 2, 6);
    }
  });

  it("풍경은 어느 코스에서든 코스 폭 밖으로 밀려난다 (이미 떨어져 있으면 그 자리 그대로)", () => {
    for (const tr of TRACKS) {
      for (const clear of [TRACK_HALF + 8, 60, 160]) {
        // 코스 위·안쪽·바깥을 고루 훑는다
        for (let x = -400; x <= 400; x += 40) {
          for (let y = -300; y <= 300; y += 40) {
            const before = distanceToCourse(tr.points, x, y);
            const p = clearOfCourse(tr.points, x, y, clear);
            expect(distanceToCourse(tr.points, p.x, p.y), `${tr.id} (${x},${y})`).toBeGreaterThanOrEqual(clear);
            if (before >= clear) expect(p).toEqual({ x, y });
            else expect(Math.hypot(p.x - x, p.y - y)).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("빛나는 부표(노을·저녁)는 공유 재질을 건드리지 않고 따로 만든다", () => {
    const plain = createBuoys(3), lit = createBuoys(3, 0.5);
    expect(lit.material).not.toBe(plain.material);
    expect((lit.material as THREE.MeshStandardMaterial).emissiveIntensity).toBe(0.5);
    expect((plain.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(0);
    expect(createBuoys(3).material).toBe(plain.material);
  });
});

describe("통통 튀는 연출", () => {
  const ride = (v: number, seconds = 20) => {
    const h = createHop();
    const dt = 1 / 60;
    let air = 0, lands = 0, below = false;
    for (let i = 0; i < seconds / dt; i++) {
      const t = i * dt, x = v * t, z = 0.3 * v * t;
      const surf = waveHeight(x, z, t) + chop(x, z, t);
      if (stepHop(h, surf, dt, v / 30) > 0) lands++;
      if (h.airborne) air++;
      if (h.y < surf - 1e-9) below = true;
    }
    return { airRatio: (air * dt) / seconds, lands, below };
  };

  it("멈춰 있으면 튀지 않고 물에 떠 있다", () => {
    expect(ride(0)).toMatchObject({ airRatio: 0, lands: 0 });
  });

  it("보통 속도부터 파도 리듬에 맞춰 계속 통통 튄다", () => {
    const mid = ride(20, 20);
    expect(mid.lands / 20).toBeGreaterThan(1.5); // 착수 충격이 있는 튐만 세서 초당 1.5번 이상
    const top = ride(30, 20);
    expect(top.lands / 20).toBeGreaterThan(1.5);
    expect(top.airRatio).toBeGreaterThan(0.5);
    expect(top.airRatio).toBeLessThan(0.95); // 계속 떠 있지는 않고 착수한다
  });

  it("어떤 속도에서도 수면 아래로 파고들지 않는다", () => {
    for (const v of [0, 15, 30, 45]) expect(ride(v, 10).below).toBe(false);
  });
});
