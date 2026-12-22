// 레이스 코스 목록. 코스 하나는 닫힌 체크포인트 고리이고(0번 = 출발·결승선), 리그가 오르면 새 코스가 열린다.
import type { Point } from "./race";

export type TrackId = "lagoon" | "reef" | "cape" | "volcano" | "grandprix";
export type TrackTheme = "day" | "sunset" | "dusk"; // 3D 화면의 하늘·바다 색

export interface TrackDef {
  id: TrackId;
  name: string;
  nameEn: string;
  league: number; // 이 리그(LEAGUES 인덱스)부터 열린다
  theme: TrackTheme;
  points: Point[];
}

// 타원에 굴곡을 줘서 단조롭지 않게 한다 (첫 코스. 값이 바뀌면 고스트 기록·UE parity가 어긋난다)
const LAGOON_WOBBLE = [1, 0.85, 1.1, 0.9, 1.05, 0.8, 1.1, 0.95, 1.05, 0.9];
const lagoon: Point[] = LAGOON_WOBBLE.map((f, i) => {
  const a = (i / LAGOON_WOBBLE.length) * Math.PI * 2;
  return { x: Math.cos(a) * 200 * f, y: Math.sin(a) * 120 * f };
});

const pts = (flat: number[]): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push({ x: flat[i], y: flat[i + 1] });
  return out;
};

// 안쪽으로 두 번 파고드는 콩 모양: 좌우로 흔드는 구간이 두 번 나온다
const reef = pts([180, 0, 150, 80, 70, 120, -10, 70, -90, 120, -180, 90, -215, 0, -170, -90, -80, -120, 0, -70, 90, -120, 160, -80]);

// 세 갈래로 튀어나온 고리: 뾰족한 꼭짓점 셋을 돌아 나간다 (출발선은 완만한 구간)
const volcano = pts([0, 125, -117, 130, -169, 62, -156, 0, -169, -62, -117, -130, 0, -125, 78, -87, 169, -62, 234, 0, 169, 62, 78, 87]);

// 부메랑: 바깥 호를 길게 돌아 헤어핀에서 꺾어 안쪽으로 돌아온다
const cape = pts([215, -20, 205, 60, 150, 125, 60, 145, -40, 135, -135, 105, -205, 45, -215, -40, -150, -75, -70, -25, 20, 15, 95, -15, 130, -95, 195, -110]);

// 가장 긴 코스: 아래쪽 시케인과 오른쪽 안으로 파인 코너
const grandprix = pts([40, 135, -60, 135, -150, 115, -215, 55, -220, -30, -170, -100, -85, -125, -20, -75, 45, -125, 130, -135, 205, -90, 225, -10, 150, 35, 215, 90, 150, 135]);

export const TRACKS: TrackDef[] = [
  { id: "lagoon", name: "라군 서킷", nameEn: "Lagoon Circuit", league: 0, theme: "day", points: lagoon },
  { id: "reef", name: "산호초 슬라럼", nameEn: "Reef Slalom", league: 1, theme: "day", points: reef },
  { id: "volcano", name: "볼케이노 링", nameEn: "Volcano Ring", league: 2, theme: "sunset", points: volcano },
  { id: "cape", name: "케이프 헤어핀", nameEn: "Cape Hairpin", league: 3, theme: "day", points: cape },
  { id: "grandprix", name: "미드나잇 그랑프리", nameEn: "Midnight Grand Prix", league: 4, theme: "dusk", points: grandprix },
];

export const trackById = (id: string): TrackDef => TRACKS.find((t) => t.id === id) ?? TRACKS[0];

export function unlockedTracks(league: number): TrackDef[] {
  return TRACKS.filter((t) => t.league <= league);
}

// 오늘의 코스: 열린 코스 가운데 날짜로 하나를 고른다. 여기서 달리면 상금이 FEATURED_BONUS만큼 는다
export const FEATURED_BONUS = 0.25;
export function featuredTrack(day: string, league: number): TrackId {
  const open = unlockedTracks(league);
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  return open[h % open.length].id;
}
