// 배경음악 (public/boat/music, docs/boat-music-prompts.md). 화면마다 곡을 바꾸고 0.8초 동안 겹쳐 넘긴다.
// 브라우저는 사용자가 한 번 누르기 전엔 소리를 막으므로, 막히면 첫 클릭·키 입력 때 다시 튼다.
const DIR = "/boat/music/";
const MUTE_KEY = "yacht-paradise-muted"; // 레이스 효과음(raceAudio)과 같은 음소거 설정
const FADE = 0.8;

export type Track = "title" | "paradise" | "race" | "race-final" | "lose";

// 레이스곡은 엔진 소리에 묻히지 않을 만큼만 작게
const VOLUME: Record<Track, number> = { title: 0.5, paradise: 0.45, race: 0.3, "race-final": 0.34, lose: 0.55 };
const ONCE: Track[] = ["lose"];

// 음량 조절기. 아이폰(Safari·앱)에서는 HTMLAudioElement.volume을 바꿀 수 없어서(늘 1) 페이드·음소거가 먹지 않는다.
// 그런 곳에서만 Web Audio의 GainNode를 거쳐 음량을 조절한다. 다른 브라우저는 예전처럼 volume을 쓴다.
interface Vol { get(): number; set(v: number): void }
let ctx: AudioContext | null = null;

function volumeOf(el: HTMLAudioElement): Vol {
  el.volume = 0.5;
  if (el.volume !== 0.5) {
    try {
      ctx ??= new AudioContext();
      const gain = ctx.createGain();
      ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
      return { get: () => gain.gain.value, set: (v) => (gain.gain.value = v) };
    } catch {
      // Web Audio도 못 쓰면 음량 조절 없이 재생만 한다
    }
  }
  return { get: () => el.volume, set: (v) => (el.volume = v) };
}

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

class Music {
  private current: { track: Track; el: HTMLAudioElement; vol: Vol } | null = null;
  private muted = false;
  private paused = false; // 광고 중
  private volume = 0.8; // 설정의 음악 음량 0..1
  private waiting = false;
  private hidden = false; // 탭·앱이 뒤로 감

  constructor() {
    if (typeof document === "undefined") return;
    // 화면이 가려지면 음악을 멈추고, 돌아오면 이어서 튼다 (아이폰은 앱이 뒤로 가면 재생을 끊고 스스로 다시 틀지 않는다)
    document.addEventListener("visibilitychange", () => {
      this.hidden = document.hidden;
      const cur = this.current;
      if (!cur) return;
      if (this.hidden) cur.el.pause();
      else if (!cur.el.ended) this.start();
    });
  }

  play(track: Track | null) {
    if (typeof window === "undefined" || this.current?.track === track) return;
    this.muted = readMuted();
    if (this.current) fade(this.current.el, this.current.vol, 0, true);
    this.current = null;
    if (!track) return;
    const el = new Audio(DIR + track + ".mp3");
    el.loop = !ONCE.includes(track);
    const vol = volumeOf(el);
    vol.set(0);
    this.current = { track, el, vol };
    this.start();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.apply();
  }

  setVolume(v: number) {
    this.volume = v;
    this.apply();
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.apply();
  }

  private apply() {
    if (this.current) fade(this.current.el, this.current.vol, this.target(), false);
  }

  private target() {
    return this.muted || this.paused || this.hidden || !this.current ? 0 : VOLUME[this.current.track] * this.volume;
  }

  private start() {
    const cur = this.current;
    if (!cur) return;
    void ctx?.resume(); // 사용자가 누른 뒤에만 실제로 켜진다
    cur.el.play().then(
      () => {
        fade(cur.el, cur.vol, this.target(), false);
        if (ctx && ctx.state !== "running") this.retryOnGesture();
      },
      () => this.retryOnGesture(),
    );
  }

  private retryOnGesture() {
    if (this.waiting) return;
    this.waiting = true;
    const go = () => {
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      this.waiting = false;
      this.start();
    };
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
  }
}

function fade(el: HTMLAudioElement, vol: Vol, to: number, stopAfter: boolean) {
  const from = vol.get();
  const t0 = performance.now();
  const step = () => {
    const k = Math.min((performance.now() - t0) / 1000 / FADE, 1);
    vol.set(from + (to - from) * k);
    if (k < 1) requestAnimationFrame(step);
    else if (stopAfter) el.pause();
  };
  requestAnimationFrame(step);
}

export const music = new Music();
