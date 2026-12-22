// 카메라 시야각 계산. three.js 카메라의 fov는 세로 시야각(도)이고, 가로 시야각은 화면비에 따라 정해진다.
const RAD = Math.PI / 180;

export function horizontalFov(verticalDeg: number, aspect: number) {
  return (2 * Math.atan(Math.tan((verticalDeg * RAD) / 2) * aspect)) / RAD;
}

// 가로 시야각이 horizontalDeg가 되는 세로 시야각
export function verticalFovFor(horizontalDeg: number, aspect: number) {
  return (2 * Math.atan(Math.tan((horizontalDeg * RAD) / 2) / aspect)) / RAD;
}

export const MIN_HFOV = 55; // 세로로 든 폰에서도 지키는 가로 시야각 (도). 이보다 좁으면 다음 게이트와 옆 경쟁자가 화면 밖으로 나간다
const MAX_VFOV = 112; // 가장자리가 지나치게 늘어나지 않게

// 화면비에 맞춘 세로 시야각. 가로 화면(화면비 1 이상)은 base 그대로이고, 세로 화면은 가로 시야각이
// MIN_HFOV 아래로 내려가지 않게 넓힌다. extra는 속도감용으로 더하는 각도다 (넓힌 화면에서는 절반만 얹는다)
export function fovForAspect(base: number, extra: number, aspect: number) {
  const fov = base + extra;
  if (!(aspect < 1)) return fov;
  const wide = verticalFovFor(MIN_HFOV, aspect);
  return Math.max(fov, wide, Math.min(MAX_VFOV, wide + extra * 0.5));
}
