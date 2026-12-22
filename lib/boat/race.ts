// 수상스키 랩 레이스 로직. 렌더링과 분리된 순수 로직이라 테스트할 수 있다.
// 좌표 단위는 미터. 부표(체크포인트)를 순서대로 통과해 3바퀴를 돌면 완주.

import { GHOST_DT, createRecording, recordSample, recordSplit, type GhostRun, type Recording } from "./ghost";
import { LEAGUES, aiSpeedBonus, leagueIndex, trophyChange } from "./league";
import { trackById, type TrackId } from "./tracks";

export const LAPS = 3;
export const TIME_LIMIT = 180;
export const COUNTDOWN = 3;
export const TRACK_HALF = 18; // 코스 중심선에서 이 거리 밖이면 코스 이탈
export const CHECKPOINT_RADIUS = 30; // 코스 폭 안쪽 모서리(최대 25.1m)까지 덮어, 코스 위로 달리면 반드시 통과한다
export const CATCH_RADIUS = 9;
export const RANK_PRIZE = [1500, 1000, 700, 450, 300, 200];

const MAX_SPEED = 30;
const OFF_TRACK_SPEED = 15;
const BOOST_MULT = 1.4;
const ACCEL = 14;
const BRAKE = 25;
const DRAG = 6;
const TURN_RATE = 2.2;
const BOOST_TIME = 1.5;
const BOOST_RADIUS = 5;
const CATCH_SLOW_TIME = 1;
const REVERSE_SPEED = 7; // 후진 최고 속도 (약 25km/h)
const REVERSE_ACCEL = 6;
const HULL_RADIUS = 1.6; // 제트스키끼리 부딪히는 반경 (m)
const CONTACT_SLOW = 0.95; // 부딪힐 때마다 남는 속도 비율
// 범퍼카처럼 부딪히면 서로 튕겨 나간다: 튕김 속도 = 기본 + 부딪힌 속도 × 비율 (상한 있음), 금방 잦아든다
const BUMP_BASE = 2.5;
const BUMP_GAIN = 0.5;
const BUMP_MAX = 7;
const BUMP_DECAY = 4; // 1/초
const PACK_GAIN = 0.08; // AI 접전 보정: 체크포인트 하나 차이당 속도 ±8%
const PACK_MAX = 0.22; // 보정 상한 ±22% (잘하는 사람에게도 긴장을 주고, 서툰 사람은 꼴찌로 고정되지 않게)

export interface Point { x: number; y: number }

// 업그레이드로 바뀌는 플레이어 능력치
export interface PlayerStats {
  topSpeed: number;
  turnRate: number;
  catchRadius: number;
}

export const BASE_STATS: PlayerStats = { topSpeed: MAX_SPEED, turnRate: TURN_RATE, catchRadius: CATCH_RADIUS };

// 파라다이스 시설이 플레이어에게 주는 레이스 효과
export interface RacePerks {
  prize: number; // 순위 상금 보너스 비율
  fish: number; // 낚시 코인 보너스 비율
  startSpeed: number; // 출발 신호와 동시에 갖는 속도 (m/s)
  boost: number; // 파도 부스트 지속시간 보너스 비율
}

export const NO_PERKS: RacePerks = { prize: 0, fish: 0, startSpeed: 0, boost: 0 };

export interface Racer {
  name: string;
  color: string;
  isPlayer: boolean;
  x: number;
  y: number;
  heading: number; // 라디안, 0 = +x
  speed: number;
  topSpeed: number; // AI 목표 속도
  laneOffset: number; // AI가 중심선에서 벗어나 달리는 거리
  lap: number;
  next: number; // 다음에 통과할 체크포인트 인덱스
  finishTime: number | null;
  boost: number;
  slow: number;
  kx: number; // 부딪혀 튕겨 나가는 속도 (m/s)
  ky: number;
}

export interface FishSpecies { name: string; emoji: string; value: number; weight: number }

