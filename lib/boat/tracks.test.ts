import { describe, expect, it } from "vitest";
import {
  BASE_STATS, CHECKPOINT_RADIUS, LAPS, RANK_PRIZE, TIME_LIMIT, TRACK_HALF, createRace, distanceToCourse, raceResult, updateRace,
  type RaceState,
} from "./race";
import { LEAGUES, aiSpeedBonus, leagueIndex, trophyChange } from "./league";
import { FEATURED_BONUS, TRACKS, featuredTrack, trackById, unlockedTracks } from "./tracks";

// 다음 부표를 향해 핸들을 꺾고 계속 가속하는 단순한 운전
function drive(s: RaceState) {
  const p = s.racers[0];
  const cp = s.course[p.next];
  const want = Math.atan2(cp.y - p.y, cp.x - p.x);
  const diff = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading));
  return { throttle: 1, steer: Math.max(-1, Math.min(1, diff * 2)), fish: false };
}

function run(s: RaceState) {
  for (let i = 0; i < (TIME_LIMIT + 5) * 60 && !s.done; i++) updateRace(s, 1 / 60, drive(s), () => 0.5);
  return raceResult(s);
}

function segDist(a: { x: number; y: number }, b: { x: number; y: number }, p: { x: number; y: number }) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

describe("코스", () => {
  it("첫 코스는 처음부터 열려 있고, 리그가 오를 때마다 하나씩 열린다", () => {
    expect(unlockedTracks(0).map((t) => t.id)).toEqual(["lagoon"]);
    for (let lg = 0; lg < LEAGUES.length; lg++) expect(unlockedTracks(lg).length).toBe(Math.min(TRACKS.length, lg + 1));
    expect(trackById("없는 코스").id).toBe("lagoon");
  });

  for (const track of TRACKS) {
    describe(track.name, () => {
      const c = track.points;
      const n = c.length;

      it("부표 사이가 충분히 멀고, 코스가 자기 자신과 겹치지 않는다", () => {
        for (let i = 0; i < n; i++) {
          const a = c[i], b = c[(i + 1) % n];
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(CHECKPOINT_RADIUS * 2);
          // 이웃하지 않은 구간과는 코스 폭 두 배 넘게 떨어져 있다
          for (let j = 0; j < n; j++) {
            if (j === i || (j + 1) % n === i || j === (i + 1) % n) continue;
            const d = Math.min(segDist(c[j], c[(j + 1) % n], a), segDist(c[j], c[(j + 1) % n], b));
            expect(d).toBeGreaterThan(TRACK_HALF * 2 + 8);
          }
        }
      });

      it("화면(미니맵·바다) 범위 안에 들어온다", () => {
        for (const p of c) {
          expect(Math.abs(p.x)).toBeLessThanOrEqual(240);
          expect(Math.abs(p.y)).toBeLessThanOrEqual(150);
        }
      });

      it("출발 그리드가 코스에서 크게 벗어나지 않는다", () => {
        const s = createRace(() => 0.5, BASE_STATS, undefined, null, { track: track.id });
        for (const r of s.racers) expect(distanceToCourse(s.course, r.x, r.y)).toBeLessThan(TRACK_HALF + 12);
      });

      it("업그레이드 없이 부표만 따라가도 제한 시간 안에 완주하고, AI도 모두 완주한다", () => {
        const s = createRace(() => 0.5, BASE_STATS, undefined, null, { track: track.id });
        const r = run(s);
        expect(r.finished).toBe(true);
        expect(r.time).toBeLessThan(TIME_LIMIT - 15);
        expect(r.track).toBe(track.id);
        for (let i = 0; i < 4000 && s.racers.some((x) => x.finishTime === null); i++) {
          s.done = false;
          updateRace(s, 1 / 60, { throttle: 0, steer: 0, fish: false }, () => 0.5);
        }
        for (const x of s.racers) {
          expect(x.lap).toBe(LAPS);
          expect(x.finishTime!).toBeLessThan(TIME_LIMIT + 30);
        }
      });
    });
  }

  it("오늘의 코스는 열린 코스 중에서 날짜로 정해진다", () => {
    expect(featuredTrack("2026-12-22", 0)).toBe("lagoon");
    const picks = new Set<string>();
    for (let d = 1; d <= 28; d++) picks.add(featuredTrack(`2026-12-${String(d).padStart(2, "0")}`, 4));
    expect(picks.size).toBeGreaterThan(2);
    for (const id of picks) expect(unlockedTracks(4).some((t) => t.id === id)).toBe(true);
    expect(FEATURED_BONUS).toBeGreaterThan(0);
  });
});

