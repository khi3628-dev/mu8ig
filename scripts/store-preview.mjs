// 스토어 미리보기 영상(App Preview) 초안 만들기: 게임(단일 파일 빌드)을 실제로 띄워 한 프레임씩 찍고 ffmpeg로 묶는다.
//
//   준비: node scripts/build-portal.mjs none        (dist-portal/none/index.html)
//         Playwright·Chromium·ffmpeg가 있어야 한다
//   실행: node scripts/store-preview.mjs [ko|en] [장면 id]
//   결과: dist-store/preview/<언어>.mp4   (886×1920, 30fps, 소리 없는 트랙 포함)
//
// 게임 시계를 멈춰 놓고 프레임마다 1/30초씩만 흘려서 찍는다 → 느린 컴퓨터에서도 끊김 없는 영상이 나온다.
// 주행은 게임의 시연 주행(window.__ypDemo)이 맡는다. 소리는 넣지 않는다(편집에서 얹을 것).
// 규격(길이 15~30초, 크기, 소리 트랙)은 App Store Connect 기준으로 올리기 전에 확인할 것.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Playwright는 저장소 의존성이 아니라 전역 설치를 쓴다 (import는 전역 모듈을 못 찾아서 require로 부른다)
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAME = "file://" + path.join(ROOT, "dist-portal/none/index.html");
const OUT = path.join(ROOT, "dist-store/preview");
const W = 443, H = 960, DSF = 2, FPS = 30; // 443×960 화면을 2배로 찍어 886×1920
const GL = ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

// 장면: skip = 찍기 전에 흘려보내는 게임 시간(초), seconds = 찍는 길이.
// 한글 문구는 게임 글꼴(blackhan.woff2)에 있는 글자로만 쓴다 (scripts/store-screenshots.mjs와 같은 문구)
const SCENES = [
  { id: "lagoon", kind: "race", track: "lagoon", skip: 1.9, seconds: 8, hintOff: 3.4, ko: ["한 손으로 달리는", "제트스키 레이싱"], en: ["One-thumb", "jet ski racing"] },
  { id: "volcano", kind: "race", track: "volcano", skip: 9, seconds: 5, hintOff: 0, ko: ["드리프트 부스트로", "5명을 추월하라"], en: ["Drift, boost,", "overtake 5 rivals"] },
  { id: "grandprix", kind: "race", track: "grandprix", skip: 8, seconds: 5, hintOff: 0, ko: ["해가 져도 달린다", "코스 5종"], en: ["Five courses", "from day to night"] },
  { id: "paradise", kind: "paradise", seconds: 6, ko: ["상금으로 꾸미는", "나만의 요트 섬"], en: ["Build your own", "yacht paradise"] },
];

// 꾸며 놓은 섬(키 큰 시설은 뒤쪽, 낮은 시설은 앞쪽). 영상에서 등대(3,3)와 슈퍼요트(8,4)를 직접 짓도록 두 칸은 비워 둔다.
// 레이스 장면은 빈 섬·낮은 업그레이드로 찍는다 — 라이벌들이 화면 안에 함께 있도록
const TOWER_CELL = 3 * 10 + 3, YACHT_CELL = 4 * 10 + 8; // y*10+x
function demoSave(race) {
  const land = { "4,3": "villa", "5,3": "palm", "6,3": "palm", "3,4": "villa", "4,4": "bar", "5,4": "sunbed", "6,4": "sunbed", "3,5": "palm", "4,5": "palm", "5,5": "sunbed", "6,5": "pool" };
  const sea = { "7,4": "dock", "2,4": "dock", "1,4": "yacht", "4,2": "dock", "4,1": "yacht" };
  const cells = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 10; x++) {
      const k = `${x},${y}`;
      const sand = x >= 3 && x <= 6 && y >= 3 && y <= 5;
      cells.push({ terrain: sand ? "sand" : "water", item: race ? null : (sand ? land[k] : sea[k]) ?? null });
    }
  }
  return { version: 4, money: 24850, trophies: 1240, races: 42, bestRank: 1, fishCaught: 87, upgrades: race ? { engine: 1, handling: 1, net: 0 } : { engine: 6, handling: 5, net: 4 }, cells, bestRuns: {} };
}

// 페이지 안에 심는 것: 시연 주행 스위치, CSS 애니메이션을 게임 시계에 맞추는 함수, 문구
function inPage() {
  window.__ypDemo = true;
  const born = new WeakMap();
  // CSS 애니메이션·전환은 가짜 시계를 따르지 않으므로, 프레임마다 멈춰 세우고 게임 시계 기준 시각으로 옮긴다
  window.__ypSync = () => {
    const now = performance.now();
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, now);
      const t = now - born.get(a);
      const end = a.effect?.getComputedTiming().endTime;
      if (Number.isFinite(end) && t >= end) a.finish();
      else {
        a.pause();
        a.currentTime = t;
      }
    }
  };
  window.__ypCaption = (l1, l2, low) => {
    const el = document.createElement("div");
    el.style.cssText = `position:fixed;left:0;right:0;z-index:99999;pointer-events:none;text-align:center;font-family:"YP Black Han","Apple SD Gothic Neo",sans-serif;font-size:31px;line-height:1.16;${low ? "bottom:0;padding:44px 0 30px;background:linear-gradient(180deg,rgba(4,8,20,0),rgba(4,8,20,.94) 42%)" : "top:61.5%"}`;
    el.innerHTML = `<div style="transform:skewX(-6deg);animation:ypcap .45s cubic-bezier(.2,.8,.2,1) both"><div style="color:#fff;text-shadow:0 2px 0 rgba(4,8,20,.7),0 0 18px rgba(4,8,20,.75)"></div><div style="color:#f8cf5a;text-shadow:0 2px 0 rgba(4,8,20,.75),0 0 18px rgba(4,8,20,.8)"></div></div><style>@keyframes ypcap{from{opacity:0;transform:skewX(-6deg) translateY(14px)}}</style>`;
    el.firstChild.children[0].textContent = l1;
    el.firstChild.children[1].textContent = l2;
    document.body.appendChild(el);
  };
}