// emoji는 2D 버전이 물 위에 그리는 물고기 그림 (화면 문구에는 쓰지 않는다)
export const FISH: FishSpecies[] = [
  { name: "정어리", emoji: "🐟", value: 30, weight: 50 },
  { name: "고등어", emoji: "🐠", value: 60, weight: 30 },
  { name: "참치", emoji: "🐡", value: 150, weight: 15 },
  { name: "황금 청새치", emoji: "✨", value: 400, weight: 5 },
];

export interface JumpingFish {
  id: number;
  species: number; // FISH 인덱스
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface RaceInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  fish: boolean; // 이번 프레임에 낚시 키를 눌렀는지
  reverse?: boolean; // 기어 R: 가속 키가 뒤로 가속한다
}

// 레이스마다 달라지는 조건
export interface RaceOptions {
  track?: TrackId; // 달릴 코스 (기본 라군 서킷)
  trophies?: number; // 출전 시점의 트로피. 상대 속도와 상금 배수를 정한다
  prizeBonus?: number; // 오늘의 코스 등 추가 상금 비율
  aiScale?: number; // 상대 최고 속도 배수 (처음 몇 판을 쉽게 할 때 1보다 작게)
}

export interface RaceState {
  stats: PlayerStats;
  perks: RacePerks;
  track: TrackId;
  trophies: number;
  prizeBonus: number;
  ghost: GhostRun | null; // 함께 달릴 베스트 기록
  recording: Recording; // 이번 레이스의 플레이어 주행 기록
  time: number; // 출발 신호 이후 경과 시간 (카운트다운 중엔 음수)
  course: Point[];
  boostPads: Point[];
  racers: Racer[]; // [0]이 플레이어
  fish: JumpingFish[];
  caught: number[]; // 잡은 물고기 종 인덱스
  lastCatch: { species: number; at: number } | null;
  contacts: number; // 플레이어가 다른 제트스키와 부딪힌 횟수 (효과음용)
  touching: Set<string>; // 지금 맞닿아 있는 쌍 (부딪히는 순간만 감속·집계하려고)
  fishTimer: number;
  nextFishId: number;
  message: string;
  messageTimer: number;
  done: boolean;
}

export interface RaceResult {
  rank: number; // 1부터
  finished: boolean;
  time: number;
  prize: number;
  fishCoins: number;
  caught: number[];
  perks: RacePerks;
  track: TrackId;
  trophies: number; // 이번 레이스로 얻거나 잃은 트로피
  trophiesBefore: number; // 출전 시점의 트로피
  run: GhostRun | null; // 완주했을 때만 남는 이번 주행 기록
  bestBefore: number | null; // 이번 레이스 전의 베스트 기록
  standings: { name: string; isPlayer: boolean; time: number | null }[];
}

// 선두 AI는 업그레이드 없는 플레이어(30)보다 약간 빠르다. 뒤처진 쪽을 당겨 주는 접전 보정(PACK_*)이
// 서툰 사람을 꼴찌에 고정하지 않게 막아 주고, 잘하는 사람에게는 추월 경쟁을 만든다.
const AI_PROFILES = [
  { name: "마르코", color: "#ef4444", topSpeed: 30.5 },
  { name: "소피아", color: "#f97316", topSpeed: 29.3 },
  { name: "레오", color: "#22c55e", topSpeed: 28.2 },
  { name: "아이라", color: "#a855f7", topSpeed: 27.1 },
  { name: "카이", color: "#0ea5e9", topSpeed: 26 },
];

export function createCourse(track: TrackId = "lagoon"): Point[] {
  return trackById(track).points.map((p) => ({ x: p.x, y: p.y }));
}

