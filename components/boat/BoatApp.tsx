"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { FISH, type PlayerStats, type RacePerks, type RaceResult } from "@/lib/boat/race";
import { formatTime, type GhostRun } from "@/lib/boat/ghost";
import { applyBestRun, applyRaceReward, loadSave, playerStats, racePerks, type Save } from "@/lib/boat/paradise";
import { ART, artBg } from "@/lib/boat/art";
import { fishName, getLocale, missionText, racerName, t } from "@/lib/boat/i18n";
import ParadiseView, { type BoardProps } from "./ParadiseView";
import RaceView from "./RaceView";
import { music } from "./music";
import MetaPanel, { DailyModal } from "./MetaPanel";
import { PrivacyLink } from "./PrivacyPolicy";
import { getPlatform, onAdAudio, type Platform } from "./platform";
import {
  claimDaily, dailyAvailable, interstitialDue, loadMeta, localDay, markInterstitial, missionDef, recordRace, refreshMissions,
  type MetaSave, type MissionKind,
} from "@/lib/boat/meta";

const SAVE_KEY = "yacht-paradise-save";
const META_KEY = "yacht-paradise-meta";

type Screen =
  | { kind: "title" }
  | { kind: "paradise" }
  | { kind: "race"; stats: PlayerStats; perks: RacePerks; ghost: GhostRun | null } // 출전 시점 기준으로 고정
  | { kind: "result"; result: RaceResult; missions: MissionKind[] }; // missions: 이번 레이스로 달성한 미션

function readSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const save = loadSave(raw);
    // 저장을 못 읽어 새로 시작할 때는 원문을 백업해 둔다 (버그 제보로 복구할 수 있게)
    if (raw && save.races === 0 && save.money === 500) {
      try {
        localStorage.setItem(SAVE_KEY + "-bak", raw);
      } catch {
        // 백업 실패는 무시
      }
    }
    return save;
  } catch {
    return loadSave(null);
  }
}

function writeSave(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // 저장소를 쓸 수 없는 환경(시크릿 모드 등)에선 이번 세션 동안만 유지
  }
}

function readMeta(): MetaSave {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(META_KEY);
  } catch {
    // 위와 같음
  }
  const m = loadMeta(raw);
  refreshMissions(m, localDay());
  return m;
}

function writeMeta(m: MetaSave) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    // 위와 같음
  }
}

export interface RaceScreenProps {
  stats: PlayerStats;
  perks: RacePerks;
  ghost: GhostRun | null;
  skin: string; // 내 제트스키·슈트 스킨 (meta.ts SKINS)
  sfx: number; // 효과음 음량 0..1
  onFinish: (r: RaceResult) => void;
}

