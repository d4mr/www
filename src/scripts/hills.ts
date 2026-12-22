/**
 * Darjeeling in about a hundred rows of pixels: Kanchenjunga, ridges going off
 * into mist, a town, tea, and the toy train. The light is whatever it is there
 * right now. Everything is ordered-dithered between a handful of colours.
 */

type RGB = [number, number, number];

const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map(
  (v) => (v + 0.5) / 64,
);
const threshold = (x: number, y: number) => BAYER[(y & 7) * 8 + (x & 7)];

/** A gradient with only `steps` colours in it, dithered where they meet. */
function ramp(a: RGB, b: RGB, t: number, x: number, y: number, steps = 4): RGB {
  const v = clamp(t) * steps;
  const i = Math.floor(v);
  return mix(a, b, Math.min(steps, i + (v - i > threshold(x, y) ? 1 : 0)) / steps);
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x: number, seed: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i + seed * 57) * (1 - u) + hash(i + 1 + seed * 57) * u;
};
const fbm = (x: number, seed: number) => noise(x, seed) * 0.55 + noise(x * 2.1, seed + 1) * 0.28 + noise(x * 4.7, seed + 2) * 0.17;

interface Light {
  skyTop: RGB;
  skyLow: RGB;
  mist: RGB;
  snow: RGB;
  rock: RGB;
  far: RGB;
  near: RGB;
  tea: RGB;
  leaf: RGB;
  dark: number;
}

const light = (skyTop: string, skyLow: string, mist: string, snow: string, rock: string, far: string, near: string, tea: string, leaf: string, dark: number): Light => ({
  skyTop: hex(skyTop), skyLow: hex(skyLow), mist: hex(mist), snow: hex(snow), rock: hex(rock),
  far: hex(far), near: hex(near), tea: hex(tea), leaf: hex(leaf), dark,
});

const NIGHT = light("#0d1530", "#26345f", "#33436b", "#8fa3cf", "#4a5a8c", "#223257", "#121d33", "#12241f", "#1c362b", 1);
const DAWN = light("#6d7fb5", "#f6c6a4", "#f0cfbf", "#ffd9bd", "#a57f97", "#8f86a8", "#3c4f5a", "#2c5144", "#4d7a57", 0.35);
const DAY = light("#8fbfdc", "#dcebea", "#e6efec", "#ffffff", "#9db4c6", "#8fb0b5", "#406e62", "#33644a", "#6b9a62", 0);
const DUSK = light("#51518f", "#f2a477", "#d9a49b", "#ffc09a", "#7c6590", "#6d6590", "#2f3b52", "#223f3a", "#3d6149", 0.6);

const HOURS: [number, Light][] = [
  [0, NIGHT], [5, NIGHT], [6.1, DAWN], [8, DAY], [15.2, DAY], [16.9, DUSK], [18.2, NIGHT], [24, NIGHT],
];

function lightAt(hour: number): Light {
  const i = HOURS.findIndex(([h]) => h > hour);
  const [h0, a] = HOURS[i - 1];
  const [h1, b] = HOURS[i];
  const t = (hour - h0) / (h1 - h0);
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(a) as (keyof Light)[]) {
    out[key] = key === "dark" ? a.dark + (b.dark - a.dark) * t : mix(a[key] as RGB, b[key] as RGB, t);
  }
  return out as unknown as Light;
}

export function darjeelingTime() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }).format(new Date());
  const [h, m] = parts.split(":").map(Number);
  return { text: parts, hour: (h % 24) + m / 60 };
}

/**
 * The hour to show. It's the real one whenever that suits the theme; a light
 * page stops at dusk, and a dark page in the daytime skips ahead to evening.
 */
export function hourFor(theme: string | undefined) {
  const { hour } = darjeelingTime();
  const shown = theme === "dark" ? (hour > 17.2 || hour < 5.6 ? hour : 19.5) : clamp(hour, 6.1, 16.9);
  return { hour: shown, live: shown === hour };
}

