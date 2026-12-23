# 아이폰 앱 빌드 — Mac에서 하는 순서

게임(웹)을 Capacitor 껍데기에 담아 아이폰 앱으로 만든다. 이 문서대로 하면 Mac에서 Xcode를 열고 바로 빌드할 수 있다.
출시 전체 준비물은 `docs/APPSTORE.md`에 있다.

> 이 프로젝트는 Linux에서 만들었다. `npm install`, 번들 빌드, `npx cap sync ios`까지는 실제로 돌려 확인했지만
> **Xcode 빌드, 실제 광고·결제·진동, 실기기 동작은 확인하지 못했다.** 확인하지 못한 항목은 **확인 필요**로 표시했다.

## 1. 구성

| 위치 | 내용 |
|---|---|
| `ios-app/package.json` | 앱 껍데기 전용 npm 프로젝트 (루트 `package.json`과 따로 관리) |
| `ios-app/app.config.json` | 광고·결제 ID. **여기 값을 바꾼다** (4장) |
| `ios-app/capacitor.config.json` | 앱 ID, 앱 이름, 화면 설정(배경색, 스크롤 끔, 상태 표시줄 숨김) |
| `ios-app/src/native.ts` | `window.YPNative` 구현 — 광고(AdMob), 결제(StoreKit), 진동. 게임 쪽 연결부는 `components/boat/platform-ios.ts` |
| `ios-app/ios/` | Xcode 프로젝트 (`npx cap add ios`로 만든 것 + 6장의 추가분). Swift Package Manager 방식이라 CocoaPods가 필요 없다 |
| `ios-app/www/` | 빌드 결과(게임 번들). git에 올리지 않는다 |
| `scripts/build-ios.mjs` | 게임을 `ios-app/www/`로 묶는 스크립트 |

쓰는 패키지 (2026-12-22 기준 최신 안정판, 서로 맞는 버전):

| 패키지 | 버전 | 용도 |
|---|---|---|
| `@capacitor/core` · `@capacitor/ios` · `@capacitor/cli` | 9.2.0 | 앱 껍데기 |
| `@capacitor-community/admob` | 9.1.2 | 보상형·전면 광고, 동의 창(UMP), 추적 허용 창(ATT) |
| `@capgo/native-purchases` | 9.0.1 | 인앱 결제·복원. StoreKit 2를 직접 부르고 서버·별도 계정이 필요 없다 |
| `@capacitor/haptics` | 9.0.0 | 진동 |
| `@capacitor/app` | 9.0.3 | 앱이 다시 앞으로 올 때 광고를 다시 준비 |
| `@capacitor-community/in-app-review` | 9.0.0 | 스토어 별점 창. 몇 판 해 본 사람이 1위로 완주했을 때 한 번만 요청한다(언제 실제로 띄울지는 iOS가 정한다) |
| `@capacitor/local-notifications` | 9.0.1 | 매일 보상 알림. 기기 안에서 예약하는 알림이라 서버·푸시 인증서가 필요 없다 |

상태 표시줄 숨김은 Capacitor 9에 들어 있는 기능(`SystemBars`)으로 처리해서 `@capacitor/status-bar`는 넣지 않았다.

## 2. 준비물

| 준비물 | 조건 |
|---|---|
| Mac + Xcode | 최신 버전 권장. `@capacitor/ios` 9.2.0이 Swift 도구 6.0을 요구하므로 Xcode 16보다 낮으면 열리지 않는다. `@capgo/native-purchases` 안내문은 "Capacitor 9에는 Xcode 27이 필요하다"고 적고 있다 — 공식 문서로 확인하지 못했다(**확인 필요**). 빌드가 안 되면 먼저 Xcode를 올린다 |
| Node.js | **24 이상** (`@capacitor/cli` 9.2.0의 조건). `node -v`로 확인. 22처럼 낮으면 Node를 올리거나, `npx cap …` 대신 `npx -y node@24 node_modules/@capacitor/cli/bin/capacitor …`로 실행한다(뒤쪽 방법은 Linux에서 `sync ios`가 되는 것만 확인) |
| Apple Developer Program | 실기기 실행·TestFlight·제출에 필요 |
| 아이폰 | iOS 16 이상 (앱의 최소 버전) |

## 3. 빌드 순서

