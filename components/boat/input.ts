// 레이스 화면(2D·3D) 공용 입력 도우미

// 키 이름. 한글 입력 상태에서는 e.key가 "ㅈ"이나 "Process"로 오므로, 영문·숫자·기호가 아니면
// 물리 키 위치(e.code)로 읽는다. 그래야 W/A/S/D·V·Q·M·F가 입력기와 상관없이 먹는다.
export function keyName(e: KeyboardEvent) {
  const k = e.key;
  if (k.length === 1 && k.charCodeAt(0) < 128) return k.toLowerCase();
  if (e.code.startsWith("Key")) return e.code.slice(3).toLowerCase();
  if (e.code === "Space") return " ";
  return k.toLowerCase();
}

// 창이 포커스를 잃거나 탭이 숨겨지면 손을 뗀 것으로 친다. 그 사이 keyup·pointerup은 이 페이지로 오지 않는다.
export function onInputLost(release: () => void) {
  const onVisibility = () => {
    if (document.hidden) release();
  };
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("blur", release);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

// ◀▶를 감싼 조향 패드에서 포인터가 왼쪽 절반이면 -1, 오른쪽 절반이면 1.
// 패드가 포인터를 잡아 두므로, 누른 채 반대쪽으로 밀면 방향이 바뀐다.
export function steerDir(e: React.PointerEvent<HTMLElement>): -1 | 1 {
  const box = e.currentTarget.getBoundingClientRect();
  return e.clientX < box.left + box.width / 2 ? -1 : 1;
}

// 한 손 조작: 화면을 누른 자리에서 좌우로 끈 거리(px)를 조향 값(-1..1)으로 바꾼다. span만큼 끌면 끝까지 꺾인다.
export const DRAG_STEER_PX = 70;
export function dragSteer(dx: number, span = DRAG_STEER_PX) {
  return Math.max(-1, Math.min(1, dx / span));
}
