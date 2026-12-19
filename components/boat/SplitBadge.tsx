// 게이트를 지날 때 베스트 기록과의 차이 (초록 = 더 빠름)
export default function SplitBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  const ahead = delta <= 0;
  return (
    <div className="pointer-events-none absolute left-1/2 top-40 -translate-x-1/2 portrait:top-[216px]">
      <div
        className={`yp-pop flex items-baseline gap-2 px-5 py-1 text-[#04121c] [clip-path:polygon(10px_0,100%_0,calc(100%-10px)_100%,0_100%)] ${
          ahead ? "bg-[var(--yp-green)]" : "bg-[var(--yp-red)] text-white"
        }`}
      >
        <span className="yp-label text-[10px] opacity-80">BEST</span>
        <span className="yp-num text-2xl leading-none">
          {ahead ? "−" : "+"}
          {Math.abs(delta).toFixed(2)}
        </span>
      </div>
    </div>
  );
}
