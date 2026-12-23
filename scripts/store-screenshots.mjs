// 스토어 스크린샷 만들기: 게임(단일 파일 빌드)을 실제로 띄워 찍고, 문구를 얹은 그림으로 합친다.
//
//   준비: node scripts/build-portal.mjs none        (dist-portal/none/index.html)
//         Playwright와 Chromium이 있어야 한다       (npm i -g playwright && npx playwright install chromium)
//   실행: node scripts/store-screenshots.mjs [iphone|ipad]
//   결과: dist-store/<기기>/<언어>/01.jpg … 05.jpg  (raw/ 아래에는 문구 없는 원본 화면)
//
// 크기: iphone = 1320×2868 (6.9형), ipad = 2064×2752 (13형). App Store Connect가 받는 크기는 바뀔 수 있으니 올리기 전에 확인할 것.
// 게임 화면이 바뀌면(새 그림·새 코스 등) 다시 돌리면 된다.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Playwright는 저장소 의존성이 아니라 전역 설치를 쓴다 (import는 전역 모듈을 못 찾아서 require로 부른다)
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAME = "file://" + path.join(ROOT, "dist-portal/none/index.html");
const FONTS = "file://" + path.join(ROOT, "public/boat/fonts");
const DEVICES = {
  iphone: { w: 440, h: 956, dsf: 3 },
  ipad: { w: 1032, h: 1376, dsf: 2 },
};
const GL = ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

// 문구는 게임에 실제로 있는 것만 말한다.
// 한글 문구는 게임 글꼴(blackhan.woff2 — 게임에 쓰는 글자만 담은 부분 글꼴)에 있는 글자로만 쓴다. 없는 글자는 다른 글꼴로 나와 튄다
const SHOTS = [
  { id: "race-lagoon", kind: "race", track: "lagoon", at: 4.0, keepHint: true, ko: ["한 손으로 달리는", "제트스키 레이싱"], en: ["One-thumb", "jet ski racing"] },
  { id: "paradise", kind: "paradise", ko: ["상금으로 꾸미는", "나만의 요트 섬"], en: ["Build your own", "yacht paradise"] },
  { id: "race-volcano", kind: "race", track: "volcano", at: 8.7, ko: ["드리프트 부스트로", "5명을 추월하라"], en: ["Drift, boost,", "overtake 5 rivals"] },
  { id: "courses", kind: "courses", ko: ["리그를 올려", "새 코스를 열어라"], en: ["Climb the leagues", "unlock new courses"] },
  { id: "race-grandprix", kind: "race", track: "grandprix", at: 7.7, ko: ["해가 져도 달린다", "코스 5종"], en: ["Five courses", "from day to night"] },
];

// 꾸며 놓은 섬: 모래(3~6, 3~5)에 시설, 바다에 부두와 요트. 키 큰 시설은 뒤쪽, 낮은 시설(풀·선베드)은 앞쪽에 둬서 서로 가리지 않게 한다.
// 레이스 장면은 빈 섬·낮은 업그레이드로 찍는다 — 출발 직후 라이벌들이 화면 안에 함께 있도록
function demoSave(race) {
  const land = { "3,3": "lighthouse", "4,3": "villa", "5,3": "palm", "6,3": "palm", "3,4": "villa", "4,4": "bar", "5,4": "sunbed", "6,4": "sunbed", "3,5": "palm", "4,5": "palm", "5,5": "sunbed", "6,5": "pool" };;
  const sea = { "7,4": "dock", "8,4": "superyacht", "2,4": "dock", "1,4": "yacht", "4,2": "dock", "4,1": "yacht" };
  const cells = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 10; x++) {
      const k = `${x},${y}`;
      const sand = x >= 3 && x <= 6 && y >= 3 && y <= 5;
      cells.push({ terrain: sand ? "sand" : "water", item: race ? null : (sand ? land[k] : sea[k]) ?? null });
    }
  }
  return { version: 4, money: 12850, trophies: 1240, races: 42, bestRank: 1, fishCaught: 87, upgrades: race ? { engine: 1, handling: 1, net: 0 } : { engine: 6, handling: 5, net: 4 }, cells, bestRuns: {} };
}

