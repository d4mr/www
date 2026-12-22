/**
 * The toy train's whistle: choo, chooo, then a few chuffs, and all of it again
 * off the hills. Synthesised, so there's nothing to download.
 */

/** When steam should leave the engine, in seconds, and how much of it. */
export const STEAM: [at: number, puffs: number][] = [[0, 5], [0.36, 9], [1.28, 2], [1.55, 2], [1.8, 2], [2.03, 2]];

/** How long until the echo has died away. */
const LENGTH = 4.5;

const CHIME = [587, 742, 878];

function hiss(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Schedules the whole thing from `at`. `pan` runs from -1 (left) to 1. */
export function whistle(ctx: BaseAudioContext, at: number, pan = 0) {
  const out = ctx.createGain();
  const side = ctx.createStereoPanner();
  side.pan.value = pan * 0.7;
  out.connect(side).connect(ctx.destination);

  // The far side of the valley answers late, dull, and from the other ear.
  const echo = ctx.createDelay(1);
  const far = ctx.createBiquadFilter();
  const again = ctx.createGain();
  const wet = ctx.createGain();
  const across = ctx.createStereoPanner();
  echo.delayTime.value = 0.47;
  far.type = "lowpass";
  far.frequency.value = 1300;
  again.gain.value = 0.36;
  wet.gain.value = 0.3;
  across.pan.value = pan * -0.5;
  out.connect(echo).connect(far).connect(wet).connect(across).connect(ctx.destination);
  far.connect(again).connect(echo);

  const noise = hiss(ctx);
  const breath = (from: number, long: number, type: BiquadFilterType, hz: number, q: number) => {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(out);
    source.start(from, Math.random());
    source.stop(from + long);
    return { gain: gain.gain, hz: filter.frequency };
  };

  const blow = (from: number, long: number) => {
    const swell = (gain: AudioParam, peak: number) => {
      gain.setValueAtTime(0, from);
      gain.linearRampToValueAtTime(peak, from + 0.05);
      gain.setValueAtTime(peak, from + long - 0.09);
      gain.exponentialRampToValueAtTime(0.0001, from + long + 0.1);
    };
    const pipes = ctx.createGain();
    pipes.connect(out);
    swell(pipes.gain, 0.085);
    CHIME.forEach((hz, i) => {
      // Each pipe speaks flat, comes up to pitch, and sags as the steam runs out.
      for (const [type, times, level] of [["triangle", 1, 1], ["sine", 2.004, 0.22]] as const) {
        const pipe = ctx.createOscillator();
        const gain = ctx.createGain();
        pipe.type = type;
        gain.gain.value = level * (1 - i * 0.14);
        pipe.frequency.setValueAtTime(hz * times * 0.86, from);
        pipe.frequency.exponentialRampToValueAtTime(hz * times, from + 0.09 + i * 0.012);
        pipe.frequency.setValueAtTime(hz * times, from + long - 0.1);
        pipe.frequency.exponentialRampToValueAtTime(hz * times * 0.9, from + long + 0.1);
        pipe.connect(gain).connect(pipes);
        pipe.start(from);
        pipe.stop(from + long + 0.12);
      }
    });
    swell(breath(from, long + 0.12, "bandpass", 2100, 0.8).gain, 0.05);
  };

  const chuff = (from: number, level: number) => {
    const { gain, hz } = breath(from, 0.22, "bandpass", 900, 0.7);
    hz.setValueAtTime(1300, from);
    hz.exponentialRampToValueAtTime(420, from + 0.18);
    gain.setValueAtTime(0, from);
    gain.linearRampToValueAtTime(level, from + 0.012);
    gain.exponentialRampToValueAtTime(0.0001, from + 0.2);
  };

  const [short, long, ...chuffs] = STEAM.map(([s]) => at + s);
  blow(short, 0.2);
  blow(long, 0.62);
  chuffs.forEach((from, i) => chuff(from, 0.34 - i * 0.065));
  return out;
}

let ctx: AudioContext | undefined;
let last: GainNode | undefined;
let rest = 0;

/** Plays it. A second click cuts the first one short and starts over. */
export function choo(pan: number) {
  ctx ??= new AudioContext();
  void ctx.resume();
  last?.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  last = whistle(ctx, ctx.currentTime + 0.02, pan);
  clearTimeout(rest);
  rest = window.setTimeout(() => void ctx?.suspend(), LENGTH * 1000);
}
