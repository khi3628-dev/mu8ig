"use client";

import { CATALOG, GRID_H, GRID_W, placeError, reclaimError, type ItemId, type Save } from "@/lib/boat/paradise";
import { TILE_ART } from "@/lib/boat/art";
import { getLocale, itemName, t } from "@/lib/boat/i18n";

export type Tool = ItemId | "reclaim" | "sell";

// 비스듬히 내려다본 그림 타일 보드. 칸 하나는 가로 TW·세로 TH의 마름모.
const TW = 100;
const TH = 50;
const DEPTH = 12; // 섬 두께 (옆면)
const TOP = 118; // 키 큰 시설이 위로 삐져나올 자리
const OX = (GRID_H * TW) / 2;
const OY = TOP + TH / 2;
const MARGIN = 2; // 섬 둘레로 보여 줄 바다 칸 수 (매립·부두·요트를 놓을 자리)
const FOOT = 0.94; // 시설 그림의 바닥이 칸 너비에서 차지하는 비율

// 그림이 없을 때 세우는 자리표시 기둥의 높이
const PH_HEIGHT: Record<ItemId, number> = {
  palm: 62, sunbed: 22, bar: 42, pool: 8, villa: 56, lighthouse: 104, dock: 8, yacht: 40, superyacht: 60,
};

const xy = (i: number) => [i % GRID_W, Math.floor(i / GRID_W)] as const;
const center = (x: number, y: number) => [((x - y) * TW) / 2 + OX, ((x + y) * TH) / 2 + OY] as const;
const diamond = (cx: number, cy: number, s = 1, dy = 0) =>
  `${cx},${cy - (TH / 2) * s + dy} ${cx + (TW / 2) * s},${cy + dy} ${cx},${cy + (TH / 2) * s + dy} ${cx - (TW / 2) * s},${cy + dy}`;

// 고른 도구를 이 칸에 쓸 수 있는지 (돈은 따지지 않는다 → 어디에 놓을 수 있는지 미리 보여 준다)
function usable(save: Save, i: number, tool: Tool) {
  if (tool === "sell") return save.cells[i].item !== null;
  const rich = { ...save, money: Infinity };
  return (tool === "reclaim" ? reclaimError(rich, i) : placeError(rich, i, tool)) === null;
}

