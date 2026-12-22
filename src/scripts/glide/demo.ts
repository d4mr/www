import { Acceleration } from "./acceleration";
import { TouchField, type Contact } from "./field";
import { runHills } from "../hills";

/** The Mac's screen and the phone's trackpad, in their own points. */
const MAC = { width: 1512, height: 945 };
const PAD = { width: 370, height: 566, radius: 28 };
const TICK = 1 / 120;

interface Point {
  x: number;
  y: number;
}
/** One tick of a played gesture: where the fingers are. */
type Play = Generator<Point[], void>;

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function mountGlide(root: HTMLElement) {
  const $ = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const pad = $("pad");
  const screen = $("screen");
  const cursor = $("cursor");
  const page = $("page");
  const view = $("view");
  const spaces = $("spaces");
  const pulse = $("pulse");
  const tabs = [...root.querySelectorAll<HTMLElement>("[data-tab]")];
  const tips = [...root.querySelectorAll<HTMLElement>("[data-tip]")];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-play]")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const field = new TouchField($("dots") as unknown as HTMLCanvasElement, PAD.width, PAD.height, PAD.radius, still);
  const hills = runHills($("hills") as unknown as HTMLCanvasElement, { pixel: 3, sky: true });

  // --- The Mac's side -----------------------------------------------------

  let at: Point = { x: 1010, y: 600 };
  let scrollY = 0;
  let velocity = 0;
  let coasting = false;
  let space = 0;

  const scrollLimit = () => Math.max(0, (page.offsetHeight - view.offsetHeight) / (screen.offsetWidth / MAC.width));

  function select(index: number) {
    tabs.forEach((tab, i) => tab.toggleAttribute("data-on", i === index));
  }

  function click() {
    pulse.getAnimations().forEach((a) => a.cancel());
    pulse.animate(
      [
        { opacity: 0.55, transform: "translate(-50%, -50%) scale(0.2)" },
        { opacity: 0, transform: "translate(-50%, -50%) scale(1)" },
      ],
      { duration: 420, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
    if (space !== 0) {
      hills.hills.toot();
      return;
    }
    const box = screen.getBoundingClientRect();
    const px = box.left + (at.x / MAC.width) * box.width;
    const py = box.top + (at.y / MAC.height) * box.height;
    tabs.forEach((tab, i) => {
      const r = tab.getBoundingClientRect();
      if (px < r.left || px > r.right || py < r.top || py > r.bottom) return;
      coasting = false;
      scrollY = i ? scrollLimit() : 0;
      page.style.transition = still ? "" : "transform 0.5s cubic-bezier(0.32, 0.72, 0, 1)";
      setTimeout(() => (page.style.transition = ""), 520);
    });
  }

  function goTo(next: number) {
    space = clamp(next, 0, 1);
    spaces.style.transform = `translateX(${-space * 50}%)`;
  }

  // --- Reading the glass, the way TrackpadSurface.swift does ---------------

  const pointerGain = new Acceleration("pointer");
  const scrollGain = new Acceleration("scroll");
  let clock = 0;
  let down: Point[] = [];
  let began = 0;
  let most = 0;
  let moved = 0;
  let last: Point = { x: 0, y: 0 };
  let lastTime = 0;
  let swipe = 0;
  let swiped = false;
  let slop: Point | null = null;

  const centre = (points: Point[]) => ({
    x: points.reduce((s, p) => s + p.x, 0) / points.length,
    y: points.reduce((s, p) => s + p.y, 0) / points.length,
  });

  function feed(points: Point[], now: number) {
    if (points.length && !down.length) {
      began = now;
      most = 0;
      moved = 0;
      swipe = 0;
      swiped = false;
      slop = { x: 0, y: 0 };
      coasting = false;
      velocity = 0;
      tips.forEach((tip) => (tip.dataset.tip = "off"));
    }
    if (points.length) {
      const c = centre(points);
      if (points.length === down.length) {
        let dx = c.x - last.x;
        let dy = c.y - last.y;
        const span = Math.max(now - lastTime, 0.002);
        moved += Math.abs(dx) + Math.abs(dy);
        if (dx || dy) {
          if (points.length >= 3) {
            swipe += dx;
            if (!swiped && Math.abs(swipe) >= 45) {
              swiped = true;
              goTo(space + (swipe < 0 ? 1 : -1));
            }
          } else if (points.length === 2) {
            const step = dy * scrollGain.gain(dx, dy, span, now);
            if (space === 0) scrollY = clamp(scrollY - step, -60, scrollLimit() + 60);
            velocity = velocity * 0.35 + (step / span) * 0.65;
          } else if (most < 2) {
            // A little give before the pointer follows, so a tap can't nudge it.
            if (slop) {
              slop = { x: slop.x + dx, y: slop.y + dy };
              if (Math.hypot(slop.x, slop.y) > 1.5) {
                dx = slop.x;
                dy = slop.y;
                slop = null;
              } else dx = dy = 0;
            }
            if (dx || dy) {
              const gain = pointerGain.gain(dx, dy, span, now);
              at = { x: clamp(at.x + dx * gain, 0, MAC.width - 4), y: clamp(at.y + dy * gain, 0, MAC.height - 4) };
            }
          }
          lastTime = now;
        }
      } else lastTime = now;
      last = c;
      most = Math.max(most, points.length);
    } else if (down.length) {
      if (most === 1 && now - began < 0.25 && moved < 12) click();
      if (most === 2 && Math.abs(velocity) >= 160 && now - lastTime < 0.07) coasting = true;
      tips.forEach((tip) => (tip.dataset.tip = "on"));
    }
    down = points;
  }

  // --- Played gestures ------------------------------------------------------

  function* rest(seconds: number): Play {
    for (let t = 0; t < seconds; t += TICK) yield [];
  }

  function path(reach: Point, bow: number, seconds: number) {
    const from = { x: PAD.width / 2 - reach.x / 2, y: PAD.height / 2 - reach.y / 2 };
    const length = Math.hypot(reach.x, reach.y) || 1;
    const ticks = Math.round(seconds / TICK);
    return Array.from({ length: ticks + 1 }, (_, i) => {
      const t = ease(i / ticks);
      const side = Math.sin(Math.PI * t) * bow;
      return { x: from.x + reach.x * t - (reach.y / length) * side, y: from.y + reach.y * t + (reach.x / length) * side };
    });
  }

  /** Finds the stroke whose accelerated motion ends exactly on `to`. */
  function* move(to: Point, seconds: number, bow = 14): Play {
    const goal = { x: to.x - at.x, y: to.y - at.y };
    let reach = { x: goal.x / 6, y: goal.y / 6 };
    for (let round = 0; round < 40; round++) {
      const gain = new Acceleration("pointer");
      const points = path(reach, bow, seconds);
      let held: Point | null = { x: 0, y: 0 };
      let lastMoved = 0;
      const sum = { x: 0, y: 0 };
      for (let i = 1; i < points.length; i++) {
        let dx = points[i].x - points[i - 1].x;
        let dy = points[i].y - points[i - 1].y;
        if (held) {
          held = { x: held.x + dx, y: held.y + dy };
          if (Math.hypot(held.x, held.y) <= 1.5) {
            lastMoved = i;
            continue;
          }
          dx = held.x;
          dy = held.y;
          held = null;
        }
        const g = gain.gain(dx, dy, (i - lastMoved) * TICK, i * TICK);
        lastMoved = i;
        sum.x += dx * g;
        sum.y += dy * g;
      }
      const off = { x: goal.x - sum.x, y: goal.y - sum.y };
      if (Math.hypot(off.x, off.y) < 0.5) break;
      const ratio = Math.hypot(sum.x, sum.y) / (Math.hypot(reach.x, reach.y) || 1);
      reach = { x: reach.x + (off.x / ratio) * 0.55, y: reach.y + (off.y / ratio) * 0.55 };
    }
    for (const p of path(reach, bow, seconds)) yield [p];
  }

  function* tap(): Play {
    const p = { x: PAD.width * 0.54, y: PAD.height * 0.52 };
    for (let t = 0; t < 0.09; t += TICK) yield [p];
  }

  function* drag(fingers: number, by: Point, seconds: number, flick = false): Play {
    const start = { x: PAD.width / 2 - by.x / 2, y: PAD.height / 2 - by.y / 2 };
    for (let t = 0; t <= seconds; t += TICK) {
      const k = flick ? (t / seconds) ** 1.7 : ease(t / seconds);
      yield Array.from({ length: fingers }, (_, i) => ({
        x: start.x + by.x * k + (i - (fingers - 1) / 2) * 62,
        y: start.y + by.y * k + (fingers === 3 && i === 1 ? -26 : i * -12),
      }));
    }
  }

  const GREAT_WAVE = { x: 92, y: 616 };
  const RED_FUJI = { x: 88, y: 654 };

  const gestures: (() => Play)[] = [
    function* () {
      if (space) goTo(0);
      yield* move({ x: 640, y: 560 }, 1.3, 26);
      yield* rest(0.25);
      yield* move({ x: 1180, y: 250 }, 0.42);
      yield* rest(0.3);
      yield* move({ x: 1080, y: 292 }, 0.9);
    },
    function* () {
      if (space) goTo(0);
      const other = tabs[1].hasAttribute("data-on") ? GREAT_WAVE : RED_FUJI;
      yield* move(other, 0.62, -18);
      yield* rest(0.22);
      yield* tap();
      yield* rest(0.5);
    },
    function* () {
      if (space) goTo(0);
      if (at.x < 230) {
        yield* move({ x: 820, y: 470 }, 0.55);
        yield* rest(0.2);
      }
      const up = scrollY > scrollLimit() / 2 ? 1 : -1;
      yield* drag(2, { x: 0, y: 120 * up }, 0.9);
      yield* rest(0.3);
      yield* drag(2, { x: 0, y: 170 * up }, 0.24, true);
      yield* rest(1.1);
    },
    function* () {
      yield* drag(3, { x: space ? 130 : -130, y: 0 }, 0.34);
      yield* rest(0.8);
      if (!space) return;
      yield* move({ x: at.x > 760 ? 420 : 1080, y: 560 }, 0.8);
      yield* rest(1.6);
      yield* drag(3, { x: 130, y: 0 }, 0.34);
      yield* rest(0.5);
    },
  ];

  let playing: Play | null = null;
  let index = -1;
  let auto = !still;
  let idleUntil = 0;

  function play(i: number) {
    index = i;
    playing = (function* () {
      yield* gestures[i]();
      yield* rest(0.55);
    })();
    buttons.forEach((b, j) => b.toggleAttribute("data-on", j === i));
  }

  buttons.forEach((button, i) =>
    button.addEventListener("click", () => {
      feed([], clock);
      auto = !still;
      play(i);
      wake();
    }),
  );

  // --- A visitor's own fingers ---------------------------------------------

  const held = new Map<number, Point>();
  const local = (e: PointerEvent) => {
    const box = pad.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * PAD.width, y: ((e.clientY - box.top) / box.height) * PAD.height };
  };
  const take = () => {
    if (playing) {
      down = [];
      playing = null;
    }
    buttons.forEach((b) => b.removeAttribute("data-on"));
    feed([...held.values()], clock);
    idleUntil = clock + 7;
    wake();
  };
  pad.addEventListener("pointerdown", (e) => {
    pad.setPointerCapture(e.pointerId);
    held.set(e.pointerId, local(e));
    take();
  });
  pad.addEventListener("pointermove", (e) => {
    if (!held.has(e.pointerId)) return;
    held.set(e.pointerId, local(e));
    take();
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    pad.addEventListener(type, (e) => {
      if (held.delete(e.pointerId)) take();
    });
  }

  // --- Frames ---------------------------------------------------------------

  const fingertips = [...root.querySelectorAll<HTMLElement>("[data-finger]")];
  let frame = 0;
  let previous = 0;
  let owed = 0;
  let quiet = 0;

  function draw(dt: number) {
    const contacts: Contact[] = down.map((p, id) => ({ id, ...p }));
    field.touch(contacts, clock);
    field.draw(clock, dt);
    const scale = screen.offsetWidth / MAC.width;
    cursor.style.transform = `translate(${at.x * scale}px, ${at.y * scale}px)`;
    page.style.transform = `translateY(${-scrollY * scale}px)`;
    select(scrollY > scrollLimit() / 2 ? 1 : 0);
    fingertips.forEach((tip, i) => {
      const p = playing ? down[i] : undefined;
      tip.style.opacity = p ? "1" : "0";
      if (p) {
        tip.style.left = `${(p.x / PAD.width) * 100}%`;
        tip.style.top = `${(p.y / PAD.height) * 100}%`;
      }
    });
  }

  function step(time: number) {
    const dt = Math.min((time - previous) / 1000, 1 / 20);
    previous = time;

    if (playing) {
      owed += dt;
      while (playing && owed >= TICK) {
        owed -= TICK;
        clock += TICK;
        const next = playing.next();
        if (next.done) {
          playing = null;
          feed([], clock);
          if (auto) play((index + 1) % gestures.length);
          else buttons.forEach((b) => b.removeAttribute("data-on"));
        } else feed(next.value, clock);
      }
    } else {
      clock += dt;
      if (auto && !held.size && clock > idleUntil) play((index + 1) % gestures.length);
    }

    if (coasting) {
      velocity *= Math.exp(-4.6 * dt);
      scrollY -= velocity * dt;
      if (Math.abs(velocity) < 10) coasting = false;
    }
    if (!down.length) {
      const edge = clamp(scrollY, 0, scrollLimit());
      if (edge !== scrollY) {
        scrollY += (edge - scrollY) * (1 - Math.exp(-12 * dt));
        velocity *= Math.exp(-14 * dt);
      }
    }
    draw(dt);

    quiet = playing || down.length || coasting ? 0 : quiet + dt;
    frame = auto || quiet < 3 ? requestAnimationFrame(step) : 0;
  }

  function wake() {
    quiet = 0;
    if (frame || !visible) return;
    previous = performance.now();
    frame = requestAnimationFrame(step);
  }

  let visible = false;
  const seen = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      frame = 0;
      if (visible) wake();
    },
    { threshold: 0.25 },
  );
  seen.observe(root);
  draw(0);

  return () => {
    seen.disconnect();
    cancelAnimationFrame(frame);
    hills.stop();
  };
}
