"use client";

// 리그·트로피·코스 선택 화면 조각. 규칙은 lib/boat/league.ts, lib/boat/tracks.ts.
import { formatTime } from "@/lib/boat/ghost";
import { LEAGUES, leagueIndex } from "@/lib/boat/league";
import type { Save } from "@/lib/boat/paradise";
import type { RaceResult } from "@/lib/boat/race";
import { FEATURED_BONUS, TRACKS, unlockedTracks, type TrackDef, type TrackId } from "@/lib/boat/tracks";
import { getLocale, leagueName, t, trackName } from "@/lib/boat/i18n";
import { Btn, Glyph } from "./ui";

export function Trophy({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3V3Zm0 4H6v1a2 2 0 0 0 1 1.7V7Zm10 0v2.7A2 2 0 0 0 18 8V7h-1Z" />
    </svg>
  );
}

// 상단 바의 리그 표시: 리그 이름, 트로피, 다음 리그까지
export function LeagueBadge({ trophies }: { trophies: number }) {
  const L = getLocale();
  const i = leagueIndex(trophies);
  const cur = LEAGUES[i], next = LEAGUES[i + 1];
  const progress = next ? (trophies - cur.min) / (next.min - cur.min) : 1;
  return (
    <div className="yp-panel yp-panel--sm px-3 py-1" role="group" aria-label={`${leagueName(L, cur)} ${t(L, "league")} · ${trophies}`}>
      <div className="flex items-center gap-1.5">
        <span className="text-[var(--yp-gold-2)]"><Trophy size={15} /></span>
        <span className="yp-num text-xl leading-none">{trophies}</span>
        <span className="yp-label text-[11px] text-[var(--yp-gold-2)]">{leagueName(L, cur)}</span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 [@media(max-height:480px)]:hidden">
        <div className="yp-meter w-20"><i style={{ width: `${Math.min(1, progress) * 100}%` }} /></div>
        <span className="yp-faint text-[10px]">{next ? `${leagueName(L, next)} ${next.min}` : "MAX"}</span>
      </div>
    </div>
  );
}

// 코스 모양 미리보기 (체크포인트를 이은 선, 출발선은 점)
function TrackShape({ track, className = "" }: { track: TrackDef; className?: string }) {
  const p = track.points;
  return (
    <svg viewBox="-256 -166 512 332" className={className} aria-hidden>
      <polygon points={p.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke="rgba(69,227,255,0.22)" strokeWidth={40} strokeLinejoin="round" />
      <polygon points={p.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={9} strokeLinejoin="round" />
      <circle cx={p[0].x} cy={p[0].y} r={17} fill="#fff" />
    </svg>
  );
}

// 출전 버튼 위의 코스 표시. 누르면 코스 선택이 열린다
export function TrackChip({ track, featured, onOpen }: { track: TrackDef; featured: boolean; onOpen: () => void }) {
  const L = getLocale();
  return (
    <button type="button" onClick={onOpen} className="yp-card w-full" aria-label={`${t(L, "chooseCourse")} · ${trackName(L, track)}`}>
      <span className="flex items-center gap-3 px-3 py-2">
        <TrackShape track={track} className="h-10 w-16 shrink-0 text-[var(--yp-gold-2)]" />
        <span className="min-w-0 flex-1">
          <span className="yp-label block text-[10px] text-[var(--yp-ink-2)]">{t(L, "course")}</span>
          <span className="block truncate text-[15px] font-extrabold">{trackName(L, track)}</span>
          {featured && <span className="yp-label block text-[10px] text-[var(--yp-cyan)]">{t(L, "todayBonus")} +{Math.round(FEATURED_BONUS * 100)}%</span>}
        </span>
        <Glyph id="right" size={18} />
      </span>
    </button>
  );
}

export function TrackPicker({
  save, selected, featured, onPick, onClose,
}: {
  save: Save;
  selected: TrackId;
  featured: TrackId;
  onPick: (id: TrackId) => void;
  onClose: () => void;
}) {
  const L = getLocale();
  const open = unlockedTracks(leagueIndex(save.trophies));
  return (
    <div className="yp-scrim absolute inset-0 z-30 flex items-start justify-center overflow-y-auto p-3 sm:p-5" role="dialog" aria-label={t(L, "chooseCourse")}>
      <div className="yp-panel yp-panel--solid yp-pop my-auto w-full max-w-3xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="yp-display text-xl sm:text-2xl">{t(L, "chooseCourse")}</div>
          <button type="button" className="yp-iconbtn" onClick={onClose} aria-label={t(L, "close")}><Glyph id="close" size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TRACKS.map((track) => {
            const locked = !open.includes(track);
            const best = save.bestRuns[track.id];
            return (
              <button
                key={track.id}
                type="button"
                disabled={locked}
                aria-pressed={selected === track.id}
                onClick={() => onPick(track.id)}
                className={`yp-card ${locked ? "!cursor-default opacity-55 hover:!transform-none" : ""}`}
              >
                <span className="block p-2.5">
                  <TrackShape track={track} className={`mx-auto h-16 w-full ${locked ? "text-white/35" : "text-[var(--yp-gold-2)]"}`} />
                  <span className="mt-1 block truncate text-sm font-extrabold">{trackName(L, track)}</span>
                  <span className="yp-label block min-h-4 text-[10px] text-[var(--yp-ink-2)]">
                    {locked ? (
                      <span className="inline-flex items-center gap-1"><Glyph id="lock" size={11} />{t(L, "unlocksIn").replace("{league}", leagueName(L, LEAGUES[track.league]))}</span>
                    ) : track.id === featured ? (
                      <span className="text-[var(--yp-cyan)]">{t(L, "todayBonus")} +{Math.round(FEATURED_BONUS * 100)}%</span>
                    ) : best ? (
                      <>BEST {formatTime(best.time)}</>
                    ) : (
                      <>{t(L, "noRecord")}</>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end"><Btn onClick={onClose}>{t(L, "close")}</Btn></div>
      </div>
    </div>
  );
}

// 결과 화면의 트로피 줄: 이번 증감, 합계, 승격·새 코스
export function TrophyResult({ result }: { result: RaceResult }) {
  const L = getLocale();
  const after = Math.max(0, result.trophiesBefore + result.trophies);
  const from = leagueIndex(result.trophiesBefore), to = leagueIndex(after);
  const newTracks = to > from ? TRACKS.filter((tr) => tr.league > from && tr.league <= to) : [];
  const sign = result.trophies > 0 ? "+" : "";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="yp-label yp-dim text-xs">TROPHY · {leagueName(L, LEAGUES[to])}</span>
        <span className="flex items-center gap-1.5">
          <span className={`yp-num text-base ${result.trophies > 0 ? "text-[var(--yp-green)]" : result.trophies < 0 ? "text-[var(--yp-red)]" : "text-white/60"}`}>{sign}{result.trophies}</span>
          <span className="text-[var(--yp-gold-2)]"><Trophy size={14} /></span>
          <span className="yp-num text-lg">{after}</span>
        </span>
      </div>
      {to > from && (
        <div className="yp-pop yp-label bg-[image:var(--yp-gold-grad)] px-3 py-1.5 text-center text-xs text-[#1c1403] [clip-path:polygon(8px_0,100%_0,calc(100%-8px)_100%,0_100%)]">
          {t(L, "leagueUp")} · {leagueName(L, LEAGUES[to])}
          {newTracks.length > 0 && <> · {t(L, "newCourse")} {newTracks.map((tr) => trackName(L, tr)).join(", ")}</>}
        </div>
      )}
    </div>
  );
}
