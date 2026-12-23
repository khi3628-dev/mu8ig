// 섬 보드의 시설 그림 9종 만들기: Three.js 모델(scripts/tiles/models.ts)을 헤드리스 Chromium에서 찍어 투명 배경 WebP로 저장한다.
//
//   준비: Playwright와 Chromium이 있어야 한다       (npm i -g playwright && npx playwright install chromium)
//   실행: node scripts/build-tiles.mjs               → public/boat/tiles/<id>.webp + lib/boat/art.ts의 TILE_ART
//         node scripts/build-tiles.mjs --preview <폴더>  → 위 결과에 더해 <폴더>에 PNG 원본과 sheet.png(칸 위에 올려 본 모음)
//         node scripts/build-tiles.mjs --dry --preview <폴더>  → 저장소 파일은 바꾸지 않고 미리보기만
//         뒤에 시설 id를 적으면 그것만 다시 찍는다  (예: node scripts/build-tiles.mjs villa lighthouse)
//
// 그림마다 바닥 마름모의 위치(foot)가 다르므로, 찍을 때마다 lib/boat/art.ts의 "tiles:begin ~ tiles:end" 사이를 다시 쓴다.
// 모델이나 조명을 고친 뒤에는 이 스크립트를 다시 돌리고 섬 화면을 확인할 것. 단일 파일 빌드(build-portal.mjs)는 art.ts의 경로를 읽어 그림을 넣는다.
import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Playwright는 저장소 의존성이 아니라 전역 설치를 쓴다 (import는 전역 모듈을 못 찾아서 require로 부른다)
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(repo, "public", "boat", "tiles");
const artPath = path.join(repo, "lib", "boat", "art.ts");
const GL = ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

// footW: 그림 안에서 칸의 94%가 차지하는 너비(px). 휴대폰(3배 화면)에서 칸이 60px로 보여도 그림이 뭉개지지 않는 크기
const OPTIONS = { footW: 256, supersample: 3, quality: 0.94 };
const BUDGET = 400 * 1024; // 9장을 합친 크기 한도

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const at = args.indexOf("--preview");
const previewDir = at >= 0 ? path.resolve(args[at + 1] ?? "") : null;
if (at >= 0 && !args[at + 1]) throw new Error("--preview 뒤에 폴더를 적어 주세요");
const only = args.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));

const BEGIN = "// tiles:begin", END = "// tiles:end";
const art = fs.readFileSync(artPath, "utf8");
const b0 = art.indexOf(BEGIN), b1 = art.indexOf(END);
if (b0 < 0 || b1 < b0) throw new Error(`lib/boat/art.ts에서 "${BEGIN}" … "${END}" 블록을 찾지 못했습니다`);
// 일부만 다시 찍을 때 나머지 항목은 지금 값을 그대로 둔다
const entries = new Map();
for (const m of art.slice(b0, b1).matchAll(/^ {2}([a-z]+): (\{.*\}),$/gm)) entries.set(m[1], m[2]);

const bundle = await esbuild.build({
  entryPoints: [path.join(repo, "scripts", "tiles", "render.ts")],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "Tiles",
  alias: { "@": repo },
  target: "es2020",
  absWorkingDir: repo,
  nodePaths: [path.join(repo, "node_modules")],
  logLevel: "warning",
});

const browser = await chromium.launch({ args: GL });
try {
  const page = await browser.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text());
  });
  await page.setContent("<!doctype html><html><body></body></html>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });

  const all = await page.evaluate(() => window.Tiles.TILE_IDS);
  const unknown = only.filter((id) => !all.includes(id));
  if (unknown.length) throw new Error(`모르는 시설: ${unknown.join(", ")} (있는 것: ${all.join(", ")})`);
  const ids = only.length ? all.filter((id) => only.includes(id)) : all;

  if (!dry) fs.mkdirSync(outDir, { recursive: true });
  if (previewDir) fs.mkdirSync(previewDir, { recursive: true });
  const bytes = (uri) => Buffer.from(uri.slice(uri.indexOf(",") + 1), "base64");
  const shots = [];
  for (const id of ids) {
    const s = await page.evaluate(([i, o]) => window.Tiles.renderTile(i, o), [id, OPTIONS]);
    if (!s.webp.startsWith("data:image/webp")) throw new Error("이 브라우저는 WebP로 저장하지 못합니다");
    const webp = bytes(s.webp);
    if (!dry) fs.writeFileSync(path.join(outDir, `${id}.webp`), webp);
    if (previewDir) fs.writeFileSync(path.join(previewDir, `${id}.png`), bytes(s.png));
    const n = (x) => Math.round(x * 10) / 10;
    entries.set(id, `{ src: "/boat/tiles/${id}.webp", w: ${s.w}, h: ${s.h}, footX: ${n(s.footX)}, footY: ${n(s.footY)}, footW: ${s.footW} }`);
    shots.push({ ...s, png: "" });
    console.log(`${id.padEnd(11)} ${String(s.w).padStart(3)}×${String(s.h).padEnd(3)}  foot (${n(s.footX)}, ${n(s.footY)}) / ${s.footW}  ${(webp.length / 1024).toFixed(1)}KB`);
  }
  if (previewDir) {
    const sheet = await page.evaluate((list) => window.Tiles.previewSheet(list), shots);
    fs.writeFileSync(path.join(previewDir, "sheet.png"), bytes(sheet));
    console.log(`미리보기: ${path.join(previewDir, "sheet.png")}`);
  }
  if (problems.length) throw new Error(`브라우저에서 오류가 났습니다:\n  ${problems.join("\n  ")}`);

  if (!dry) {
    // 그림 순서는 건설 도구 순서(CATALOG)와 같게
    const lines = all.filter((id) => entries.has(id)).map((id) => `  ${id}: ${entries.get(id)},`);
    fs.writeFileSync(artPath, `${art.slice(0, b0)}${BEGIN}\nexport const TILE_ART: Partial<Record<string, TileSprite>> = {\n${lines.join("\n")}\n};\n${art.slice(b1)}`);
    const total = all.reduce((sum, id) => sum + (fs.existsSync(path.join(outDir, `${id}.webp`)) ? fs.statSync(path.join(outDir, `${id}.webp`)).size : 0), 0);
    console.log(`public/boat/tiles: ${lines.length}장 ${(total / 1024).toFixed(0)}KB, lib/boat/art.ts의 TILE_ART를 다시 썼습니다`);
    if (total > BUDGET) throw new Error(`그림이 너무 큽니다: ${(total / 1024).toFixed(0)}KB > ${BUDGET / 1024}KB — OPTIONS의 quality나 footW를 낮추세요`);
  }
} finally {
  await browser.close();
}