// Race·board를 바꿔 끼우면 같은 진행 상황으로 다른 화면(3D 등)을 쓸 수 있다
export default function BoatApp({
  Race = RaceView,
  board,
}: {
  Race?: ComponentType<RaceScreenProps>;
  board?: (props: BoardProps) => React.ReactNode;
}) {
  const [save, setSave] = useState<Save>(readSave);
  const [meta, setMeta] = useState<MetaSave>(readMeta);
  const [screen, setScreen] = useState<Screen>({ kind: "title" });
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [notice, setNotice] = useState<string | null>(null); // 잠깐 띄우는 안내 한 줄
  const [today, setToday] = useState(localDay);
  const metaRef = useRef(meta);

  useEffect(() => writeSave(save), [save]);
  useEffect(() => {
    metaRef.current = meta;
    writeMeta(meta);
  }, [meta]);
  useEffect(() => music.setVolume(meta.settings.music), [meta.settings.music]);

  // 광고 플랫폼 준비. 광고가 도는 동안 음악을 멈춘다
  useEffect(() => {
    onAdAudio((paused) => music.setPaused(paused));
    getPlatform().then(setPlatform);
  }, []);

  // 파라다이스로 갈 때마다 날짜 확인: 자정이 지났으면 새 미션·접속 보상
  const goParadise = () => {
    const d = localDay();
    setToday(d);
    if (metaRef.current.missionDay !== d) {
      const next = structuredClone(metaRef.current);
      refreshMissions(next, d);
      setMeta(next);
    }
    setScreen({ kind: "paradise" });
  };

  // 레이스 중에만 "게임 중" (포털 SDK가 이 구간에는 광고를 띄우지 않는다). 탭을 숨기면 중단으로 신고
  useEffect(() => {
    if (screen.kind !== "race" || !platform) return;
    platform.gameplayStart();
    const onVisibility = () => (document.hidden ? platform.gameplayStop() : platform.gameplayStart());
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      platform.gameplayStop();
    };
  }, [screen.kind, platform]);

  const addMoney = useCallback((delta: number) => {
    setSave((prev) => ({ ...structuredClone(prev), money: prev.money + delta }));
  }, []);

  // 화면별 배경음악 (레이스 중 마지막 랩 곡은 레이스 화면이 바꾼다). 우승 징글이 아직 없어 1위는 타이틀 곡
  const resultRank = screen.kind === "result" ? screen.result.rank : 0;
  useEffect(() => {
    if (screen.kind === "result") music.play(resultRank === 1 ? "title" : "lose");
    else music.play(screen.kind);
  }, [screen.kind, resultRank]);
  useEffect(() => () => music.play(null), []);

  const finishRace = useCallback((result: RaceResult) => {
    setSave((prev) => {
      const next = structuredClone(prev);
      applyRaceReward(next, result.rank, result.prize, result.fishCoins, result.caught.length);
      applyBestRun(next, result.run);
      return next;
    });
    const nextMeta = structuredClone(metaRef.current);
    const missions = recordRace(nextMeta, result, localDay());
    nextMeta.tutorialDone = true;
    setMeta(nextMeta);
    setScreen({ kind: "result", result, missions });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(id);
  }, [notice]);

  // 결과 화면 → 파라다이스. 쉬는 시점이라 이때만 전면 광고를 띄운다 (서포터·처음 몇 판 제외).
  // 방금 보상형 광고를 봤으면 광고를 연달아 띄우지 않고, 그 광고를 이번 차례로 친다
  const leavingRef = useRef(false); // 광고 대기 중 연타 방지
  const leaveResult = async (watchedAd: boolean) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    try {
      if (platform && interstitialDue(metaRef.current)) {
        setMeta((prev) => {
          const next = structuredClone(prev);
          markInterstitial(next);
          return next;
        });
        if (!watchedAd) await platform.interstitial();
      }
      goParadise();
    } finally {
      leavingRef.current = false;
    }
  };

  const claimDailyReward = async (bonusAd: boolean) => {
    // 받음 표시와 기본 금액을 광고보다 먼저 저장한다. 광고 도중 창이 닫혀도 기본 금액은 남는다
    const next = structuredClone(metaRef.current);
    const amount = claimDaily(next, today);
    setMeta(next);
    if (amount === 0) return;
    addMoney(amount);
    if (!bonusAd || !platform) return;
    if (await platform.rewarded()) addMoney(amount);
    else setNotice(t(getLocale(), "dailyBaseOnly"));
  };

  return (
    <div className="relative h-screen w-full select-none overflow-hidden bg-gradient-to-b from-sky-600 to-sky-800">
      {screen.kind === "title" && <TitleView save={save} onStart={goParadise} />}
      {screen.kind === "paradise" && (
        <ParadiseView
          save={save}
          onChange={setSave}
          onRace={() => setScreen({ kind: "race", stats: playerStats(save), perks: racePerks(save), ghost: save.bestRun })}
          board={board}
          side={<MetaPanel meta={meta} money={save.money} platform={platform} onMeta={setMeta} onMoney={addMoney} />}
        />
      )}
      {screen.kind === "paradise" && dailyAvailable(meta, today) && (
        <DailyModal meta={meta} today={today} platform={platform} onClaim={claimDailyReward} />
      )}
      {screen.kind === "race" && (
        <>
          <Race
            stats={screen.stats}
            perks={screen.perks}
            ghost={screen.ghost}
            skin={meta.skin}
            sfx={meta.settings.sfx}
            onFinish={finishRace}
          />
          {!meta.tutorialDone && <Tutorial />}
        </>
      )}
      {screen.kind === "result" && (
        <ResultView
          result={screen.result}
          missions={screen.missions}
          platform={platform}
          onDouble={() => addMoney(screen.result.prize + screen.result.fishCoins)}
          onBack={leaveResult}
        />
      )}
      {notice && (
        <div role="status" className="pointer-events-none absolute left-1/2 top-4 z-40 -translate-x-1/2 rounded-full bg-slate-950/90 px-4 py-2 text-sm font-bold text-white shadow-lg">
          {notice}
        </div>
      )}
    </div>
  );
}

