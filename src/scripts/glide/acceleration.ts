/**
 * The Mac trackpad's acceleration, ported from Glide's TrackpadAcceleration.swift,
 * which transcribes Apple's open-source IOHIDFamily. The curves are the ones a
 * MacBook's trackpad driver publishes, at the default tracking speed.
 */

interface Curve {
  index: number;
  linear: number;
  parabolic: number;
  cubic: number;
  tangentLinear: number;
  tangentRoot: number;
}

const curve = ([index, linear, parabolic, cubic, tangentLinear, tangentRoot]: number[]): Curve => ({
  index: index / 65536,
  linear: linear / 65536,
  parabolic: parabolic / 65536,
  cubic: cubic / 65536,
  tangentLinear: tangentLinear / 65536,
  tangentRoot: tangentRoot / 65536,
});

const POINTER = curve([45056, 62915, 54395, 7864, 465306, 1179648]);

// Scrolling speed sits between two of the driver's scroll curves by default.
const scrollLow = curve([8192, 62259, 39322, 0, 406323, 786432]);
const scrollHigh = curve([32768, 58982, 58982, 0, 419430, 786432]);
const blend = (0.3125 - scrollLow.index) / (scrollHigh.index - scrollLow.index);
const SCROLL = Object.fromEntries(
  (Object.keys(scrollLow) as (keyof Curve)[]).map((k) => [k, scrollLow[k] + blend * (scrollHigh[k] - scrollLow[k])]),
) as unknown as Curve;

function multiplier(c: Curve, value: number) {
  const f = (x: number) => c.linear * x + (c.parabolic * x) ** 2 + (c.cubic * x) ** 3;
  const slope = (x: number) => c.linear + 2 * x * c.parabolic ** 2 + 3 * x ** 2 * c.cubic ** 3;
  const x = value / (400 / 67);
  const m0 = slope(c.tangentLinear);
  const b0 = f(c.tangentLinear) - m0 * c.tangentLinear;
  let y: number;
  if (x <= c.tangentLinear) y = f(x);
  else if (x <= c.tangentRoot) y = m0 * x + b0;
  else {
    const y1 = m0 * c.tangentRoot + b0;
    const m1 = 2 * y1 * m0;
    y = Math.sqrt(m1 * x + y1 * y1 - m1 * c.tangentRoot);
  }
  return (y * 96) / 67;
}

const COUNTS_PER_POINT = 400 / 160;
/** Glide's default sensitivity. */
const SENSITIVITY = 2;

export class Acceleration {
  private smoothed = 0;
  private last = -Infinity;
  private dir = { x: 0, y: 0 };
  private curve: Curve;

  constructor(kind: "pointer" | "scroll") {
    this.curve = kind === "pointer" ? POINTER : SCROLL;
  }

  /** Gain for a finger moving (dx, dy) iPhone points in `span` seconds. */
  gain(dx: number, dy: number, span: number, now: number) {
    const length = Math.hypot(dx, dy);
    const raw = Math.max((length * COUNTS_PER_POINT) / 120 / Math.max(span, 0.002), 1 / 65536);
    const dir = length > 0 ? { x: dx / length, y: dy / length } : this.dir;
    const reversed = dir.x * this.dir.x + dir.y * this.dir.y < 0;
    this.smoothed = now - this.last > 0.05 || reversed ? raw : this.smoothed + (raw - this.smoothed) * 0.5;
    this.last = now;
    this.dir = dir;
    const seen = Math.max(this.smoothed, 1 / 65536) * SENSITIVITY;
    return (multiplier(this.curve, seen) / seen) * COUNTS_PER_POINT;
  }
}
