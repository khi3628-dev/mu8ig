// window.YPNative 구현 — 아이폰 앱 껍데기가 게임(웹)에 내주는 기능: AdMob 광고, StoreKit 결제·복원, 진동, 별점 창, 매일 보상 알림.
// 게임 쪽 연결부는 components/boat/platform-ios.ts. 아래 YPNative·Haptic은 그 파일(과 haptics.ts)의 정의와 같아야 한다.
// scripts/build-ios.mjs가 이 파일을 ios-app/www/native.js로 묶고, index.html이 게임보다 먼저 불러온다.
//
// 플러그인 호출 이름·동작은 설치된 패키지의 d.ts·README·iOS 소스에서 확인했다 (2026-12-22):
//   @capacitor-community/admob 9.1.2, @capgo/native-purchases 9.0.1, @capacitor/haptics 9.0.0, @capacitor/app 9.0.3,
//   @capacitor-community/in-app-review 9.0.0, @capacitor/local-notifications 9.0.1 (2026-12-23)
// 실제 광고·결제·진동은 실기기에서만 확인할 수 있다 (docs/IOS.md).
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { AdMob, AdmobConsentStatus, InterstitialAdPluginEvents, RewardAdPluginEvents } from "@capacitor-community/admob";
import { InAppReview } from "@capacitor-community/in-app-review";
import { NativePurchases, PURCHASE_TYPE } from "@capgo/native-purchases";
import raw from "../app.config.json";

type Haptic = "tap" | "bump" | "boost" | "catch" | "lap" | "finish";

interface YPNative {
  adsAvailable: boolean; // 보상형 광고 단위가 설정돼 있는지
  purchaseAvailable: boolean; // 인앱 결제 상품이 설정돼 있는지
  init(): Promise<void>;
  rewarded(): Promise<boolean>; // 끝까지 봤으면 true
  interstitial(): Promise<void>;
  purchase(product: "supporter"): Promise<boolean>;
  restore(): Promise<boolean>; // 예전에 산 서포터 팩이 있으면 true
  haptic(kind: Haptic): void;
  supporterPrice?: string | null; // 스토어에서 받아 온 가격 (받기 전에는 null)
  requestReview?(): void; // 스토어 별점 창 (언제 실제로 띄울지는 iOS가 정한다)
  setReminder?(on: boolean, ask: boolean, title: string, body: string): Promise<boolean>; // 매일 보상 알림. 켜진 상태면 true
}

declare global {
  interface Window {
    YPNative?: YPNative;
  }
}

// ── 설정 (ios-app/app.config.json). 값이 비어 있으면 그 기능은 꺼진다 ──
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const cfg = {
  admobAppId: text(raw.admobAppId), // Info.plist의 GADApplicationIdentifier와 같은 값 (build-ios.mjs가 맞춘다)
  rewardedAdUnitId: text(raw.rewardedAdUnitId),
  interstitialAdUnitId: text(raw.interstitialAdUnitId),
  supporterProductId: text(raw.supporterProductId),
};

// 앱 밖(브라우저)에서 열면 전부 꺼진 채로 조용히 동작한다
const native = Capacitor.isNativePlatform();
const has = (plugin: string) => native && Capacitor.isPluginAvailable(plugin);
const adsOn = has("AdMob") && cfg.admobAppId !== "";
const rewardedOn = adsOn && cfg.rewardedAdUnitId !== "";
const interstitialOn = adsOn && cfg.interstitialAdUnitId !== "";
const purchaseOn = has("NativePurchases") && cfg.supporterProductId !== "";
const hapticsOn = has("Haptics");
const reviewOn = has("InAppReview");
const reminderOn = has("LocalNotifications");

const AD_WAIT_MS = 15_000; // 광고를 불러오거나 띄우는 데 이보다 오래 걸리면 포기한다
const AD_MAX_MS = 180_000; // 광고가 뜬 뒤 닫힘 신호가 끝내 오지 않을 때의 마지막 안전장치
const AD_LOAD_MAX_MS = 60_000; // 미리 불러오기 한 번에 쓰는 최대 시간
const AD_FRESH_MS = 50 * 60_000; // 불러온 지 1시간이 지난 광고는 못 쓴다(플러그인 문서) → 50분이 넘으면 새로 받는다
const CONSENT_WAIT_MS = 10_000;
const TRACKING_WAIT_MS = 120_000;

// 제한 시간 안에 끝나지 않거나 실패하면 fallback으로 넘어간다 — 광고 때문에 게임이 멈추면 안 된다
function within<T>(run: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    const done = (v: T) => {
      clearTimeout(timer);
      resolve(v);
    };
    run.then(done, () => done(fallback));
  });
}

