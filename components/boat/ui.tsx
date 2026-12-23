"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ICON_ART, artBg, type IconId } from "@/lib/boat/art";

// 화면 공통 부품. 겉모습은 game.css의 yp-* 클래스가 정한다.

export function Btn({
  variant = "gold", size = "md", block, glow, shine, className = "", children, ...rest
}: {
  variant?: "gold" | "white" | "ghost";
  size?: "sm" | "md" | "lg";
  block?: boolean; // 가로를 꽉 채운다
  glow?: boolean; // 금빛 후광 (화면에서 가장 중요한 버튼 하나에만)
  shine?: boolean; // 광택이 계속 지나간다
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = ["yp-btn", variant !== "gold" && `yp-btn--${variant}`, size !== "md" && `yp-btn--${size}`, shine && "yp-btn--shine", className];
  return (
    <span className={`yp-btn-wrap ${block ? "yp-btn-wrap--block" : ""} ${glow ? "yp-btn-wrap--glow" : ""}`}>
      <button {...rest} className={cls.filter(Boolean).join(" ")}>
        {children}
      </button>
    </span>
  );
}

export function Panel({ title, className = "", children }: { title?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`yp-panel ${className}`}>
      {title && <div className="yp-panel-title mb-2">{title}</div>}
      {children}
    </div>
  );
}

// 게임 화폐(CR) 동전. 아이콘 그림이 있으면 그림을, 없으면 CSS 동전을 쓴다
export function Coin() {
  return ICON_ART.coin ? <span className="yp-coin yp-coin--img" style={artBg(ICON_ART.coin)} aria-hidden /> : <span className="yp-coin" aria-hidden />;
}

export function Cr({ value, sign, className = "" }: { value: number; sign?: boolean; className?: string }) {
  return (
    <span className={`yp-cr ${className}`}>
      <Coin />
      <span>
        {sign && value > 0 ? "+" : ""}
        {value.toLocaleString()}
        <span className="sr-only"> CR</span>
      </span>
    </span>
  );
}

// 그림이 아직 없을 때 대신 쓰는 선 기호 (화면에 실제로 나오는 아이콘만)
const ICON_LINES: Partial<Record<IconId, ReactNode>> = {
  engine: <><path d="M4.5 17a8.5 8.5 0 1 1 15 0" /><path d="M12 14l4-5" /><circle cx="12" cy="14" r="1.3" /></>,
  handling: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2" /><path d="M3.8 10.5h6.3M13.9 10.5h6.3M12 14v6.4" /></>,
  net: <><circle cx="10" cy="10" r="6.5" /><path d="M14.8 14.8L21 21M4.4 8h11.2M4.4 12h11.2M8 3.9v12.2M12 3.9v12.2" /></>,
  flag: <path d="M6 21V4M6 5h11l-2.5 4L17 13H6" />,
};

// 그림 아이콘. 그림이 아직 없으면 선 기호, 그것도 없으면 점선 자리표시
export function Icon({ id, size = 40, label }: { id: IconId; size?: number; label?: string }) {
  const src = ICON_ART[id];
  if (src) return <span className="inline-block shrink-0 bg-contain bg-center bg-no-repeat" style={{ ...artBg(src), width: size, height: size }} role="img" aria-label={label} />;
  const lines = ICON_LINES[id];
  if (!lines) return <span className="yp-ph shrink-0" style={{ width: size, height: size }} aria-hidden />;
  return (
    <span className="yp-icon-line shrink-0" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{lines}</svg>
    </span>
  );
}

// 값이 바뀌면 숫자가 굴러가며 따라간다 (CR 표시용)
export function useCountUp(target: number, ms = 600) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current;
    if (a === target) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const cur = Math.round(a + (target - a) * (1 - Math.pow(1 - k, 3)));
      from.current = cur;
      setShown(cur);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return shown;
}

// ── 선으로 그린 조작 기호 (그림이 아니라 UI 기호) ──
type GlyphId = "pause" | "sound" | "mute" | "close" | "check" | "lock" | "left" | "right" | "up" | "down" | "view" | "gear" | "hook";
const GLYPHS: Record<GlyphId, ReactNode> = {
  sound: <><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></>,
  mute: <><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9l5 6M22 9l-5 6" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  left: <path d="M15 5l-8 7 8 7" />,
  right: <path d="M9 5l8 7-8 7" />,
  up: <path d="M5 15l7-8 7 8" />,
  down: <path d="M5 9l7 8 7-8" />,
  pause: <path d="M8 5v14M16 5v14" />,
  view: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  gear: <><path d="M7 4v16M17 4v16M7 12h10" /><circle cx="7" cy="4" r="1.6" /><circle cx="17" cy="20" r="1.6" /></>,
  hook: <><path d="M12 3v11a4 4 0 1 1-4-4" /><circle cx="12" cy="3" r="1.4" /></>,
};
export function Glyph({ id, size = 20 }: { id: GlyphId; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {GLYPHS[id]}
    </svg>
  );
}