function TitleView({ save, onStart }: { save: Save; onStart: () => void }) {
  const L = getLocale();
  return (
    <div className="relative flex h-full flex-col justify-end bg-cover bg-center" style={artBg(ART.title)}>
      <div className="absolute inset-0 bg-gradient-to-t from-sky-950/90 via-sky-950/30 to-transparent" />
      <div className="relative mx-auto w-full max-w-3xl space-y-4 p-6 pb-10 text-center text-white">
        <div className="text-xs uppercase tracking-[0.3em] text-amber-200">Jet Ski Racing · Yacht Paradise</div>
        <h1 className="text-4xl font-black drop-shadow-lg sm:text-6xl">{t(L, "gameTitle")}</h1>
        <p className="text-sm text-sky-100 sm:text-base">{t(L, "tagline")}</p>
        <button
          onClick={onStart}
          className="-skew-x-12 bg-white px-12 py-3 text-lg font-black italic tracking-wide text-slate-950 shadow-xl transition hover:bg-amber-200"
        >
          <span className="inline-block skew-x-12">{t(L, "start")}</span>
        </button>
        {save.races > 0 && (
          <div className="text-xs text-sky-200">
            CREDITS {save.money.toLocaleString()} · RACES {save.races} · BEST P{save.bestRank}
          </div>
        )}
        <PrivacyLink className="mx-auto block text-[11px] text-sky-300/80 underline" />
      </div>
    </div>
  );
}

// 베스트 기록(고스트)과 비교한 이번 완주
function RecordLine({ result }: { result: RaceResult }) {
  if (!result.run) return null;
  const best = result.bestBefore;
  if (best === null) return <Tag tone="bg-sky-500">{t(getLocale(), "firstRecord")}</Tag>;
  if (result.run.time < best) {
    return <Tag tone="bg-emerald-500">NEW RECORD · {formatTime(best)} → {formatTime(result.run.time)}</Tag>;
  }
  return <Tag tone="bg-white/15">BEST +{(result.run.time - best).toFixed(1)}s</Tag>;
}

function Tag({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <div className={`mt-3 inline-block -skew-x-12 px-3 py-1 ${tone}`}>
      <div className="skew-x-12 text-xs font-black italic tracking-wide">{children}</div>
    </div>
  );
}

// 시설 효과로 붙은 보너스 표시
function BonusTag({ value }: { value: number }) {
  return <span className="ml-2 text-[11px] font-bold tracking-wide text-amber-300">ISLAND +{Math.round(value * 100)}%</span>;
}

const cr = (n: number) => `${n.toLocaleString()} CR`;

// 첫 레이스에만 잠깐 띄우는 조작 안내
function Tutorial() {
  const L = getLocale();
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 9000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[38%] z-20 flex justify-center px-4">
      <div className="max-w-md rounded-md bg-slate-950/85 px-5 py-4 text-center text-sm leading-6 text-white shadow-2xl ring-1 ring-white/10">
        <div className="mb-1 text-[11px] font-black tracking-[0.3em] text-amber-300">{t(L, "howTo")}</div>
        <b>W/↑</b> {t(L, "tut1")} <b>S/↓</b> {t(L, "tut2")} <b>A D/← →</b> {t(L, "tut3")}
        <br />
        {t(L, "tutLine2")}
        <br />
        <span className="text-white/60">{t(L, "tutLine3")}</span>
      </div>
    </div>
  );
}

