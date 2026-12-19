"use client";

// 화면을 그리다 실패했을 때 (주로 WebGL을 못 쓰는 기기). 저장 데이터는 그대로라 다시 시도하거나 2D로 이어서 하면 된다
import { Component, type ReactNode } from "react";
import { getLocale, t } from "@/lib/boat/i18n";
import { Btn } from "./ui";
import "./game.css";

// offer2D: 2D 버전(/boat)이 있는 배포에서만 켠다. 포털 정적 빌드는 3D 한 화면뿐이다
export default function GameError({ reset, is3D, offer2D = is3D }: { reset: () => void; is3D: boolean; offer2D?: boolean }) {
  const L = getLocale();
  return (
    <div className="yp-root yp-backdrop flex h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="yp-label text-xs text-[var(--yp-gold-2)]">SOMETHING WENT WRONG</div>
      <h1 className="yp-display text-3xl">{t(L, "errTitle")}</h1>
      <p className="yp-dim max-w-sm text-sm">
        {!is3D ? t(L, "err2D") : offer2D ? t(L, "err3D") : t(L, "err3DOnly")}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-4">
        <Btn variant={offer2D ? "white" : "gold"} onClick={reset}>{t(L, "retry")}</Btn>
        {offer2D && (
          <span className="yp-btn-wrap">
            <a href="/boat" className="yp-btn no-underline">{t(L, "play2D")}</a>
          </span>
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
