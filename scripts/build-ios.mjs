// 아이폰 앱(Capacitor)용 웹 번들: 게임을 ios-app/www/ 에 만든다. 전체 순서는 docs/IOS.md.
//
//   node scripts/build-ios.mjs        (ios-app 안에서는 node ../scripts/build-ios.mjs 또는 npm run build)
//
// 하는 일
//   1. scripts/build-portal.mjs ios  → ios-app/www/index.html (게임 JS·CSS가 들어간 한 파일, 플랫폼은 "ios"로 고정)
//   2. public/boat 의 이미지·음악·글꼴·효과음 → ios-app/www/boat/ 로 복사
//   3. ios-app/src/native.ts → ios-app/www/native.js (window.YPNative). index.html이 게임보다 먼저 불러온다
//   4. index.html의 화면 설정을 앱에 맞게 바꾼다 (노치 영역까지 채우기, 확대 금지 등)
//   5. ios-app/app.config.json의 admobAppId를 Xcode 프로젝트의 Info.plist(GADApplicationIdentifier)에 맞춘다
//
// 포털 빌드와 달리 에셋을 index.html에 data URI로 넣지 않고 파일로 둔다. 이유:
//   - 앱 안에서는 "/boat/..." 주소가 기기 안의 파일로 바로 열려서 한 파일로 묶을 필요가 없다
//   - 음악(mp3 2.7MB)을 base64로 넣으면 1/3이 더 커지고, 앱을 켤 때마다 그 문자열을 전부 읽어야 한다
//   - 파일로 두면 음악이 필요한 부분만 읽히고(Range 요청), /boat/sfx/manifest.json 같은 fetch도 그대로 동작한다
import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(repo, "ios-app");
const www = path.join(app, "www");
const fail = (msg) => {
  console.error(`build-ios: ${msg}`);
  process.exit(1);
};

if (!fs.existsSync(path.join(repo, "node_modules", "esbuild"))) fail("저장소 루트에서 npm install을 먼저 실행하세요 (게임을 묶는 도구가 루트에 있습니다)");
if (!fs.existsSync(path.join(app, "node_modules", "@capacitor", "core"))) fail("ios-app에서 npm install을 먼저 실행하세요 (cd ios-app && npm install)");

const cfg = JSON.parse(fs.readFileSync(path.join(app, "app.config.json"), "utf8"));
for (const k of ["admobAppId", "rewardedAdUnitId", "interstitialAdUnitId", "supporterProductId"]) {
  if (typeof cfg[k] !== "string") fail(`ios-app/app.config.json의 ${k}는 문자열이어야 합니다 (안 쓰면 "")`);
}
const admobAppId = cfg.admobAppId.trim();
if (admobAppId && !/^ca-app-pub-\d+~\d+$/.test(admobAppId)) fail(`admobAppId 형식이 다릅니다: "${admobAppId}" (예: ca-app-pub-0000000000000000~0000000000 — 광고 단위 ID가 아니라 앱 ID)`);

// ── 1. 게임 → www/index.html ──
fs.rmSync(www, { recursive: true, force: true });
execFileSync(process.execPath, [path.join(repo, "scripts", "build-portal.mjs"), "ios"], { cwd: repo, stdio: "inherit" });

// ── 2. 에셋 복사 ──
// 웹사이트에서만 쓰는 파일(공유 미리보기 이미지, 홈 화면 추가용 아이콘·매니페스트)은 뺀다
const WEB_ONLY = new Set(["og.jpg", "icon-192.png", "icon-512.png", "manifest.webmanifest"]);
const src = path.join(repo, "public", "boat");
let assetBytes = 0;
let assetCount = 0;
fs.cpSync(src, path.join(www, "boat"), {
  recursive: true,
  filter: (from) => {
    const name = path.basename(from);
    if (name.startsWith(".") || (path.dirname(from) === src && WEB_ONLY.has(name))) return false;
    const st = fs.statSync(from);
    if (st.isFile()) {
      assetBytes += st.size;
      assetCount++;
    }
    return true;
  },
});

// ── 3. native.ts → www/native.js ──
await esbuild.build({
  entryPoints: [path.join(app, "src", "native.ts")],
  outfile: path.join(www, "native.js"),
  bundle: true,
  format: "iife",
  minify: true,
  target: ["safari16"], // 앱의 최소 iOS가 16
  legalComments: "none",
  banner: { js: "/* eslint-disable */" }, // 만들어진 파일이라 저장소의 ESLint 검사 대상이 아니다
  logLevel: "warning",
});