function ResultView({
  result,
  missions,
  platform,
  onDouble,
  onBack,
}: {
  result: RaceResult;
  missions: MissionKind[];
  platform: Platform | null;
  onDouble: () => void;
  onBack: (watchedAd: boolean) => void | Promise<void>;
}) {
  const L = getLocale();
  const [doubled, setDoubled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adMissed, setAdMissed] = useState(false);
  const total = result.prize + result.fishCoins;
  const watchForDouble = async () => {
    if (!platform || busy) return;
    setBusy(true);
    setAdMissed(false);
    const ok = await platform.rewarded();
    setBusy(false);
    if (ok) {
      setDoubled(true);
      onDouble();
    } else {
      setAdMissed(true);
    }
  };
  const counts = new Map<number, number>();
  for (const i of result.caught) counts.set(i, (counts.get(i) ?? 0) + 1);
  const winnerTime = result.standings[0]?.time ?? null;
  const status = result.rank === 1 ? "WINNER" : result.finished ? "FINISHED" : t(L, "timeOverHalf");
  return (
    <div className="flex h-full items-start justify-center overflow-y-auto bg-slate-950/50 p-4">
      <div className="my-auto w-full max-w-md overflow-hidden rounded-md bg-slate-950/95 pb-5 text-white shadow-2xl ring-1 ring-white/10">
        <div className="relative h-44 w-full bg-cover bg-top" style={artBg(result.rank <= 3 ? ART.podium : ART.ski)}>
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
          <div className="absolute bottom-3 left-5 flex items-end gap-3">
            <div className="text-6xl font-black italic leading-none">P{result.rank}</div>
            <div className={`pb-1 text-xs font-black tracking-[0.25em] ${result.rank === 1 ? "text-amber-300" : "text-white/70"}`}>
              {status}
            </div>
          </div>
          <div className="absolute bottom-3 right-5 text-right">
            <div className="text-[10px] font-bold tracking-[0.3em] text-white/60">TIME</div>
            <div className="text-xl font-black italic tabular-nums">{formatTime(result.time)}</div>
          </div>
        </div>
        <div className="px-5">
          <RecordLine result={result} />
        </div>
        <ol className="mt-4 space-y-0.5 px-5 text-sm tabular-nums">
          {result.standings.map((s, i) => (
            <li
              key={s.name}
              className={`grid grid-cols-[2.5rem_1fr_auto] items-center px-3 py-1 ${
                s.isPlayer ? "-skew-x-12 bg-amber-300 font-black text-slate-950" : "text-white/85"
              }`}
            >
              <span className="italic">P{i + 1}</span>
              <span>{s.isPlayer ? "YOU" : racerName(L, s.name)}</span>
              <span className="italic">
                {s.time === null ? "DNF" : i === 0 || winnerTime === null ? formatTime(s.time) : `+${(s.time - winnerTime).toFixed(1)}`}
              </span>
            </li>
          ))}
        </ol>
        <div className="mx-5 mt-4 space-y-1 border-t border-white/10 pt-3 text-sm tabular-nums">
          <div className="flex justify-between">
            <span className="text-white/70">
              PRIZE{result.perks.prize > 0 && <BonusTag value={result.perks.prize} />}
            </span>
            <span>{cr(result.prize)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/70">
              FISH{result.perks.fish > 0 && <BonusTag value={result.perks.fish} />}
              <span className="ml-2 text-xs text-white/50">
                {[...counts].map(([i, n]) => `${fishName(L, FISH[i].name, i)} ${n}`).join(" · ") || "-"}
              </span>
            </span>
            <span>{cr(result.fishCoins)}</span>
          </div>
          <div className="flex justify-between pt-1 text-lg font-black italic">
            <span>TOTAL</span>
            <span className="text-amber-300">{cr(doubled ? total * 2 : total)}</span>
          </div>
          {doubled && <div className="text-right text-xs font-bold text-amber-200">{t(L, "adApplied")}</div>}
        </div>
        {missions.length > 0 && (
          <div className="mx-5 mt-3 rounded bg-amber-300/15 px-3 py-2 text-xs text-amber-100">
            {t(L, "missionDone")}: {missions.map((k) => missionText(L, k, missionDef(k).text)).join(" · ")} — {t(L, "claimInParadise")}
          </div>
        )}
        {platform?.rewardedAvailable && total > 0 && !doubled && (
          <button
            onClick={watchForDouble}
            disabled={busy}
            className="mx-5 mt-4 w-[calc(100%-2.5rem)] -skew-x-12 bg-amber-300 py-3 font-black italic tracking-wide text-slate-950 hover:bg-amber-200 disabled:opacity-50"
          >
            <span className="inline-block skew-x-12">{t(L, "watchAdDouble")} · +{cr(total)}</span>
          </button>
        )}
        {adMissed && !doubled && <div className="mx-5 mt-2 text-center text-xs text-white/60">{t(L, "adNoReward")}</div>}
        <button
          onClick={() => onBack(doubled)}
          className="mx-5 mt-4 w-[calc(100%-2.5rem)] -skew-x-12 bg-white py-3 font-black italic tracking-wide text-slate-950 hover:bg-amber-200"
        >
          <span className="inline-block skew-x-12">{t(L, "continueToParadise")}</span>
        </button>
      </div>
    </div>
  );
}