// Kanchenjunga from Darjeeling, left to right: Jannu, Kumbhakarna's shoulder,
// Yalung Kang, the main summit, the south peak, Pandim off on its own.
const MASSIF: [number, number][] = [
  [-1.25, 0], [-1.02, 0.2], [-0.86, 0.46], [-0.78, 0.38], [-0.62, 0.52], [-0.46, 0.6], [-0.3, 0.78], [-0.2, 0.84],
  [-0.12, 0.88], [0, 1], [0.08, 0.93], [0.17, 0.95], [0.3, 0.76], [0.42, 0.64], [0.55, 0.42], [0.7, 0.36],
  [0.8, 0.5], [0.88, 0.58], [0.98, 0.38], [1.12, 0.22], [1.35, 0],
];
function massif(u: number) {
  for (let i = 1; i < MASSIF.length; i++) {
    const [x1, y1] = MASSIF[i];
    const [x0, y0] = MASSIF[i - 1];
    if (u <= x1) return u < x0 ? 0 : y0 + ((u - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0;
}

// Facing right. The engine is one of the little blue B-class tanks.
const ENGINE = [
  ".KKKK......KK",
  ".B..B...Y..KK",
  ".B..BBBBBBBBB",
  ".BBBBBBBBBBBB",
  ".BBBBBYYBBBBB",
  "RRRRRRRRRRRRR",
  ".OK.OOK.OOKO.",
];
const COACH = [
  ".CCCCCCCCCCCC.",
  "CCCCCCCCCCCCCC",
  "CWWCWWCWWCWWCC",
  "CWWCWWCWWCWWCC",
  "BBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBB",
  ".KOK......KOK.",
];
const PAINT: Record<string, RGB> = {
  K: hex("#1b1f26"), B: hex("#2c5fa8"), Y: hex("#e0b04a"), R: hex("#b5433a"), O: hex("#3a3f48"), C: hex("#e9e0c8"), W: hex("#5d7d93"),
};

interface Puff {
  x: number;
  y: number;
  age: number;
  drift: number;
}

export class Hills {
  private ctx: CanvasRenderingContext2D;
  private back?: ImageData;
  private light = DAY;
  private w = 0;
  private h = 0;
  private train = -20;
  private puffs: Puff[] = [];
  private beat = 0;
  private passing = 0;
  private beats: number[] = [];

  /** `sky` keeps the top solid; otherwise it dissolves into the page. */
  constructor(
    private canvas: HTMLCanvasElement,
    private options: { pixel: number; sky?: boolean; hour?: number },
  ) {
    this.ctx = canvas.getContext("2d")!;
  }

  private trackY(x: number) {
    return this.h - Math.max(13, this.h * 0.11) + Math.sin(x / 47) * 1.6 + Math.sin(x / 19 + 1) * 0.7;
  }

  /** Draws everything that doesn't move. */
  paint() {
    const { clientWidth, clientHeight } = this.canvas;
    if (!clientWidth) return;
    const w = Math.ceil(clientWidth / this.options.pixel);
    const h = Math.ceil(clientHeight / this.options.pixel);
    if (w !== this.w || h !== this.h) {
      this.canvas.width = this.w = w;
      this.canvas.height = this.h = h;
      if (this.train < 0) this.train = w * 0.3;
    }
    const l = (this.light = lightAt(this.options.hour ?? darjeelingTime().hour));
    const image = this.ctx.createImageData(w, h);
    const put = (x: number, y: number, c: RGB, a = 255) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const o = (y * w + x) * 4;
      image.data[o] = c[0];
      image.data[o + 1] = c[1];
      image.data[o + 2] = c[2];
      image.data[o + 3] = a;
    };

    const centre = w * (w < 220 ? 0.52 : 0.64);
    const spread = Math.min(w * 0.42, 150);
    const peak = h * 0.52;
    const base = h * 0.72;
    const fade = this.options.sky ? 0 : h * 0.34;

    for (let x = 0; x < w; x++) {
      const u = (x - centre) / spread;
      const rough = (fbm(x / 7, 3) - 0.5) * 0.09 + (hash(x) - 0.5) * 0.02;
      const m = massif(u);
      const top = m > 0 ? base - (m + rough * Math.min(1, m * 3)) * peak : h;
      for (let y = 0; y < h; y++) {
        if (y < top) {
          if (fade && y < fade && y / fade < threshold(x, y)) continue;
          put(x, y, ramp(l.skyTop, l.skyLow, y / base, x, y, 5));
          if (l.dark > 0.7 && y < h * 0.5 && hash(x * 13.7 + y * 91.3) > 0.9965) put(x, y, hex("#dfe7ff"));
          continue;
        }
        // Snow on the faces turned to the sun, rock and shadow on the others.
        const depth = y - top;
        const lean = u - (depth / spread) * (0.55 + fbm(y / 6, 5) * 0.5);
        const face = fbm((x + depth * 0.9) / 5, 9) - fbm((x - depth * 0.7) / 6, 14) + (massif(lean + 0.03) < massif(lean) ? -0.16 : 0.18);
        const body = ramp(l.rock, l.snow, 0.52 + face * 1.5 - depth / (peak * 2.6), x, y, 3);
        const haze = clamp((y - (base - peak * 0.52)) / (peak * 0.5));
        put(x, y, haze > threshold(x + 3, y + 5) ? l.mist : body);
      }
    }

    // Ridges, each one darker, nearer, and standing in the mist of the last.
    const layers = [
      { y: 0.6, amp: 0.12, scale: 46, seed: 21, tone: 0 },
      { y: 0.67, amp: 0.13, scale: 34, seed: 33, tone: 0.34 },
      { y: 0.75, amp: 0.13, scale: 27, seed: 47, tone: 0.68 },
    ];
    const tops: number[][] = layers.map(() => []);
    layers.forEach((layer, i) => {
      const colour = mix(l.far, l.near, layer.tone);
      const depth = h * 0.17;
      for (let x = 0; x < w; x++) {
        const top = Math.round(h * layer.y - (fbm(x / layer.scale, layer.seed) - 0.42) * 2 * h * layer.amp - (i ? hash(x + i * 400) * 1.4 : 0));
        tops[i][x] = top;
        for (let y = top; y < h; y++) put(x, y, ramp(colour, l.mist, ((y - top) / depth) * (1 - layer.tone * 0.35), x, y, 4));
      }
    });

    // The town, strung along the middle ridge.
    const roofs = ["#b9584a", "#5f8f86", "#d8d2c2", "#7c91a8", "#c79a55"].map(hex);
    const start = Math.round(w * (w < 220 ? 0.05 : 0.14));
    for (let k = 0; k < Math.min(46, w / 5); k++) {
      const x = start + Math.floor(hash(k * 3.1) ** 1.3 * Math.min(96, w * 0.42));
      const y = tops[1][x] + 1 + Math.floor(hash(k * 7.7) * h * 0.085);
      const wide = 2 + Math.floor(hash(k * 5.3) * 3);
      const roof = mix(roofs[k % roofs.length], l.near, 0.12 + l.dark * 0.62);
      const wall = mix(hex("#efe9dc"), l.near, 0.12 + l.dark * 0.72);
      for (let i = 0; i < wide; i++) {
        put(x + i, y, roof);
        put(x + i, y + 1, wall);
        put(x + i, y + 2, wall);
      }
      if (l.dark > 0.3 && hash(k * 9.1) > 0.25) put(x + 1, y + 1, hex("#ffd27a"));
      else put(x + 1, y + 1, mix(hex("#51646c"), l.near, 0.3));
    }

    // Tea in the foreground, planted along the contours, and the line through it.
    for (let x = 0; x < w; x++) {
      const track = this.trackY(x);
      const top = Math.round(track - 5 - fbm(x / 22, 61) * 7);
      for (let y = top; y < h; y++) {
        const row = (y - top) * 0.8 + Math.sin(x / 13 + y / 9) * 1.3 + fbm(x / 9, 71) * 2.2;
        const bush = ((row % 3) + 3) % 3 > 1.15 && hash(x * 3.3 + Math.floor(row / 3) * 17) > 0.12;
        put(x, y, bush ? ramp(l.tea, l.leaf, 0.72 - (y - top) / 26, x, y, 2) : mix(l.tea, l.near, 0.55));
      }
      const t = Math.round(track);
      for (let y = t - 1; y <= t + 2; y++) put(x, y, mix(hex("#8d8372"), l.near, 0.25 + l.dark * 0.5));
      if (x % 3) put(x, t + 1, mix(hex("#5a4a3c"), l.near, 0.2 + l.dark * 0.4));
      put(x, t, mix(hex("#c9ccd0"), l.near, 0.15 + l.dark * 0.5));
    }

    // Dhupi pines.
    for (let k = 0; k < w / 26; k++) {
      const x = Math.floor((k + hash(k * 2.3) * 0.8) * 26);
      if (hash(k * 11.9) < 0.34) continue;
      const foot = Math.round(this.trackY(x) - 3);
      const tall = 11 + Math.floor(hash(k * 4.1) * 9);
      for (let i = 0; i < tall; i++) {
        const half = Math.floor((i / tall) * 2.6 + (i % 3 === 2 ? 1 : 0));
        for (let d = -half; d <= half; d++) put(x + d, foot - tall + i, mix(l.near, l.tea, d < 0 ? 0.55 : 0.1));
      }
    }

    this.back = image;
    this.draw();
  }

  /** Lets time run forward to `hour`, through sunset or sunrise. */
  passTo(hour: number) {
    clearInterval(this.passing);
    // Skip the hours when the light doesn't change.
    let from = this.options.hour ?? hour;
    if (from > 8 && from < 15.2 && (hour < 8 || hour > 15.2)) from = 15.2;
    else if ((from > 18.2 || from < 5) && hour > 5 && hour < 18.2) from = 5;
    const ahead = (hour - from + 24) % 24;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || ahead < 0.1) {
      this.options.hour = hour;
      return this.paint();
    }
    const frames = 16;
    let i = 0;
    this.passing = window.setInterval(() => {
      const t = ++i / frames;
      this.options.hour = (from + ahead * t * t * (3 - 2 * t)) % 24;
      if (i === frames) {
        this.options.hour = hour;
        clearInterval(this.passing);
      }
      this.paint();
    }, 66);
  }

  /** Blows steam at each of `beats`, in seconds. */
  toot(beats: [at: number, puffs: number][]) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    this.beats.forEach(clearTimeout);
    this.beats = beats.map(([at, puffs]) =>
      window.setTimeout(() => {
        for (let i = 0; i < puffs; i++) this.puff(i * 0.7);
      }, at * 1000),
    );
  }

  /** Where the engine is across the scene, from -1 to 1. */
  get side() {
    return clamp((this.train / this.w) * 2 - 1, -1, 1);
  }

  /** Is this canvas pixel on or near the train? */
  hits(clientX: number, clientY: number) {
    const box = this.canvas.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * this.w;
    const y = ((clientY - box.top) / box.height) * this.h;
    return x > this.train - 64 && x < this.train + 18 && y > this.h - 28;
  }

  private puff(up = 0) {
    this.puffs.push({ x: this.train + 11, y: this.trackY(this.train + 11) - 8 - up, age: up * 0.12, drift: Math.random() - 0.5 });
  }

  /** One step of the train, about twelve a second. */
  tick() {
    if (!this.back) return;
    this.train += 0.5;
    if (this.train > this.w + 90) this.train = -20;
    if (++this.beat % 5 === 0) this.puff();
    for (const p of this.puffs) {
      p.age += 0.055;
      p.x += -0.18 + p.drift * 0.25;
      p.y -= 0.5 - p.age * 0.12;
    }
    this.puffs = this.puffs.filter((p) => p.age < 2.2);
    this.draw();
  }

  private draw() {
    const { ctx, w, h, light: l } = this;
    if (!this.back) return;
    const image = new ImageData(new Uint8ClampedArray(this.back.data), w, h);
    const put = (x: number, y: number, c: RGB) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const o = (y * w + x) * 4;
      image.data[o] = c[0];
      image.data[o + 1] = c[1];
      image.data[o + 2] = c[2];
      image.data[o + 3] = 255;
    };

    const steam = mix(hex("#f6f5f0"), l.mist, 0.25 + l.dark * 0.45);
    for (const p of this.puffs) {
      const r = 1.2 + p.age * 2.4;
      for (let y = Math.floor(p.y - r); y <= p.y + r; y++) {
        for (let x = Math.floor(p.x - r); x <= p.x + r; x++) {
          const d = Math.hypot(x - p.x, y - p.y) / r;
          if (d < 1 && (1 - d * 0.6) * (1 - p.age / 2.2) > threshold(x, y)) put(x, y, steam);
        }
      }
    }

    let x = Math.floor(this.train);
    for (const car of [ENGINE, COACH, COACH, COACH]) {
      const wide = car[0].length;
      const foot = Math.round(this.trackY(x + wide / 2)) - 1;
      car.forEach((row, j) => {
        [...row].forEach((key, i) => {
          if (key === ".") return;
          const lit = key === "W" && l.dark > 0.3;
          put(x + i, foot - car.length + 1 + j, lit ? hex("#ffd98a") : mix(PAINT[key], l.near, l.dark * 0.5));
        });
      });
      put(x - 1, foot - 1, PAINT.K);
      x -= COACH[0].length + 1;
    }
    ctx.putImageData(image, 0, 0);
  }
}

/** Runs a scene while it's on screen. Returns a function that stops it. */
export function runHills(canvas: HTMLCanvasElement, options: { pixel: number; sky?: boolean; hour?: number }) {
  const hills = new Hills(canvas, options);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer = 0;
  let repaint = 0;
  const size = new ResizeObserver(() => hills.paint());
  size.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    clearInterval(repaint);
    if (!entry.isIntersecting) return;
    if (!still) timer = window.setInterval(() => hills.tick(), 83);
    repaint = window.setInterval(() => hills.paint(), 60_000);
  });
  seen.observe(canvas);
  return {
    hills,
    stop() {
      clearInterval(timer);
      clearInterval(repaint);
      size.disconnect();
      seen.disconnect();
    },
  };
}