describe("리그", () => {
  it("트로피가 쌓이면 리그가 오른다", () => {
    expect(leagueIndex(0)).toBe(0);
    expect(leagueIndex(99)).toBe(0);
    expect(leagueIndex(100)).toBe(1);
    expect(leagueIndex(99999)).toBe(LEAGUES.length - 1);
  });

  it("첫 리그에서는 트로피를 잃지 않고, 그 위에서는 하위권이면 잃는다", () => {
    expect(trophyChange(1, true, 0)).toBe(30);
    expect(trophyChange(6, true, 50)).toBe(0);
    expect(trophyChange(6, true, 400)).toBeLessThan(0);
    expect(trophyChange(1, false, 400)).toBe(0); // 완주 못 하면 얻지 못한다
    expect(trophyChange(6, false, 400)).toBeLessThan(0);
  });

  it("리그가 높을수록 상대가 빠르고 상금이 크다", () => {
    const base = createRace(() => 0.5);
    const high = createRace(() => 0.5, BASE_STATS, undefined, null, { trophies: 1000 });
    expect(aiSpeedBonus(0)).toBe(0);
    for (let i = 1; i < base.racers.length; i++) expect(high.racers[i].topSpeed).toBeCloseTo(base.racers[i].topSpeed + aiSpeedBonus(1000), 5);
    expect(high.racers[0].topSpeed).toBe(base.racers[0].topSpeed);

    const rBase = run(base), rHigh = run(createRace(() => 0.5, { ...BASE_STATS, topSpeed: 60 }, undefined, null, { trophies: 1000, prizeBonus: 0.25 }));
    expect(rBase.prize).toBe(RANK_PRIZE[rBase.rank - 1]);
    expect(rHigh.rank).toBe(1);
    expect(rHigh.prize).toBe(Math.round(RANK_PRIZE[0] * LEAGUES[leagueIndex(1000)].prizeMult * 1.25));
    expect(rHigh.trophies).toBe(30);
    expect(rHigh.trophiesBefore).toBe(1000);
  });

  it("상대 속도 배수는 AI에게만 걸린다", () => {
    const base = createRace(() => 0.5);
    const easy = createRace(() => 0.5, BASE_STATS, undefined, null, { aiScale: 0.9 });
    expect(easy.racers[0].topSpeed).toBe(base.racers[0].topSpeed);
    for (let i = 1; i < base.racers.length; i++) expect(easy.racers[i].topSpeed).toBeCloseTo(base.racers[i].topSpeed * 0.9, 5);
  });

  it("업그레이드를 끝까지 하면 최고 리그에서도 부스트로 선두 AI를 따라잡을 만큼 빠르다", async () => {
    const { UPGRADES, createSave, playerStats } = await import("./paradise");
    const s = createSave();
    s.upgrades.engine = UPGRADES.engine.costs.length;
    const top = createRace(() => 0.5, playerStats(s), undefined, null, { trophies: 5000 });
    const lead = Math.max(...top.racers.slice(1).map((r) => r.topSpeed));
    expect(top.racers[0].topSpeed).toBeGreaterThan(lead * 0.95); // 달리기만 해서는 조금 모자라고, 부스트(1.4배)를 써야 앞선다
  });
});