```bash
git clone https://github.com/khi3628-dev/mu8ig.git
cd mu8ig
git checkout claude/boat-survival-game-vq8qjr   # 병합된 뒤라면 그 브랜치

npm install                      # 루트: 게임을 묶는 도구(esbuild, tailwind, react, three)가 여기 있다. 끝에 prisma generate가 돈다
cd ios-app
npm install                      # Capacitor와 플러그인
node ../scripts/build-ios.mjs    # 게임 → ios-app/www
npx cap sync ios                 # www와 플러그인을 Xcode 프로젝트에 연결
npx cap open ios                 # Xcode 열기
```

- `npx cap sync ios`는 **건너뛰면 안 된다.** 이 명령이 `ios/App/App/public`(게임 파일)과 `capacitor.config.json`을 만들고,
  플러그인들의 Swift 패키지 설정을 이 프로젝트에 맞게 고친다. `npm install`을 다시 했다면 `npx cap sync ios`도 다시 한다.
- 게임 코드나 `app.config.json`을 고친 뒤에는 `node ../scripts/build-ios.mjs && npx cap sync ios`를 다시 돌리고 Xcode에서 다시 실행한다.
- `build-ios.mjs`가 끝나면 광고가 시험용 ID인지, 결제가 켜져 있는지 한 줄로 알려 준다.

### Xcode에서

1. 처음 열면 Swift 패키지(Google Mobile Ads 등)를 내려받는다. 인터넷이 필요하고 몇 분 걸린다.
2. 왼쪽 맨 위 **App** → TARGETS **App** → **Signing & Capabilities**
   - **Team**: 본인 개발자 계정
   - **Bundle Identifier**: 정한 번들 ID (4장)
   - **+ Capability → In-App Purchase** 추가 (`@capgo/native-purchases` 안내문의 요구 사항)
3. 아이폰을 연결하고 실행(▶). 기기에서 개발자 모드를 켜야 할 수 있다.
4. **General** 탭에서 Version(지금 1.0)과 Build(지금 1)를 확인한다. TestFlight에 다시 올릴 때마다 Build를 올린다.
5. 실행 대상을 **Any iOS Device (arm64)** 로 바꾸고 **Product → Archive** → Organizer에서 **Distribute App → App Store Connect** → TestFlight.

## 4. 채워야 하는 값

