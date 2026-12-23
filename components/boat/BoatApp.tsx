"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { FISH, type PlayerStats, type RacePerks, type RaceResult } from "@/lib/boat/race";
import { formatTime, type GhostRun } from "@/lib/boat/ghost";
import { applyBestRun, applyRaceReward, loadSave, playerStats, racePerks, type Save } from "@/lib/boat/paradise";
import { leagueIndex } from "@/lib/boat/league";
import { FEATURED_BONUS, featuredTrack, trackById, unlockedTracks, type TrackId } from "@/lib/boat/tracks";
import { ART, BG_ART, RACER_ART, artBg } from "@/lib/boat/art";
import { fishName, getLocale, missionText, racerName, t } from "@/lib/boat/i18n";
import ParadiseView from "./ParadiseView";
import RaceView from "./RaceView";
import { music } from "./music";
import MetaPanel, { DailyModal, ReminderModal } from "./MetaPanel";
import { PrivacyLink } from "./PrivacyPolicy";
import { getPlatform, onAdAudio, type Platform } from "./platform";
import { setHaptics } from "./haptics";
import { LeagueBadge, TrackChip, TrackPicker, TrophyResult } from "./League";
import { Btn, Cr, Icon, Panel, useCountUp } from "./ui";
import "./game.css";
import {
  claimDaily, dailyAvailable, interstitialDue, loadMeta, localDay, markInterstitial, missionDef, recordRace, refreshMissions, reviewDue, rookieAiScale,
  type ControlMode, type MetaSave, type MissionKind,
} from "@/lib/boat/meta";

const SAVE_KEY = "yacht-paradise-save";
const META_KEY = "yacht-paradise-meta";

type Screen =
  | { kind: "title" }
  | { kind: "paradise" }
  | { kind: "race"; stats: PlayerStats; perks: RacePerks; ghost: GhostRun | null; track: TrackId; trophies: number; prizeBonus: number; aiScale: number } // 출전 시점 기준으로 고정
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
  ghost: GhostRun | null; // 이 코스의 베스트 기록
  track: TrackId;
  trophies: number; // 출전 시점의 트로피 (상대 속도·상금 배수)
  prizeBonus: number; // 오늘의 코스 보너스
  aiScale: number; // 상대 속도 배수 (처음 두 판은 1보다 작다)
  controls: ControlMode; // 터치 조작 방식
  skin: string; // 내 제트스키·슈트 스킨 (meta.ts SKINS)
  sfx: number; // 효과음 음량 0..1
  onFinish: (r: RaceResult) => void;
  onQuit?: () => void; // 일시정지 창에서 그만두기 (보상 없이 파라다이스로)
}

