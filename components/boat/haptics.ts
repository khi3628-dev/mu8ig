// 진동(햅틱). 웹은 navigator.vibrate(안드로이드 등), 앱은 네이티브 쪽이 등록한 함수로 울린다.
// iOS Safari에는 vibrate가 없어서, 아이폰에서는 앱(platform-ios)에서만 진동한다.
export type Haptic = "tap" | "bump" | "boost" | "catch" | "lap" | "finish";

const PATTERN: Record<Haptic, number | number[]> = {
  tap: 8,
  bump: 30,
  boost: [12, 30, 12],
  catch: [10, 40, 20],
  lap: 20,
  finish: [30, 60, 30, 60, 60],
};

let enabled = true;
let native: ((kind: Haptic) => void) | null = null;

export function setHaptics(on: boolean) {
  enabled = on;
}

export function setNativeHaptics(fn: ((kind: Haptic) => void) | null) {
  native = fn;
}

export function haptic(kind: Haptic) {
  if (!enabled || typeof navigator === "undefined") return;
  if (native) return native(kind);
  try {
    navigator.vibrate?.(PATTERN[kind]);
  } catch {
    // 진동을 막아 둔 브라우저에서는 조용히 넘어간다
  }
}