const hudTime = async (p) => {
  const m = (await p.locator("body").innerText()).replace(/\s+/g, " ").match(/TIME (\d+):(\d+\.\d)/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};

async function openGame(browser, dev, lang, track) {
  const ctx = await browser.newContext({ locale: lang === "ko" ? "ko-KR" : "en-US", viewport: { width: dev.w, height: dev.h }, deviceScaleFactor: dev.dsf, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  // 프레임마다 게임 시간을 20ms씩만 흐르게 한다: 느린 컴퓨터에서 찍어도 게임이 해상도를 낮추지 않는다.
  // 주행은 게임의 시연 주행에 맡긴다 (출발 몇 초 뒤 라이벌과 섞여 달리는 장면을 찍으려고)
  await p.addInitScript(() => {
    window.__ypDemo = true;
    const orig = window.requestAnimationFrame.bind(window);
    let fake = 0;
    window.requestAnimationFrame = (cb) => orig(() => { fake += 20; cb(fake); });
  });
  await p.goto(GAME);
  await p.evaluate(([save, tr]) => {
    localStorage.setItem("yacht-paradise-save", JSON.stringify(save));
    localStorage.setItem("yacht-paradise-meta", JSON.stringify({ dailyLast: new Date().toLocaleDateString("sv"), tutorialDone: true, reviewAsked: true, totalRaces: 42, track: tr }));
  }, [demoSave(Boolean(track)), track ?? "volcano"]);
  await p.reload();
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: /START/ }).tap();
  await p.waitForTimeout(1500);
  return { ctx, p };
}

async function capture(browser, dev, lang, shot, file) {
  const { ctx, p } = await openGame(browser, dev, lang, shot.track);
  if (shot.kind === "courses") {
    await p.getByRole("button", { name: lang === "ko" ? /코스 선택/ : /Choose course/ }).first().tap();
    await p.waitForTimeout(900);
  }
  if (shot.kind === "race") {
    await p.getByRole("button", { name: /RACE/ }).first().tap();
    const t0 = Date.now();
    while ((await hudTime(p)) < shot.at - 1.2 && Date.now() - t0 < 600000) await p.waitForTimeout(400);
    if (!shot.keepHint) {
      // 살짝 끌었다 놓아 조향 안내만 지운다 (방향은 그대로)
      const y = dev.h * 0.55;
      await p.mouse.move(dev.w * 0.4, y);
      await p.mouse.down();
      await p.mouse.move(dev.w * 0.4 + 14, y, { steps: 2 });
      await p.mouse.move(dev.w * 0.4, y, { steps: 2 });
      await p.mouse.up();
    }
    while ((await hudTime(p)) < shot.at && Date.now() - t0 < 600000) await p.waitForTimeout(150);
  }
  await p.screenshot({ path: file });
  await ctx.close();
}

// 문구 + 화면을 한 장으로
function frameHtml(dev, lines, img) {
  const W = dev.w * dev.dsf, H = dev.h * dev.dsf;
  const u = W / 1320; // 아이폰 6.9형 기준 배율
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: "YP Black Han"; src: url("${FONTS}/blackhan.woff2") format("woff2"); }
@font-face { font-family: "YP Barlow"; font-weight: 600; font-style: italic; src: url("${FONTS}/barlowc-600i.woff2") format("woff2"); }
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; }
body { background: radial-gradient(90% 46% at 50% 8%, #1d3f78 0%, #0c1e40 46%, #040814 100%); font-family: "YP Black Han", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; }
.cap { position: absolute; left: 0; right: 0; top: ${Math.round(H * 0.038)}px; text-align: center; transform: skewX(-6deg); }
.kick { font: italic 600 ${Math.round(32 * u)}px "YP Barlow", sans-serif; letter-spacing: 0.34em; color: #f8cf5a; margin-bottom: ${Math.round(18 * u)}px; }
.l1 { font-size: ${Math.round(102 * u)}px; line-height: 1.12; color: #fff; text-shadow: 0 ${Math.round(6 * u)}px 0 rgba(4, 8, 20, 0.55); }
.l2 { font-size: ${Math.round(102 * u)}px; line-height: 1.12; background: linear-gradient(180deg, #fff3c9 0%, #f8cf5a 45%, #e3a82b 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; filter: drop-shadow(0 ${Math.round(6 * u)}px 0 rgba(4, 8, 20, 0.55)); }
.screen { position: absolute; left: 50%; bottom: ${Math.round(H * 0.022)}px; height: ${Math.round(H * 0.79)}px; aspect-ratio: ${dev.w} / ${dev.h}; transform: translateX(-50%); border-radius: ${Math.round(64 * u)}px; overflow: hidden; box-shadow: 0 0 0 ${Math.round(5 * u)}px rgba(248, 207, 90, 0.9), 0 ${Math.round(40 * u)}px ${Math.round(90 * u)}px rgba(0, 0, 0, 0.6); }
.screen img { display: block; width: 100%; height: 100%; }
</style></head><body>
<div class="cap"><div class="kick">YACHT PARADISE RACING</div><div class="l1">${lines[0]}</div><div class="l2">${lines[1]}</div></div>
<div class="screen"><img src="file://${img}"></div>
</body></html>`;
}

(async () => {
  const name = process.argv[2] || "iphone";
  const dev = DEVICES[name];
  if (!dev) throw new Error("기기는 iphone 또는 ipad");
  const only = process.argv[3]; // 한 장만 다시 찍을 때: 장면 id
  const browser = await chromium.launch({ args: GL });
  for (const lang of ["ko", "en"]) {
    const out = path.join(ROOT, "dist-store", name, lang);
    fs.mkdirSync(path.join(out, "raw"), { recursive: true });
    for (const [i, shot] of SHOTS.entries()) {
      if (only && shot.id !== only) continue;
      const raw = path.join(out, "raw", `${shot.id}.png`);
      await capture(browser, dev, lang, shot, raw);
      const page = await browser.newPage({ viewport: { width: dev.w * dev.dsf, height: dev.h * dev.dsf }, deviceScaleFactor: 1 });
      const html = path.join(out, "raw", "_frame.html"); // 파일로 열어야 옆의 그림을 읽을 수 있다
      fs.writeFileSync(html, frameHtml(dev, shot[lang], raw));
      await page.goto("file://" + html);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const file = path.join(out, `${String(i + 1).padStart(2, "0")}.jpg`);
      await page.screenshot({ path: file, type: "jpeg", quality: 92 });
      await page.close();
      console.log(`${name}/${lang}/${path.basename(file)}  ${shot.id}  ${(fs.statSync(file).size / 1024).toFixed(0)}KB`);
    }
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