export function createRace(
  rand: () => number = Math.random,
  stats: PlayerStats = BASE_STATS,
  perks: RacePerks = NO_PERKS,
  ghost: GhostRun | null = null,
  opts: RaceOptions = {},
): RaceState {
  const track = trackById(opts.track ?? "lagoon").id;
  const trophies = Math.max(0, opts.trophies ?? 0);
  const course = createCourse(track);
  const start = course[0];
  const second = course[1];
  const heading = Math.atan2(second.y - start.y, second.x - start.x);
  // 출발선 뒤쪽으로 2열 그리드 배치
  const back = { x: -Math.cos(heading), y: -Math.sin(heading) };
  const side = { x: -Math.sin(heading), y: Math.cos(heading) };
  const faster = aiSpeedBonus(trophies);
  const profiles = [{ name: "나", color: "#ffffff", topSpeed: stats.topSpeed }, ...AI_PROFILES.map((p) => ({ ...p, topSpeed: (p.topSpeed + faster) * (opts.aiScale ?? 1) }))];
  const racers: Racer[] = profiles.map((p, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    return {
      ...p,
      isPlayer: i === 0,
      x: start.x + back.x * (8 + row * 10) + side.x * col * 6,
      y: start.y + back.y * (8 + row * 10) + side.y * col * 6,
      heading,
      speed: i === 0 ? perks.startSpeed : 0, // 카운트다운 중엔 움직이지 않다가 GO와 동시에 이 속도로 출발
      laneOffset: i === 0 ? 0 : (rand() - 0.5) * 16,
      lap: 0,
      next: 1,
      finishTime: null,
      boost: 0,
      slow: 0,
      kx: 0,
      ky: 0,
    };
  });
  const boostPads = course
    .filter((_, i) => i % 2 === 1)
    .map((p, j) => {
      const q = course[(j * 2 + 2) % course.length];
      return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    });
  return {
    stats,
    perks,
    track,
    trophies,
    prizeBonus: opts.prizeBonus ?? 0,
    ghost,
    recording: createRecording(),
    time: -COUNTDOWN,
    course,
    boostPads,
    racers,
    fish: [],
    caught: [],
    lastCatch: null,
    contacts: 0,
    touching: new Set(),
    fishTimer: 1,
    nextFishId: 1,
    message: "",
    messageTimer: 0,
    done: false,
  };
}

export function distanceToCourse(course: Point[], x: number, y: number) {
  let best = Infinity;
  for (let i = 0; i < course.length; i++) {
    const a = course[i];
    const b = course[(i + 1) % course.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)));
  }
  return best;
}

// 선분 a→b 위로 투영한 위치(0~1)와 거리
function segmentPos(a: Point, b: Point, x: number, y: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return { t, d: Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) };
}

// 순위 계산용 진행도: 통과한 체크포인트 수 + 구간 위 위치(0~1).
// 마지막으로 통과한 부표의 앞뒤 두 구간에 투영해 가까운 쪽에 더 무게를 두고 섞는다. 부표는 판정 반경만큼
// 앞에서 통과되므로, 통과 순간에도, 코너 안쪽에서 구간이 바뀔 때도 값이 튀거나 멈추지 않는다.
export function progress(state: RaceState, r: Racer) {
  const c = state.course;
  const n = c.length;
  const passed = r.lap * n + ((r.next - 1 + n) % n);
  const prev = c[(r.next - 1 + n) % n];
  const before = segmentPos(c[(r.next - 2 + n) % n], prev, r.x, r.y);
  const after = segmentPos(prev, c[r.next], r.x, r.y);
  const b2 = before.d * before.d, a2 = after.d * after.d;
  const wb = 1 / (b2 * b2 + 1);
  const wa = 1 / (a2 * a2 + 1);
  return passed + (wa * after.t + wb * (before.t - 1)) / (wa + wb);
}

export function standings(state: RaceState): Racer[] {
  return [...state.racers].sort((a, b) => {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    const diff = progress(state, b) - progress(state, a);
    if (diff !== 0) return diff;
    // 같은 진행도면 다음 부표에 더 가까운 쪽이 앞
    const ca = state.course[a.next], cb = state.course[b.next];
    return Math.hypot(ca.x - a.x, ca.y - a.y) - Math.hypot(cb.x - b.x, cb.y - b.y);
  });
}

function say(state: RaceState, msg: string) {
  state.message = msg;
  state.messageTimer = 2;
}

