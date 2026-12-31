// The table, drawn in simple 3D on a canvas.
// This file is decoration. It is told who won each point and draws a rally
// that ends that way. It never decides a result.
import { ribbons } from "./numerals.js";

const HALF_L = 1.37, HALF_W = 0.7625, NET_H = 0.1525, FLOOR = -0.76;  // metres, Laws 2.1 and 2.2
const G = 8.6, BALL = 0.036;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (t) => t * t * (3 - 2 * t);

export class Arena {
  constructor(canvas, { reduced }) {
    this.c = canvas;
    this.x = canvas.getContext("2d");
    this.reduced = reduced;
    this.marks = [];
    this.streaks = [];
    this.trail = [];
    this.point = null;
    this.bats = [{ x: 0.1, y: -1.62, z: 0.16 }, { x: -0.1, y: 1.62, z: 0.16 }];
    this.sway = 0;
    this.visible = true;
    this.colors();
    this.setChances("52", "48");
    new ResizeObserver(() => { this.fit(); this.kick(); }).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); }).observe(canvas);
    this.fit();
  }

  /** Read the current theme's colours from the stylesheet. */
  colors() {
    const s = getComputedStyle(document.documentElement);
    const v = (n) => s.getPropertyValue(n).trim();
    this.k = { table: v("--table"), edge: v("--table-edge"), line: v("--paint"), you: v("--you"), them: v("--them-on-table"),
      batThem: v("--bat-them"), far: v("--paint-far"), shadow: v("--floor-shadow"), ball: v("--ball"), rim: v("--ball-rim"), leg: v("--leg") };
    this.kick();
  }

  setChances(you, them) {
    this.text = [you, them];
    const o = { side: !!this.side, height: this.side ? 0.9 : 0.98, cx: 0 };
    this.numerals = [ribbons(you, { ...o, cy: -0.69 }), ribbons(them, { ...o, cy: 0.69 })];
    this.kick();
  }

  fit() {
    const r = this.c.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
    this.dpr = dpr;
    const wide = r.width / r.height;
    const side = wide > 1.15;            // wide screens: seen from the side. Tall screens: from your end.
    this.yaw = side ? 1.3 : -0.2;
    this.pitch = side ? 0.8 : 0.86;
    if (side !== this.side) { this.side = side; this.setChances(...this.text); }
    this.F = 1; this.ox = 0; this.oy = 0;
    this.camera(0);
    const box = [];
    for (const x of [-HALF_W - 0.1, HALF_W + 0.1]) for (const y of [-1.66, 1.62]) for (const z of [-0.12, 0.34]) box.push(this.p(x, y, z));
    const xs = box.map((b) => b[0]), ys = box.map((b) => b[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    this.F = Math.min(this.w / (x1 - x0), this.h / (y1 - y0)) * 0.97;
    this.ox = this.w / 2 - (this.F * (x0 + x1)) / 2;
    this.oy = this.h / 2 - (this.F * (y0 + y1)) / 2;
  }

  camera(sway) {
    const a = this.yaw + sway, b = this.pitch, D = 4.6;
    const cam = [D * Math.sin(a) * Math.cos(b), -D * Math.cos(a) * Math.cos(b), D * Math.sin(b)];
    const f = cam.map((v) => -v / D);
    const rl = Math.hypot(f[1], f[0]);
    const r = [f[1] / rl, -f[0] / rl, 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    this.cam = { cam, f, r, u };
  }

  /** World point to screen: [x, y, size of one metre]. */
  p(x, y, z = 0) {
    const { cam, f, r, u } = this.cam;
    const a = x - cam[0], b = y - cam[1], c = z - cam[2];
    const depth = a * f[0] + b * f[1] + c * f[2];
    const s = this.F / depth;
    return [this.ox + (a * r[0] + b * r[1] + c * r[2]) * s, this.oy - (a * u[0] + b * u[1] + c * u[2]) * s, s];
  }

  // ---- rallies ---------------------------------------------------------

  /** Build a rally. side -1 is you (near), +1 is the opponent (far). */
  rally(server, youWin, maxStrokes) {
    const winner = youWin ? -1 : 1;
    const error = Math.random() < 0.62;
    const last = error ? -winner : winner;
    let n = 1 + Math.floor(Math.random() * maxStrokes);
    if ((n % 2 === 1 ? server : -server) !== last) n += 1;
    const segs = [], hits = { [-1]: [], [1]: [] };
    let t = 0, mark = null;
    const fly = (from, vel, dur, who) => {
      segs.push({ t0: t, dur, from, vel, who });
      t += dur;
      return [from[0] + vel[0] * dur, from[1] + vel[1] * dur, from[2] + vel[2] * dur - (G * dur * dur) / 2];
    };
    const aim = (from, to, speed) => {
      const dur = Math.hypot(to[0] - from[0], to[1] - from[1]) / speed;
      return [[(to[0] - from[0]) / dur, (to[1] - from[1]) / dur, (to[2] - from[2]) / dur + (G * dur) / 2], dur];
    };
    let at = [rand(-0.45, 0.45), server * 1.52, 0.2];
    let who = server;
    for (let i = 1; i <= n; i++) {
      hits[who].push({ t, x: at[0], y: at[1], z: at[2] });
      const pace = rand(3.7, 4.5) + Math.min(0.9, i * 0.12);
      const end = i === n;
      if (end && error) {
        if (Math.random() < 0.5 || i === 1) {                       // into the net
          const [v, d] = aim(at, [at[0] * 0.6 + rand(-0.2, 0.2), who * 0.02, rand(0.05, 0.12)], pace);
          let q = fly(at, v, d, who);
          const fall = Math.sqrt((2 * q[2]) / G);
          q = fly(q, [0.1, who * 0.55, 0], fall, who);
          q[2] = 0; mark = [q[0], q[1]];
          q = fly(q, [0.08, who * 0.4, 0.7], 0.163, who); q[2] = 0;
          fly(q, [0.05, who * 0.3, 0.35], 0.08, who);
        } else {                                                    // long
          const [v, d] = aim(at, [rand(-0.7, 0.7), -who * (HALF_L + 0.1), rand(0.14, 0.3)], pace * 1.12);
          const q = fly(at, v, d, who);
          mark = [clamp(q[0], -HALF_W, HALF_W), -who * (HALF_L - 0.03)];
          fly(q, [v[0], v[1], v[2] - G * d], 0.3, who);
        }
        break;
      }
      let vz;
      if (i === 1) {                                                // a serve bounces on both sides
        const own = [at[0] * 0.8, who * rand(0.92, 1.12), 0];
        const [v, d] = aim(at, own, 3.4);
        const q = fly(at, v, d, who); q[2] = 0;
        at = q;
      }
      const wide = end ? 0.68 : 0.55;
      const to = [clamp(rand(-wide, wide), -0.72, 0.72), -who * rand(end ? 0.7 : 0.55, 1.2), 0];
      const [v, d] = aim(at, to, end ? pace * 1.25 : pace);
      const q = fly(at, v, d, who); q[2] = 0;
      vz = Math.abs(v[2] - G * d) * 0.8;
      mark = [q[0], q[1]];
      const go = [v[0] * 0.82, v[1] * 0.82, vz];
      const reach = -who * (HALF_L + rand(0.12, 0.34));
      const dur = (reach - q[1]) / go[1];
      if (end) {                                                    // a winner, never reached
        fly(q, go, dur + 0.22, who);
        hits[-who].push({ t: t - 0.2, x: clamp(q[0] + go[0] * dur + (q[0] > 0 ? -0.42 : 0.42), -0.9, 0.9), y: reach, z: 0.2, miss: true });
        break;
      }
      at = fly(q, go, dur, who);
      at[2] = clamp(at[2], 0.08, 0.5);
      who = -who;
    }
    return { segs, hits, end: t, mark, youWin };
  }

  /** Play one point. Resolves when the ball is dead. */
  play({ server, youWin, rate = 1, strokes = 5 }) {
    const pt = this.rally(server, youWin, strokes);
    if (this.reduced) { this.addMark(pt); this.kick(); return Promise.resolve(); }
    return new Promise((done) => {
      this.finish?.();
      this.point = { ...pt, clock: 0, rate, start: this.bats.map((b) => ({ ...b })) };
      this.finish = () => { this.finish = null; this.addMark(pt); this.point = null; done(); };
      this.kick();
    });
  }

  /** A fast point: one streak of light, no waiting. */
  streak({ server, youWin }) {
    const pt = this.rally(server, youWin, 2);
    this.addMark(pt);
    if (!this.reduced) {
      const path = [];
      const tail = pt.segs.slice(-3);
      for (const s of tail) for (let i = 0; i <= 10; i++) path.push(this.at(s, (s.dur * i) / 10));
      this.streaks.push({ path, born: performance.now(), you: youWin });
      if (this.streaks.length > 9) this.streaks.shift();
    }
    this.kick();
  }

  addMark(pt) { if (pt.mark) this.marks.push({ x: pt.mark[0], y: pt.mark[1], you: pt.youWin }); }
  clear() { this.marks = []; this.streaks = []; this.trail = []; this.kick(); }
  skip() { this.finish?.(); this.trail = []; }

  at(s, dt) { return [s.from[0] + s.vel[0] * dt, s.from[1] + s.vel[1] * dt, s.from[2] + s.vel[2] * dt - (G * dt * dt) / 2]; }

  // ---- drawing ---------------------------------------------------------

  kick() {
    if (!this.raf && this.numerals) { this.last = 0; this.raf = requestAnimationFrame((t) => this.frame(t)); }
  }

  frame(now) {
    this.raf = 0;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    const busy = this.point || this.streaks.length;
    if (busy && !this.reduced) this.sway += dt;
    this.camera(this.reduced ? 0 : Math.sin(this.sway * 0.35) * 0.07);
    let ball = null, who = 0;
    if (this.point) {
      const pt = this.point;
      pt.clock += dt * pt.rate;
      const t = pt.clock;
      const seg = pt.segs.findLast((s) => s.t0 <= t) || pt.segs[0];
      if (t < pt.end) {
        ball = this.at(seg, t - seg.t0); who = seg.who;
      }
      // The trail is worked out from the flight itself, so it looks the same at any frame rate.
      this.trail = [];
      for (let i = 1; i <= 15; i++) {
        const back = t - i * 0.022;
        if (back < 0 || back > pt.end) continue;
        const s = pt.segs.findLast((q) => q.t0 <= back);
        this.trail.push({ p: this.at(s, back - s.t0), age: i / 16, who: s.who });
      }
      for (const [i, side] of [[0, -1], [1, 1]]) this.bats[i] = this.bat(pt, side, t, pt.start[i]);
      if (t > pt.end + 0.33) this.finish();
    }
    else this.trail = [];
    this.streaks = this.streaks.filter((q) => now - q.born < 620);
    this.draw(now, ball, who);
    if (this.visible && !document.hidden && (this.point || this.streaks.length)) {
      this.raf = requestAnimationFrame((t) => this.frame(t));
    } else if (this.point && (!this.visible || document.hidden)) {
      this.finish();       // do not leave a point hanging off screen
    }
  }

  bat(pt, side, t, start) {
    const list = [{ t: 0, ...start }, ...pt.hits[side]];
    let i = 0;
    while (i < list.length - 1 && list[i + 1].t <= t) i++;
    const a = list[i], b = list[i + 1];
    if (!b) {
      const home = { x: a.x * 0.5, y: side * 1.62, z: 0.16 }, k = ease(clamp((t - a.t) / 0.5, 0, 1));
      return { x: a.x + (home.x - a.x) * k, y: a.y + (home.y - a.y) * k, z: a.z + (home.z - a.z) * k };
    }
    const k = ease(clamp((t - a.t) / Math.max(0.05, b.t - a.t), 0, 1));
    const swing = Math.sin(clamp((t - a.t) / 0.22, 0, 1) * Math.PI) * 0.12 * (i ? 1 : 0);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - side * swing, z: a.z + (b.z - a.z) * k + swing * 0.5 };
  }

  poly(points, fill) {
    const x = this.x;
    x.beginPath();
    points.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
    x.fillStyle = fill;
    x.fill();
  }
  quad(x0, y0, x1, y1, z, fill) { this.poly([this.p(x0, y0, z), this.p(x1, y0, z), this.p(x1, y1, z), this.p(x0, y1, z)], fill); }

  draw(now, ball, who) {
    const { x, k } = this;
    if (!this.w) return;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    x.clearRect(0, 0, this.w, this.h);
    // shadow on the floor, legs, table top
    x.globalAlpha = 1;
    this.quad(-HALF_W, -HALF_L, HALF_W, HALF_L, FLOOR * 0.55, k.shadow);
    x.lineCap = "round";
    for (const y of [-0.95, 0.95]) for (const a of [-0.55, 0.55]) {
      const t = this.p(a, y, 0), b = this.p(a, y, FLOOR * 0.55);
      x.strokeStyle = k.leg; x.lineWidth = 0.03 * t[2]; x.beginPath(); x.moveTo(t[0], t[1]); x.lineTo(b[0], b[1]); x.stroke();
    }
    const th = -0.045;
    for (const [a, b, c, d] of [[-HALF_W, -HALF_L, HALF_W, -HALF_L], [HALF_W, -HALF_L, HALF_W, HALF_L], [-HALF_W, -HALF_L, -HALF_W, HALF_L]])
      this.poly([this.p(a, b, 0), this.p(c, d, 0), this.p(c, d, th), this.p(a, b, th)], k.edge);
    this.quad(-HALF_W, -HALF_L, HALF_W, HALF_L, 0, k.table);
    // painted lines: 20 mm at the edges, 3 mm in the center (Law 2.1), drawn a little wider to read on screen
    const L = 0.028;
    this.quad(-HALF_W, -HALF_L, -HALF_W + L, HALF_L, 0, k.line);
    this.quad(HALF_W - L, -HALF_L, HALF_W, HALF_L, 0, k.line);
    this.quad(-HALF_W, -HALF_L, HALF_W, -HALF_L + L, 0, k.line);
    this.quad(-HALF_W, HALF_L - L, HALF_W, HALF_L, 0, k.line);
    x.globalAlpha = 0.35;
    this.quad(-0.004, -HALF_L, 0.004, HALF_L, 0, k.line);
    // painted numerals
    this.numerals.forEach((set, i) => {
      x.globalAlpha = 1;
      for (const r of set) this.poly(r.map(([a, b]) => this.p(a, b, 0)), i ? k.far : k.line);
    });
    // where each point ended
    for (const m of this.marks) {
      const [a, b, s] = this.p(m.x, m.y, 0);
      const r = Math.max(2.4, 0.02 * s);
      x.globalAlpha = 0.92;
      x.beginPath(); x.ellipse(a, b, r, r * 0.72, 0, 0, 7);
      x.fillStyle = m.you ? k.you : k.them; x.fill();
      x.lineWidth = 1; x.strokeStyle = k.table; x.stroke();
    }
    x.globalAlpha = 1;
    // fast points as streaks
    const streaks = (far) => {
      for (const s of this.streaks) {
        const age = (now - s.born) / 620;
        x.strokeStyle = s.you ? k.you : k.them;
        x.lineCap = "butt";                       // round ends would overlap and show as beads
        for (let i = 1; i < s.path.length; i++) {
          if (s.path[i][1] > 0 !== far) continue;
          const a = this.p(...s.path[i - 1]), b = this.p(...s.path[i]);
          x.globalAlpha = clamp((1 - age) * (0.25 + (0.75 * i) / s.path.length), 0, 1);
          x.lineWidth = 0.028 * a[2];
          x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
        }
      }
      x.globalAlpha = 1;
    };
    const flight = (far) => {
      for (const q of this.trail) {
        if (q.p[1] > 0 !== far) continue;
        const { age } = q, [a, b, s] = this.p(...q.p);
        x.globalAlpha = 0.6 * (1 - age) ** 1.3;
        x.fillStyle = q.who < 0 ? k.you : k.them;
        x.beginPath(); x.arc(a, b, BALL * s * (1 - age * 0.45), 0, 7); x.fill();
      }
      x.globalAlpha = 1;
      if (ball && ball[1] > 0 === far) {
        const [a, b, s] = this.p(...ball), r = BALL * s * 1.08;
        x.fillStyle = k.ball; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill();
        x.lineWidth = 1.2; x.strokeStyle = k.rim; x.stroke();
      }
    };
    if (ball) {
      const on = Math.abs(ball[0]) < HALF_W && Math.abs(ball[1]) < HALF_L && ball[2] > -0.02;
      const [a, b, s] = this.p(ball[0], ball[1], on ? 0 : FLOOR * 0.55), r = BALL * s;
      x.globalAlpha = clamp(0.42 - ball[2] * 0.4, 0.08, 0.42);
      x.fillStyle = "#04121b"; x.beginPath(); x.ellipse(a, b, r * 1.1, r * 0.75, 0, 0, 7); x.fill();
      x.globalAlpha = 1;
    }
    this.drawBat(this.bats[1], k.batThem);
    streaks(true); flight(true);
    this.net();
    streaks(false); flight(false);
    this.drawBat(this.bats[0], k.you);
  }

  net() {
    const { x, k } = this, W = HALF_W + 0.1525;
    x.strokeStyle = k.line;
    x.lineWidth = 1;
    x.globalAlpha = 0.32;
    x.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = -W + (2 * W * i) / 44, t = this.p(a, 0, NET_H), b = this.p(a, 0, 0.004);
      x.moveTo(t[0], t[1]); x.lineTo(b[0], b[1]);
    }
    for (let j = 1; j < 5; j++) {
      const a = this.p(-W, 0, (NET_H * j) / 5), b = this.p(W, 0, (NET_H * j) / 5);
      x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]);
    }
    x.stroke();
    x.globalAlpha = 1;
    const a = this.p(-W, 0, NET_H), b = this.p(W, 0, NET_H);
    x.lineWidth = Math.max(2, 0.017 * a[2]); x.lineCap = "butt";
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
    x.strokeStyle = k.leg; x.lineWidth = Math.max(2, 0.02 * a[2]);
    for (const s of [-W, W]) { const t = this.p(s, 0, NET_H + 0.01), q = this.p(s, 0, -0.02); x.beginPath(); x.moveTo(t[0], t[1]); x.lineTo(q[0], q[1]); x.stroke(); }
  }

  drawBat(b, color) {
    const { x } = this, [a, c, s] = this.p(b.x, b.y, b.z), r = 0.1 * s;
    x.save();
    x.translate(a, c); x.rotate(clamp(b.x * 0.9, -0.8, 0.8));
    x.fillStyle = "#b98a56"; x.fillRect(-r * 0.2, r * 0.75, r * 0.4, r * 0.95);
    x.fillStyle = color; x.beginPath(); x.ellipse(0, 0, r * 0.95, r, 0, 0, 7); x.fill();
    x.lineWidth = 1.5; x.strokeStyle = this.k.rim; x.stroke();
    x.restore();
  }
}
