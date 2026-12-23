"use client";

import { useState, type ReactNode } from "react";
import {
  DAILY_REWARDS, SKINS, canUse, buySkin, claimMission, equipSkin, grantSupporter, missionDef, nextDailyReward,
  type MetaSave, type MissionKind,
} from "@/lib/boat/meta";
import type { Platform } from "./platform";
import { PrivacyLink } from "./PrivacyPolicy";
import { errorText, getLocale, missionText, skinName, t } from "@/lib/boat/i18n";
import { SKIN_ART, artBg } from "@/lib/boat/art";
import { Btn, Cr, Glyph, Panel } from "./ui";

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
type Tab = "missions" | "garage" | "shop" | "settings";

// 파라다이스 화면 오른쪽: 일일 미션 · 정비소 · 스킨 상점 · 설정(음량, 서포터 팩)
export default function MetaPanel({
  meta,
  money,
  platform,
  garage,
  onMeta,
  onMoney,
}: {
  meta: MetaSave;
  money: number;
  platform: Platform | null;
  garage: ReactNode; // 정비소 탭 내용 (섬 저장을 고치므로 파라다이스 화면이 만들어 넘긴다)
  onMeta: (m: MetaSave | ((prev: MetaSave) => MetaSave)) => void; // React setState 그대로 받는다
  onMoney: (delta: number) => void;
}) {
  const L = getLocale();
  const [tab, setTab] = useState<Tab>("missions");
  const [buying, setBuying] = useState(false);
  const [note, setNote] = useState("");
  const ready = meta.missions.filter((m) => !m.claimed && m.progress >= missionDef(m.kind).target).length;

  const claim = (kind: MissionKind) => {
    const next = structuredClone(meta);
    const amount = claimMission(next, kind);
    if (!amount) return;
    onMeta(next);
    onMoney(amount);
    setNote(`${t(L, "missionReward")} +${amount.toLocaleString()} CR`);
  };

  const pick = (id: string) => {
    const next = structuredClone(meta);
    if (canUse(next, id)) {
      equipSkin(next, id);
      onMeta(next);
      setNote("");
      return;
    }
    const r = buySkin(next, id, money);
    if ("error" in r) {
      setNote(errorText(L, r.error));
      return;
    }
    onMeta(next);
    onMoney(r.money - money);
    setNote(t(L, "boughtSkin"));
  };

  const buySupporter = async () => {
    if (!platform || buying) return;
    setBuying(true);
    try {
      const ok = await platform.purchase("supporter");
      if (!ok) return;
      // 결제를 기다리는 동안 바뀐 미션·스킨을 잃지 않게 최신 상태에서 갱신한다
      onMeta((prev) => {
        const next = structuredClone(prev);
        grantSupporter(next);
        return next;
      });
      setNote("서포터 팩 적용 · 감사합니다!");
    } finally {
      setBuying(false);
    }
  };

  const setOption = (patch: Partial<MetaSave["settings"]>) => {
    const next = structuredClone(meta);
    Object.assign(next.settings, patch);
    onMeta(next);
  };

  // 매일 보상 알림: 켤 때 기기가 알림 허용을 묻는다. 거절했으면 꺼진 채로 두고 이유를 알린다
  const toggleReminder = async () => {
    if (!platform) return;
    const on = !meta.settings.reminder;
    const ok = await platform.setReminder(on, true, { title: t(L, "reminderTitle"), body: t(L, "reminderBody") });
    const next = structuredClone(meta);
    next.settings.reminder = ok;
    next.reminderAsked = true;
    onMeta(next);
    if (on && !ok) setNote(t(L, "reminderDenied"));
  };

  const [restoring, setRestoring] = useState(false);
  const restore = async () => {
    if (!platform || restoring) return;
    setRestoring(true);
    try {
      const ok = await platform.restore();
      if (ok && !meta.supporter) {
        const next = structuredClone(meta);
        grantSupporter(next);
        onMeta(next);
      }
      setNote(t(L, ok ? "restored" : "nothingToRestore"));
    } finally {
      setRestoring(false);
    }
  };

  const setVol = (key: "music" | "sfx", v: number) => {
    const next = structuredClone(meta);
    next.settings[key] = v;
    onMeta(next);
  };

  const tabs: [Tab, string][] = [["missions", "MISSION"], ["garage", "GARAGE"], ["shop", "SHOP"], ["settings", "SETTING"]];

  return (
    <Panel className="yp-panel--sm p-2">
      <div className="yp-tabs mb-2" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="yp-tab">
            {label}
            {id === "missions" && ready > 0 && <span className="yp-tab-dot">{ready}</span>}
          </button>
        ))}
      </div>

      {tab === "missions" && (
        <div className="space-y-1.5">
          <div className="yp-faint px-1 text-[11px]">{t(L, "todayMissions")}</div>
          {meta.missions.map((m) => {
            const def = missionDef(m.kind);
            const done = m.progress >= def.target;
            return (
              <div key={m.kind} className={`bg-white/[0.04] px-2.5 py-2 ${m.claimed ? "opacity-50" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
                    {m.claimed && <span className="text-[var(--yp-green)]"><Glyph id="check" size={16} /></span>}
                    <span className="truncate">{missionText(L, m.kind, def.text)}</span>
                  </span>
                  {done && !m.claimed ? (
                    <Btn size="sm" onClick={() => claim(m.kind)} className="yp-btn--shine"><Cr value={def.reward} sign className="!text-[#1c1403]" /></Btn>
                  ) : (
                    <span className="shrink-0 text-xs">{m.claimed ? <span className="yp-faint">{t(L, "done")}</span> : <Cr value={def.reward} />}</span>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="yp-meter flex-1" aria-label={`${m.progress}/${def.target}`}><i style={{ width: `${(m.progress / def.target) * 100}%` }} /></div>
                  <span className="yp-num yp-dim text-xs">{m.progress}/{def.target}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "garage" && garage}

      {tab === "shop" && (
        <div className="grid grid-cols-2 gap-1.5">
          {SKINS.map((s) => {
            const usable = canUse(meta, s.id);
            const equipped = meta.skin === s.id;
            const art = SKIN_ART[s.id];
            return (
              <button
                key={s.id}
                onClick={() => (s.supporter && !usable ? (platform?.purchaseAvailable ? setTab("settings") : setNote(errorText(L, "서포터 팩 전용 스킨"))) : pick(s.id))}
                className={`yp-card ${equipped ? "yp-card--on" : ""}`}
              >
                <span className="block p-2">
                  {art ? (
                    <span className="mb-1.5 block h-14 bg-contain bg-center bg-no-repeat" style={artBg(art)} aria-hidden />
                  ) : (
                    <span className="mb-1.5 block h-14 overflow-hidden" aria-hidden style={{ background: `linear-gradient(115deg, ${hex(s.deck)} 0 52%, ${hex(s.stripe)} 52% 62%, ${hex(s.suit)} 62% 100%)` }} />
                  )}
                  <span className="block truncate text-xs font-bold">{skinName(L, s.id, s.name)}</span>
                  <span className={`mt-0.5 flex items-center gap-1 text-xs ${equipped ? "text-[var(--yp-gold-2)]" : "yp-dim"}`}>
                    {equipped ? t(L, "equipped") : usable ? t(L, "equip") : s.supporter ? <><Glyph id="lock" size={12} />{t(L, "supporterOnly")}</> : <Cr value={s.price} />}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {tab === "settings" && (
        <div className="space-y-3 px-1 py-1 text-sm">
          {(["music", "sfx"] as const).map((k) => {
            const v = Math.round(meta.settings[k] * 100);
            return (
              <label key={k} className="block">
                <span className="flex justify-between text-xs">
                  <span className="yp-dim font-bold">{k === "music" ? t(L, "music") : t(L, "sfx")}</span>
                  <span className="yp-num">{v}%</span>
                </span>
                <input type="range" min={0} max={100} value={v} onChange={(e) => setVol(k, Number(e.target.value) / 100)} className="yp-range" style={{ "--v": `${v}%` } as React.CSSProperties} />
              </label>
            );
          })}
          <div>
            <div className="yp-dim mb-1 text-xs font-bold">{t(L, "touchControls")}</div>
            <div className="yp-tabs" role="group" aria-label={t(L, "touchControls")}>
              {(["auto", "manual"] as const).map((mode) => (
                <button key={mode} type="button" className="yp-tab !text-[12px] !tracking-normal" aria-pressed={meta.settings.controls === mode} onClick={() => setOption({ controls: mode })}>
                  {t(L, mode === "auto" ? "controlsAuto" : "controlsManual")}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="yp-dim text-xs font-bold">{t(L, "haptics")}</span>
            <button type="button" className="yp-tab yp-toggle" aria-pressed={meta.settings.haptics} onClick={() => setOption({ haptics: !meta.settings.haptics })}>
              {t(L, meta.settings.haptics ? "on" : "off")}
            </button>
          </div>
          {platform?.reminderAvailable && (
            <div className="flex items-center justify-between">
              <span className="yp-dim text-xs font-bold">{t(L, "reminder")}</span>
              <button type="button" className="yp-tab yp-toggle" aria-pressed={meta.settings.reminder} onClick={toggleReminder}>
                {t(L, meta.settings.reminder ? "on" : "off")}
              </button>
            </div>
          )}
          {(meta.supporter || platform?.purchaseAvailable) && (
            <div className="yp-panel yp-panel--gold yp-panel--sm p-3">
              <div className="yp-label text-xs text-[var(--yp-gold-2)]">SUPPORTER PACK</div>
              <div className="yp-dim mt-1 text-xs">{t(L, "supporterDesc")}</div>
              {meta.supporter ? (
                <div className="mt-2 text-xs font-bold text-[var(--yp-gold-2)]">{t(L, "supporterThanks")}</div>
              ) : (
                <div className="mt-2"><Btn size="sm" block onClick={buySupporter} disabled={buying}>{buying ? t(L, "paying") : `${t(L, "buySupporter")}${platform?.supporterPrice ? ` · ${platform.supporterPrice}` : ""}`}</Btn></div>
              )}
            </div>
          )}
          {platform?.restoreAvailable && !meta.supporter && (
            <Btn size="sm" block onClick={restore} disabled={restoring}>{t(L, "restore")}</Btn>
          )}
          <PrivacyLink className="yp-faint block text-[11px] underline" />
        </div>
      )}

      <div className="mt-1 min-h-4 px-1 text-xs font-bold text-[var(--yp-gold-1)]" aria-live="polite">{note}</div>
    </Panel>
  );
}

// 파라다이스에 들어올 때 하루 한 번 띄우는 접속 보상
// 접속 보상을 받은 직후 한 번만: 내일도 알려 줄지 묻는다 (앱에서만)
export function ReminderModal({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const L = getLocale();
  return (
    <div className="yp-scrim absolute inset-0 z-30 flex items-center justify-center p-4" role="dialog" aria-label={t(L, "reminder")}>
      <div className="yp-panel yp-panel--solid yp-pop w-full max-w-sm p-5 text-center">
        <div className="yp-label text-xs text-[var(--yp-gold-2)]">DAILY BONUS</div>
        <div className="mt-3 text-base font-bold">{t(L, "reminderAsk")}</div>
        <div className="mt-5 grid gap-2.5">
          <Btn block glow onClick={() => onAnswer(true)}>{t(L, "reminderYes")}</Btn>
          <Btn block variant="ghost" onClick={() => onAnswer(false)}>{t(L, "reminderNo")}</Btn>
        </div>
      </div>
    </div>
  );
}

export function DailyModal({
  meta,
  today,
  platform,
  onClaim,
}: {
  meta: MetaSave;
  today: string;
  platform: Platform | null;
  onClaim: (bonusAd: boolean) => void;
}) {
  const L = getLocale();
  const { day, amount } = nextDailyReward(meta, today);
  const [busy, setBusy] = useState(false);
  return (
    <div className="yp-scrim absolute inset-0 z-30 flex items-start justify-center overflow-y-auto p-4" role="dialog" aria-label={t(L, "dailyAria")}>
      <div className="yp-panel yp-panel--solid yp-pop my-auto w-full max-w-md p-5 text-center">
        <div className="yp-label text-xs text-[var(--yp-gold-2)]">DAILY BONUS · DAY {day}/7</div>
        <div className="mt-3 grid grid-cols-7 gap-1" aria-hidden>
          {DAILY_REWARDS.map((r, i) => {
            const state = i + 1 < day ? "past" : i + 1 === day ? "now" : "next";
            return (
              <div key={i} className={`yp-panel yp-panel--sm px-0.5 py-1.5 ${state === "now" ? "yp-panel--gold" : ""} ${state === "next" ? "opacity-55" : ""}`} style={{ "--c": "6px" } as React.CSSProperties}>
                <div className="yp-label text-[9px] text-[var(--yp-ink-3)]">D{i + 1}</div>
                <div className={`yp-num text-[13px] leading-tight ${state === "now" ? "text-[var(--yp-gold-2)]" : ""}`}>
                  {state === "past" ? <span className="inline-block text-[var(--yp-green)]"><Glyph id="check" size={14} /></span> : r >= 1000 ? `${r / 1000}K` : r}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex justify-center"><Cr value={amount} sign className="text-6xl leading-none" /></div>
        <div className="yp-dim mt-2 text-xs">{t(L, "dailyGrow")}</div>
        <div className="mt-5 grid gap-2.5">
          {platform?.rewardedAvailable && (
            <Btn block glow shine disabled={busy} onClick={() => { setBusy(true); onClaim(true); }}>{t(L, "watchAdX2")}</Btn>
          )}
          <Btn block variant={platform?.rewardedAvailable ? "white" : "gold"} glow={!platform?.rewardedAvailable} disabled={busy} onClick={() => { setBusy(true); onClaim(false); }}>{t(L, "claim")}</Btn>
        </div>
      </div>
    </div>
  );
}
