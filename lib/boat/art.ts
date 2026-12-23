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
// 키는 paradise.ts의 ItemId. 아래 블록은 scripts/build-tiles.mjs가 그림을 찍을 때마다 다시 쓴다 (손으로 고치지 말 것)
// tiles:begin
export const TILE_ART: Partial<Record<string, TileSprite>> = {
  palm: { src: "/boat/tiles/palm.webp", w: 338, h: 239, footX: 142, footY: 209, footW: 256 },
  sunbed: { src: "/boat/tiles/sunbed.webp", w: 206, h: 196, footX: 93, footY: 143, footW: 256 },
  bar: { src: "/boat/tiles/bar.webp", w: 318, h: 224, footX: 132, footY: 158, footW: 256 },
  pool: { src: "/boat/tiles/pool.webp", w: 266, h: 147, footX: 129, footY: 81, footW: 256 },
  villa: { src: "/boat/tiles/villa.webp", w: 280, h: 248, footX: 130, footY: 182, footW: 256 },
  lighthouse: { src: "/boat/tiles/lighthouse.webp", w: 256, h: 345, footX: 128, footY: 299, footW: 256 },
  dock: { src: "/boat/tiles/dock.webp", w: 291, h: 240, footX: 131, footY: 173, footW: 256 },
  yacht: { src: "/boat/tiles/yacht.webp", w: 272, h: 236, footX: 134, footY: 212, footW: 256 },
  superyacht: { src: "/boat/tiles/superyacht.webp", w: 300, h: 143, footX: 136, footY: 109, footW: 256 },
};
// tiles:end
export const SKIN_ART: Partial<Record<string, string>> = {}; // meta.ts SKINS의 id → 제트스키 그림
export type IconId =
  | "coin" | "gift" | "trophy" | "medal" | "engine" | "handling" | "net" | "bolt"
  | "boost" | "gem" | "flag" | "lock" | "fish0" | "fish1" | "fish2" | "fish3";
export const ICON_ART: Partial<Record<IconId, string>> = {};
export const RACER_ART: Partial<Record<string, string>> = {}; // "you" 또는 라이벌 이름(코어의 한국어 원문)
export const BG_ART: { lagoon?: string; titleTall?: string } = {};