async function record(browser, lang, scene, dir) {
  const ctx = await browser.newContext({ locale: lang === "ko" ? "ko-KR" : "en-US", viewport: { width: W, height: H }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.clock.install();
  await p.addInitScript(inPage);
  await p.goto(GAME);
  await p.evaluate(([save, tr]) => {
    localStorage.setItem("yacht-paradise-save", JSON.stringify(save));
    localStorage.setItem("yacht-paradise-meta", JSON.stringify({ dailyLast: new Date().toLocaleDateString("sv"), tutorialDone: true, reviewAsked: true, totalRaces: 42, track: tr }));
  }, [demoSave(scene.kind === "race"), scene.track ?? "volcano"]);
  await p.reload();
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: /START/ }).tap();
  await p.waitForTimeout(1500);
  // 여기서부터 게임 시계를 멈추고 손으로 흘린다
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 200);

  if (scene.kind === "race") {
    await p.getByRole("button", { name: /RACE/ }).first().tap();
    await p.waitForTimeout(1500); // 코스·그림이 뜰 시간(실제 시간)
    for (let t = 0; t < scene.skip; t += 0.05) await p.clock.fastForward(50);
  }

  const frames = Math.round(scene.seconds * FPS);
  const palette = p.getByRole("toolbar").first().getByRole("button");
  const cell = (i) => p.locator(`.yp-iso-cell[aria-label$=" ${i + 1}"]`);
  // 장면 안에서 일어나는 일 (프레임 번호 → 동작)
  const cues = new Map();
  const at = (sec, fn) => cues.set(Math.round(sec * FPS), fn);
  at(0.3, () => p.evaluate(([a, b, low]) => window.__ypCaption(a, b, low), [...scene[lang], scene.kind === "paradise"]));
  // 살짝 끌었다 놓아 조향 안내를 지운다. 첫 장면은 안내를 잠깐 보여 준 뒤에, 나머지는 찍기 전에
  const dropHint = async () => {
    const y = H * 0.55;
    await p.mouse.move(W * 0.4, y);
    await p.mouse.down();
    await p.mouse.move(W * 0.4 + 16, y, { steps: 2 });
    await p.mouse.up();
  };
  if (scene.kind === "race" && scene.hintOff > 0) at(scene.hintOff, dropHint);
  else if (scene.kind === "race") await dropHint();
  if (scene.kind === "paradise") {
    at(1.0, () => palette.nth(5).tap()); // 등대
    at(1.6, () => cell(TOWER_CELL).tap());
    at(3.0, () => palette.nth(8).tap()); // 슈퍼요트
    at(3.6, () => cell(YACHT_CELL).tap());
  }

  for (let f = 0; f < frames; f++) {
    await cues.get(f)?.();
    await p.clock.runFor(f % 3 === 2 ? 34 : 33); // 3프레임에 100ms = 30fps
    await p.evaluate(() => window.__ypSync());
    await p.screenshot({ path: path.join(dir, `${String(f).padStart(5, "0")}.jpg`), type: "jpeg", quality: 96 });
  }
  await ctx.close();
  return frames;
}

(async () => {
  const lang = process.argv[2] === "en" ? "en" : "ko";
  const only = process.argv[3];
  const work = path.join(OUT, "frames", lang);
  const browser = await chromium.launch({ args: GL });
  const clips = [];
  for (const scene of SCENES) {
    const dir = path.join(work, scene.id);
    const clip = path.join(work, `${scene.id}.mp4`);
    clips.push(clip);
    if (only && scene.id !== only) continue;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const n = await record(browser, lang, scene, dir);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%05d.jpg"), "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.0", "-r", String(FPS), clip]);
    console.log(`${lang}/${scene.id}: ${n}프레임, ${((Date.now() - t0) / 1000).toFixed(0)}초`);
  }
  await browser.close();
  if (clips.every((c) => fs.existsSync(c))) {
    // 장면을 이어 붙이고 소리 없는 스테레오 트랙을 넣는다
    const list = path.join(work, "list.txt");
    fs.writeFileSync(list, clips.map((c) => `file '${c}'`).join("\n"));
    const out = path.join(OUT, `${lang}.mp4`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100", "-shortest", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out]);
    console.log(`→ ${out}  ${(fs.statSync(out).size / 1048576).toFixed(1)}MB`);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
