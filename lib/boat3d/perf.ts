// 프레임 지키기: 느린 기기에서 화면이 버벅이면 그리는 해상도(픽셀 비율)를 낮춘다.
// 1초 창마다 평균 프레임 시간을 재고, 기준을 넘는 창이 연달아 나오면 한 단계 내린다. 다시 올리지는 않는다
// (올렸다 내렸다 하면 화면이 계속 흐려졌다 선명해졌다 한다).

export const FRAME_WINDOW_MS = 1000;
export const FRAME_LIMIT_MS = 22; // 평균 프레임 시간이 이보다 길면 느린 창 (약 45fps 미만)
export const SLOW_WINDOWS = 2; // 느린 창이 이만큼 이어지면 낮춘다
export const RATIO_STEP = 0.15;
export const RATIO_MIN = 0.75;
const PAUSE_MS = 1000; // 이보다 긴 프레임은 탭을 숨겼다 돌아온 것으로 보고 세지 않는다

export interface FrameGuard {
  elapsed: number; // 이번 창에 쌓인 시간 (ms)
  frames: number;
  slow: number; // 연달아 나온 느린 창의 수
}

export const createFrameGuard = (): FrameGuard => ({ elapsed: 0, frames: 0, slow: 0 });

// 프레임마다 부른다. 지금 픽셀 비율을 받아, 낮춰야 하면 새 비율을, 아니면 받은 값을 그대로 돌려준다.
export function stepFrameGuard(g: FrameGuard, frameMs: number, ratio: number): number {
  if (!(frameMs > 0)) return ratio;
  if (frameMs > PAUSE_MS) {
    g.elapsed = 0;
    g.frames = 0;
    g.slow = 0;
    return ratio;
  }
  g.elapsed += frameMs;
  g.frames += 1;
  if (g.elapsed < FRAME_WINDOW_MS) return ratio;
  const average = g.elapsed / g.frames;
  g.elapsed = 0;
  g.frames = 0;
  g.slow = average > FRAME_LIMIT_MS ? g.slow + 1 : 0;
  if (g.slow < SLOW_WINDOWS) return ratio;
  g.slow = 0;
  const next = Math.max(RATIO_MIN, Math.round((ratio - RATIO_STEP) * 100) / 100);
  return next < ratio ? next : ratio;
}