export function updateRace(state: RaceState, dt: number, input: RaceInput, rand: () => number = Math.random) {
  if (state.done) return;
  state.time += dt;
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  if (state.time < 0) return;

  const player = state.racers[0];
  const playerProgress = progress(state, player);
  for (const r of state.racers) {
    if (r.finishTime !== null) {
      r.speed = Math.max(0, r.speed - DRAG * dt); // 완주 후엔 서서히 멈춘다
    } else if (r.isPlayer) {
      steerPlayer(state, r, input, dt);
    } else {
      steerAI(state, r, dt, playerProgress);
    }
    r.x += Math.cos(r.heading) * r.speed * dt;
    r.y += Math.sin(r.heading) * r.speed * dt;
    r.x += r.kx * dt;
    r.y += r.ky * dt;
    const fade = Math.exp(-BUMP_DECAY * dt);
    r.kx *= fade;
    r.ky *= fade;
    r.boost = Math.max(0, r.boost - dt);
    r.slow = Math.max(0, r.slow - dt);
    for (const pad of state.boostPads) {
      if (Math.hypot(pad.x - r.x, pad.y - r.y) < BOOST_RADIUS) {
        if (r.isPlayer && r.boost === 0) say(state, "BOOST");
        r.boost = BOOST_TIME * (r.isPlayer ? 1 + state.perks.boost : 1);
      }
    }
    checkpoints(state, r);
  }

  collide(state);
  if (player.finishTime === null) recordSample(state.recording, state.time, player.x, player.y, player.heading);
  updateFish(state, dt, rand);
  if (input.fish) tryCatch(state, player);

  if (player.finishTime !== null || state.time >= TIME_LIMIT) state.done = true;
}

function maxSpeedFor(state: RaceState, r: Racer, base: number) {
  let max = r.boost > 0 ? base * BOOST_MULT : base;
  if (distanceToCourse(state.course, r.x, r.y) > TRACK_HALF) max = Math.min(max, OFF_TRACK_SPEED);
  if (r.slow > 0) max *= 0.6;
  return max;
}

function approachSpeed(r: Racer, target: number, dt: number) {
  if (r.speed < target) r.speed = Math.min(target, r.speed + ACCEL * dt);
  else r.speed = Math.max(target, r.speed - BRAKE * dt);
}

const towardZero = (v: number, rate: number, dt: number) =>
  v > 0 ? Math.max(0, v - rate * dt) : Math.min(0, v + rate * dt);

function steerPlayer(state: RaceState, r: Racer, input: RaceInput, dt: number) {
  const grip = Math.min(1, Math.abs(r.speed) / 8) + 0.3;
  // 후진 중에는 실제 배처럼 조향이 반대로 먹는다
  r.heading += input.steer * state.stats.turnRate * grip * dt * (r.speed < 0 ? -1 : 1);
  const max = maxSpeedFor(state, r, r.topSpeed);
  if (input.throttle > 0 && input.reverse) {
    // 앞으로 달리던 중이면 먼저 멈춘 뒤 뒤로 간다
    r.speed = r.speed > 0 ? Math.max(0, r.speed - BRAKE * dt) : Math.max(-REVERSE_SPEED, r.speed - REVERSE_ACCEL * dt);
  } else if (input.throttle > 0) approachSpeed(r, max, dt);
  else if (input.throttle < 0) r.speed = towardZero(r.speed, BRAKE, dt);
  else r.speed = towardZero(r.speed, DRAG, dt);
  if (r.speed > max) r.speed = Math.max(max, r.speed - BRAKE * dt);
}

// 제트스키끼리 겹치면 서로 밀어내고, 부딪히는 순간 튕겨 나가며 속도를 잃는다
function collide(state: RaceState) {
  const rs = state.racers;
  for (let i = 0; i < rs.length; i++) {
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const key = `${i}-${j}`;
      if (d >= HULL_RADIUS * 2) {
        state.touching.delete(key);
        continue;
      }
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
      const push = (HULL_RADIUS * 2 - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      if (state.touching.has(key)) continue; // 이미 맞닿아 있으면 밀어내기만
      state.touching.add(key);
      // 서로 다가오던 속도가 클수록 세게 튕긴다
      const closing = Math.max(0,
        (Math.cos(a.heading) * a.speed + a.kx - Math.cos(b.heading) * b.speed - b.kx) * nx +
        (Math.sin(a.heading) * a.speed + a.ky - Math.sin(b.heading) * b.speed - b.ky) * ny);
      const bump = Math.min(BUMP_MAX, BUMP_BASE + BUMP_GAIN * closing);
      a.kx -= nx * bump;
      a.ky -= ny * bump;
      b.kx += nx * bump;
      b.ky += ny * bump;
      a.speed *= CONTACT_SLOW;
      b.speed *= CONTACT_SLOW;
      if (a.isPlayer || b.isPlayer) state.contacts += 1;
    }
  }
}