// ── 4. index.html을 앱에 맞게 ──
const htmlPath = path.join(www, "index.html");
let html = fs.readFileSync(htmlPath, "utf8");
// build-portal.mjs의 HTML 틀이 바뀌면 여기서 멈춘다 — 조용히 틀린 결과를 내지 않도록
const swap = (from, to) => {
  const at = html.indexOf(from);
  if (at < 0 || html.indexOf(from, at + from.length) >= 0) fail(`index.html에서 다음 문자열을 정확히 한 번 찾아야 하는데 못 찾았습니다 — build-portal.mjs의 HTML 틀과 맞추세요:\n  ${from}`);
  html = html.slice(0, at) + to + html.slice(at + from.length);
};
swap(
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  [
    // viewport-fit=cover: 노치·홈 표시줄 영역까지 화면을 채운다(게임이 env(safe-area-inset-*)로 안쪽 여백을 잡는다). 확대는 막는다
    '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="format-detection" content="telephone=no">',
    // 앱에서는 길게 눌러도 글자 선택·돋보기·링크 미리보기가 뜨지 않게 한다 (게임에 글자 입력 칸이 없다)
    "<style>html { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-text-size-adjust: 100%; }</style>",
  ].join("\n"),
);
// native.js를 게임보다 먼저 — 게임이 켜질 때 window.YPNative가 이미 있어야 한다
swap('<div id="root"></div>\n<script>', '<div id="root"></div>\n<script src="native.js"></script>\n<script>');
fs.writeFileSync(htmlPath, html);

// 게임이 가리키는 "/boat/..." 파일이 모두 www에 있는지 확인한다
const missing = [...new Set(html.match(/\/boat\/[A-Za-z0-9/_-]+\.(?:webp|png|jpg|woff2|mp3|json)/g) ?? [])].filter((u) => !fs.existsSync(path.join(www, u)));
if (missing.length) fail(`게임이 쓰는 파일이 ios-app/www에 없습니다: ${missing.join(", ")}`);

// ── 5. AdMob 앱 ID를 Info.plist에 ──
// 광고 SDK는 Info.plist의 GADApplicationIdentifier를 읽는다. app.config.json과 값이 다르면 광고가 나오지 않으므로 여기서 맞춘다.
// admobAppId가 비어 있으면(광고 끔) Info.plist는 건드리지 않는다.
const plistPath = path.join(app, "ios", "App", "App", "Info.plist");
let plistNote = "ios 폴더 없음 — npx cap add ios 후 다시 실행";
if (fs.existsSync(plistPath)) {
  const plist = fs.readFileSync(plistPath, "utf8");
  const re = /(<key>GADApplicationIdentifier<\/key>\s*<string>)([^<]*)(<\/string>)/;
  const now = re.exec(plist)?.[2];
  if (now === undefined) plistNote = "Info.plist에 GADApplicationIdentifier 항목이 없음 — docs/IOS.md 6장을 보고 추가하세요";
  else if (!admobAppId) plistNote = `광고 끔 (admobAppId가 비어 있음). Info.plist는 그대로: ${now}`;
  else if (now === admobAppId) plistNote = `Info.plist와 같음: ${admobAppId}`;
  else {
    fs.writeFileSync(plistPath, plist.replace(re, `$1${admobAppId}$3`));
    plistNote = `Info.plist를 고침: ${now} → ${admobAppId}`;
  }
}

const kb = (n) => `${(n / 1024).toFixed(0)}KB`;
const size = (f) => fs.statSync(path.join(www, f)).size;
const TEST_PUBLISHER = "ca-app-pub-3940256099942544"; // Google이 공개한 시험용 광고 계정
const adKind = !admobAppId ? "끔" : [admobAppId, cfg.rewardedAdUnitId, cfg.interstitialAdUnitId].some((v) => v.trim().startsWith(TEST_PUBLISHER)) ? "시험용 ID (출시 전에 실제 ID로 바꿀 것)" : "실제 ID";
console.log(
  [
    `ios-app/www 완성`,
    `  index.html  ${kb(size("index.html"))}`,
    `  native.js   ${kb(size("native.js"))}`,
    `  boat/       ${kb(assetBytes)} (파일 ${assetCount}개)`,
    `  광고: ${adKind} / 결제: ${cfg.supporterProductId.trim() ? cfg.supporterProductId.trim() : "끔 (supporterProductId가 비어 있음)"}`,
    `  AdMob 앱 ID: ${plistNote}`,
    `다음: cd ios-app && npx cap sync ios`,
  ].join("\n"),
);
