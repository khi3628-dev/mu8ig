"use client";

// 화면을 그리다 실패했을 때 (주로 WebGL을 못 쓰는 기기). 저장 데이터는 그대로라 다시 시도하거나 2D로 이어서 하면 된다
import { Component, type ReactNode } from "react";
import { getLocale, t } from "@/lib/boat/i18n";

// offer2D: 2D 버전(/boat)이 있는 배포에서만 켠다. 포털 정적 빌드는 3D 한 화면뿐이다
export default function GameError({ reset, is3D, offer2D = is3D }: { reset: () => void; is3D: boolean; offer2D?: boolean }) {
  const L = getLocale();
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 bg-sky-900 p-6 text-center text-white">
      <div className="text-[11px] font-black tracking-[0.3em] text-amber-300">SOMETHING WENT WRONG</div>
      <h1 className="text-2xl font-black">{t(L, "errTitle")}</h1>
      <p className="max-w-sm text-sm text-sky-100">
        {!is3D ? t(L, "err2D") : offer2D ? t(L, "err3D") : t(L, "err3DOnly")}
      </p>
      <div className="flex gap-3">
        <button onClick={reset} className="-skew-x-12 bg-white px-6 py-2 font-black italic text-slate-950">
          <span className="inline-block skew-x-12">{t(L, "retry")}</span>
        </button>
        {offer2D && (
          <a href="/boat" className="-skew-x-12 bg-amber-300 px-6 py-2 font-black italic text-slate-950">
            <span className="inline-block skew-x-12">{t(L, "play2D")}</span>
          </a>
        )}
      </div>
    </div>
  );
}

// Next의 error.tsx가 없는 포털 정적 빌드용 오류 경계. 렌더·effect 오류(WebGL 생성 실패 등)를 잡아 안내 화면을 띄운다
export class GameErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <GameError is3D offer2D={false} reset={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