function steerAI(state: RaceState, r: Racer, dt: number, playerProgress: number) {
  const n = state.course.length;
  const target = state.course[r.next];
  const after = state.course[(r.next + 1) % n];
  // 진행 방향의 수직 방향으로 laneOffset 만큼 비켜 달린다
  const dirX = after.x - target.x, dirY = after.y - target.y;
  const len = Math.hypot(dirX, dirY) || 1;
  const tx = target.x - (dirY / len) * r.laneOffset;
  const ty = target.y + (dirX / len) * r.laneOffset;
  let desired = Math.atan2(ty - r.y, tx - r.x);
  // 바로 앞에 다른 제트스키가 있으면 옆으로 비켜 추월한다 (뒤에서 들이받지 않게)
  const hx = Math.cos(r.heading), hy = Math.sin(r.heading);
  for (const o of state.racers) {
    if (o === r) continue;
    const ox = o.x - r.x, oy = o.y - r.y;
    const ahead = ox * hx + oy * hy;
    const side = -ox * hy + oy * hx; // 양수 = 오른쪽
    if (ahead > 0 && ahead < 12 && Math.abs(side) < 3.5) desired += (side >= 0 ? -0.5 : 0.5) * (1 - ahead / 12);
  }
  let diff = desired - r.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  r.heading += Math.max(-1, Math.min(1, diff * 2)) * TURN_RATE * dt;
  // 접전 유지: 플레이어보다 뒤처지면 조금 빨라지고, 많이 앞서면 조금 늦춘다
  const gap = playerProgress - progress(state, r);
  const pace = 1 + Math.max(-PACK_MAX, Math.min(PACK_MAX, gap * PACK_GAIN));
  approachSpeed(r, maxSpeedFor(state, r, r.topSpeed * pace), dt);
}

export const MISSED_BUOY_MESSAGE = "MISSED BUOY";

function checkpoints(state: RaceState, r: Racer) {
  if (r.finishTime !== null) return;
  const cp = state.course[r.next];
  if (Math.hypot(cp.x - r.x, cp.y - r.y) > CHECKPOINT_RADIUS) {
    // 부표를 지나쳐 다음 구간 쪽으로 넘어갔으면 되돌아가라고 알린다 (다른 안내가 떠 있는 동안은 기다린다)
    if (r.isPlayer && (state.messageTimer === 0 || state.message === MISSED_BUOY_MESSAGE)) {
      const n = state.course.length;
      const onNext = segmentPos(cp, state.course[(r.next + 1) % n], r.x, r.y);
      const onThis = segmentPos(state.course[(r.next - 1 + n) % n], cp, r.x, r.y);
      if (onNext.t > 0 && onNext.d < onThis.d) say(state, MISSED_BUOY_MESSAGE);
    }
    return;
  }
  if (r.isPlayer) recordSplit(state.recording, state.time);
  if (r.next === 0) {
    r.lap += 1;
    if (r.lap >= LAPS) {
      r.finishTime = state.time;
      if (r.isPlayer) say(state, "FINISH");
      return;
    }
    if (r.isPlayer) say(state, r.lap === LAPS - 1 ? "FINAL LAP" : `LAP ${r.lap + 1}`);
  }
  r.next = (r.next + 1) % state.course.length;
}

function pickSpecies(rand: () => number) {
  const total = FISH.reduce((s, f) => s + f.weight, 0);
  let roll = rand() * total;
  for (let i = 0; i < FISH.length; i++) {
    roll -= FISH[i].weight;
    if (roll < 0) return i;
  }
  return 0;
}