// ── 광고 (AdMob) ──
interface Slot {
  adId: string;
  prepare(adId: string): Promise<unknown>;
  loadedAt: number; // 0이면 준비된 광고 없음
  loading: Promise<boolean> | null;
}
const rewardedSlot: Slot = { adId: cfg.rewardedAdUnitId, prepare: (adId) => AdMob.prepareRewardVideoAd({ adId }), loadedAt: 0, loading: null };
const interstitialSlot: Slot = { adId: cfg.interstitialAdUnitId, prepare: (adId) => AdMob.prepareInterstitial({ adId }), loadedAt: 0, loading: null };

const fresh = (s: Slot) => s.loadedAt > 0 && Date.now() - s.loadedAt < AD_FRESH_MS;

// 미리 불러오기. 이미 준비돼 있으면 그대로 두고, 불러오는 중이면 그 결과를 같이 기다린다
function load(s: Slot): Promise<boolean> {
  if (fresh(s)) return Promise.resolve(true);
  // 불러오기가 끝내 답하지 않아도 1분 뒤에는 실패로 정리해서 다음 요청이 새로 시도할 수 있게 한다
  s.loading ??= within(
    s.prepare(s.adId).then(() => true),
    AD_LOAD_MAX_MS,
    false,
  ).then((ok) => {
    s.loadedAt = ok ? Date.now() : 0;
    s.loading = null;
    return ok;
  });
  return s.loading;
}

function preload() {
  if (rewardedOn) void load(rewardedSlot);
  if (interstitialOn) void load(interstitialSlot);
}

// 지금 화면에 띄우는 광고 하나. 플러그인 이벤트가 이 객체로 전달된다
interface Showing {
  rewarded: boolean;
  earned: boolean;
  shown(): void;
  closed(): void;
  failed(): void;
}
let showing: Showing | null = null;
let adBusy = false;

// 플러그인 이벤트 구독 (한 번만)
let listening: Promise<void> | null = null;
function listen(): Promise<void> {
  listening ??= Promise.all([
    AdMob.addListener(RewardAdPluginEvents.Showed, () => showing?.rewarded && showing.shown()),
    AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
      if (showing?.rewarded) showing.earned = true;
    }),
    AdMob.addListener(RewardAdPluginEvents.Dismissed, () => showing?.rewarded && showing.closed()),
    AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => showing?.rewarded && showing.failed()),
    AdMob.addListener(InterstitialAdPluginEvents.Showed, () => showing && !showing.rewarded && showing.shown()),
    AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => showing && !showing.rewarded && showing.closed()),
    AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => showing && !showing.rewarded && showing.failed()),
  ]).then(
    () => undefined,
    (e: unknown) => {
      listening = null;
      throw e;
    },
  );
  return listening;
}

// 유럽 등 동의가 필요한 지역: Google 동의 창(UMP)을 띄운다. AdMob 콘솔에 동의 메시지를 만들어 둔 경우에만 뜬다
async function consent(): Promise<boolean> {
  const info = await within(AdMob.requestConsentInfo(), CONSENT_WAIT_MS, null);
  // 동의 정보를 못 받았다(오프라인, 동의 메시지 미설정 등) → 광고 SDK가 저장된 동의 상태대로 처리하도록 그대로 진행한다
  if (!info) return true;
  if (!info.isConsentFormAvailable || info.status !== AdmobConsentStatus.REQUIRED) return info.canRequestAds;
  try {
    return (await AdMob.showConsentForm()).canRequestAds;
  } catch {
    return info.canRequestAds;
  }
}

let adsUp = false; // 초기화가 끝나 광고를 요청할 수 있는 상태
let adsStart: Promise<boolean> | null = null;

// 동의 확인 → SDK 초기화 → 미리 불러오기. 한 번만 돈다 (초기화 자체가 실패했을 때만 다음 호출에서 다시 시도)
function startAds(): Promise<boolean> {
  adsStart ??= (async () => {
    try {
      await listen();
      if (!(await consent())) return false; // 이번 실행에서는 광고 없음
      await AdMob.initialize();
      adsUp = true;
      preload();
      return true;
    } catch {
      adsStart = null;
      return false;
    }
  })();
  return adsStart;
}

