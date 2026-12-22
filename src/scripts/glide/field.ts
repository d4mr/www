/**
 * Glide's touch surface: a WebGL port of TouchField.swift and TouchField.msl
 * from the iPhone app. Every dot is a mass on a spring, and fingers push them
 * around and heat them up. Units are millimetres on the glass; the constants
 * are the app's own.
 */

export interface Contact {
  id: number;
  x: number;
  y: number;
}

interface Finger {
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  seen: number;
  began: number;
  ox: number;
  oy: number;
  travel: number;
}

interface Ripple {
  x: number;
  y: number;
  color: number[];
  birth: number;
}

const POINTS_PER_MM = 6;
const SPACING = 2.6;
const PALETTE = [
  [0.36, 0.72, 1.0],
  [1.0, 0.44, 0.74],
  [1.0, 0.74, 0.34],
  [0.44, 0.94, 0.66],
  [0.7, 0.56, 1.0],
];
// A normal fingertip, which the app reads as a middling tap.
const STRENGTH = 0.57;
const LIFETIME = 0.45 + 0.5 * STRENGTH;
const REACH = 12 + 68 * STRENGTH;
const STRIDE = 7;

const VERTEX = `#version 300 es
layout(location=0) in vec2 rest;
layout(location=1) in vec2 offset;
layout(location=2) in vec3 heat;
uniform vec2 size;
uniform float pixelsPerPoint;
out vec2 local;
flat out vec4 coreColor;
flat out vec4 glowColor;
flat out vec4 glowShape;
flat out float edge;
void main() {
  float peak = max(max(heat.r, heat.g), heat.b);
  float lit = min(peak, 1.0);
  vec3 hue = peak > 0.001 ? heat / peak : vec3(1.0);
  float hot = lit * lit;
  float glow = lit > 0.0 ? pow(lit, 1.3) : 0.0;
  vec3 tint = mix(vec3(1.0), hue, min(lit * 1.8, 1.0) * (1.0 - 0.6 * hot));
  float opacity = mix(0.17, 1.0, lit);
  float radius = (0.25 + 0.29 * lit) * 6.0;
  float extent = glow > 0.004 ? 7.0 : 1.4;
  local = vec2((gl_VertexID & 1) == 1 ? 1.0 : -1.0, (gl_VertexID & 2) == 2 ? 1.0 : -1.0) * extent;
  vec2 ndc = ((rest + offset) * 6.0 + local * radius) / size * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  coreColor = vec4(tint * (opacity + 0.6 * hot), opacity);
  glowColor = vec4(hue, 0.5);
  glowShape = vec4(0.42 * glow, 0.18, 0.06 * glow, 0.04);
  edge = 1.0 / max(radius * pixelsPerPoint, 0.001);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 local;
flat in vec4 coreColor;
flat in vec4 glowColor;
flat in vec4 glowShape;
flat in float edge;
out vec4 color;
void main() {
  float d = length(local);
  float core = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, d);
  float glow = glowShape.x * exp(-d * d * glowShape.y) + glowShape.z * exp(-d * d * glowShape.w);
  color = vec4(coreColor.rgb * core + glowColor.rgb * glow, clamp(core * coreColor.a + glow * glowColor.a, 0.0, 1.0));
}`;

