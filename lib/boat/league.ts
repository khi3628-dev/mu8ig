// 리그: 레이스 순위로 트로피를 얻거나 잃고, 트로피가 쌓이면 리그가 오른다.
// 리그가 오를수록 상대가 빨라지고(aiSpeedBonus) 상금이 커진다(prizeMult) — 업그레이드를 해도 경쟁이 사라지지 않게 한다.

export interface LeagueDef {
  id: string;
  name: string;
  nameEn: string;
  min: number; // 이 리그에 드는 최소 트로피
  prizeMult: number; // 순위 상금 배수
}

export const LEAGUES: LeagueDef[] = [
  { id: "bronze", name: "브론즈", nameEn: "Bronze", min: 0, prizeMult: 1 },
  { id: "silver", name: "실버", nameEn: "Silver", min: 100, prizeMult: 1.3 },
  { id: "gold", name: "골드", nameEn: "Gold", min: 300, prizeMult: 1.7 },
  { id: "platinum", name: "플래티넘", nameEn: "Platinum", min: 600, prizeMult: 2.2 },
  { id: "diamond", name: "다이아", nameEn: "Diamond", min: 1000, prizeMult: 3 },
  { id: "legend", name: "레전드", nameEn: "Legend", min: 1500, prizeMult: 4 },
];

export function leagueIndex(trophies: number): number {
  let i = 0;
  while (i + 1 < LEAGUES.length && trophies >= LEAGUES[i + 1].min) i++;
  return i;
}

// 순위별 트로피 증감. 완주하지 못하면 얻지 못한다. 첫 리그에서는 잃지 않는다 (처음 하는 사람이 뒤로 가지 않게)
const TROPHY_BY_RANK = [30, 20, 12, 4, -6, -12];
export function trophyChange(rank: number, finished: boolean, trophies: number): number {
  const base = TROPHY_BY_RANK[rank - 1] ?? 0;
  const change = finished ? base : Math.min(base, 0);
  if (leagueIndex(trophies) === 0) return Math.max(0, change);
  return Math.max(-trophies, change);
}

// 트로피에 따라 AI 최고 속도에 더하는 값 (m/s). 0 트로피에서는 0
export function aiSpeedBonus(trophies: number): number {
  return Math.min(11, Math.max(0, trophies) * 0.006);
}
