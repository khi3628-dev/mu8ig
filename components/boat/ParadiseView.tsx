"use client";

import { useState, type ReactNode } from "react";
import { ART, BG_ART, SKIN_ART, TILE_ART, artBg } from "@/lib/boat/art";
import {
  CATALOG, ITEM_PERKS, LEVELS, PERK_CAPS, RECLAIM_COST, UPGRADES, buyUpgrade, level, luxury, perkLabel, place,
  racePerks, reclaim, sell, upgradeCost,
  type ItemId, type Save, type UpgradeId,
} from "@/lib/boat/paradise";
import { errorText, getLocale, itemName, levelTitle, perkLabelLoc, t, upgradeDesc, upgradeName } from "@/lib/boat/i18n";
import IsoBoard, { type Tool } from "./IsoBoard";
import { Btn, Cr, Glyph, Icon, Panel, useCountUp } from "./ui";

const UPGRADE_ICON = { engine: "engine", handling: "handling", net: "net" } as const;

export default function ParadiseView({
  save,
  skin,
  onChange,
  onRace,
  side,
  badge,
  course,
}: {
  save: Save;
  skin: string; // 지금 장착한 스킨 (출전 버튼에 그림으로 보여 준다)
  onChange: (s: Save) => void;
  onRace: () => void;
  side: (garage: ReactNode) => ReactNode; // 미션·상점·설정 패널. 정비소 탭 내용을 넘겨받아 끼운다
  badge?: ReactNode; // 상단 바의 리그 표시
  course?: ReactNode; // 출전 버튼 위의 코스 표시
}) {
  const L = getLocale();
  const [tool, setTool] = useState<Tool>("palm");
  const [message, setMessage] = useState("");
  const [fresh, setFresh] = useState<number | null>(null);
  const lv = level(save);
  const lux = luxury(save);
  const money = useCountUp(save.money);
  const lvIdx = LEVELS.findIndex((e) => e.title === lv.title);
  const span = lv.next ? lv.next.luxury - lv.luxury : 1;
  const progress = lv.next ? Math.min(1, (lux - lv.luxury) / span) : 1;

  const apply = (i: number) => {
    const next = structuredClone(save);
    const err = tool === "reclaim" ? reclaim(next, i) : tool === "sell" ? sell(next, i) : place(next, i, tool);
    if (err) {
      setMessage(err);
      return;
    }
    setMessage("");
    setFresh(tool === "sell" || tool === "reclaim" ? null : i);
    onChange(next);
  };

  const upgrade = (id: UpgradeId) => {
    const next = structuredClone(save);
    const err = buyUpgrade(next, id);
    setMessage(err ?? "");
    if (!err) onChange(next);
  };

  const toolInfo =
    tool === "reclaim"
      ? { name: t(L, "reclaim"), sub: t(L, "reclaimSub") }
      : tool === "sell"
        ? { name: t(L, "sell"), sub: t(L, "sellSub") }
        : {
            name: itemName(L, tool, CATALOG[tool].name),
            sub: [
              CATALOG[tool].on === "sand" ? t(L, "onSand") : CATALOG[tool].needsDock ? t(L, "needsDock") : t(L, "onWater"),
              `${t(L, "luxury")} +${CATALOG[tool].luxury}`,
              perkLabelLoc(L, perkLabel(ITEM_PERKS[tool] ?? {}), ITEM_PERKS[tool] ?? {}),
            ].filter(Boolean).join(" · "),
          };

  const garage = (
    <div className="space-y-1.5">
      {(Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
        const u = UPGRADES[id];
        const cur = save.upgrades[id];
        const cost = upgradeCost(save, id);
        return (
          <div key={id} className="flex items-center gap-2.5 bg-white/[0.04] px-2.5 py-2">
            <Icon id={UPGRADE_ICON[id]} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">{upgradeName(L, id, u.name)}</span>
                <span className="yp-pips" aria-label={`${cur}/${u.costs.length}`}>
                  {u.costs.map((_, i) => <i key={i} className={`yp-pip ${i < cur ? "yp-pip--on" : ""}`} />)}
                </span>
              </div>
              <div className="yp-faint text-[11px]">{upgradeDesc(L, id, u.desc)}</div>
            </div>
            <Btn size="sm" variant={cost === null ? "ghost" : "gold"} disabled={cost === null || save.money < cost} onClick={() => upgrade(id)} aria-label={`${upgradeName(L, id, u.name)} ${cost ?? "MAX"}`}>
              {cost === null ? "MAX" : <Cr value={cost} className="!text-[#1c1403]" />}
            </Btn>
          </div>
        );
      })}
    </div>
  );

  const skinArt = SKIN_ART[skin];
  const [raceMain, raceSub] = t(L, "race").split(" · ");

  return (
    <div className="yp-backdrop flex h-full flex-col overflow-y-auto landscape:overflow-hidden">
      {/* 상단 바: 내 섬 단계와 가진 돈 */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2.5 sm:px-5 [@media(max-height:480px)]:pt-1.5">
        <div className="yp-panel yp-panel--gold yp-panel--sm h-12 w-12 shrink-0 p-[2px]">
          <div className="h-full w-full bg-sky-200 bg-cover bg-top" style={artBg(ART.avatar)} role="img" aria-label={t(L, "myAvatar")} />
        </div>
        <div className="min-w-0 flex-1 basis-40">
          <div className="yp-label text-[11px] text-[var(--yp-gold-2)] [@media(max-height:480px)]:hidden">{t(L, "myParadise")}</div>
          <div className="yp-display truncate text-xl leading-tight sm:text-2xl">{levelTitle(L, lvIdx, lv.title)}</div>
          <div className="mt-1 flex items-center gap-2">
            <div className="yp-meter w-28 sm:w-40"><i style={{ width: `${progress * 100}%` }} /></div>
            <span className="yp-dim truncate text-[11px]">
              {t(L, "luxury")} {lux}
              {lv.next && <> / {lv.next.luxury} · {t(L, "nextLevel")} {levelTitle(L, lvIdx + 1, lv.next.title)}</>}
            </span>
          </div>
        </div>
        {badge}
        <div className="ml-auto text-right">
          <div className="yp-panel yp-panel--sm inline-flex items-center px-4 py-1">
            <Cr value={money} className="text-[28px] leading-none sm:text-[32px]" />
          </div>
          <div className="yp-label yp-faint mt-1 text-[10px] [@media(max-height:480px)]:hidden">
            RACES {save.races} · BEST {save.bestRank ? `P${save.bestRank}` : "-"} · FISH {save.fishCaught}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:px-5 landscape:flex-row [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:py-2">
        {/* 섬 보드 + 건설 도구 */}
        <section className="flex min-w-0 flex-1 flex-col gap-2">
          <div
            className="yp-panel relative min-h-0 flex-1 bg-cover bg-center portrait:aspect-[3/2] portrait:flex-none"
            style={BG_ART.lagoon ? artBg(BG_ART.lagoon) : undefined}
          >
            {!BG_ART.lagoon && <div className="absolute inset-[1px] -z-[1] bg-[radial-gradient(90%_80%_at_50%_45%,#39d6dd_0%,#1596c4_45%,#0b4f8a_78%,#0a2a5c_100%)]" />}
            <div className="absolute inset-0 p-1.5"><IsoBoard save={save} tool={tool} fresh={fresh} onCell={apply} /></div>
            <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-2" role="alert">
              {message && <div className="yp-toast !text-[var(--yp-gold-1)]">{errorText(L, message)}</div>}
            </div>
            <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-baseline gap-2" style={{ textShadow: "0 2px 6px rgba(4,8,20,0.9)" }}>
              <span className="yp-display text-lg leading-none">{toolInfo.name}</span>
              <span className="truncate text-xs font-bold text-white/85">{toolInfo.sub}</span>
            </div>
          </div>

          <div className="yp-scroll flex shrink-0 gap-1.5 overflow-x-auto pb-1 pt-1" role="toolbar" aria-label={t(L, "build")}>
            {(Object.keys(CATALOG) as ItemId[]).map((id) => {
              const d = CATALOG[id];
              const art = TILE_ART[id];
              return (
                <ToolCard key={id} active={tool === id} poor={save.money < d.cost} onClick={() => setTool(id)} label={itemName(L, id, d.name)} cost={d.cost}>
                  {art ? <span className="block h-11 w-14 bg-contain bg-center bg-no-repeat" style={artBg(art.src)} /> : <span className="yp-ph h-11 w-14" />}
                </ToolCard>
              );
            })}
            <ToolCard active={tool === "reclaim"} poor={save.money < RECLAIM_COST} onClick={() => setTool("reclaim")} label={t(L, "reclaim")} cost={RECLAIM_COST}>
              <span className="grid h-11 w-14 place-items-center">
                <svg viewBox="0 0 56 44" width="56" height="44" aria-hidden>
                  <polygon points="28,8 52,20 28,32 4,20" fill="#f6dc9f" stroke="#fff" strokeWidth="2" />
                  <path d="M28 14v12M22 20h12" stroke="#0a1630" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </ToolCard>
            <ToolCard active={tool === "sell"} onClick={() => setTool("sell")} label={t(L, "sell")}>
              <span className="grid h-11 w-14 place-items-center text-[var(--yp-red)]"><Glyph id="close" size={28} /></span>
            </ToolCard>
          </div>
        </section>

        {/* 출전·효과·미션·상점 */}
        <aside className="yp-scroll flex shrink-0 flex-col gap-3 landscape:w-[300px] landscape:overflow-y-auto landscape:pr-1 lg:landscape:w-[340px]">
          {course}
          <Btn size="lg" block glow shine onClick={onRace} className="!justify-between !pr-5">
            <span className="flex flex-col items-start leading-none">
              <span className="text-[34px]">{raceMain}</span>
              {raceSub && <span className="mt-1 text-[13px] font-bold not-italic opacity-80" style={{ fontFamily: "var(--yp-font)" }}>{raceSub}</span>}
            </span>
            {skinArt ? <span className="h-14 w-24 bg-contain bg-center bg-no-repeat" style={artBg(skinArt)} /> : <Glyph id="right" size={30} />}
          </Btn>

          <PerkStrip save={save} />

          {side(garage)}
        </aside>
      </div>
    </div>
  );
}

// 지금 섬이 레이스에 주는 효과. 건설이 레이스와 이어진다는 걸 보여준다.
function PerkStrip({ save }: { save: Save }) {
  const L = getLocale();
  const p = racePerks(save);
  const rows: { label: string; value: string; on: boolean; max: boolean }[] = [
    { label: t(L, "perkPrize"), value: `+${Math.round(p.prize * 100)}%`, on: p.prize > 0, max: p.prize >= PERK_CAPS.prize },
    { label: t(L, "perkFish"), value: `+${Math.round(p.fish * 100)}%`, on: p.fish > 0, max: p.fish >= PERK_CAPS.fish },
    { label: t(L, "perkStart"), value: `+${Math.round(p.startSpeed * 3.6)}`, on: p.startSpeed > 0, max: p.startSpeed >= PERK_CAPS.startSpeed },
    { label: t(L, "perkBoost"), value: `+${Math.round(p.boost * 100)}%`, on: p.boost > 0, max: p.boost >= PERK_CAPS.boost },
  ];
  return (
    <Panel className="yp-panel--sm p-3" title={t(L, "raceBonusTitle")}>
      <div className="grid grid-cols-4 gap-1">
        {rows.map((r) => (
          <div key={r.label} className={`text-center ${r.on ? "" : "opacity-45"}`}>
            <div className="yp-num text-lg leading-none text-[var(--yp-gold-2)]">{r.value}</div>
            <div className="yp-dim mt-1 text-[10px] leading-tight">{r.label}</div>
            {r.max && <div className="yp-label text-[9px] text-[var(--yp-cyan)]">MAX</div>}
          </div>
        ))}
      </div>
      {!rows.some((r) => r.on) && <div className="yp-faint mt-2 text-[11px]">{t(L, "raceBonusFoot")}</div>}
    </Panel>
  );
}

function ToolCard({
  active, poor, onClick, label, cost, children,
}: {
  active: boolean;
  poor?: boolean; // 돈이 모자란다
  onClick: () => void;
  label: string;
  cost?: number;
  children: ReactNode;
}) {
  return (
    <button onClick={onClick} aria-pressed={active} className={`yp-card w-[76px] shrink-0 ${poor && !active ? "yp-card--off" : ""}`}>
      <span className="flex flex-col items-center gap-0.5 px-1 pb-1.5 pt-1.5">
        {children}
        <span className="w-full truncate text-center text-[11px] font-bold leading-tight">{label}</span>
        {cost !== undefined ? <Cr value={cost} className={`text-[13px] leading-none ${poor ? "!text-[var(--yp-red)]" : ""}`} /> : <span className="h-[13px]" />}
      </span>
    </button>
  );
}