// Race를 바꿔 끼우면 같은 진행 상황으로 다른 레이스 화면(3D 등)을 쓸 수 있다
export default function BoatApp({ Race = RaceView }: { Race?: ComponentType<RaceScreenProps> }) {
  const [save, setSave] = useState<Save>(readSave);
  const [meta, setMeta] = useState<MetaSave>(readMeta);
  const [screen, setScreen] = useState<Screen>({ kind: "title" });
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [notice, setNotice] = useState<string | null>(null); // 잠깐 띄우는 안내 한 줄
  const [today, setToday] = useState(localDay);
  const [picking, setPicking] = useState(false); // 코스 선택 창
  const [askReminder, setAskReminder] = useState(false); // 매일 보상 알림을 받을지 묻는 창
  const metaRef = useRef(meta);

  useEffect(() => writeSave(save), [save]);
  useEffect(() => {
    metaRef.current = meta;
    writeMeta(meta);
  }, [meta]);
  useEffect(() => music.setVolume(meta.settings.music), [meta.settings.music]);
  useEffect(() => setHaptics(meta.settings.haptics), [meta.settings.haptics]);
  // 문서 언어와 제목을 화면 언어에 맞춘다 (화면 읽기 프로그램·앱 전환 화면용)
  useEffect(() => {
    const L = getLocale();
    document.documentElement.lang = L;
    document.title = t(L, "gameTitle");
  }, []);

  // 고른 코스가 아직 잠겨 있으면(저장 초기화 등) 첫 코스로
  const league = leagueIndex(save.trophies);
  const track = unlockedTracks(league).some((tr) => tr.id === meta.track) ? meta.track : "lagoon";
  const featured = featuredTrack(today, league);

  // 광고 플랫폼 준비. 광고가 도는 동안 음악을 멈춘다
  useEffect(() => {
    onAdAudio((paused) => music.setPaused(paused));
    getPlatform().then(setPlatform);
  }, []);

  // 매일 보상 알림을 켜거나 끈다. 결과(기기가 허용했는지)를 설정에 남긴다
  const applyReminder = async (on: boolean, ask: boolean) => {
    const L = getLocale();
    const ok = platform ? await platform.setReminder(on, ask, { title: t(L, "reminderTitle"), body: t(L, "reminderBody") }) : false;
    const next = structuredClone(metaRef.current);
    if (next.settings.reminder === ok && (next.reminderAsked || !ask)) return;
    next.settings.reminder = ok;
    if (ask) next.reminderAsked = true;
    setMeta(next);
    if (on && ask && !ok) setNotice(t(L, "reminderDenied"));
  };
  // 알림을 켜 둔 사람: 앱을 켤 때마다 다음 알림 시각을 다시 잡는다 (기기 설정에서 알림을 꺼 버렸으면 게임 설정도 꺼진다)
  useEffect(() => {
    if (platform?.reminderAvailable && metaRef.current.settings.reminder) void applyReminder(true, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 플랫폼이 준비됐을 때 한 번
  }, [platform]);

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

  const startRace = () =>
    setScreen({
      kind: "race", stats: playerStats(save), perks: racePerks(save), ghost: save.bestRuns[track] ?? null,
      track, trophies: save.trophies, prizeBonus: track === featured ? FEATURED_BONUS : 0, aiScale: rookieAiScale(save.races),
    });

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
      applyRaceReward(next, result.rank, result.prize, result.fishCoins, result.caught.length, result.trophies);
      applyBestRun(next, result.run, result.track);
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
  const leaveResult = async (watchedAd: boolean, again = false) => {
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
      // 별점 요청은 기분 좋은 순간에 한 번만 (앱에서만 실제로 뜬다)
      if (screen.kind === "result" && reviewDue(metaRef.current, screen.result) && platform?.requestReview()) {
        setMeta((prev) => ({ ...structuredClone(prev), reviewAsked: true }));
      }
      if (again) startRace();
      else goParadise();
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
    if (bonusAd && platform) {
      if (await platform.rewarded()) addMoney(amount);
      else setNotice(t(getLocale(), "dailyBaseOnly"));
    }
    // 보상을 받은 직후에 한 번만, 내일도 알려 줄지 묻는다 (앱에서만)
    if (platform?.reminderAvailable && !next.settings.reminder && !next.reminderAsked) setAskReminder(true);
  };

  return (
    <div className="yp-root relative h-screen w-full select-none overflow-hidden">
      {/* 처음 켠 사람은 섬 화면을 거치지 않고 바로 첫 레이스로 */}
      {screen.kind === "title" && <TitleView save={save} onStart={save.races === 0 ? startRace : goParadise} />}
      {screen.kind === "paradise" && (
        <ParadiseView
          save={save}
          skin={meta.skin}
          onChange={setSave}
          onRace={startRace}
          badge={<LeagueBadge trophies={save.trophies} />}
          course={<TrackChip track={trackById(track)} featured={track === featured} onOpen={() => setPicking(true)} />}
          side={(garage) => <MetaPanel meta={meta} money={save.money} platform={platform} garage={garage} onMeta={setMeta} onMoney={addMoney} />}
        />
      )}
      {screen.kind === "paradise" && picking && (
        <TrackPicker
          save={save}
          selected={track}
          featured={featured}
          onPick={(id) => {
            setMeta({ ...structuredClone(meta), track: id });
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {screen.kind === "paradise" && dailyAvailable(meta, today) && (
        <DailyModal meta={meta} today={today} platform={platform} onClaim={claimDailyReward} />
      )}
      {screen.kind === "paradise" && askReminder && (
        <ReminderModal
          onAnswer={(yes) => {
            setAskReminder(false);
            void applyReminder(yes, true);
          }}
        />
      )}
      {screen.kind === "race" && (
        <>
          <Race
            stats={screen.stats}
            perks={screen.perks}
            ghost={screen.ghost}
            track={screen.track}
            trophies={screen.trophies}
            prizeBonus={screen.prizeBonus}
            aiScale={screen.aiScale}
            onQuit={goParadise}
            controls={meta.settings.controls}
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
          onAgain={save.races >= 2 ? (watchedAd) => leaveResult(watchedAd, true) : undefined}
        />
      )}
      {notice && (
        <div role="status" className="pointer-events-none absolute inset-x-0 top-4 z-40 flex justify-center px-4">
          <div className="yp-toast">{notice}</div>
        </div>
      )}
    </div>
  );
}

function TitleView({ save, onStart }: { save: Save; onStart: () => void }) {
  const L = getLocale();
  const title = t(L, "gameTitle");
  const cut = title.lastIndexOf(" ");
  const [main, sub] = cut > 0 ? [title.slice(0, cut), title.slice(cut + 1)] : [title, ""];
  return (
    <div className="relative flex h-full flex-col justify-end overflow-hidden">
      <div className={`yp-title-art ${BG_ART.titleTall ? "portrait:hidden" : ""}`} style={artBg(ART.title)} />
      {BG_ART.titleTall && <div className="yp-title-art landscape:hidden" style={artBg(BG_ART.titleTall)} />}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(4,8,20,0.5)_0%,rgba(4,8,20,0)_22%,rgba(4,8,20,0.1)_45%,rgba(4,8,20,0.86)_78%,#040814_100%)]" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center gap-5 px-5 pb-8 text-center sm:pb-10 landscape:max-lg:gap-3 landscape:max-lg:pb-4">
        <h1 className="yp-logo yp-rise" aria-label={title}>
          <span className="yp-logo-kicker">JET SKI GRAND PRIX</span>
          <span className="yp-logo-main">{main}</span>
          {sub && <span className="yp-logo-sub"><span>{sub}</span></span>}
        </h1>
        <p className="yp-dim yp-rise-2 max-w-md text-sm sm:text-base landscape:max-lg:hidden" style={{ textWrap: "balance" }}>{t(L, "tagline")}</p>
        <div className="yp-rise-3">
          <Btn size="lg" glow shine onClick={onStart}>{t(L, "start")}</Btn>
        </div>
        <div className="flex min-h-5 flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {save.races > 0 && (
            <span className="yp-label flex items-center gap-3 text-xs text-[var(--yp-ink-2)]">
              <Cr value={save.money} className="text-base" />
              <span>RACES {save.races}</span>
              <span>BEST P{save.bestRank}</span>
            </span>
          )}
          <PrivacyLink className="yp-faint text-[11px] underline" />
        </div>
      </div>
    </div>
  );
}

// 베스트 기록(고스트)과 비교한 이번 완주
function RecordLine({ result }: { result: RaceResult }) {
  if (!result.run) return null;
  const best = result.bestBefore;
  if (best === null) return <Tag tone="bg-[var(--yp-cyan)] text-[#04202a]">{t(getLocale(), "firstRecord")}</Tag>;
  if (result.run.time < best) {
    return <Tag tone="bg-[var(--yp-green)] text-[#03251a]">NEW RECORD · {formatTime(best)} → {formatTime(result.run.time)}</Tag>;
  }
  return <Tag tone="bg-white/15">BEST +{(result.run.time - best).toFixed(1)}s</Tag>;
}

function Tag({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <div className={`yp-label inline-block px-3 py-1 text-xs [clip-path:polygon(8px_0,100%_0,calc(100%-8px)_100%,0_100%)] ${tone}`}>{children}</div>
  );
}

// 시설 효과로 붙은 보너스 표시
function BonusTag({ value }: { value: number }) {
  return <span className="yp-label ml-2 text-[11px] text-[var(--yp-cyan)]">ISLAND +{Math.round(value * 100)}%</span>;
}

// 첫 레이스에만 잠깐 띄우는 조작 안내
function Tutorial() {
  const L = getLocale();
  // 키보드 안내라서 터치 기기에서는 띄우지 않는다 (터치 조작 안내는 레이스 화면이 직접 보여 준다)
  const [show, setShow] = useState(() => !window.matchMedia("(pointer: coarse)").matches);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 9000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[40%] z-20 flex justify-center px-4">
      <Panel className="yp-panel--solid yp-pop max-w-md px-6 py-4 text-center text-sm leading-7">
        <div className="yp-label mb-1 text-xs text-[var(--yp-gold-2)]">{t(L, "howTo")}</div>
        <span className="yp-key">W</span> {t(L, "tut1")} <span className="yp-key">S</span> {t(L, "tut2")} <span className="yp-key">A</span><span className="yp-key">D</span> {t(L, "tut3")}
        <br />
        {t(L, "tutLine2")}
        <br />
        <span className="yp-faint">{t(L, "tutLine3")}</span>
      </Panel>
    </div>
  );
}

const ORDINAL = ["ST", "ND", "RD", "TH", "TH", "TH"];

function ResultView({
  result,
  missions,
  platform,
  onDouble,
  onBack,
  onAgain,
}: {
  result: RaceResult;
  missions: MissionKind[];
  platform: Platform | null;
  onDouble: () => void;
  onBack: (watchedAd: boolean) => void | Promise<void>;
  onAgain?: (watchedAd: boolean) => void | Promise<void>; // 섬을 거치지 않고 바로 다시 출전
}) {
  const L = getLocale();
  const [doubled, setDoubled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adMissed, setAdMissed] = useState(false);
  const total = result.prize + result.fishCoins;
  const shownTotal = useCountUp(doubled ? total * 2 : total, 900);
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
  const podium = result.rank <= 3;
  const status = result.rank === 1 ? "WINNER" : result.finished ? "FINISHED" : t(L, "timeOverHalf");
  const canDouble = platform?.rewardedAvailable && total > 0 && !doubled;
  const hasFaces = Object.keys(RACER_ART).length > 0; // 레이서 얼굴 그림이 들어오면 순위표에 칸이 생긴다
  return (
    <div className="yp-backdrop yp-scroll flex h-full items-start justify-center overflow-y-auto p-3 sm:p-5">
      <div className="yp-panel yp-panel--solid yp-rise my-auto grid w-full max-w-4xl gap-0 md:grid-cols-[1.05fr_1fr]">
        {/* 왼쪽: 순위와 그림 */}
        <div className="relative min-h-[220px] overflow-hidden md:min-h-[460px]">
          <div className="absolute inset-0 bg-cover bg-top" style={artBg(podium ? ART.podium : ART.ski)} />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(4,8,20,0.15)_0%,rgba(4,8,20,0.2)_40%,rgba(4,8,20,0.94)_100%)]" />
          <div className="absolute inset-x-5 bottom-4">
            <div className="flex items-end gap-3">
              <div className={`yp-num yp-pop text-[112px] leading-[0.8] md:text-[150px] ${podium ? "yp-gold-text" : ""}`}>
                {result.rank}
                <span className="text-[0.32em] tracking-wide">{ORDINAL[result.rank - 1] ?? "TH"}</span>
              </div>
              <div className="pb-2">
                <div className={`yp-label text-sm ${result.rank === 1 ? "text-[var(--yp-gold-2)]" : "text-white/75"}`}>{status}</div>
                <div className="yp-num text-3xl leading-none">{formatTime(result.time)}</div>
              </div>
            </div>
            <div className="mt-3"><RecordLine result={result} /></div>
          </div>
        </div>

        {/* 오른쪽: 순위표·보상·버튼 */}
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <ol className="space-y-[3px] text-sm">
            {result.standings.map((s, i) => {
              const art = RACER_ART[s.isPlayer ? "you" : s.name];
              return (
                <li
                  key={s.name}
                  className={`grid ${hasFaces ? "grid-cols-[1.75rem_1.75rem_1fr_auto]" : "grid-cols-[1.75rem_1fr_auto]"} items-center gap-2 px-2.5 py-1 [clip-path:polygon(6px_0,100%_0,calc(100%-6px)_100%,0_100%)] ${
                    s.isPlayer ? "bg-[image:var(--yp-gold-grad)] font-extrabold text-[#1c1403]" : "bg-white/[0.05]"
                  }`}
                >
                  <span className="yp-num text-base">P{i + 1}</span>
                  {hasFaces && (art ? <span className="h-7 w-7 bg-cover bg-top" style={artBg(art)} aria-hidden /> : <span className="h-7 w-7" aria-hidden />)}
                  <span className="truncate font-bold">{s.isPlayer ? "YOU" : racerName(L, s.name)}</span>
                  <span className="yp-num text-base">
                    {s.time === null ? "DNF" : i === 0 || winnerTime === null ? formatTime(s.time) : `+${(s.time - winnerTime).toFixed(1)}`}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="space-y-1.5 border-t border-[var(--yp-line)] pt-3 text-sm">
            <TrophyResult result={result} />
            <div className="flex items-center justify-between">
              <span className="yp-label yp-dim text-xs">PRIZE{result.perks.prize > 0 && <BonusTag value={result.perks.prize} />}</span>
              <Cr value={result.prize} className="text-lg" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="yp-label yp-dim min-w-0 truncate text-xs">
                FISH{result.perks.fish > 0 && <BonusTag value={result.perks.fish} />}
                <span className="yp-faint ml-2 normal-case tracking-normal" style={{ fontFamily: "var(--yp-font)", fontStyle: "normal" }}>
                  {[...counts].map(([i, n]) => `${fishName(L, FISH[i].name, i)} ${n}`).join(" · ") || "-"}
                </span>
              </span>
              <Cr value={result.fishCoins} className="text-lg" />
            </div>
            <div className="flex items-end justify-between pt-1">
              <span className="yp-num text-2xl">TOTAL{doubled && <span className="ml-2 text-base text-[var(--yp-cyan)]">×2</span>}</span>
              <Cr value={shownTotal} className="text-5xl leading-none" />
            </div>
            {doubled && <div className="text-right text-xs font-bold text-[var(--yp-gold-1)]">{t(L, "adApplied")}</div>}
          </div>

          {missions.length > 0 && (
            <div className="flex items-center gap-2 bg-[rgba(248,207,90,0.12)] px-3 py-2 text-xs text-[var(--yp-gold-1)]">
              <Icon id="flag" size={24} />
              <span>{t(L, "missionDone")}: {missions.map((k) => missionText(L, k, missionDef(k).text)).join(" · ")} — {t(L, "claimInParadise")}</span>
            </div>
          )}

          <div className="mt-auto grid gap-2.5 pt-1">
            {canDouble && (
              <Btn block glow shine onClick={watchForDouble} disabled={busy}>
                {t(L, "watchAdDouble")} · <Cr value={total} sign className="!text-[#1c1403]" />
              </Btn>
            )}
            {adMissed && !doubled && <div className="yp-dim text-center text-xs">{t(L, "adNoReward")}</div>}
            {onAgain && <Btn block variant={canDouble ? "white" : "gold"} glow={!canDouble} onClick={() => onAgain(doubled)}>{t(L, "raceAgain")}</Btn>}
            <Btn block variant={canDouble || onAgain ? "white" : "gold"} glow={!canDouble && !onAgain} onClick={() => onBack(doubled)}>{t(L, "continueToParadise")}</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
