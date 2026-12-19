// 게임 화면에 쓰는 이미지 (public/boat). 파일명을 한 곳에서 관리한다.
export const ART = {
  title: "/boat/title.webp", // 라이벌과의 경주 장면
  podium: "/boat/podium.webp", // 우승 시상대
  ski: "/boat/ski.webp", // 제트스키 대표 컷
  marlin: "/boat/marlin.webp", // 황금 청새치를 낚는 순간
  avatar: "/boat/avatar.webp", // 캐릭터 얼굴
} as const;

export const artBg = (src: string) => ({ backgroundImage: `url(${src})` });

// ── 디자인 개편용 그림. 아직 없는 항목은 비워 두면 화면이 점선 자리표시를 보여 준다 ──

// 섬 보드에 올리는 시설 그림. foot = 그림 안에서 바닥 마름모의 중심(x, y)과 너비(px) → 보드가 칸에 맞춰 놓는다
export interface TileSprite { src: string; w: number; h: number; footX: number; footY: number; footW: number }
export const TILE_ART: Partial<Record<string, TileSprite>> = {}; // paradise.ts ItemId
export const SKIN_ART: Partial<Record<string, string>> = {}; // meta.ts SKINS의 id → 제트스키 그림
export type IconId =
  | "coin" | "gift" | "trophy" | "medal" | "engine" | "handling" | "net" | "bolt"
  | "boost" | "gem" | "flag" | "lock" | "fish0" | "fish1" | "fish2" | "fish3";
export const ICON_ART: Partial<Record<IconId, string>> = {};
export const RACER_ART: Partial<Record<string, string>> = {}; // "you" 또는 라이벌 이름(코어의 한국어 원문)
export const BG_ART: { lagoon?: string; titleTall?: string } = {};
