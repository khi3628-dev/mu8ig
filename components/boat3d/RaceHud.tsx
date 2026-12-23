"use client";

import { useRef, useState, type RefObject } from "react";
import CatchBanner from "@/components/boat/CatchBanner";
import SplitBadge from "@/components/boat/SplitBadge";
import { Coin, Glyph } from "@/components/boat/ui";
import { dragSteer, steerDir } from "@/components/boat/input";
import { formatTime } from "@/lib/boat/ghost";
import { getLocale, t, toast } from "@/lib/boat/i18n";
import { LAPS, TIME_LIMIT } from "@/lib/boat/race";

// 레이스 화면 위에 얹는 HTML 계기판. 3D 장면(RaceView3D)과 분리해 디자인만 따로 고칠 수 있게 한다.
export interface Hud {
  time: number;
  lap: number;
  rank: number;
  speed: number;
  fishCoins: number;
  canFish: boolean;
  legend: number; // 기념 컷에 띄울 금액 (0이면 숨김)
  best: number | null; // 베스트 기록 (고스트가 있을 때)
  split: number | null; // 방금 지난 게이트에서 베스트와의 차이
  gear: "D" | "R";
  boost: boolean;
  message: string;
  firstPerson: boolean;
  driftHint: boolean; // 드리프트 방법 안내를 띄울지 (처음 몇 판, 아직 한 번도 안 써 봤을 때)
}

export type TouchFlag = "gas" | "brake" | "left" | "right" | "fish" | "gear" | "view";

const DRAG_SEEN_PX = 12; // 이만큼 끌면 조향을 해 본 것으로 보고 안내를 치운다

