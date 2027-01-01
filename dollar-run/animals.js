// Animals: a four-legged body that becomes a dog or a cat, and birds.
// They face +z like the people. Every skeleton has at most twenty joints.
"use strict";

const Animals = (() => {
  const { V, M, KIND, Shape } = GL;

  // ------------------------------------------------------------- dogs and cats
  const DOG = { hip: 0.50, long: 0.52, deep: 0.115, wide: 0.088, neck: 0.20, head: 0.098, muzzle: 0.078, leg: 0.036, tail: 0.34, ears: "drop", fur: 0.022, back: "#b9803f", belly: "#e6c48f", paw: "#e6c48f", nose: "#1b1512", eyes: "#3d2413", scale: 1 };
  const CAT = { hip: 0.255, long: 0.29, deep: 0.062, wide: 0.050, neck: 0.085, head: 0.060, muzzle: 0.024, leg: 0.020, tail: 0.30, ears: "point", fur: 0.010, back: "#c9762e", belly: "#f3e3cb", paw: "#f6efe2", nose: "#c9746a", eyes: "#7fa33a", stripes: true, scale: 1, cat: true };

  function bones(o) {
    const h = o.hip, l = o.long, front = l * 0.42, back = -l * 0.5, head = [0, h + o.deep * 0.5 + o.neck * 0.86, front + o.neck * 0.72];
    const list = [["root", -1, 0, h, back], ["chest", 0, 0, h, 0], ["neck", 1, 0, h + o.deep * 0.35, front], ["head", 2, ...head], ["jaw", 3, 0, head[1] - o.head * 0.35, head[2] + o.head * 0.45], ["earL", 3, o.head * 0.62, head[1] + o.head * 0.62, head[2] - o.head * 0.1], ["earR", 3, -o.head * 0.62, head[1] + o.head * 0.62, head[2] - o.head * 0.1],
      ["tail1", 0, 0, h + o.deep * 0.55, back - o.deep * 0.7], ["tail2", 7, 0, h + o.deep * 0.55 + o.tail * 0.28, back - o.deep * 0.7 - o.tail * 0.22], ["tail3", 8, 0, h + o.deep * 0.55 + o.tail * 0.62, back - o.deep * 0.7 - o.tail * 0.34]];
    for (const [name, x, z, from, parent] of [["FL", 1, front - 0.02, 0.86, 1], ["FR", -1, front - 0.02, 0.86, 1], ["BL", 1, back + 0.01, 0.92, 0], ["BR", -1, back + 0.01, 0.92, 0]]) { const n = list.length; list.push([name, parent, x * o.wide * 0.72, h * from, z], [name + "2", n, x * o.wide * 0.74, h * 0.46, z + (name[0] === "B" ? -0.035 * h / 0.5 : 0)]); }
    list.push(["lids", 3, 0, head[1] + o.head * 0.22, head[2] + o.head * 0.55]);
    return list;
  }

  function fourLegs(kind = {}) {
    const o = { ...(kind.cat ? CAT : DOG), ...kind }, joints = bones(o), B = Object.fromEntries(joints.map(([n], i) => [n, i])), J = (n) => joints[B[n]].slice(2), s = new Shape();
    const h = o.hip, l = o.long, back = GL.color(o.back), belly = GL.color(o.belly), front = l * 0.42, rear = -l * 0.5, from = s.index.length, P = 18;
    const patch = o.patch && GL.color(o.patch);
    const coat = (p) => { // the color at a place of the body
      const low = Math.max(0, Math.min(1, (h - 0.15 * o.deep - p[1]) / (o.deep * 0.9))); let c = V.mix(back, belly, p[1] > h * 0.55 ? low : 0);
      if (o.stripes) { const w = Math.sin(p[2] * 95 + Math.sin(p[1] * 60) * 1.2); if (w > 0.25 && low < 0.6) c = V.mul(c, 0.55); }
      if (patch) { const w = Math.sin(p[0] * 21 + 1.3) + Math.sin(p[2] * 13 + 0.4) + Math.sin(p[1] * 17 + 2); if (w > 0.75) c = patch; }
      return c;
    };
    const tube = (rows, parts = P) => s.skin(rows.map(({ at, r, w = r, side = [1, 0, 0], up = [0, 1, 0], b, c }) => { const p = Array.from({ length: parts }, (_, i) => { const a = -i / parts * Math.PI * 2; return V.add(at, V.add(V.mul(side, Math.cos(a) * w), V.mul(up, Math.sin(a) * r))); }); return { p, c: c ? c : (i) => coat(p[i]), b }; }), KIND.cloth);
    // the trunk, from the tail to the neck
    const d = o.deep, w = o.wide, mixB = (a, b, t) => [B[a], B[b], Math.max(0, Math.min(1, t))];
    const head = J("head"), nk = J("neck");
    tube([
      [rear - d * 0.95, 0.10, 0.35, 0.42], [rear - d * 0.7, 0.12, 0.72, 0.80], [rear - d * 0.2, 0.08, 0.95, 1.0], [rear + l * 0.22, 0.02, 0.92, 0.95], [rear + l * 0.45, 0.02, 0.86, 0.94], [0.06 * l, -0.04, 0.98, 1.0], [front * 0.55, -0.08, 1.10, 1.06], [front * 0.95, -0.02, 1.08, 1.0], [front + d * 0.45, 0.10, 0.86, 0.80],
    ].map(([z, y, r, k]) => ({ at: [0, h + y * d, z], r: d * r, w: w * k, side: [-1, 0, 0], b: mixB("root", "chest", (z - rear) / (l * 0.6)) })), 24);
    // the neck, rising to the head
    { const a = [0, h + d * 0.15, front + d * 0.05], e = [0, head[1] - o.head * 0.15, head[2] - o.head * 0.25], dir = V.unit(V.sub(e, a)), up = V.unit(V.cross(dir, [1, 0, 0])); tube([0, 0.3, 0.6, 0.85, 1].map((f) => ({ at: V.mix(a, e, f), r: (d * 0.86 + (o.head * 0.72 - d * 0.86) * f) * (f ? 1 : 0.72), w: (w * 0.92 + (o.head * 0.68 - w * 0.92) * f) * (f ? 1 : 0.72), up: V.mul(up, -1), b: f < 0.5 ? mixB("chest", "neck", f * 2.2) : mixB("neck", "head", (f - 0.55) * 2) }))); }
    // the head: a round skull and a muzzle
    s.bones = [B.head, 0, 0]; const H = o.head, tone = (q) => { const p = [head[0] + q[0] * H, head[1] + q[1] * H, head[2] + q[2] * H]; let c = V.mix(back, belly, Math.max(0, Math.min(1, -q[1] * 1.3 + (o.blaze ? 1.4 * Math.max(0, 1 - Math.abs(q[0]) * 5) : 0)))); if (o.stripes && q[1] > 0.3 && Math.sin(q[0] * 19) > 0.35) c = V.mul(c, 0.55); if (patch && q[0] > 0.12 && q[1] > -0.2) c = patch; return c; };
    s.ball(head[0], head[1], head[2], H * 0.92, H * 0.88, H * 0.98, tone, KIND.cloth, 22);
    const mz = o.muzzle, my = head[1] - H * 0.26, mc = o.muzzleColor ? GL.color(o.muzzleColor) : belly;
    s.ball(0, my, head[2] + H * 0.72 + mz * 0.30, H * (o.cat ? 0.50 : 0.46), H * 0.40, H * 0.35 + mz * 0.62, (q) => V.mix(back, mc, Math.min(1, 0.45 + q[2] * 0.6 - q[1] * 0.5)), KIND.cloth, 18);
    for (const x of [-1, 1]) s.ball(x * H * 0.17, my - H * 0.08, head[2] + H * 0.92 + mz * 0.72, H * 0.21, H * 0.20, H * 0.21, mc, KIND.cloth, 12);
    s.bones = [B.jaw, 0, 0]; s.ball(0, my - H * 0.32, head[2] + H * 0.72 + mz * 0.34, H * 0.30, H * 0.13, H * 0.22 + mz * 0.55, mc, KIND.cloth, 14);
    // legs
    for (const [n, x, z] of [["FL", 1, front - 0.02], ["FR", -1, front - 0.02], ["BL", 1, rear + 0.01], ["BR", -1, rear + 0.01]]) {
      const hind = n[0] === "B", g = o.leg, X = x * w * 0.70, k = h / 0.5, foot = GL.color(o.paw);
      const rows = hind ? [[1.10, 0.02, 0.5, 0.9], [1.05, 0.02, 1.35, 2.0], [0.96, 0.02, 1.75, 2.55], [0.80, 0.02, 1.75, 2.35], [0.62, 0.0, 1.2, 1.6], [0.47, -0.035, 0.92, 1.05], [0.36, -0.045, 0.80, 0.85], [0.20, -0.025, 0.78, 0.82], [0.06, 0.0, 0.85, 1.0]] : [[1.12, 0.0, 0.35, 0.7], [1.06, 0.0, 1.0, 1.5], [0.96, 0.0, 1.45, 2.0], [0.80, 0.0, 1.35, 1.75], [0.62, -0.005, 1.05, 1.2], [0.47, -0.01, 0.95, 1.0], [0.30, -0.004, 0.82, 0.84], [0.14, 0.0, 0.80, 0.82], [0.06, 0.004, 0.88, 1.0]];
      tube(rows.map(([y, dz, a, b]) => ({ at: [X, h * y, z + dz * k], r: g * b, w: g * a, up: [0, 0, 1], b: y > 0.75 ? mixB(hind ? "root" : "chest", n, 1 - (y - 0.78) / 0.3) : mixB(n, n + "2", (0.56 - y) / 0.16), c: y < 0.25 ? foot : V.mix(back, belly, hind ? 0.12 : 0.25) })).reverse(), 12);
      s.bones = [B[n + "2"], 0, 0]; s.ball(X, h * 0.045, z + g * 0.42, g * 1.12, h * 0.045, g * 1.55, foot, KIND.cloth, 12);
    }
    // the tail
    const t1 = J("tail1"), t2 = J("tail2"), t3 = J("tail3"), t4 = V.add(t3, [0, o.tail * 0.30, o.cat ? 0.02 : 0.05]), curve = [t1, V.mix(t1, t2, 0.5), t2, V.mix(t2, t3, 0.5), t3, V.mix(t3, t4, 0.6), t4], thick = o.cat ? [1, 0.9, 0.85, 0.82, 0.8, 0.7, 0.35] : [0.8, 1, 1.15, 1.2, 1.1, 0.85, 0.2];
    s.skin(curve.map((p, i) => { const dir = V.unit(V.sub(curve[Math.min(6, i + 1)], curve[Math.max(0, i - 1)])), up = V.unit(V.cross(dir, [1, 0, 0])), r = (o.cat ? 0.013 : 0.021) * thick[i]; return { c: o.stripes && i % 2 ? V.mul(back, 0.55) : i === 6 && o.tip ? o.tip : V.mix(back, belly, o.cat ? 0 : 0.25 * i / 6), b: i < 2 ? [B.tail1, 0, 0] : i < 4 ? mixB("tail1", "tail2", (i - 1) / 2) : mixB("tail2", "tail3", (i - 3) / 2), p: Array.from({ length: 10 }, (_, j) => { const a = -j / 10 * Math.PI * 2; return V.add(p, V.add([Math.cos(a) * r, 0, 0], V.mul(up, -Math.sin(a) * r))); }) }; }), KIND.cloth);
    // ears
    for (const [n, x] of [["earL", 1], ["earR", -1]]) {
      s.bones = [B[n], 0, 0]; const e = J(n), inner = "#d99a8a", dark = V.mul(patch && x > 0 ? patch : back, o.earDark || 0.75);
      if (o.ears === "point") { s.within([M.move(e[0] * 0.92, e[1] - H * 0.08, e[2]), M.turnZ(-x * 0.22)], () => { s.skin([[0, 0.36, 0.14], [0.35, 0.27, 0.10], [0.7, 0.13, 0.055], [0.95, 0.02, 0.02]].map(([y, a, b]) => ({ c: dark, p: Array.from({ length: 12 }, (_, i) => { const t = -i / 12 * Math.PI * 2; return [Math.cos(t) * a * H, y * H * (o.cat ? 0.78 : 0.95), Math.sin(t) * b * H]; }) })), KIND.cloth); s.skin([[0.04, 0.24], [0.35, 0.17], [0.68, 0.06]].map(([y, a]) => ({ c: inner, p: [[a * H, y * H * 0.85, 0.09 * H], [-a * H, y * H * 0.85, 0.09 * H]].map((p, i) => [p[0], p[1], p[2] + 0.05 * H * (1 - y)]) })), KIND.skin, { closed: false }); }); }
      else s.skin([[0.06, 0.16, 0], [-0.10, 0.27, 0.10], [-0.42, 0.33, 0.16], [-0.78, 0.29, 0.16], [-1.02, 0.12, 0.14]].map(([y, a, out]) => ({ c: dark, p: Array.from({ length: 12 }, (_, i) => { const t = -i / 12 * Math.PI * 2; return [e[0] + x * (0.10 + out) * H + Math.cos(t) * 0.055 * H, e[1] + y * H, e[2] + Math.sin(t) * a * H + 0.05 * H]; }) })), KIND.cloth);
    }
    s.fur(from, o.fur, 8, { lean: [0, -0.55, -0.55], only: (p) => { const z = (p[2] - head[2]) / H; if (p[1] > my - H && z > 0.55) return 0.22; if (p[1] > head[1] - H && z > -1.2) return o.cat ? 0.7 : 0.5; return p[1] < h * 0.28 ? 0.3 : p[2] < rear - d * 0.72 && !o.cat ? 1.75 : p[1] < h * 0.8 ? 0.7 : 1; } });
    // eyes, nose, whiskers, collar: without fur
    s.bones = [B.head, 0, 0];
    for (const x of [-1, 1]) {
      const ex = x * H * 0.40, ey = head[1] + H * 0.20, ez = head[2] + H * 0.74, r = H * (o.cat ? 0.20 : 0.155);
      s.ball(ex, ey, ez - r * 0.1, r * 1.18, r * 1.10, r, "#17100c", KIND.cloth, 14); s.ball(ex * 1.02, ey, ez + r * 0.18, r, r * 0.95, r * 0.95, o.eyes, KIND.eye, 18, null, 0.5, o.cat ? 0.66 : 0.56);
      s.bones = [B.lids, 0, 0]; s.ball(ex * 1.01, ey, ez + r * 0.12, r * 1.12, r * 1.08, r * 1.06, V.mul(back, 0.7), KIND.cloth, 14, (q) => [q[0], Math.max(0, q[1]), q[2]]); s.bones = [B.head, 0, 0];
      if (o.cat) for (let i = 0; i < 4; i++) s.bar([x * H * 0.24, my - H * 0.05 + i * 0.002, head[2] + H * 1.05], [x * H * 1.2, my + H * (0.12 - i * 0.12), head[2] + H * 0.95], 0.0006, "#ffffff", 0, 4, 0.0002);
    }
    s.ball(0, my + H * 0.13, head[2] + H * 1.04 + mz * 0.88, H * (o.cat ? 0.085 : 0.17), H * (o.cat ? 0.06 : 0.13), H * 0.10, o.nose, KIND.shine, 14);
    if (!o.cat) { s.bones = [B.jaw, 0, 0]; s.ball(0, my - H * 0.24, head[2] + H * 0.9 + mz * 0.5, H * 0.17, H * 0.03, H * 0.34, "#c9626a", KIND.shine, 12); }
    if (o.collar) { s.bones = [B.neck, 0, 0]; const a = V.mix([0, h + d * 0.15, front + d * 0.05], head, 0.52), dir = V.unit(V.sub(head, [0, h, front])), up = V.cross([1, 0, 0], dir), R = H * 0.93; const pts = Array.from({ length: 25 }, (_, i) => { const t = i / 24 * Math.PI * 2; return V.add(a, V.add([Math.cos(t) * R, 0, 0], V.mul(up, Math.sin(t) * R * 1.08))); }); for (let i = 0; i < 24; i++) s.bar(pts[i], pts[i + 1], H * 0.085, o.collar, KIND.leather, 7); s.ball(...V.add(a, V.mul(up, -Math.sign(up[1]) * R * 1.18)), H * 0.12, H * 0.13, H * 0.05, "#d8b35a", KIND.metal, 12); }
    return { shape: s, joints, B, o };
  }

  // ------------------------------------------------------------- a pigeon
  const BIRD = [["body", -1, 0, 0.13, 0], ["neck", 0, 0, 0.165, 0.055], ["wingL", 0, 0.045, 0.155, 0.01], ["tipL", 2, 0.17, 0.155, 0.0], ["wingR", 0, -0.045, 0.155, 0.01], ["tipR", 4, -0.17, 0.155, 0.0], ["legs", 0, 0, 0.09, 0]];
  function pigeon({ body = "#8b95a3", wing = "#aab3bd", neck = "#3f7a68", bars = "#3a4049" } = {}) {
    const s = new Shape(), B = Object.fromEntries(BIRD.map(([n], i) => [n, i])), ring = (y, z, rx, ry, n = 14) => Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2; return [Math.cos(a) * rx, y + Math.sin(a) * ry, z]; });
    s.bones = [0, 0, 0]; const from = s.index.length;
    s.skin([[0.118, -0.20, 0.022, 0.006, bars], [0.120, -0.135, 0.030, 0.010, wing], [0.128, -0.085, 0.034, 0.028, body], [0.133, -0.02, 0.052, 0.050, body], [0.136, 0.035, 0.050, 0.050, body], [0.146, 0.07, 0.036, 0.036, body]].map(([y, z, rx, ry, c]) => ({ p: ring(y, z, rx, ry), c })), KIND.cloth);
    s.bones = [B.neck, 0, 0]; s.skin([[0.138, 0.055, 0.036, 0.038, neck], [0.175, 0.078, 0.026, 0.028, neck], [0.205, 0.086, 0.022, 0.024, "#5f5a86"]].map(([y, z, rx, ry, c]) => ({ p: Array.from({ length: 14 }, (_, i) => { const a = -i / 14 * Math.PI * 2; return [Math.cos(a) * rx, y, z + Math.sin(a) * ry]; }), c })), KIND.satin); s.ball(0, 0.222, 0.092, 0.023, 0.024, 0.028, body, KIND.cloth, 14);
    s.skin([[0.220, 0.114, 0.008], [0.216, 0.132, 0.005], [0.211, 0.143, 0.001]].map(([y, z, r]) => ({ p: ring(y, z, r, r, 8), c: "#3b3f45" })), KIND.shine); for (const x of [-1, 1]) { s.ball(x * 0.0205, 0.226, 0.099, 0.005, 0.006, 0.006, "#e2571a", KIND.shine, 8); s.ball(x * 0.0235, 0.226, 0.0995, 0.0025, 0.003, 0.003, "#0c0c0e", KIND.shine, 6); }
    for (const [n, tip, x] of [[B.wingL, B.tipL, 1], [B.wingR, B.tipR, -1]]) { // spread wings; the game folds them
      const rows = [[0.03, 0.050, -0.055, 0.012], [0.09, 0.055, -0.075, 0.010], [0.165, 0.045, -0.085, 0.008], [0.24, 0.010, -0.090, 0.005], [0.30, -0.045, -0.095, 0.002]].map(([r, a, b, t], i) => ({ c: (j) => (j > 3 && j < 7 ? GL.color(bars) : i === 4 ? GL.color(bars) : GL.color(wing)), b: i < 2 ? [n, n, 0] : i === 2 ? [n, tip, 0.5] : [tip, tip, 0], p: Array.from({ length: 10 }, (_, j) => { const f = j / 10 * Math.PI * 2; return [x * r, 0.155 + Math.sin(f) * t, (a + b) / 2 + 0.01 + Math.cos(f) * (a - b) / 2]; }) }));
      s.skin(x > 0 ? rows.map((r) => ({ ...r })) : rows.map((r) => ({ ...r, p: r.p.slice().reverse(), c: (j) => r.c(9 - j) })), KIND.cloth);
    }
    s.bones = [B.legs, 0, 0]; for (const x of [-1, 1]) { s.bar([x * 0.02, 0.09, 0], [x * 0.022, 0.012, 0.005], 0.0045, "#c9564a", KIND.skin, 6); for (const a of [-0.5, 0, 0.5, Math.PI]) s.bar([x * 0.022, 0.01, 0.005], [x * 0.022 + Math.sin(a) * 0.026, 0.005, 0.005 + Math.cos(a) * 0.028], 0.0035, "#c9564a", KIND.skin, 5); }
    void from; return { shape: s, joints: BIRD, B };
  }

  // ------------------------------------------------------------- moving
  const nod = (t, a, b) => Math.sin(t * a + b);
  const WAYS = {
    stand(q, t, a, o) { q.neck = [nod(t, 0.6, a.seed) * 0.08, nod(t, 0.37, a.seed) * 0.35, 0]; q.head = [0, nod(t, 0.5, a.seed * 2) * 0.25, nod(t, 0.31, a.seed) * 0.12]; wag(q, t, o.cat ? 1.2 : 7, o.cat ? 0.4 : 0.45, o); q.jaw = [o.cat ? 0 : 0.22 + 0.10 * nod(t, 13, 0), 0, 0]; },
    walk(q, t, a, o) {
      const g = a.p, A = 0.34 + 0.32 * a.m, leg = (n, f) => { const c = Math.sin(g + f), d = Math.cos(g + f); q[n] = [-c * A, 0, 0]; q[n + "2"] = [(n[0] === "B" ? -1 : 1) * Math.max(0, d) * (n[0] === "B" ? -0.75 : 0.85) * (0.5 + 0.6 * a.m) , 0, 0]; };
      if (a.m > 0.75) { leg("FL", 0); leg("FR", 0.5); leg("BL", Math.PI); leg("BR", Math.PI + 0.5); q.root = [Math.sin(g) * 0.10, 0, 0]; q.chest = [-Math.sin(g) * 0.18, 0, 0]; } else { leg("FL", 0); leg("BR", 0.35); leg("FR", Math.PI); leg("BL", Math.PI + 0.35); }
      q.neck = [Math.sin(g * 2) * 0.05, 0, 0]; q.rise = 0.012 * Math.abs(Math.sin(g)) * (1 + a.m * 2); wag(q, t, o.cat ? 2 : 9, o.cat ? 0.25 : 0.4, o); q.jaw = [o.cat ? 0 : 0.30, 0, 0]; q.earL = [0, 0, -0.1 - 0.25 * a.m * Math.abs(Math.sin(g))]; q.earR = [0, 0, 0.1 + 0.25 * a.m * Math.abs(Math.sin(g))];
    },
    sit(q, t, a, o) { const lean = Math.asin(Math.min(0.85, 0.54 * o.hip / (0.92 * o.long))); q.root = [-lean, 0, 0]; q.chest = [-0.06, 0, 0]; q.rise = -o.hip * 0.64; for (const [n, x] of [["BL", 1], ["BR", -1]]) { q[n] = [lean - 1.5, 0, x * 0.20]; q[n + "2"] = [2.0, 0, 0]; } q.FL = [lean + 0.06, 0, 0]; q.FR = [lean + 0.06, 0, 0]; q.neck = [0.42 + nod(t, 0.7, a.seed) * 0.05, nod(t, 0.33, a.seed) * 0.4, 0]; q.head = [0.32, nod(t, 0.45, a.seed) * 0.3, nod(t, 0.27, a.seed) * 0.14]; wag(q, t, o.cat ? 1 : 6, 0.4, o); q.tail1 = [(q.tail1 || [0])[0] - 0.7, q.tail1[1], 0]; q.jaw = [o.cat ? 0 : 0.2 + 0.08 * nod(t, 12, 0), 0, 0]; },
    lie(q, t, a, o) { q.rise = -o.hip * 0.70; for (const n of ["FL", "FR"]) { q[n] = [-1.35, 0, 0]; q[n + "2"] = [-0.12, 0, 0]; } for (const n of ["BL", "BR"]) { q[n] = [-1.25, 0, n === "BL" ? 0.25 : -0.25]; q[n + "2"] = [2.3, 0, 0]; } q.neck = [0.25 + nod(t, 0.5, a.seed) * 0.04, 0.15, 0]; q.head = [0.1, 0.1, 0]; wag(q, t, o.cat ? 0.9 : 2.5, 0.35, o); q.tail1 = [-1.0, q.tail1[1], 0]; q.chest = [nod(t, 1.4, 0) * 0.012, 0, 0]; },
    jump(q, t, a, o) { const j = Math.abs(nod(t, 6.5, 0)); WAYS.stand(q, t, a, o); q.root = [-0.30 * j, 0, 0]; q.rise = 0.16 * j; q.FL = [-0.9 * j, 0, 0]; q.FR = [-0.7 * j, 0, 0]; q.FL2 = [1.1 * j, 0, 0]; q.FR2 = [1.0 * j, 0, 0]; wag(q, t, 14, 0.7, o); q.jaw = [0.4, 0, 0]; },
  };
  function wag(q, t, speed, wide, o) { const w = Math.sin(t * speed) * wide; q.tail1 = [o.cat ? 0.05 : -0.15, w * 0.5, 0]; q.tail2 = [0.1, w * 0.7, 0]; q.tail3 = [o.cat ? 0.5 : 0.25, w * 0.8, 0]; }

  // The same idea as People.actor: turns of the joints become matrices.
  function actor(mesh, made, o = {}) {
    const { joints } = made, now = joints.map(() => [0, 0, 0]), out = new Float32Array(16 * 20), world = [], bird = joints === BIRD;
    for (let i = 0; i < 20; i++) out.set(M.one(), i * 16);
    return {
      mesh, bones: out, x: 0, y: 0, z: 0, turn: 0, size: (made.o || {}).scale || 1, way: "stand", seed: Math.random() * 6, p: 0, m: 0, rise: 0, blink: 2, look: null, gaze: [0, 0], model: M.one(), first: true, fly: 0, ...o,
      step(dt, t) {
        const q = {};
        if (bird) this.wings(q, t); else WAYS[this.way](q, t, this, made.o);
        const quick = this.first ? 1 : 1 - Math.exp(-dt * (bird ? 30 : this.way === "walk" ? 18 : 8)); this.first = false;
        let want = [0, 0]; if (this.look) { const dx = this.look[0] - this.x, dz = this.look[2] - this.z; let a = Math.atan2(dx, dz) - this.turn; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 2) want = [Math.max(-1.1, Math.min(1.1, a)), Math.max(-0.3, Math.min(0.75, Math.atan2(this.look[1] - this.y - 0.6 * this.size, Math.hypot(dx, dz))))]; }
        for (const k of [0, 1]) this.gaze[k] += (want[k] - this.gaze[k]) * (1 - Math.exp(-dt * 6));
        joints.forEach(([n], i) => { const g = q[n] || [0, 0, 0]; for (let k = 0; k < 3; k++) now[i][k] += (g[k] - now[i][k]) * quick; }); this.rise += ((q.rise || 0) - this.rise) * quick;
        this.blink -= dt; if (this.blink < -0.16) this.blink = 1.8 + Math.random() * 4; const shut = this.blink < 0 ? Math.sin(-this.blink / 0.16 * Math.PI) : 0;
        joints.forEach(([n, parent, x, y, z], i) => {
          const r = now[i]; let turn = GL.chain(M.turnY(r[1]), M.turnZ(r[2]), M.turnX(r[0]));
          if (n === "neck" && !bird) turn = GL.chain(M.turnY(this.gaze[0] * 0.5), M.turnX(-this.gaze[1] * 0.45), turn); if (n === "head") turn = GL.chain(M.turnY(this.gaze[0] * 0.5), M.turnX(-this.gaze[1] * 0.55), turn);
          if (n === "lids") turn = M.turnX(-0.55 + shut * 1.3 + (this.sleepy || 0));
          const local = GL.chain(M.move(x, y + (parent < 0 ? this.rise : 0), z), turn, M.move(-x, -y, -z)); world[i] = parent < 0 ? local : M.mul(world[parent], local); out.set(world[i], i * 16);
        });
        this.model = GL.chain(M.move(this.x, this.y, this.z), M.turnY(this.turn), M.size(this.size));
      },
      wings(q, t) { // folded on the ground, beating in the air
        if (this.fly > 0) { const b = Math.sin(t * 24 + this.seed); q.wingL = [0, 0, b * 0.85 + 0.15]; q.wingR = [0, 0, -b * 0.85 - 0.15]; q.tipL = [0, 0, b * 0.5 - 0.25]; q.tipR = [0, 0, -b * 0.5 + 0.25]; q.legs = [1.2, 0, 0]; q.body = [-0.25, 0, 0]; }
        else { const peck = Math.max(0, Math.sin(t * 0.9 + this.seed * 3) - 0.35) * 1.5, bob = this.m > 0.05 ? Math.sin(this.p * 2) * 0.22 : 0; q.wingL = [0.12, 1.32, -0.35]; q.wingR = [0.12, -1.32, 0.35]; q.tipL = [0, 0.22, 0]; q.tipR = [0, -0.22, 0]; q.neck = [peck * (0.9 + 0.35 * Math.max(0, Math.sin(t * 9 + this.seed))) + bob, 0, 0]; q.body = [peck * 0.35, 0, 0]; q.legs = [-peck * 0.35, 0, 0]; }
      },
    };
  }
  return { fourLegs, pigeon, actor, WAYS };
})();