// 추적 허용(ATT) 창: 첫 광고를 띄우기 직전에 한 번만 묻는다. 거절해도 광고는 (맞춤 없이) 나온다
let trackingAsked = false;
async function askTracking() {
  if (trackingAsked) return;
  trackingAsked = true;
  const state = await within(AdMob.trackingAuthorizationStatus(), 3000, null);
  if (state?.status === "notDetermined") await within(AdMob.requestTrackingAuthorization(), TRACKING_WAIT_MS, undefined);
}

// 준비된 광고를 띄우고 닫힐 때까지 기다린다. 보상형이면 끝까지 봤는지를 돌려준다
function present(slot: Slot, isRewarded: boolean, show: () => Promise<unknown>): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let timer = setTimeout(() => end(false), AD_WAIT_MS); // 15초 안에 화면에 뜨지 않으면 포기
    const me: Showing = {
      rewarded: isRewarded,
      earned: false,
      shown() {
        clearTimeout(timer);
        timer = setTimeout(() => end(me.earned), AD_MAX_MS);
      },
      closed: () => end(me.earned),
      failed: () => end(false),
    };
    function end(ok: boolean) {
      if (showing !== me) return;
      showing = null;
      clearTimeout(timer);
      slot.loadedAt = 0; // 한 번 보여 준 광고는 다시 못 쓴다
      resolve(ok);
      void load(slot); // 다음 광고를 미리 받아 둔다
    }
    showing = me;
    show().then(
      // 보상형: 보상을 받은 순간 resolve된다(광고는 아직 떠 있다) → 닫힐 때까지 더 기다린다
      () => {
        if (isRewarded) me.earned = true;
      },
      // 보상 전에 닫았거나(REWARDED_AD_CANCELLED), 준비가 안 됐거나, 띄우지 못했다
      () => end(false),
    );
  });
}

async function rewarded(): Promise<boolean> {
  if (!rewardedOn || adBusy) return false;
  adBusy = true;
  try {
    // 사용자가 직접 누른 광고라서, 아직 준비가 안 됐으면 15초까지 기다려 본다
    const ready = await within(
      startAds().then((ok) => (ok ? load(rewardedSlot) : false)),
      AD_WAIT_MS,
      false,
    );
    if (!ready) return false;
    await askTracking();
    return await present(rewardedSlot, true, () => AdMob.showRewardVideoAd({ adId: rewardedSlot.adId }));
  } catch {
    return false;
  } finally {
    adBusy = false;
  }
}

async function interstitial(): Promise<void> {
  if (!interstitialOn || adBusy) return;
  // 화면 사이에 끼는 광고라서 기다리게 하지 않는다: 준비된 것이 없으면 건너뛰고 다음을 위해 받아 두기만 한다
  if (!adsUp || !fresh(interstitialSlot)) {
    void startAds().then((ok) => ok && load(interstitialSlot));
    return;
  }
  adBusy = true;
  try {
    await askTracking();
    await present(interstitialSlot, false, () => AdMob.showInterstitial({ adId: interstitialSlot.adId }));
  } catch {
    // 광고 없이 계속 진행
  } finally {
    adBusy = false;
  }
}

// ── 인앱 결제 (StoreKit 2, 서버 없음): 비소모성 상품 "서포터 팩" 하나 ──
let buying = false;

async function purchase(product: "supporter"): Promise<boolean> {
  if (!purchaseOn || product !== "supporter" || buying) return false;
  buying = true;
  try {
    const tx = await NativePurchases.purchaseProduct({
      productIdentifier: cfg.supporterProductId,
      productType: PURCHASE_TYPE.INAPP,
      quantity: 1,
    });
    return tx.productIdentifier === cfg.supporterProductId && !tx.revocationDate;
  } catch {
    // 사용자가 취소("User cancelled"), 승인 대기("Transaction pending" — 가족 승인 등, 나중에 '구매 복원'으로 받는다),
    // 상품을 못 찾음, 네트워크 오류
    return false;
  } finally {
    buying = false;
  }
}

// 구매 버튼에 보여 줄 가격. 스토어가 그 나라 통화로 만들어 준 문자열을 그대로 쓴다
async function loadPrice() {
  try {
    const { product } = await NativePurchases.getProduct({ productIdentifier: cfg.supporterProductId, productType: PURCHASE_TYPE.INAPP });
    if (window.YPNative && product.priceString) window.YPNative.supporterPrice = product.priceString;
  } catch {
    // 상품을 못 찾았거나 오프라인 → 가격 없이 버튼만 보인다
  }
}

