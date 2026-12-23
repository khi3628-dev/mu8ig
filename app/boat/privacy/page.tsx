import type { Metadata } from "next";
import { PrivacyPolicy } from "@/components/boat/PrivacyPolicy";

export const metadata: Metadata = { title: "개인정보처리방침 · Privacy Policy · 요트 파라다이스 레이싱" };

// 본문은 게임 안 창과 같이 쓴다 (components/boat/PrivacyPolicy.tsx)
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-6 text-slate-800">
      <PrivacyPolicy lang="ko" />
      <hr className="border-slate-300" />
      <PrivacyPolicy lang="en" />
      <a href="/boat3d" className="inline-block rounded bg-slate-900 px-4 py-2 text-sm font-bold text-white">게임으로 돌아가기</a>
    </main>
  );
}
