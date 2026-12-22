import { distanceToCourse, type Point } from "@/lib/boat/race";

// 코스 중심선에서 half 만큼 떨어진 경계선 위에 부표를 놓을 좌표를 구한다.
// 선분 양옆과 꼭짓점 둘레에서 후보를 만들고, 다른 구간과 겹치는 안쪽 후보는 버린 뒤 gap 간격으로 솎는다.
export function boundaryPoints(course: Point[], half: number, gap = 14): Point[] {
  const candidates: Point[] = [];
  const n = course.length;
  for (let i = 0; i < n; i++) {
    const a = course[i];
    const b = course[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    for (let s = 0; s < len; s += 6) {
      for (const side of [1, -1]) {
        candidates.push({ x: a.x + (dx / len) * s + nx * half * side, y: a.y + (dy / len) * s + ny * half * side });
      }
    }
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2;
      candidates.push({ x: a.x + Math.cos(ang) * half, y: a.y + Math.sin(ang) * half });
    }
  }
  const edge = candidates.filter((p) => distanceToCourse(course, p.x, p.y) >= half - 0.5);
  const out: Point[] = [];
  for (const p of edge) {
    if (out.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= gap)) out.push(p);
  }
  return out;
}

// 미니맵: 코스 전체가 w×h 안에 pad(픽셀) 여백을 두고 들어오게 하는 배율과 원점.
// margin(미터)은 코스 폭만큼 더 잡는 여유라, 경계 부표 근처를 달려도 점이 지도 밖으로 나가지 않는다.
export function fitCourse(course: Point[], w: number, h: number, pad: number, margin = 0) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of course) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = maxX - minX + margin * 2, spanY = maxY - minY + margin * 2;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  // 화면 좌표 = 원점 + 월드 좌표 × 배율 (코스 경계 상자의 한가운데가 지도 한가운데)
  return { scale, ox: w / 2 - ((minX + maxX) / 2) * scale, oy: h / 2 - ((minY + maxY) / 2) * scale };
}

// 풍경(섬·요트)이 코스 중심선에서 clear 미터 안쪽이면, 코스 한가운데에서 멀어지는 쪽으로 밀어내 그만큼 떨어뜨린다.
// 이미 충분히 떨어져 있으면 그 자리 그대로 돌려준다.
export function clearOfCourse(course: Point[], x: number, y: number, clear: number): Point {
  if (distanceToCourse(course, x, y) >= clear) return { x, y };
  let cx = 0, cy = 0;
  for (const p of course) {
    cx += p.x / course.length;
    cy += p.y / course.length;
  }
  let dx = x - cx, dy = y - cy;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) [dx, dy] = [1, 0];
  else [dx, dy] = [dx / len, dy / len];
  // 코스는 유한하므로 바깥으로 계속 가면 반드시 벗어난다
  for (let step = 0; step < 2000 && distanceToCourse(course, x, y) < clear; step++) {
    x += dx * 2;
    y += dy * 2;
  }
  return { x, y };
}