export default function RaceHud({
  hud, muted, miniRef, oneHand, onToggleMute, onPause, onTouch, onSteer, onDrag,
}: {
  hud: Hud;
  muted: boolean;
  miniRef: RefObject<HTMLCanvasElement | null>;
  oneHand: boolean; // 한 손 조작: 자동 가속 + 화면을 끌어 조향 (터치 기기에서 설정이 auto일 때)
  onToggleMute: () => void;
  onPause: () => void;
  onTouch: (k: TouchFlag, on: boolean) => void;
  onSteer: (dir: number) => void; // -1 왼쪽, 0 놓음, 1 오른쪽
  onDrag: (steer: number) => void; // 끌어서 조향: -1..1 (손을 떼면 0)
}) {
  const L = getLocale();
  const [steered, setSteered] = useState(false); // 한 번이라도 끌어서 조향했는지
  const drag = useRef<{ id: number; x: number } | null>(null); // 조향 중인 손가락과 처음 누른 자리
  const hold = (k: TouchFlag) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      onTouch(k, true);
    },
    onPointerUp: () => onTouch(k, false),
    onPointerCancel: () => onTouch(k, false),
  });
  // 한 손 조작: 화면 아무 데나 누른 자리가 기준점이고, 거기서 좌우로 끈 만큼 꺾인다.
  // 버튼은 이 판 위에 따로 떠 있어서, 버튼에서 시작한 터치는 여기로 오지 않는다 (왼손 조향 + 오른손 브레이크가 된다)
  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    onDrag(0);
  };
  const dragArea = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const cur = drag.current;
      // 먼저 누른 손가락이 조향을 쥔다. 그 손가락이 이미 떨어졌는데 알림을 못 받은 경우(앱 전환 등)에만 넘겨받는다
      if (cur && e.currentTarget.hasPointerCapture(cur.id)) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 이미 떨어진 포인터면 잡지 못한다. 다음 터치가 넘겨받는다
      }
      drag.current = { id: e.pointerId, x: e.clientX };
      onDrag(0);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const cur = drag.current;
      if (cur?.id !== e.pointerId) return;
      const dx = e.clientX - cur.x;
      onDrag(dragSteer(dx));
      if (Math.abs(dx) >= DRAG_SEEN_PX) setSteered(true);
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  };
  // ◀▶ 조향 패드: 누른 채 좌우로 밀면 방향이 바뀐다
  const steer = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      onSteer(steerDir(e));
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) onSteer(steerDir(e));
    },
    onPointerUp: () => onSteer(0),
    onPointerCancel: () => onSteer(0),
  };

  const remaining = Math.max(0, TIME_LIMIT - Math.max(0, hud.time));
  const mm = Math.floor(remaining / 60);
  const ss = Math.floor(remaining % 60).toString().padStart(2, "0");
  const kmh = Math.round(Math.abs(hud.speed) * 3.6);
  const low = remaining < 30;
  const fp = hud.firstPerson;
  const ko = L === "ko";

  return (
    <>
      {/* 한 손 조작의 조향 판: 화면 전체. 계기판·버튼보다 아래에 깔린다 */}
      {oneHand && <div className="absolute inset-0 touch-none" {...dragArea} />}

      {/* 계기판과 버튼은 아이폰 안전 영역(노치·홈 막대) 안쪽에 놓는다 */}
      <div className="yp-hud-safe">
        {/* 순위·랩·기록 (왼쪽 위) */}
        <div className="pointer-events-none absolute left-3 top-3 origin-top-left sm:left-4 sm:top-4 pointer-coarse:scale-[0.78]">
          <div className="yp-hud-block flex items-end gap-4 !pr-7">
            <div className={`yp-num yp-pos ${hud.rank <= 3 ? "yp-gold-text" : ""}`}>
              <span className="text-[0.55em]">P</span>
              {hud.rank}
              <span className={`text-[0.3em] ${hud.rank <= 3 ? "" : "text-white/45"}`}>/6</span>
            </div>
            <div className="pb-1">
              <div className="yp-label text-[10px] text-white/55">LAP</div>
              <div className="yp-num text-[26px] leading-none">
                {hud.lap}
                <span className="text-base text-white/45">/{LAPS}</span>
              </div>
              <div className="yp-pips mt-1.5" aria-hidden>
                {Array.from({ length: LAPS }, (_, i) => <i key={i} className={`yp-pip ${i < hud.lap ? "yp-pip--on" : ""}`} />)}
              </div>
            </div>
          </div>
          <div className="yp-hud-strip mt-1 flex items-center gap-4 whitespace-nowrap">
            <Stat label="TIME" value={formatTime(Math.max(0, hud.time))} />
            {hud.best !== null && <Stat label="BEST" value={formatTime(hud.best)} tone="text-[var(--yp-cyan)]" />}
            <span className="yp-cr text-[17px] leading-none" aria-label={`FISH +${hud.fishCoins}`}>
              <Coin />+{hud.fishCoins}
            </span>
          </div>
        </div>

        {/* 남은 시간: 가로 화면은 가운데 위, 세로로 든 폰은 미니맵 아래 (가운데는 왼쪽 기록 줄과 겹친다) */}
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 sm:top-4 portrait:top-[92px] portrait:pointer-coarse:left-auto portrait:pointer-coarse:right-3 portrait:pointer-coarse:top-[104px] portrait:pointer-coarse:origin-top-right portrait:pointer-coarse:translate-x-0 portrait:pointer-coarse:scale-[0.78]">
          <div className="yp-hud-block yp-hud-block--center text-center">
            <div className="yp-label text-[9px] text-white/55">TIME LEFT</div>
            <div className={`yp-num text-[30px] leading-none ${low ? "yp-pulse text-[var(--yp-red)]" : ""}`}>{mm}:{ss}</div>
          </div>
          <div className="yp-meter mx-auto mt-1 w-[72%]"><i style={{ width: `${(remaining / TIME_LIMIT) * 100}%` }} /></div>
        </div>

        {/* 미니맵·소리 (오른쪽 위) */}
        <div className="absolute right-3 top-3 flex origin-top-right items-start gap-1.5 sm:right-4 sm:top-4 pointer-coarse:scale-[0.78]">
          <button onClick={onPause} aria-label="일시정지" className="yp-iconbtn pointer-events-auto">
            <Glyph id="pause" />
          </button>
          <button onClick={onToggleMute} aria-label={muted ? "소리 켜기" : "소리 끄기"} className="yp-iconbtn pointer-events-auto">
            <Glyph id={muted ? "mute" : "sound"} />
          </button>
          <div className="yp-minimap pointer-events-none">
            <canvas ref={miniRef} width={160} height={104} className="block" />
          </div>
        </div>

        {/* 속도계: 마우스·키보드는 원형, 터치는 작은 숫자판 (버튼 조작은 조향 패드 위, 한 손 조작은 왼쪽 아래 구석) */}
        <div className="pointer-events-none absolute bottom-4 right-4 pointer-coarse:hidden">
          <Speedo kmh={kmh} gear={hud.gear} boost={hud.boost} />
        </div>
        <div className={`pointer-events-none absolute left-3 hidden pointer-coarse:block ${oneHand ? "bottom-3" : "bottom-[100px]"}`}>
          <div className="yp-hud-block flex items-baseline gap-1.5 !py-1">
            <span className={`yp-num text-[28px] leading-none ${hud.boost ? "text-[var(--yp-cyan)]" : ""}`}>{kmh}</span>
            <span className="yp-label text-[9px] text-white/55">KM/H</span>
            <span className={`yp-num ml-1.5 text-lg leading-none ${hud.gear === "R" ? "text-[#ff9f43]" : "text-[var(--yp-gold-2)]"}`} aria-label={`기어 ${hud.gear}`}>{hud.gear}</span>
          </div>
        </div>

        {/* 키 안내 (터치 기기에서는 숨김) */}
        <div className="yp-hud-strip pointer-events-none absolute bottom-4 left-4 text-[12px] leading-6 text-white/85 pointer-coarse:hidden">
          {fp ? (
            <>
              <Key>W</Key> {ko ? "가속" : "gas"} <Key>S</Key> {ko ? "브레이크" : "brake"} <Key>A</Key><Key>D</Key> {ko ? "회전 · 낚시 자동" : "turn · auto-fishing"} <Key>V</Key> {ko ? "3인칭" : "3rd person"}
            </>
          ) : (
            <>
              <Key>W</Key> {ko ? "가속" : "gas"} <Key>S</Key> {ko ? "감속" : "brake"} <Key>A</Key><Key>D</Key> {ko ? "조향" : "steer"} <Key>Q</Key> {ko ? "기어" : "gear"} <Key>SPACE</Key> {ko ? "낚시" : "fish"} <Key>V</Key> {ko ? "1인칭" : "1st person"} <Key>M</Key> {ko ? "소리" : "sound"}
            </>
          )}
        </div>

        {/* 낚시 알림 (한 손 조작에서는 그 순간에만 나타나는 큰 낚시 버튼이 대신한다) */}
        {hud.canFish && hud.time >= 0 && !fp && !oneHand && (
          <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 pointer-coarse:bottom-44">
            <div className="yp-hud-call yp-pulse flex items-center gap-2">
              <Glyph id="hook" size={22} />
              <span className="yp-num whitespace-nowrap text-xl leading-none pointer-coarse:hidden">{t(L, "catchNow")}</span>
              <span className="yp-num hidden whitespace-nowrap text-xl leading-none pointer-coarse:inline">{t(L, "catchTouch")}</span>
            </div>
          </div>
        )}

        {oneHand ? (
          <>
            {/* 한 손 조작: 오른쪽 아래에 브레이크, 그 위에 작은 시점 전환. 낚시는 물고기가 닿을 때만 크게 나타난다 */}
            <div className="absolute bottom-3 right-3 flex touch-none items-end gap-3">
              {hud.canFish && hud.time >= 0 && !fp && (
                <TouchButton label="낚시" className="yp-touch--on yp-touch--fish pointer-events-auto" onPointerDown={() => onTouch("fish", true)}>
                  <Glyph id="hook" size={42} />
                </TouchButton>
              )}
              <div className="flex flex-col items-end gap-3">
                <TouchButton label="시점 전환" className="yp-touch--sm pointer-events-auto" onPointerDown={() => onTouch("view", true)}>
                  <Glyph id="view" size={24} />
                </TouchButton>
                <TouchButton label="브레이크" className="yp-touch--brake pointer-events-auto" {...hold("brake")}>
                  <Glyph id="down" size={36} />
                </TouchButton>
              </div>
            </div>
            {/* 첫 조향 전까지만 보이는 안내 */}
            {!steered && (
              <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 portrait:bottom-[188px]">
                <div className="yp-drag-hint yp-rise">
                  <Glyph id="left" size={22} />
                  <span className="yp-drag-finger"><Finger /></span>
                  <Glyph id="right" size={22} />
                  <span className="whitespace-nowrap pl-1 text-[14px] font-bold text-white">{ko ? "좌우로 끌어서 조종" : "Drag left or right to steer"}</span>
                </div>
              </div>
            )}
          </>
        ) : (
          /* 버튼 조작: 왼손 조향, 오른손 가속(크게)·브레이크, 그 위에 낚시·기어·시점 */
          <div className="pointer-events-auto absolute inset-x-0 bottom-0 hidden touch-none items-end justify-between p-3 pointer-coarse:flex">
            <div className="flex gap-3" {...steer}>
              <TouchButton label={ko ? "왼쪽" : "left"} className="yp-touch--steer"><Glyph id="left" size={34} /></TouchButton>
              <TouchButton label={ko ? "오른쪽" : "right"} className="yp-touch--steer"><Glyph id="right" size={34} /></TouchButton>
            </div>
            <div className="flex flex-col items-end gap-2.5">
              <div className="flex items-end gap-2.5">
                <TouchButton label={fp ? "3P" : "1P"} className="yp-touch--sm" onPointerDown={() => onTouch("view", true)}>
                  <Glyph id="view" size={24} />
                </TouchButton>
                {!fp && (
                  <TouchButton label="D/R" className="yp-touch--sm" onPointerDown={() => onTouch("gear", true)}>
                    <span><span className={hud.gear === "D" ? "" : "opacity-40"}>D</span><span className="opacity-40">/</span><span className={hud.gear === "R" ? "text-[#ff9f43]" : "opacity-40"}>R</span></span>
                  </TouchButton>
                )}
                {!fp && (
                  <TouchButton label="FISH" className={hud.canFish ? "yp-touch--on" : ""} onPointerDown={() => onTouch("fish", true)}>
                    <Glyph id="hook" size={30} />
                  </TouchButton>
                )}
              </div>
              <div className="flex items-end gap-2.5">
                <TouchButton label={ko ? "브레이크" : "brake"} {...hold("brake")}><Glyph id="down" size={30} /></TouchButton>
                <TouchButton label={ko ? "가속" : "gas"} className="yp-touch--gas" {...hold("gas")}><Glyph id="up" size={40} /></TouchButton>
              </div>
            </div>
          </div>
        )}

        {/* 드리프트 안내: 조향 안내가 사라진 자리에. 물고기가 가까우면 낚시 알림에 자리를 내준다 */}
        {hud.driftHint && !hud.canFish && (!oneHand || steered) && (
          <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 pointer-coarse:bottom-44 landscape:pointer-coarse:bottom-4 portrait:pointer-coarse:bottom-[188px]">
            <div className="yp-drag-hint yp-rise">
              <span className="whitespace-nowrap text-[14px] font-bold text-white">{t(L, "driftHint")}</span>
            </div>
          </div>
        )}

        {/* 출발 신호등: 1초마다 빨간 불이 하나씩, 출발하면 모두 초록 */}
        {hud.time < 1 && (
          <div className="yp-gantry pointer-events-none absolute left-1/2 top-[26%] flex -translate-x-1/2 gap-3">
            {[0, 1, 2].map((i) => {
              const lit = hud.time >= 0 ? "go" : i < 4 - Math.ceil(-hud.time) ? "red" : "";
              return <div key={i} className={`yp-lamp ${lit && `yp-lamp--${lit}`}`} />;
            })}
          </div>
        )}
        {/* 구간 배지는 더 급한 표시에 자리를 내준다: 세로 화면의 기념 컷, 버튼 조작 가로 화면(폰)의 낚시 알림 */}
        <div className={hud.legend > 0 ? "portrait:hidden" : hud.canFish && hud.time >= 0 && !fp && !oneHand ? "landscape:pointer-coarse:hidden" : "contents"}>
          <SplitBadge delta={hud.split} />
        </div>
        {/* 낮은 가로 화면(폰)에서는 기념 컷이 화면 아래로 잘리고 오른쪽 버튼을 덮는다: 줄여서 왼쪽 순위판 아래에 띄운다 (game.css .yp-legend-fit) */}
        {hud.legend > 0 && (
          <div className="yp-legend-fit">
            <CatchBanner value={hud.legend} />
          </div>
        )}
        {hud.message && (
          <div className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 portrait:top-[168px]">
            <div key={hud.message} className="yp-toast whitespace-nowrap !text-base">{toast(L, hud.message)}</div>
          </div>
        )}
      </div>
    </>
  );
}