| 값 | 넣는 곳 | 지금 값 |
|---|---|---|
| 번들 ID | Xcode의 Bundle Identifier + `ios-app/capacitor.config.json`의 `appId` (둘을 같게) | `com.example.yachtparadise` (임시) |
| 홈 화면 이름 | `ios-app/ios/App/App/Info.plist`의 `CFBundleDisplayName` | `Yacht Paradise Racing` — 홈 화면에서는 길어서 잘릴 수 있다(**확인 필요**). 짧은 이름을 정하면 여기에 넣는다 |
| AdMob 앱 ID | `ios-app/app.config.json`의 `admobAppId` | Google 시험용 `ca-app-pub-3940256099942544~1458002511` |
| 보상형 광고 단위 ID | 같은 파일의 `rewardedAdUnitId` | Google 시험용 `ca-app-pub-3940256099942544/1712485313` |
| 전면 광고 단위 ID | 같은 파일의 `interstitialAdUnitId` | Google 시험용 `ca-app-pub-3940256099942544/4411468910` |
| 인앱 상품 ID (서포터 팩) | 같은 파일의 `supporterProductId` | 비어 있음 → 결제·복원 버튼이 나오지 않는다 |
| 앱 아이콘 1024×1024 | `ios-app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`를 같은 이름으로 교체 (PNG, 투명 없음) | Capacitor 기본 아이콘 — **교체 전에는 제출 불가** |
| 시작 화면 | `ios-app/ios/App/App/Assets.xcassets/Splash.imageset/`의 PNG 3개 (2732×2732) | 게임 배경색(#040814) 단색 |
| 추적 허용 문구 | 5장 | 초안이 들어 있음 |

`app.config.json` 규칙:

- 값이 비어 있으면(`""`) 그 기능이 꺼진다. `admobAppId`가 비면 광고 전체, `rewardedAdUnitId`가 비면 보상형, `interstitialAdUnitId`가 비면 전면 광고, `supporterProductId`가 비면 결제.
- `admobAppId`는 `build-ios.mjs`가 Info.plist의 `GADApplicationIdentifier`에 자동으로 맞춘다. 직접 고칠 필요 없다.
- 이 파일은 git에 올라간다. 광고 ID·상품 ID는 비밀이 아니다(앱 안에 그대로 들어간다).
- **출시 빌드 전에 시험용 ID를 실제 ID로 바꾼다.** 시험용 ID로는 수익이 없다. 반대로 개발 중에 실제 ID로 자기 광고를 누르면 계정이 정지될 수 있으므로(AdMob 정책 — **확인 필요**) 개발 중에는 시험용 ID를 쓴다.

시험용 ID의 출처: 플러그인 문서에는 배너용 시험 ID만 있다. 그래서 Google 공식 iOS 예제 저장소(`googleads/googleads-mobile-ios-examples`)의
Info.plist와 예제 코드에 있는 값을 넣었다. 보상형 ID는 플러그인 iOS 소스에도 같은 값이 있다.
전면 광고 ID는 플러그인 iOS 소스에 다른 값(`…/1033173712`)이 있지만 Google iOS 예제가 쓰는 값(`…/4411468910`)을 골랐다.

## 5. 추적 허용(ATT) 문구

첫 광고를 띄우기 직전에 한 번, 아이폰의 "추적 허용" 창이 뜬다. 창에 나오는 설명 문구:

| 언어 | 파일 | 초안 |
|---|---|---|
| 한국어 | `ios-app/ios/App/App/ko.lproj/InfoPlist.strings` | 이 기기의 광고 식별자를 사용해 관심사에 더 맞는 광고를 보여 드립니다. 허용하지 않아도 게임은 똑같이 즐길 수 있습니다. |
| 영어 | `ios-app/ios/App/App/en.lproj/InfoPlist.strings`, `Info.plist`의 `NSUserTrackingUsageDescription` (기본값) | Your device's advertising identifier is used to show ads that are more relevant to you. The game works the same if you decline. |

- 문구를 바꾸려면 위 세 곳을 고친다. 실제 쓰임과 다른 문구는 심사에서 거절 사유가 된다.
- 사용자가 거절해도 광고는 나온다(맞춤 광고가 아닐 뿐). 게임 진행에는 영향이 없다.
- AdMob 콘솔에서 "IDFA 메시지"를 켜면 Google 동의 창이 이 창을 대신 띄운다. 그 경우 앱이 또 묻지 않도록
  `ios-app/src/native.ts`의 `askTracking()` 호출을 빼야 한다(플러그인 문서의 안내). 지금은 앱이 직접 묻는 방식이다.

## 6. Xcode 프로젝트에 추가해 둔 것

`npx cap add ios --packagemanager SPM`이 만든 프로젝트에 아래를 더했다. `ios` 폴더를 지우고 다시 만들 일이 생기면 이 목록을 다시 적용한다.

`ios-app/ios/App/App/Info.plist`:

| 키 | 값 | 이유 |
|---|---|---|
| `GADApplicationIdentifier` | AdMob 앱 ID | 광고 SDK 필수. `build-ios.mjs`가 `app.config.json`과 맞춘다 |
| `GADIsAdManagerApp` | true | AdMob 플러그인 안내문에 있는 설정 그대로 |
| `SKAdNetworkItems` | `cstr6suwn9.skadnetwork` (Google) 1개 | 플러그인 안내문에서 확인되는 값만 넣었다. 7장 참고 |
| `NSUserTrackingUsageDescription` | 5장의 영어 문구 | 추적 허용 창 |
| `ITSAppUsesNonExemptEncryption` | false | 표준 HTTPS만 쓴다 → 제출 때 암호화 질문을 건너뛴다 |
| `UIRequiresFullScreen` | true | 아이패드 화면 분할 끔 |
| `UIStatusBarHidden` | true | 시작할 때부터 상태 표시줄 숨김 |
| `CFBundleLocalizations` | en, ko | 앱이 한국어를 지원한다고 알림. 한국어 아이폰에서 게임이 한국어로 뜨게 하려는 것(**확인 필요** — 게임은 웹뷰의 언어 값으로 한국어/영어를 고른다) |
| `UISupportedInterfaceOrientations` | 세로 + 가로 양방향 | 템플릿 기본값 그대로 |

그 밖에:

- `PrivacyInfo.xcprivacy` — 앱 자체 코드의 개인정보 선언. 앱 코드는 "사유가 필요한 API"를 쓰지 않고 데이터를 수집하지 않으므로 모든 항목이 비어 있다.
  Capacitor 9와 플러그인 소스에서 UserDefaults 사용을 찾아봤지만 없었다. 광고 SDK가 수집하는 데이터는 SDK가 자기 선언 파일로 따로 신고한다(Apple 규칙 — **확인 필요**).
- `en.lproj/InfoPlist.strings`, `ko.lproj/InfoPlist.strings` — 추적 허용 문구의 언어별 값.
- `App.xcodeproj/project.pbxproj` — 위 두 가지(선언 파일, 문구 파일)를 앱에 포함시키는 항목과 `ko` 언어를 손으로 추가했다.
  Capacitor CLI가 쓰는 파서로 읽어 구조가 맞는지는 확인했지만 **Xcode에서 열어 본 것은 아니다 — 확인 필요.**
  Xcode가 프로젝트를 열지 못하면 `ios` 폴더를 지우고 `npx cap add ios --packagemanager SPM`으로 다시 만든 다음,
  Info.plist 항목을 다시 넣고 두 파일은 Xcode에서 App 그룹에 끌어다 놓는다(Target Membership: App).
- `Assets.xcassets/Splash.imageset` — Capacitor 로고가 있던 흰 시작 화면을 게임 배경색 단색으로 바꿨다.

## 7. 광고 설정에서 더 할 일

- **SKAdNetwork 식별자**: 지금은 Google 것 하나뿐이다. Google의 iOS 설정 안내(AdMob iOS quick start의 "Update your Info.plist")에 다른 광고 구매자들의 식별자 목록이 있다.
  그 목록을 `Info.plist`의 `SKAdNetworkItems`에 그대로 추가한다. Google 공식 예제 저장소의 Info.plist에도 같은 형태로 50개가 들어 있다. 넣지 않으면 광고 성과 측정이 줄어 수익이 낮아질 수 있다(**확인 필요**).
- **유럽 동의 창(GDPR)**: AdMob 콘솔의 "개인정보 보호 및 메시지"에서 메시지를 만들어야 유럽 사용자에게 동의 창이 뜬다.
  앱은 켤 때마다 동의 정보를 확인하고, 필요하면 동의 창을 띄우고, 광고를 요청해도 된다는 답이 올 때만 광고 SDK를 초기화한다.
  동의 정보를 받지 못하면(오류가 나거나 10초를 넘김) 기다리지 않고 초기화로 넘어간다.
  메시지를 만들지 않은 상태에서 유럽 사용자에게 광고가 어떻게 나가는지는 Google 쪽 정책에 달려 있다(**확인 필요**).
- **동의 변경 메뉴**: 유럽에서는 사용자가 동의를 다시 고를 수 있는 메뉴가 요구될 수 있다. 지금 게임에는 없다(**확인 필요**, 필요하면 설정 탭에 추가).
- **실제 광고 단위**: AdMob에서 앱을 등록하고 보상형·전면 광고 단위를 하나씩 만든다. 새 광고 단위는 광고가 나오기까지 시간이 걸릴 수 있다(**확인 필요**).

## 8. App Store Connect에서 할 일

1. **앱 등록**: 번들 ID, 이름, 기본 언어, SKU. 문구 초안은 `docs/APPSTORE.md` 4장.
2. **계약**: "유료 앱" 계약, 세금, 은행 계좌. 이게 끝나야 인앱 상품이 조회된다(**확인 필요**).
3. **인앱 상품**: 종류 **비소모성**, 제품 ID는 `supporterProductId`에 넣을 값과 같게, 가격, 표시 이름·설명(한국어·영어), 심사용 스크린샷.
   첫 인앱 상품은 앱 버전과 함께 심사에 올려야 한다(**확인 필요**).
4. **샌드박스 테스터**: 사용자 및 액세스 → Sandbox에서 시험 계정을 만들고, 실기기에서 구매·복원을 시험한다.
5. **앱이 수집하는 개인정보(App Privacy)**: 광고 SDK가 데이터를 수집하므로 "수집함"으로 답한다.
   아래는 Google이 AdMob용으로 안내하는 항목을 기억에 따라 옮긴 것이다. 이 환경에서 Google 문서를 열 수 없어 대조하지 못했다 — **확인 필요**.
   답하기 전에 Google의 "Apple 개인정보 공개 요구사항 준비" 안내(AdMob iOS 문서의 Privacy 항목)를 열어 맞춘다.

   | 항목 | 답 |
   |---|---|
   | 대략적인 위치 | 수집 (IP 주소에서 추정) |
   | 기기 ID | 수집 (광고 식별자 등). 추적에 사용: 예 |
   | 광고 데이터 | 수집 |
   | 제품 상호작용 (사용 데이터) | 수집 (광고 조회·클릭 등) |
   | 진단 (충돌·성능 데이터) | 수집 |
   | 용도 | 제3자 광고, 분석 |
   | 구매 내역 | 결제는 Apple이 처리하고 앱은 어디에도 보내지 않는다 → 수집하지 않음(**확인 필요**) |
   | 게임 저장 데이터 | 기기 안에만 저장 → 수집하지 않음 |

6. **아이패드**: 지금 프로젝트는 아이폰과 아이패드를 모두 지원한다. 그러면 아이패드 스크린샷도 내야 한다.
   아이폰 전용으로 하려면 Xcode의 General → Supported Destinations에서 iPad를 지운다.
7. **수출 규정(암호화)**: Info.plist에 면제 값이 들어 있어 제출 때 묻지 않는다.

## 9. 동작 방식

- **광고**: 앱을 켜면 동의 확인 → 광고 SDK 초기화 → 보상형·전면 광고를 미리 받아 둔다. 게임 시작은 이것을 기다리지 않는다.
  - 보상형은 끝까지 봐서 보상을 받고 창을 닫았을 때만 성공으로 친다. 중간에 닫으면 실패.
  - 광고를 못 받거나 15초 안에 뜨지 않으면 실패로 처리하고 게임이 그대로 이어진다. 전면 광고는 준비된 것이 없으면 기다리지 않고 건너뛴다.
  - 한 번 보여 준 광고는 다시 받아 두고, 앱이 다시 앞으로 올 때 못 받은 광고를 다시 요청한다. 받은 지 50분이 넘은 광고는 새로 받는다.
- **결제**: 비소모성 상품 하나. 구매 성공이면 서포터 팩이 켜지고, 취소·실패면 아무 일도 없다.
  복원은 App Store와 동기화한 뒤 "지금 가진 구매" 목록에서 상품을 찾는다. 가족 승인 대기 중인 구매는 승인된 뒤 "구매 복원"으로 받는다.
  구매 버튼에는 스토어가 알려 준 가격을 그 나라 통화로 붙인다(예: "서포터 팩 구매 · ₩4,400"). 가격을 못 받아 오면 버튼만 보인다 — **실기기 확인 필요**.
- **매일 보상 알림**: 접속 보상을 처음 받은 직후 "내일도 알려 드릴까요?"를 한 번만 묻고, "알림 받기"를 누른 사람에게만 iOS 알림 허용 창을 띄운다. 설정 탭에서 언제든 켜고 끈다.
  켜 두면 내일·사흘 뒤·이레 뒤 저녁 7시(기기 시간)에 한 번씩 예약하고, 앱을 열 때마다 다시 잡는다 → 매일 하는 사람에게는 울리지 않는다.
  기기 설정에서 알림을 끄면 다음에 앱을 켤 때 게임 설정도 꺼진다. 게임 쪽 흐름은 브라우저에서 확인했고, 실제 알림이 뜨는지는 **실기기 확인 필요**.
- **진동**: 버튼 = 약한 충격, 충돌 = 중간 충격, 부스트 = 강한 충격, 낚시·랩·완주 = 성공 알림.
- **소리**: 광고가 뜨는 동안은 게임이 음악을 멈췄다가 다시 튼다(게임 쪽 처리).
- **앱이 뒤로 갈 때**: 레이스 중이면 게임이 스스로 일시정지한다(시간·소리·음악이 멈춘다). 돌아오면 "일시정지" 창이 떠 있고 "계속하기"를 눌러야 이어진다.
  브라우저에서는 확인했다. 아이폰에서 전화·알림·홈 화면 전환 때도 같은지는 **실기기 확인 필요**.
- **에셋**: 이미지·음악·글꼴은 `www/boat/`에 파일로 들어가고 게임이 `/boat/...` 주소로 읽는다. 인터넷 없이도 게임이 켜진다(광고·결제 제외).

## 10. 문제가 생기면

| 증상 | 확인할 것 |
|---|---|
| `npx cap ...`이 Node 버전 오류 | Node 24 이상인지 |
| `build-ios.mjs`가 "npm install을 먼저" | 루트와 `ios-app` 두 곳 모두 `npm install` 했는지 |
| Xcode가 `capacitor-ios` 등 패키지를 못 찾음 | `ios-app`에서 `npm install` → `npx cap sync ios`. 그래도 안 되면 Xcode의 File → Packages → Reset Package Caches |
| 앱이 검은 화면 | `build-ios.mjs`와 `npx cap sync ios`를 했는지. 디버그 빌드는 Mac의 Safari → 개발자용 메뉴에서 앱의 웹 화면을 열어 오류를 볼 수 있다 |
| 광고가 안 나옴 | `build-ios.mjs` 출력의 "AdMob 앱 ID" 줄, 인터넷 연결, 시험용 ID로 먼저 확인 |
| 구매 버튼이 없음 | `supporterProductId`가 비어 있지 않은지, 바꾼 뒤 빌드·sync를 다시 했는지 |
| 구매가 바로 실패 | 상품 ID가 App Store Connect와 같은지, 계약이 끝났는지, In-App Purchase 기능을 추가했는지, 샌드박스 계정으로 로그인했는지 |
| 게임이 영어로만 나옴 | 6장의 `CFBundleLocalizations`와 `ko.lproj`가 앱에 들어갔는지 |

Xcode가 너무 낮아 Capacitor 9를 쓸 수 없을 때의 대안(시험하지 않음 — **확인 필요**): `ios-app/package.json`을
Capacitor 8 계열(`@capacitor/core`·`ios`·`cli` 8.7.1, `@capacitor-community/admob` 8.5.1, `@capgo/native-purchases` 8.11.2, `@capacitor/haptics` 8.0.3, `@capacitor/app` 8.1.3)로 내리고
`ios` 폴더를 다시 만든다(6장). 이 조합에서 `native.ts`가 그대로 맞는지는 `npm run typecheck`로 먼저 본다.

## 11. 확인 필요 목록

- ~~Xcode에서 프로젝트가 빌드되는지~~ — **확인함(2026-12-23)**: GitHub Actions의 `xcode-27` 러너(Xcode 27.2, Node 24)에서
  3장의 순서 그대로(`npm ci` → `build-ios.mjs` → `cap sync ios`) 돌린 뒤 시뮬레이터용(Debug)·기기용(Release) 빌드가 서명 없이 모두 성공했다. 앱 크기 13MB(임시 아이콘·시작 화면을 넣은 뒤에는 20MB — 시작 화면 그림 3장이 크다). 알림 플러그인(`@capacitor/local-notifications`)을 더한 뒤에도 두 빌드 모두 성공, 21MB.
  워크플로는 `.github/workflows/ios-build.yml` — `ios-app/`이나 빌드 스크립트가 바뀐 푸시마다 다시 확인한다.
  서명·아카이브·TestFlight 업로드는 Apple 계정이 있어야 해서 확인하지 못했다.
- 손으로 고친 `project.pbxproj` — 위 빌드로 확인됨. 사용자 Mac의 Xcode 27.3에서도 `plutil -lint` 통과, 프로젝트 읽기까지 확인.
- 앱 아이콘과 시작 화면은 **임시**다: 아이콘은 타이틀 그림에서 라이더를 잘라 키운 것(원본 600px → 1024px이라 조금 흐리다), 시작 화면은 남색 바탕에 로고.
  GPT로 뽑은 아이콘 그림이 오면 `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`(1024×1024, 투명 없음)를 바꾼다.
- 실기기에서: 시작 화면 → 게임 화면 전환, 노치·홈 표시줄 여백, 가로·세로 회전, 음악 재생과 음량
- 시험용 광고: 보상형을 끝까지 봤을 때 보상, 중간에 닫았을 때 무보상, 전면 광고 뒤 게임 재개, 광고 중 음악 멈춤
- 추적 허용 창이 첫 광고 직전에 한 번만 뜨는지, 한국어 문구가 나오는지
- 샌드박스 결제: 구매, 취소, 앱을 지웠다 깔고 복원
- 진동 세기
- 매일 보상 알림: 허용 창, 예약된 알림이 저녁 7시에 뜨는지(기기 시계를 내일로 돌려 확인), 알림을 누르면 앱이 열리는지, 설정에서 끄면 예약이 지워지는지
- 앱을 뒤로 보냈다가 돌아왔을 때 음악과 레이스가 정상인지
- 한국어 아이폰에서 게임이 한국어로 뜨는지
- 광고 SDK를 넣은 상태에서 앱 크기와 첫 실행 시간
- `UIRequiresFullScreen`이 최신 iOS SDK에서 경고를 내는지
- `npm audit`가 알리는 취약점 5건(모두 `@capacitor/cli`가 쓰는 `plist` 패키지 — 빌드 도구일 뿐 앱에 들어가지 않는다. Capacitor가 고친 버전을 내면 올린다)
