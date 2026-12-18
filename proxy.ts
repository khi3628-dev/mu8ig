import { NextResponse, type NextRequest } from "next/server";

// 게임만 배포할 때(환경변수 GAME_ONLY=1) 같은 Next 앱에 있는 다른 화면·API를 막는다.
// 이 저장소에는 인증 없는 API가 있고 그중 /api/export는 요청에 적힌 서버 경로에 파일을 쓴다. 게임 배포에 함께 공개되면 안 된다.
// 로컬 개발이나 다른 앱 배포는 GAME_ONLY를 두지 않으면 지금처럼 동작한다 (docs/LAUNCH.md 2절)
const GAME_PATH = /^\/(?:boat|boat3d)(?:\/|$)|^\/_next\/|^\/favicon\.ico$/;

export function proxy(req: NextRequest) {
  if (process.env.GAME_ONLY !== "1") return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (GAME_PATH.test(pathname)) return NextResponse.next();
  if (pathname === "/") return NextResponse.redirect(new URL("/boat3d", req.url));
  return new NextResponse("Not Found", { status: 404 });
}
