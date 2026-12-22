// iOS 앱(Capacitor) 연결부. 게임(웹) 쪽은 Capacitor를 직접 부르지 않고, 앱 껍데기가 만들어 둔 window.YPNative만 쓴다.
// YPNative는 ios-app/src/native.ts가 구현한다 (AdMob 보상형·전면 광고, StoreKit 결제·복원, 진동).
import { setNativeHaptics, type Haptic } from "./haptics";
import type { Platform } from "./platform";

export interface YPNative {
  adsAvailable: boolean; // 광고 단위가 설정돼 있는지
  purchaseAvailable: boolean; // 인앱 결제 상품이 설정돼 있는지
  init(): Promise<void>;
  rewarded(): Promise<boolean>; // 끝까지 봤으면 true
  interstitial(): Promise<void>;
  purchase(product: "supporter"): Promise<boolean>;
  restore(): Promise<boolean>; // 예전에 산 서포터 팩이 있으면 true
  haptic(kind: Haptic): void;
}

const native = () => (window as unknown as { YPNative?: YPNative }).YPNative;

export function iosPlatform(base: Platform, withAudioPaused: <T>(run: () => Promise<T>) => Promise<T>): Platform {
  const n = native();
  if (!n) return base; // 앱 밖(브라우저)에서 ios 빌드를 열었을 때
  return {
    ...base,
    name: "ios",
    rewardedAvailable: n.adsAvailable,
    purchaseAvailable: n.purchaseAvailable,
    restoreAvailable: n.purchaseAvailable,
    async init() {
      await n.init();
      setNativeHaptics((kind) => n.haptic(kind));
    },
    rewarded: () => withAudioPaused(() => n.rewarded()),
    interstitial: () => withAudioPaused(() => n.interstitial()),
    purchase: (product) => n.purchase(product),
    restore: () => n.restore(),
  };
}