// 손가락 표시 (한 손 조작 안내): 검지를 편 손
function Finger() {
  return (
    <svg viewBox="0 0 24 24" width={26} height={26} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.5 12.5V4.6a1.9 1.9 0 0 1 3.8 0v6" />
      <path d="M13.3 10.4a1.8 1.8 0 0 1 3.5.5v.8a1.8 1.8 0 0 1 3.4.9v3.6a6.2 6.2 0 0 1-6.2 6.2h-1.3a6.2 6.2 0 0 1-5.1-2.7l-3-4.4a1.7 1.7 0 0 1 2.7-2.1l2.2 2.3" />
    </svg>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="yp-label text-[9px] text-white/55">{label}</span>
      <span className={`yp-num text-[17px] leading-none ${tone}`}>{value}</span>
    </span>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return <span className="yp-key">{children}</span>;
}

// 원형 속도계: 270° 눈금이 속도만큼 채워진다. 평소엔 금색, 부스트 중엔 시안, 후진은 주황
function Speedo({ kmh, gear, boost }: { kmh: number; gear: "D" | "R"; boost: boolean }) {
  const M = 78; // 중심
  const R = 58;
  const C = 2 * Math.PI * R;
  const arc = C * 0.75;
  const frac = Math.min(kmh / 160, 1);
  return (
    <div className="relative h-[156px] w-[156px]">
      <svg viewBox="0 0 156 156" className="h-full w-full">
        <defs>
          <radialGradient id="yp-dial" cx="50%" cy="32%" r="75%">
            <stop offset="0" stopColor="#17305c" stopOpacity="0.92" />
            <stop offset="1" stopColor="#040814" stopOpacity="0.92" />
          </radialGradient>
          <linearGradient id="yp-speed" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e3a82b" />
            <stop offset="1" stopColor="#fff0c2" />
          </linearGradient>
        </defs>
        <circle cx={M} cy={M} r="76" fill="url(#yp-dial)" stroke="rgba(196,214,255,0.4)" strokeWidth="1.5" />
        <g transform={`rotate(135 ${M} ${M})`}>
          {Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1={M + 66} y1={M} x2={M + (i % 2 ? 70 : 72)} y2={M} transform={`rotate(${i * 33.75} ${M} ${M})`} stroke="#fff" strokeOpacity={i % 2 ? 0.3 : 0.6} strokeWidth="2" />
          ))}
          <circle cx={M} cy={M} r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="8" strokeDasharray={`${arc} ${C}`} />
          <circle
            cx={M} cy={M} r={R} fill="none" strokeWidth="8"
            stroke={boost ? "#45e3ff" : gear === "R" ? "#ff9f43" : "url(#yp-speed)"}
            strokeDasharray={`${arc * frac} ${C}`}
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <div className={`yp-num text-[52px] leading-[0.85] ${boost ? "text-[var(--yp-cyan)]" : ""}`}>{kmh}</div>
        <div className="yp-label mt-0.5 text-[9px] text-white/55">{boost ? <span className="text-[var(--yp-cyan)]">BOOST</span> : "KM/H"}</div>
        <div className="mt-1.5 flex gap-1" aria-label={`기어 ${gear}`}>
          <span className={`yp-gear ${gear === "D" ? "yp-gear--on" : ""}`}>D</span>
          <span className={`yp-gear ${gear === "R" ? "yp-gear--r" : ""}`}>R</span>
        </div>
      </div>
    </div>
  );
}

function TouchButton({
  label, className = "", children, ...handlers
}: { label: string; className?: string; children: React.ReactNode } & Pick<React.HTMLAttributes<HTMLButtonElement>, "onPointerDown" | "onPointerUp" | "onPointerCancel">) {
  return (
    <button {...handlers} aria-label={label} onContextMenu={(e) => e.preventDefault()} className={`yp-touch ${className}`}>
      {children}
    </button>
  );
}