function updateFish(state: RaceState, dt: number, rand: () => number) {
  for (const f of state.fish) f.life -= dt;
  state.fish = state.fish.filter((f) => f.life > 0);
  state.fishTimer -= dt;
  if (state.fishTimer > 0) return;
  state.fishTimer = 1.5 + rand() * 1.5;
  // 플레이어 앞쪽 구간 코스 주변에 물고기를 띄운다
  const n = state.course.length;
  const player = state.racers[0];
  const a = state.course[player.next];
  const b = state.course[(player.next + 1) % n];
  const t = rand();
  const side = (rand() - 0.5) * 2 * TRACK_HALF;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  state.fish.push({
    id: state.nextFishId++,
    species: pickSpecies(rand),
    x: a.x + (b.x - a.x) * t - ((b.y - a.y) / len) * side,
    y: a.y + (b.y - a.y) * t + ((b.x - a.x) / len) * side,
    life: 2.5,
    maxLife: 2.5,
  });
}

export const MISS_MESSAGE = "MISS";

// 근처에서 뛰어오른 물고기를 낚아챈다. 대신 잠깐 감속한다 (레이스 vs 낚시의 트레이드오프)
export function tryCatch(state: RaceState, player: Racer) {
  if (state.time < 0 || player.finishTime !== null) return;
  const near = state.fish
    .map((f) => ({ f, d: Math.hypot(f.x - player.x, f.y - player.y) }))
    .filter(({ d }) => d <= state.stats.catchRadius)
    .sort((a, b) => a.d - b.d)[0];
  if (!near) {
    say(state, MISS_MESSAGE);
    return;
  }
  state.fish = state.fish.filter((f) => f !== near.f);
  state.caught.push(near.f.species);
  state.lastCatch = { species: near.f.species, at: state.time };
  player.slow = CATCH_SLOW_TIME;
  const s = FISH[near.f.species];
  say(state, `${s.name} +${fishValue(state, near.f.species)}`);
}

export function fishValue(state: RaceState, species: number) {
  return Math.round(FISH[species].value * (1 + state.perks.fish));
}

export function fishCoins(state: RaceState) {
  return state.caught.reduce((sum, i) => sum + fishValue(state, i), 0);
}

// 가장 최근에 지난 체크포인트에서 베스트 기록과의 차이 (음수면 더 빠름)
export function splitInfo(state: RaceState) {
  const mine = state.recording.splits;
  const k = mine.length - 1;
  const best = state.ghost?.splits[k];
  if (k < 0 || best === undefined) return null;
  return { delta: Math.round((mine[k] - best) * 100) / 100, at: mine[k] };
}

// HUD에 띄울 구간 차이: 게이트를 지난 직후 잠깐만 보여준다
export function splitNow(state: RaceState) {
  const s = splitInfo(state);
  return s && state.time - s.at < 3 ? s.delta : null;
}

export const LEGEND_SHOW_SECONDS = 2.5;

// 가장 희귀한 물고기를 방금 낚았는지 (화면에 기념 컷을 띄울 때 쓴다)
export function legendCatchActive(state: RaceState) {
  const c = state.lastCatch;
  return c !== null && c.species === FISH.length - 1 && state.time - c.at < LEGEND_SHOW_SECONDS;
}

export function raceResult(state: RaceState): RaceResult {
  const order = standings(state);
  const player = state.racers[0];
  const rank = order.indexOf(player) + 1;
  const finished = player.finishTime !== null;
  const prize = Math.round(
    RANK_PRIZE[rank - 1] * (finished ? 1 : 0.5) * (1 + state.perks.prize) * LEAGUES[leagueIndex(state.trophies)].prizeMult * (1 + state.prizeBonus),
  );
  return {
    rank,
    finished,
    time: player.finishTime ?? state.time,
    prize,
    fishCoins: fishCoins(state),
    caught: [...state.caught],
    perks: state.perks,
    track: state.track,
    trophies: trophyChange(rank, finished, state.trophies),
    trophiesBefore: state.trophies,
    run: finished
      ? { time: Math.round(player.finishTime! * 100) / 100, dt: GHOST_DT, points: [...state.recording.points], splits: [...state.recording.splits] }
      : null,
    bestBefore: state.ghost?.time ?? null,
    standings: order.map((r) => ({ name: r.name, isPlayer: r.isPlayer, time: r.finishTime })),
  };
}
