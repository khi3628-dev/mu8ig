"use client";

// 개인정보처리방침 본문과, 게임 안에서 여는 창. 정적(포털) 빌드에는 /boat/privacy 페이지가 없으므로 게임 안에서 보여 준다.
// 출시 전 사업자 정보·연락처·시행일을 실제 값으로 채울 것 (docs/LAUNCH.md)
import { useState } from "react";
import { createPortal } from "react-dom";
import { getLocale, t } from "@/lib/boat/i18n";
import { Btn } from "./ui";

const GOOGLE_ADS_POLICY = "https://policies.google.com/technologies/partner-sites";

// lang을 주지 않으면 한국어. /boat/privacy 페이지는 두 언어를 차례로 보여 준다 (스토어 심사는 영어로 읽는다)
export function PrivacyPolicy({ lang = "ko" }: { lang?: "ko" | "en" }) {
  if (lang === "en") {
    return (
      <div className="space-y-5 text-sm leading-7" lang="en">
        <h1 className="text-2xl font-black">Privacy Policy</h1>
        <p>Yacht Paradise Racing (the &ldquo;game&rdquo;) needs no account. The operator does not directly collect information that identifies you, such as your name or email address.</p>

        <h2 className="text-lg font-bold">1. Information stored on your device</h2>
        <p>Game progress (currency, island, upgrades, records, skins, missions, settings) is stored only on your device, in the browser&rsquo;s or the app&rsquo;s local storage, and is not sent to the operator. Clearing browser data or deleting the app deletes your progress. If you turn on the daily reward reminder in the app, the notification is scheduled on your device and nothing is sent to a server.</p>

        <h2 className="text-lg font-bold">2. Advertising</h2>
        <p>In the iPhone and iPad app, ads are served by Google AdMob. Google and its ad partners may process device and ad-interaction data (for example IP address, device information and which ads were shown) under <a className="underline" href={GOOGLE_ADS_POLICY}>Google&rsquo;s policy</a>. Your device&rsquo;s advertising identifier is used only if you choose &ldquo;Allow&rdquo; in the tracking prompt. You can change this at any time in Settings &rsaquo; Privacy &amp; Security &rsaquo; Tracking. Where the law requires it, Google&rsquo;s consent screen is shown first.</p>
        <p>On game portals (for example Poki or CrazyGames), ads are served by the portal and its ad partners under their own privacy policies. Rewarded ads play only when you choose to watch them.</p>

        <h2 className="text-lg font-bold">3. Purchases</h2>
        <p>Purchases such as the Supporter Pack are processed by the platform you use (Apple in the iPhone and iPad app). The operator never receives your card number or other payment details. The app checks on your device whether the purchase exists.</p>

        <h2 className="text-lg font-bold">4. Children</h2>
        <p>The operator does not collect personal information from children. Ads follow the platform&rsquo;s age policies.</p>

        <h2 className="text-lg font-bold">5. Contact</h2>
        <p>Privacy contact: the operator&rsquo;s contact details will be listed here before launch.</p>
        <p className="text-xs opacity-60">Effective date: to be set at launch</p>
      </div>
    );
  }
  return (
    <div className="space-y-5 text-sm leading-7" lang="ko">
      <h1 className="text-2xl font-black">개인정보처리방침</h1>
      <p>요트 파라다이스 레이싱(이하 &ldquo;게임&rdquo;)은 회원가입 없이 이용하며, 운영자는 이름·이메일 등 개인을 알아볼 수 있는 정보를 직접 수집하지 않습니다.</p>

      <h2 className="text-lg font-bold">1. 기기에 저장하는 정보</h2>
      <p>게임 진행(보유 금액, 섬 건설, 업그레이드, 기록, 스킨, 미션, 설정)은 이용자 기기(브라우저 또는 앱의 로컬 저장소)에만 저장되며 운영자 서버로 전송되지 않습니다. 브라우저 데이터를 지우거나 앱을 삭제하면 진행도 함께 삭제됩니다. 앱에서 매일 보상 알림을 켜면 알림은 기기 안에서 예약되며 서버로 보내는 정보는 없습니다.</p>

      <h2 className="text-lg font-bold">2. 광고</h2>
      <p>아이폰·아이패드 앱에서는 Google AdMob이 광고를 제공합니다. Google과 그 광고 파트너는 기기·광고 이용 정보(예: IP 주소, 기기 정보, 표시된 광고)를 <a className="underline" href={GOOGLE_ADS_POLICY}>Google의 정책</a>에 따라 처리할 수 있습니다. 기기의 광고 식별자는 추적 허용 창에서 &ldquo;허용&rdquo;을 선택한 경우에만 사용하며, 설정 &rsaquo; 개인정보 보호 및 보안 &rsaquo; 추적에서 언제든지 바꿀 수 있습니다. 법으로 동의가 필요한 지역에서는 Google의 동의 화면을 먼저 보여 드립니다.</p>
      <p>게임 포털(예: Poki, CrazyGames)에서 이용하는 경우, 광고는 해당 포털과 그 광고 파트너가 제공하며 쿠키·광고 식별자 등을 그들의 개인정보처리방침에 따라 처리할 수 있습니다. 보상형 광고는 이용자가 직접 선택했을 때만 재생됩니다.</p>

      <h2 className="text-lg font-bold">3. 결제</h2>
      <p>서포터 팩 등 유료 상품의 결제는 이용 중인 플랫폼(아이폰·아이패드 앱은 Apple)이 처리하며, 운영자는 카드번호 등 결제 정보를 받지 않습니다. 구매 여부는 기기 안에서 확인합니다.</p>

      <h2 className="text-lg font-bold">4. 아동</h2>
      <p>운영자는 아동의 개인정보를 수집하지 않으며, 광고는 플랫폼의 연령별 정책에 따라 제공됩니다.</p>

      <h2 className="text-lg font-bold">5. 문의</h2>
      <p>개인정보 관련 문의: 운영자 연락처를 출시 전에 기재합니다.</p>
      <p className="text-xs opacity-60">시행일: 출시일에 맞춰 기재</p>
    </div>
  );
}

export function PrivacyLink({ className }: { className: string }) {
  const L = getLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {t(L, "privacy")}
      </button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-label={t(L, "privacy")}
            className="yp-root yp-scrim fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4"
            onClick={() => setOpen(false)}
          >
            <div className="yp-panel yp-panel--solid my-auto w-full max-w-2xl p-6 text-left" onClick={(e) => e.stopPropagation()}>
              <div className="break-keep text-[var(--yp-ink-2)]"><PrivacyPolicy lang={L} /></div>
              <div className="mt-5"><Btn size="sm" variant="white" onClick={() => setOpen(false)}>{t(L, "close")}</Btn></div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