export default function IsoBoard({
  save, tool, fresh, onCell,
}: {
  save: Save;
  tool: Tool;
  fresh: number | null; // 방금 지은 칸 (내려앉는 연출)
  onCell: (i: number) => void;
}) {
  const L = getLocale();
  const sand = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && save.cells[y * GRID_W + x].terrain === "sand";
  const order = save.cells.map((_, i) => i).sort((a, b) => {
    const [ax, ay] = xy(a), [bx, by] = xy(b);
    return ax + ay - (bx + by) || ax - bx;
  });
  const sandCells = order.filter((i) => save.cells[i].terrain === "sand");

  // 섬과 시설이 있는 범위에 바다 두 칸을 더해 그만큼만 보여 준다 (섬이 작을 때 크게 보이도록)
  const used = order.filter((i) => save.cells[i].terrain === "sand" || save.cells[i].item);
  const xs = used.map((i) => xy(i)[0]), ys = used.map((i) => xy(i)[1]);
  const x0 = Math.max(0, Math.min(...xs) - MARGIN), x1 = Math.min(GRID_W - 1, Math.max(...xs) + MARGIN);
  const y0 = Math.max(0, Math.min(...ys) - MARGIN), y1 = Math.min(GRID_H - 1, Math.max(...ys) + MARGIN);
  const left = center(x0, y1)[0] - TW / 2, right = center(x1, y0)[0] + TW / 2;
  const top = Math.min(center(x0, y0)[1] - TH / 2 - 8, center(Math.min(...xs), Math.min(...ys))[1] - TH / 2 - TOP);
  const bottom = center(x1, y1)[1] + TH / 2 + DEPTH + 10;

  const hints = order.filter((i) => usable(save, i, tool)).map((i) => {
    const [cx, cy] = center(...xy(i));
    return <polygon key={i} points={diamond(cx, cy, 0.9)} className={`yp-iso-hint ${tool === "sell" ? "yp-iso-hint--sell" : ""}`} />;
  });

  return (
    <svg className="yp-iso" viewBox={`${left} ${top} ${right - left} ${bottom - top}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="island">
      <defs>
        <linearGradient id="yp-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3cf" />
          <stop offset="1" stopColor="#f0d394" />
        </linearGradient>
        <filter id="yp-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
      </defs>

      {/* 얕은 바다: 섬 둘레가 밝게 비친다 */}
      <g filter="url(#yp-soft)" opacity="0.6">
        {sandCells.map((i) => {
          const [cx, cy] = center(...xy(i));
          return <polygon key={i} points={diamond(cx, cy, 1.9, DEPTH)} fill="#b9fff4" />;
        })}
      </g>

      {/* 바다 격자 (아주 옅게) */}
      {order.filter((i) => save.cells[i].terrain === "water").map((i) => {
        const [cx, cy] = center(...xy(i));
        return <polygon key={i} points={diamond(cx, cy)} fill="none" stroke="rgba(255,255,255,0.07)" />;
      })}

      {/* 섬 옆면과 물가 거품 */}
      {sandCells.map((i) => {
        const [x, y] = xy(i);
        const [cx, cy] = center(x, y);
        const l = `${cx - TW / 2},${cy}`, b = `${cx},${cy + TH / 2}`, r = `${cx + TW / 2},${cy}`;
        const ld = `${cx - TW / 2},${cy + DEPTH}`, bd = `${cx},${cy + TH / 2 + DEPTH}`, rd = `${cx + TW / 2},${cy + DEPTH}`;
        return (
          <g key={i}>
            {!sand(x, y + 1) && <polygon points={`${l} ${b} ${bd} ${ld}`} fill="#d6ae66" />}
            {!sand(x + 1, y) && <polygon points={`${b} ${r} ${rd} ${bd}`} fill="#bf9550" />}
            {!sand(x, y + 1) && <polyline points={`${ld} ${bd}`} fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" />}
            {!sand(x + 1, y) && <polyline points={`${bd} ${rd}`} fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" />}
          </g>
        );
      })}
      {/* 섬 윗면 */}
      {sandCells.map((i) => {
        const [x, y] = xy(i);
        const [cx, cy] = center(x, y);
        const t0 = `${cx},${cy - TH / 2}`, l = `${cx - TW / 2},${cy}`, r = `${cx + TW / 2},${cy}`;
        return (
          <g key={i}>
            <polygon points={diamond(cx, cy)} fill="url(#yp-sand)" stroke="#e2c27d" strokeOpacity="0.55" />
            {!sand(x - 1, y) && <polyline points={`${l} ${t0}`} fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="2.5" strokeLinecap="round" />}
            {!sand(x, y - 1) && <polyline points={`${t0} ${r}`} fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="2.5" strokeLinecap="round" />}
          </g>
        );
      })}

      {/* 고른 도구를 쓸 수 있는 칸. 판매는 시설이 있는 칸이라 시설 위에 그린다(아래에 그리면 큰 시설에 가려 안 보인다) */}
      {tool !== "sell" && hints}

      {/* 시설 (뒤에서 앞으로) */}
      {order.filter((i) => save.cells[i].item).map((i) => {
        const id = save.cells[i].item!;
        const [cx, cy] = center(...xy(i));
        const s = TILE_ART[id];
        const drop = fresh === i ? "yp-iso-drop" : "";
        if (s) {
          const k = (TW * FOOT) / s.footW;
          return <image key={`${i}-${id}`} className={drop} href={s.src} x={cx - s.footX * k} y={cy - s.footY * k} width={s.w * k} height={s.h * k} style={{ pointerEvents: "none" }} />;
        }
        const h = PH_HEIGHT[id];
        return (
          <g key={`${i}-${id}`} className={drop} style={{ pointerEvents: "none" }}>
            <polygon points={`${cx - 32},${cy} ${cx},${cy + 16} ${cx},${cy + 16 - h} ${cx - 32},${cy - h}`} fill="rgba(14,29,58,0.78)" />
            <polygon points={`${cx},${cy + 16} ${cx + 32},${cy} ${cx + 32},${cy - h} ${cx},${cy + 16 - h}`} fill="rgba(8,18,38,0.86)" />
            <polygon points={diamond(cx, cy - h, 0.64)} fill="rgba(23,48,92,0.9)" stroke="#c4d6ff" strokeOpacity="0.7" strokeDasharray="4 3" />
            <text x={cx} y={cy - h + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#f4f7ff">{itemName(L, id, CATALOG[id].name)}</text>
          </g>
        );
      })}

      {tool === "sell" && hints}

      {/* 누르는 영역 (맨 위) */}
      {order.map((i) => {
        const c = save.cells[i];
        const [cx, cy] = center(...xy(i));
        const label = c.item ? itemName(L, c.item, CATALOG[c.item].name) : c.terrain === "sand" ? t(L, "sand") : t(L, "sea");
        return (
          <polygon
            key={i}
            points={diamond(cx, cy)}
            className="yp-iso-cell"
            role="button"
            tabIndex={0}
            aria-label={`${label} ${i + 1}`}
            onClick={() => onCell(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onCell(i);
              }
            }}
          />
        );
      })}
    </svg>
  );
}