export class TouchField {
  private gl: WebGL2RenderingContext | null;
  private dots = new Float32Array(0);
  private velocity = new Float32Array(0);
  private count = 0;
  private fingers = new Map<number, Finger>();
  private ripples: Ripple[] = [];
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  /** `width` and `height` are the panel's size in iPhone points. */
  constructor(
    private canvas: HTMLCanvasElement,
    private width: number,
    private height: number,
    cornerRadius: number,
    private still: boolean,
  ) {
    const gl = (this.gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false }));
    if (!gl) return;

    const w = width / POINTS_PER_MM;
    const h = height / POINTS_PER_MM;
    const r = cornerRadius / POINTS_PER_MM;
    const columns = Math.floor(w / SPACING);
    const rows = Math.floor(h / SPACING);
    const rest: number[] = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = ((column + 0.5) * w) / columns;
        const y = ((row + 0.5) * h) / rows;
        const cx = Math.min(Math.max(x, r), w - r);
        const cy = Math.min(Math.max(y, r), h - r);
        if (Math.hypot(x - cx, y - cy) <= r - 0.75) rest.push(x, y);
      }
    }
    this.count = rest.length / 2;
    this.dots = new Float32Array(this.count * STRIDE);
    this.velocity = new Float32Array(this.count * 2);
    for (let i = 0; i < this.count; i++) {
      this.dots[i * STRIDE] = rest[i * 2];
      this.dots[i * STRIDE + 1] = rest[i * 2 + 1];
    }

    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      this.gl = null;
      return;
    }
    gl.useProgram(program);
    this.uniforms = {
      size: gl.getUniformLocation(program, "size"),
      pixelsPerPoint: gl.getUniformLocation(program, "pixelsPerPoint"),
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.dots.byteLength, gl.DYNAMIC_DRAW);
    for (const [location, length, start] of [
      [0, 2, 0],
      [1, 2, 2],
      [2, 3, 4],
    ]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, length, gl.FLOAT, false, STRIDE * 4, start * 4);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Every finger on the glass now, in iPhone points. Missing ids have lifted. */
  touch(contacts: Contact[], now: number) {
    for (const c of contacts) {
      const x = c.x / POINTS_PER_MM;
      const y = c.y / POINTS_PER_MM;
      const f = this.fingers.get(c.id);
      if (!f) {
        const used = new Set([...this.fingers.values()].map((o) => o.slot));
        let slot = 0;
        while (used.has(slot)) slot++;
        this.fingers.set(c.id, { slot, x, y, vx: 0, vy: 0, seen: now, began: now, ox: x, oy: y, travel: 0 });
        continue;
      }
      const elapsed = now - f.seen;
      if (elapsed > 0.001) {
        const k = Math.min(1, 40 * elapsed);
        f.vx += ((x - f.x) / elapsed - f.vx) * k;
        f.vy += ((y - f.y) / elapsed - f.vy) * k;
        f.seen = now;
      }
      f.x = x;
      f.y = y;
      f.travel = Math.max(f.travel, Math.hypot(x - f.ox, y - f.oy));
    }
    const present = new Set(contacts.map((c) => c.id));
    for (const [id, f] of this.fingers) {
      if (present.has(id)) continue;
      if (now - f.began < 0.28 && f.travel < 2.5) {
        this.ripples.push({ x: f.ox, y: f.oy, color: PALETTE[f.slot % PALETTE.length], birth: now });
      }
      this.fingers.delete(id);
    }
  }

  draw(now: number, dt: number) {
    const { gl, dots, velocity } = this;
    if (!gl) return;
    this.ripples = this.ripples.filter((r) => now - r.birth <= LIFETIME);
    const ripples = this.ripples.map((r) => {
      const left = Math.max(0, 1 - (now - r.birth) / LIFETIME);
      return { ...r, radius: 2 + (REACH - 2) * (1 - left * left), amplitude: (0.35 + 0.65 * STRENGTH) * left * left };
    });
    const fingers = [...this.fingers.values()].map((f) => {
      // A finger that has stopped reports nothing, so let its speed die away.
      if (now - f.seen > 0.03) {
        f.vx *= 0.8;
        f.vy *= 0.8;
      }
      const speed = Math.hypot(f.vx, f.vy);
      const fast = Math.min(speed / 160, 1);
      const glow = 6 + 2.5 * fast;
      const limit = speed > 400 ? 400 / speed : 1;
      return { ...f, vx: f.vx * limit, vy: f.vy * limit, glow: glow * glow, bright: 0.9 + 0.3 * fast, color: PALETTE[f.slot % PALETTE.length] };
    });
    const rise = 1 - Math.exp(-dt / 0.04);
    const fall = 1 - Math.exp(-dt / 0.55);
    const steps = Math.max(1, Math.ceil(dt * 240));
    const step = dt / steps;

    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      const px = dots[o] + dots[o + 2];
      const py = dots[o + 1] + dots[o + 3];
      let fx = 0;
      let fy = 0;
      const target = [0, 0, 0];
      for (const f of fingers) {
        const dx = px - f.x;
        const dy = py - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 900) continue;
        const d = Math.sqrt(d2);
        if (d > 0.01) {
          const push = (140 * Math.exp(-d2 / 42)) / d;
          fx += dx * push;
          fy += dy * push;
        }
        const drag = Math.exp(-d2 / 100);
        fx += f.vx * drag;
        fy += f.vy * drag;
        const light = Math.exp(-d2 / f.glow) * f.bright;
        for (let c = 0; c < 3; c++) target[c] += f.color[c] * light;
      }
      for (const r of ripples) {
        const dx = px - r.x;
        const dy = py - r.y;
        const d = Math.hypot(dx, dy);
        const band = (d - r.radius) / 2.4;
        if (Math.abs(band) >= 3) continue;
        const strength = Math.exp(-band * band) * r.amplitude;
        if (d > 0.01) {
          fx += (dx / d) * 200 * strength;
          fy += (dy / d) * 200 * strength;
        }
        for (let c = 0; c < 3; c++) target[c] += r.color[c] * 0.4 * strength;
      }
      for (let c = 0; c < 3; c++) {
        const heat = dots[o + 4 + c];
        const next = heat + (target[c] - heat) * (target[c] > heat ? rise : fall);
        dots[o + 4 + c] = next < 0.0005 ? 0 : next;
      }
      if (this.still) continue;
      let ox = dots[o + 2];
      let oy = dots[o + 3];
      let vx = velocity[i * 2];
      let vy = velocity[i * 2 + 1];
      for (let s = 0; s < steps; s++) {
        vx += (fx - ox * 160 - vx * 10.5) * step;
        vy += (fy - oy * 160 - vy * 10.5) * step;
        ox += vx * step;
        oy += vy * step;
      }
      const far = Math.hypot(ox, oy);
      if (far > 3.5) {
        ox *= 3.5 / far;
        oy *= 3.5 / far;
      }
      dots[o + 2] = ox;
      dots[o + 3] = oy;
      velocity[i * 2] = vx;
      velocity[i * 2 + 1] = vy;
    }

    const scale = Math.min(devicePixelRatio || 1, 3);
    const w = Math.round(this.canvas.clientWidth * scale);
    const h = Math.round(this.canvas.clientHeight * scale);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(this.uniforms.size, this.width, this.height);
    gl.uniform1f(this.uniforms.pixelsPerPoint, w / this.width);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, dots);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
  }
}
