import { ART, artBg } from "@/lib/boat/art";
import { fishName, getLocale } from "@/lib/boat/i18n";
import { FISH } from "@/lib/boat/race";

// 가장 희귀한 물고기를 낚은 순간 잠깐 띄우는 기념 컷
export default function CatchBanner({ value }: { value: number }) {
  if (value <= 0) return null;
  const i = FISH.length - 1;
  return (
    <div className="yp-pop pointer-events-none absolute right-4 top-1/4 w-40 sm:w-52">
      <div className="yp-panel yp-panel--gold p-[3px] shadow-2xl">
        <div className="aspect-[4/5] w-full bg-cover bg-center" style={artBg(ART.marlin)} />
        <div className="bg-[image:var(--yp-gold-grad)] px-3 py-1.5 text-center text-[#1c1403]">
          <div className="yp-label text-[10px]">LEGENDARY</div>
          <div className="text-sm font-extrabold">{fishName(getLocale(), FISH[i].name, i)} <span className="yp-num text-base">+{value}</span></div>
        </div>
      </div>
    </div>
  );
}