async function restore(): Promise<boolean> {
  if (!purchaseOn) return false;
  try {
    await NativePurchases.restorePurchases(); // App Store와 동기화. Apple 계정 확인 창이 뜰 수 있다
  } catch {
    // 로그인 창을 닫았거나 오프라인 → 기기에 이미 있는 구매 기록으로 확인을 이어간다
  }
  try {
    // onlyCurrentEntitlements: 지금 로그인한 Apple 계정이 현재 가진 것만 (환불된 구매는 빠진다)
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP, onlyCurrentEntitlements: true });
    return purchases.some((p) => p.productIdentifier === cfg.supporterProductId && !p.revocationDate);
  } catch {
    return false;
  }
}

// ── 진동 ──
const FEEL: Record<Haptic, () => Promise<void>> = {
  tap: () => Haptics.impact({ style: ImpactStyle.Light }),
  bump: () => Haptics.impact({ style: ImpactStyle.Medium }),
  boost: () => Haptics.impact({ style: ImpactStyle.Heavy }),
  catch: () => Haptics.notification({ type: NotificationType.Success }),
  lap: () => Haptics.notification({ type: NotificationType.Success }),
  finish: () => Haptics.notification({ type: NotificationType.Success }),
};

function haptic(kind: Haptic): void {
  if (!hapticsOn) return;
  // 게임 쪽에 새 종류가 생겼는데 여기 없으면 가벼운 진동으로 대신한다
  (FEEL[kind] ?? FEEL.tap)().catch(() => {});
}

// ── 매일 보상 알림 (기기 안에서 예약하는 알림. 서버로 아무것도 보내지 않는다) ──
const REMIND_HOUR = 19; // 저녁 7시(기기 시간)
// 내일·사흘 뒤·이레 뒤에 한 번씩. 앱을 열 때마다 다시 잡으므로 매일 하는 사람에게는 울리지 않는다
const REMIND_DAYS = [1, 3, 7];
let reminder: { title: string; body: string } | null = null;

async function scheduleReminders(): Promise<void> {
  await LocalNotifications.cancel({ notifications: REMIND_DAYS.map((_, i) => ({ id: i + 1 })) });
  if (!reminder) return;
  const { title, body } = reminder;
  await LocalNotifications.schedule({
    notifications: REMIND_DAYS.map((days, i) => {
      const at = new Date();
      at.setDate(at.getDate() + days);
      at.setHours(REMIND_HOUR, 0, 0, 0);
      return { id: i + 1, title, body, schedule: { at } };
    }),
  });
}

// ask = 알림 허용 창을 띄워도 되는지 (사람이 직접 켰을 때만 true). 예약은 허용된 뒤에만 한다 — schedule()은 허용 전이면 스스로 창을 띄운다
async function setReminder(on: boolean, ask: boolean, title: string, body: string): Promise<boolean> {
  try {
    if (on) {
      let { display } = await LocalNotifications.checkPermissions();
      if (ask && display !== "granted" && display !== "denied") display = (await LocalNotifications.requestPermissions()).display;
      on = display === "granted";
    }
    reminder = on ? { title, body } : null;
    await scheduleReminders();
    return on;
  } catch {
    return false; // 알림을 못 잡아도 게임은 그대로 간다
  }
}

// ── 시작 ──
let started = false;

async function init(): Promise<void> {
  if (started) return;
  started = true;
  // 광고 준비는 기다리지 않는다. 게임 쪽 init에는 8초 제한이 있어서(platform.ts), 동의 창을 읽는 동안 넘기면 광고·결제가 통째로 꺼진다
  if (adsOn) void startAds();
  if (purchaseOn) void loadPrice();
  // 앱이 다시 앞으로 올 때: 그사이 만료됐거나 못 받은 광고를 다시 받는다.
  // (화면이 가려질 때의 게임 쪽 처리 — 입력 놓기 등 — 는 게임이 visibilitychange로 한다. 여기서는 게임을 멈추거나 소리를 다룰 수 없다)
  if (adsOn && has("App")) {
    App.addListener("resume", () => {
      if (adsUp) preload();
      else void startAds();
    }).catch(() => {});
  }
  // 알림을 켜 둔 사람: 앱으로 돌아올 때마다 다음 알림 시각을 뒤로 미룬다
  if (reminderOn && has("App")) {
    App.addListener("resume", () => {
      if (reminder) void scheduleReminders().catch(() => {});
    }).catch(() => {});
  }
}

window.YPNative = {
  adsAvailable: rewardedOn,
  purchaseAvailable: purchaseOn,
  init,
  rewarded,
  interstitial,
  purchase,
  restore,
  haptic,
  supporterPrice: null,
  ...(reviewOn ? { requestReview: () => void InAppReview.requestReview().catch(() => {}) } : {}),
  ...(reminderOn ? { setReminder } : {}),
};
