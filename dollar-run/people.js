// People: one smooth body over a skeleton, and the ways it can move.
// A person faces +z, stands on y = 0, and is about 1.8 high. Left is +x.
"use strict";

const People = (() => {
  const { V, M, KIND, Shape } = GL;

  // ------------------------------------------------------------- the skeleton
  const JOINTS = [ // [name, parent, x, y, z]
    ["hips", -1, 0, 0.95, 0], ["spine", 0, 0, 1.1, 0], ["head", 1, 0, 1.53, 0],
    ["armL", 1, 0.178, 1.425, 0], ["foreL", 3, 0.202, 1.165, 0], ["handL", 4, 0.212, 0.93, 0.01],
    ["armR", 1, -0.178, 1.425, 0], ["foreR", 6, -0.202, 1.165, 0], ["handR", 7, -0.212, 0.93, 0.01],
    ["legL", 0, 0.088, 0.92, 0], ["shinL", 9, 0.09, 0.5, 0.005], ["footL", 10, 0.092, 0.09, -0.01],
    ["legR", 0, -0.088, 0.92, 0], ["shinR", 12, -0.09, 0.5, 0.005], ["footR", 13, -0.092, 0.09, -0.01],
    ["lids", 2, 0, 1.69, 0.082], ["mouth", 2, 0, 1.6055, 0.1], ["brows", 2, 0, 1.715, 0.1], ["held", 8, -0.212, 0.86, 0.02], ["lap", 0, 0, 0.95, 0],
  ];
  const B = Object.fromEntries(JOINTS.map(([name], i) => [name, i]));
  // The head is a touch larger than in life, so that a face can be read from across the street.
  const grown = ([x, y, z]) => [x * 1.09, 1.512 + (y - 1.535) * 1.09, z * 1.09];
  for (const j of JOINTS) if (["lids", "mouth", "brows"].includes(j[0])) [j[2], j[3], j[4]] = grown(j.slice(2));

  // ------------------------------------------------------------- the body
  // One row of numbers per ring. "cut" adds two rings at a height, so that cloth ends in a clean edge.
  const between = (rows, y) => { const j = Math.max(1, rows.findIndex((v) => v[0] >= y)), a = rows[j - 1], b = rows[j], t = (y - a[0]) / (b[0] - a[0]); return a.map((v, i) => v + (b[i] - v) * t); };
  const cut = (rows, y) => { if (y <= rows[0][0] || y >= rows[rows.length - 1][0]) return rows; const m = between(rows, y), up = m.slice(), low = m.slice(); low[0] = y - 0.0004; up[0] = y + 0.0004; return [...rows.filter((v) => v[0] < y - 0.002), low, up, ...rows.filter((v) => v[0] > y + 0.002)]; };
  const ring = (x, y, z, rx, rz, parts = 16, bend) => Array.from({ length: parts }, (_, i) => {
    const a = -i / parts * Math.PI * 2; let q = [Math.cos(a), Math.sin(a)]; if (bend) q = bend(q);
    return [x + q[0] * rx, y, z + q[1] * rz];
  });
  const hill = (q, x, y, w, h = w) => { const dx = Math.abs(q[0]) - x, dy = q[1] - y; return q[2] > 0 ? Math.exp(-(dx * dx) / (w * w) - (dy * dy) / (h * h)) : 0; };
  let form = {}; // what makes one face differ from another: nose, jaw, chin, brow, cheeks
  const face = (q) => { // from a round ball to a head
    let [x, y, z] = q;
    const N = form.nose || 1, nose = N * (hill(q, 0, -0.17, 0.125 * (form.wide || 1), 0.10) * 0.205 + hill(q, 0, 0.0, 0.10, 0.17) * 0.125 + hill(q, 0.115 * (form.wide || 1), -0.205, 0.062, 0.06) * 0.075) - hill(q, 0.05, -0.27, 0.05, 0.03) * 0.03;
    const rest = -hill(q, 0.4, 0.17, 0.2, 0.13) * 0.09 + hill(q, 0.36, 0.37, 0.26, 0.09) * 0.035 * (form.brow || 1) + hill(q, 0.52, -0.14, 0.22, 0.2) * 0.045 * (form.cheek || 1) - hill(q, 0.34, -0.42, 0.10, 0.16) * 0.014 - hill(q, 0, -0.36, 0.035, 0.06) * 0.012 + hill(q, 0, -0.52, 0.22, 0.1) * 0.05 + hill(q, 0, -0.84, 0.24, 0.14) * 0.10 * (form.chin || 1) - hill(q, 0, -0.68, 0.24, 0.06) * 0.03;
    if (y < 0) { const t = -y; x *= 1 - (0.30 / (form.jaw || 1)) * t * t; z = z > 0 ? z * (1 - 0.10 * t) + 0.17 * t * t : z * (1 - 0.3 * t); } else x *= 1 + 0.03 * Math.sin(y * 3);
    if (z > 0) z *= 0.95 - 0.05 * Math.abs(x);
    return [x, y, z + nose + rest];
  };
  const HEAD = [0, 1.668, 0.008], SIZE = [0.089, 0.128, 0.108];

  // Hair, hats and beards are skins just outside the head. "keep" says how low they reach in each direction.
  function shell(s, grow, paint, kind, keep, bump = 0, parts = 40) {
    s.ball(HEAD[0], HEAD[1], HEAD[2], SIZE[0], SIZE[1], SIZE[2], paint, kind, parts, (q) => {
      const turn = Math.abs(Math.atan2(q[0], q[2])) / Math.PI, [low, high] = keep(turn), b = face(q);
      const wave = 1 + bump * (Math.sin(q[0] * 23) * Math.sin(q[1] * 21 + 1) * Math.sin(q[2] * 22 + 2));
      const y = Math.max(low, Math.min(high, q[1]));
      if (y !== q[1]) { const r = Math.sqrt(Math.max(0, 1 - y * y)), old = Math.hypot(q[0], q[2]) || 1; const c = face([q[0] / old * r, y, q[2] / old * r]); return [c[0] * 0.95, c[1] * 1.0, c[2] * 0.95]; }
      const g = 1 + (grow - 1) * Math.min(1, 6 * Math.min(y - low, high - y) + 0.25);
      return [b[0] * g * wave, b[1] * (1 + (grow - 1) * 0.9) * wave, b[2] * g * wave];
    });
  }
  const line = (front, side, back) => (t) => {
    const e = (a, b, x) => { const k = Math.max(0, Math.min(1, x)); return a + (b - a) * k * k * (3 - 2 * k); };
    return [t < 0.45 ? e(front, side, (t - 0.24) / 0.16) : e(side, back, (t - 0.48) / 0.2), 2];
  };
  // A lock of hair: a soft band that follows a line and thins out at the end.
  function lock(s, line, wide, c, kind = KIND.hair, bones = null) {
    const rows = line.map((p, i) => { const f = i / (line.length - 1), w = wide * (f < 0.15 ? 0.7 + 2 * f : 1 - 0.8 * Math.max(0, f - 0.45) / 0.55), next = line[Math.min(i + 1, line.length - 1)], prev = line[Math.max(i - 1, 0)], d = V.unit(V.sub(next, prev)), out = V.unit([p[0], 0.0001, p[2] + 0.01]), side = V.unit(V.cross(d, out)), up = V.cross(side, d);
      return { c, b: bones ? bones(p) : null, p: Array.from({ length: 7 }, (_, j) => { const a = -j / 7 * Math.PI * 2; return V.add(p, V.add(V.mul(side, Math.cos(a) * w), V.mul(up, Math.sin(a) * w * 0.42))); }) }; });
    s.skin(rows, kind);
  }
  const over = (turn, high, grow = 1.08) => { const r = Math.sqrt(1 - high * high), q = face([Math.sin(turn) * r, high, Math.cos(turn) * r]); return [HEAD[0] + q[0] * SIZE[0] * grow, HEAD[1] + q[1] * SIZE[1] * grow, HEAD[2] + q[2] * SIZE[2] * grow]; };
  const hang = (p) => [B.head, B.spine, p[1] < 1.56 ? Math.min(1, (1.6 - p[1]) * 5) : 0];
  // Locks from the parting down to a length, all around the head but not over the face.
  function fall(s, c, low, { from = 0.85, wave = 0, count = 30, wide = 0.021, part = 0.18, out = 1.13 } = {}) {
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1), a = 0.78 + f * (Math.PI * 2 - 1.56), side = a < Math.PI ? 1 : -1, back = Math.abs(a - Math.PI) / Math.PI, k = Town_rnd(i + 3), line = [];
      for (const [h, g] of [[0.985, 1.05], [0.8, 1.1], [0.45, out], [0.0, out + 0.01], [-0.4, out + 0.02]]) line.push(over((h > 0.9 ? part * (back > 0.4 ? 1 : 0.3) : 0) + Math.PI + (a - Math.PI) * (h > 0.9 ? 0.9 : 1), h, g));
      const end = line[line.length - 1], bottom = low + 0.03 * k, steps = Math.max(1, Math.round((end[1] - bottom) / 0.05));
      for (let j = 1; j <= steps; j++) { const t = j / steps, y = end[1] + (bottom - end[1]) * t, w = wave * Math.sin(j * 1.35 + k * 5) * Math.min(1, t * 2); line.push([end[0] * (1 + 0.12 * t) + w * side, y, end[2] - 0.022 * t - (y < 1.5 ? 0.012 : 0) + w * 0.5]); }
      lock(s, line, wide * (0.85 + 0.4 * k), V.mul(GL.color(c), 0.82 + 0.36 * k), KIND.hair, hang);
    }
  }
  const Town_rnd = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const cropped = (s, c, keep, length, grow = 1.02, layers = 5) => { const from = s.index.length; shell(s, grow, V.mul(GL.color(c), 0.75), KIND.cloth, keep, 0, 32); s.fur(from, length, layers, { lean: [0, 0.1, -0.35], tip: 1.35 }); };
  const HAIR = {
    short(s, c) { // brushed up and back
      cropped(s, c, line(0.52, 0.02, -0.55), 0.011);
      for (let i = 0; i < 40; i++) { const k = Town_rnd(i), a = -1.15 + (i % 10) / 9 * 2.3, row = Math.floor(i / 10), h = 0.62 + row * 0.11, p = over(a * (1 - row * 0.12), h, 1.03), q = over(a * 0.8 * (1 - row * 0.12), Math.min(0.99, h + 0.22), 1.16 + 0.05 * k), e = over(a * 0.7, Math.min(0.995, h + 0.3), 1.13); e[2] -= 0.045; q[2] -= 0.012; lock(s, [p, V.mix(p, q, 0.55), q, e], 0.0135 + 0.004 * k, V.mul(GL.color(c), 0.8 + 0.45 * k)); }
    },
    crop(s, c) { cropped(s, c, line(0.55, 0.05, -0.5), 0.007); },
    side(s, c) { // parted at the side
      cropped(s, c, line(0.5, 0.0, -0.55), 0.009);
      for (let i = 0; i < 12; i++) { const k = Town_rnd(i + 90), z = 0.72 - i / 11 * 1.5, pts = [0.40, 0.62, 0.82, 0.95].map((x, j) => { const y = Math.sqrt(Math.max(0.02, 1 - x * x - z * z * 0.6)), l = Math.hypot(x, y, z), q = face([x / l, y / l, z / l]), g = 1.04 + 0.03 * Math.sin((j + 1) / 5 * Math.PI); return [q[0] * SIZE[0] * g, HEAD[1] + q[1] * SIZE[1] * g, HEAD[2] + q[2] * SIZE[2] * g]; }); lock(s, pts, 0.013, V.mul(GL.color(c), 0.8 + 0.4 * k)); }
      for (let i = 0; i < 34; i++) { const k = Town_rnd(i + 50), z = 0.75 - (i % 17) / 16 * 1.6, row = i < 17 ? 0 : 1, a = Math.atan2(0.42, z), pts = [0.42, 0.1, -0.35, -0.75].map((x, j) => { const y = Math.sqrt(Math.max(0.04, 1 - x * x - z * z * 0.8)), g = 1.05 + 0.07 * Math.sin((j + 0.6) / 3.6 * Math.PI) + row * 0.02, l = Math.hypot(x, y, z), q = face([x / l, y / l, z / l]); return [q[0] * SIZE[0] * g, HEAD[1] + q[1] * SIZE[1] * g, HEAD[2] + q[2] * SIZE[2] * g]; }); lock(s, pts, 0.014 + 0.004 * k, V.mul(GL.color(c), 0.8 + 0.4 * k)); }
    },
    curly(s, c, size = 0.024, grow = 1.17, count = 210, low = -0.62) {
      shell(s, 1.09, V.mul(GL.color(c), 0.55), KIND.cloth, line(0.42, -0.05, low));
      for (let i = 0; i < count; i++) { const h = 0.99 - (i + 0.5) / count * (0.99 - low), a = i * 2.39996, turn = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / Math.PI, [edge] = line(0.36, -0.12, low)(turn), k = Town_rnd(i + 9); if (h < edge) continue; const p = over(a, h, grow + 0.05 * k - 0.05 * Math.max(0, -h)); s.ball(p[0], p[1], p[2], size * (0.8 + 0.5 * k), size * (0.8 + 0.4 * k), size * (0.8 + 0.5 * k), V.mul(GL.color(c), 0.7 + 0.7 * k), KIND.hair, 8, (q) => { const b = 1 + 0.22 * Math.sin(q[1] * 6 + q[0] * 5 + i); return [q[0] * b, q[1] * b, q[2] * b]; }); }
    },
    bald(s, c) { cropped(s, c, (t) => [t < 0.36 ? 0.95 : -0.5, t < 0.36 ? 0.96 : 0.28], 0.012); },
    bun(s, c) {
      shell(s, 1.05, V.mul(GL.color(c), 0.7), KIND.hair, line(0.5, 0.0, -0.6));
      for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, k = Town_rnd(i + 20), t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / Math.PI, edge = line(0.5, 0.02, -0.58)(t)[0], pts = [0, 0.35, 0.7, 1].map((f) => { const h = edge + (0.93 - edge) * f, p = over(a, h, 1.045 + 0.035 * Math.sin(f * Math.PI) + 0.012 * k); return [p[0] * (1 - 0.35 * f * f), p[1] + 0.012 * f, p[2] * (1 - 0.3 * f) - 0.03 * f * f]; }); lock(s, pts, 0.0145, V.mul(GL.color(c), 0.78 + 0.45 * k)); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, k = Town_rnd(i + 80), pts = [0, 1, 2, 3, 4, 5].map((j) => { const b = a + j * 0.75, h = -0.034 + j * 0.0155, r = 0.05 * Math.sqrt(Math.max(0.05, 1 - (h / 0.052) ** 2)); return [Math.cos(b) * r, 1.812 + h, -0.062 + Math.sin(b) * r]; }); lock(s, pts, 0.017, V.mul(GL.color(c), 0.75 + 0.5 * k)); }
      s.ball(0, 1.81, -0.062, 0.046, 0.043, 0.046, V.mul(GL.color(c), 0.6), KIND.hair, 12); for (const x of [-1, 1]) lock(s, [over(x * 0.95, 0.42, 1.06), over(x * 1.12, 0.05, 1.12), over(x * 1.1, -0.35, 1.16), over(x * 0.98, -0.62, 1.2)], 0.0055, c);
    },
    bob(s, c) { shell(s, 1.05, V.mul(GL.color(c), 0.6), KIND.hair, line(0.5, -0.3, -0.7)); fall(s, c, 1.535, { count: 36, wide: 0.024, out: 1.17 }); },
    long(s, c) { shell(s, 1.05, V.mul(GL.color(c), 0.6), KIND.hair, line(0.5, -0.3, -0.8)); fall(s, c, 1.29, { count: 40, wide: 0.023, out: 1.15 }); },
    waves(s, c) { shell(s, 1.05, V.mul(GL.color(c), 0.6), KIND.hair, line(0.5, -0.3, -0.8)); fall(s, c, 1.33, { count: 40, wide: 0.026, wave: 0.014, out: 1.19 }); },
    tail(s, c) { HAIR.bun(s, c); },
    cap(s, c, o) { cropped(s, o.hair, line(0.5, 0.05, -0.55), 0.006); shell(s, 1.12, c, KIND.cloth, line(0.42, 0.3, 0.02)); s.skin([{ p: ring(0, 1.735, 0.135, 0.075, 0.075, 16), c }, { p: ring(0, 1.745, 0.13, 0.078, 0.078, 16), c }], KIND.cloth); s.ball(0, 1.80, 0.0, 0.009, 0.005, 0.009, c, KIND.cloth, 8); },
    hat(s, c, o) { // a felt hat with a band
      cropped(s, o.hair, line(0.5, 0.02, -0.55), 0.01); const f = GL.fabric(o.felt || "#4a3a2c", "cloth"), oval = (y, rx, rz, up = 0) => ({ p: ring(0, y, -0.004, rx, rz, 32).map((p) => [p[0], p[1] + up * (p[0] / rx) ** 2, p[2]]), c: f });
      s.skin([oval(1.742, 0.098, 0.115), oval(1.737, 0.155, 0.168, 0.022), oval(1.742, 0.157, 0.170, 0.024), oval(1.752, 0.102, 0.118), oval(1.80, 0.096, 0.112), oval(1.845, 0.086, 0.102), oval(1.862, 0.06, 0.08), oval(1.848, 0.02, 0.055)], KIND.cloth); s.skin([oval(1.754, 0.1035, 0.1195), oval(1.782, 0.1005, 0.1165)].map((q) => ({ ...q, c: o.band || "#14181c" })), KIND.satin, { ends: [false, false] });
    },
  };

  // looks: skin, hair, style, eyes, lips, top, bottom, shoes, sleeves (0 to 1), jacket (color of the shirt under it), collar,
  // apron, skirt (how low it reaches), beard, glasses, wide (body width), tie, extra(shape, B)
  function person(o) {
    form = o.form || {};
    const s = new Shape(), skin = o.skin, W = o.wide || 1, belly = o.belly || 0, waist = o.waist || 0, bust = o.bust || 0, n = 20;
    const at = (a, b, t) => [a, b, Math.max(0, Math.min(1, t))];

    // hips and trousers
    const legs = o.skirt ? o.skirtColor || o.top : o.bottom, crotch = 0.86;
    s.skin([[crotch, 0.10, 0.09], [0.89, 0.150, 0.112], [0.95, 0.163, 0.122], [1.02, 0.150, 0.113]].map(([y, rx, rz]) => ({ c: legs, p: ring(0, y, 0, rx * W * (o.tuck || o.skirt ? 1 : 0.93), rz * W * (o.tuck || o.skirt ? 1.05 : 0.9), n), b: [B.hips, B.hips, 0] })), KIND.cloth);
    for (const [side, thigh, shin, foot] of [[1, B.legL, B.shinL, B.footL], [-1, B.legR, B.shinR, B.footR]]) {
      const x = 0.088 * side, bare = o.skirt || o.shorts;
      const parts = [[0.075, 0.052, 0.056, -0.006], [0.12, 0.050, 0.056, -0.004], [0.28, 0.056, 0.062, -0.006], [0.42, 0.060, 0.064, 0], [0.47, 0.061, 0.066, 0.005], [0.51, 0.063, 0.069, 0.006], [0.56, 0.066, 0.072, 0.004], [0.70, 0.078, 0.084, 0], [0.84, 0.088, 0.098, 0], [0.93, 0.083, 0.10, 0]];
      s.skin(cut(parts, bare || 0).map(([y, rx, rz, z]) => {
        const naked = bare && y < (o.shorts || o.skirt), thin = naked ? 0.8 : 1;
        return { c: naked ? skin : legs, k: naked ? KIND.skin : KIND.cloth, p: ring(x + (0.09 * side - x) * (y < 0.5 ? 1 : 0), y, z, rx * thin * (y > 0.6 ? W : 1) * (y > 0.8 && !o.tuck && !o.skirt ? 0.84 : 1), rz * thin, 14), b: y > 0.6 ? at(B.hips, thigh, 1 - (y - 0.80) / 0.16) : y > 0.42 ? at(thigh, shin, (0.58 - y) / 0.15) : at(shin, foot, y < 0.1 ? 0.5 : 0) };
      }), KIND.cloth);
      s.bones = [foot, 0, 0]; const shoe = o.shoes;
      s.skin([[-0.095, 0.028, 0.035], [-0.07, 0.042, 0.062], [0.0, 0.043, 0.075], [0.06, 0.048, 0.058], [0.12, 0.050, 0.044], [0.165, 0.040, 0.034], [0.185, 0.018, 0.022]].map(([z, w, h]) => ({ c: shoe, p: Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2, up = Math.sin(a); return [0.092 * side + Math.cos(a) * w, 0.022 + (up > 0 ? up * h : up * 0.012), z]; }) })), KIND.shine);
      s.skin([[-0.1, 0.03], [-0.07, 0.046], [0.05, 0.05], [0.12, 0.054], [0.17, 0.043], [0.192, 0.02]].map(([z, w]) => ({ c: o.sole || "#e9e6df", p: Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [0.092 * side + Math.cos(a) * w, 0.013 + Math.sin(a) * 0.012, z]; }) })), 0);
    }

    // the upper body
    const top = o.top, under = o.jacket;
    const chest = [[0.90, 0.170, 0.138], [0.96, 0.170, 0.133], [1.05, 0.154 - waist + belly * 0.5, 0.116 - waist * 0.5 + belly], [1.12, 0.150 - waist + belly * 0.4, 0.113 - waist * 0.5 + belly], [1.20, 0.157 - waist * 0.6, 0.119 + belly * 0.4 + bust * 0.4], [1.27, 0.166 - waist * 0.3, 0.123 + bust], [1.32, 0.171, 0.124 + bust * 0.7], [1.38, 0.173, 0.116], [1.43, 0.155, 0.100], [1.455, 0.122, 0.086], [1.476, 0.088, 0.074], [1.492, 0.066, 0.064]];
    const front = (x, y, out = 0.004) => { const [, rx, rz] = between(chest, y), w = rx * (y < 1.45 ? W : 1); return [x, y, Math.sqrt(Math.max(0.02, 1 - (x / w) ** 2)) * (rz + out) + (y > 1.2 && y < 1.4 ? 0.006 : 0)]; };
    // A flat piece that lies on the front of the body: a shirt under a jacket, an apron, a tie.
    const full = (rows) => chest.map((c) => c[0]).concat([0.99, 1.1, 1.18, 1.265, 1.345, 1.405, 1.447]).filter((y) => y > rows[0][0] + 0.004 && y < rows[rows.length - 1][0] - 0.004 && !rows.some((v) => Math.abs(v[0] - y) < 0.004)).map((y) => between(rows.map((v) => [v[0], v[1], v[2] || 0]), y)).concat(rows).sort((a, b) => a[0] - b[0]);
    const piece = (rows, paint, out, kind = KIND.cloth, half = 5) => s.skin(full(rows).map(([y, w, mid = 0]) => ({ c: paint, b: at(B.hips, B.spine, (y - 0.96) / 0.2), p: Array.from({ length: half * 2 + 1 }, (_, i) => { const x = mid - (i / half - 1) * w; return y < 0.9 ? [x, y, front(x, 0.9, out + 0.014)[2]] : front(x, y, out); }) })), kind, { closed: false });
    s.skin((o.tuck && !under ? [[0.985, 0.158, 0.118], ...chest.slice(2)] : chest).map(([y, rx, rz]) => ({ c: top, p: ring(0, y, y > 1.2 && y < 1.4 ? 0.006 : 0, rx * (y < 1.45 ? W : 1), rz, 24), b: at(B.hips, B.spine, (y - 0.96) / 0.2) })), KIND.cloth);
    if (under) {
      const deep = o.open ? [[0.905, 0.05], [1.05, 0.05], [1.2, 0.052], [1.32, 0.056], [1.4, 0.06], [1.45, 0.056], [1.478, 0.045]] : [[1.11, 0.004], [1.18, 0.022], [1.27, 0.042], [1.36, 0.058], [1.43, 0.06], [1.478, 0.045]];
      piece(deep, under, 0.005);
      for (const x of [-1, 1]) piece(deep.map(([y, w]) => [y, y > 1.44 ? 0.008 : 0.012, x * (w + 0.008)]), V.mul(GL.color(top), 0.82), 0.0085, KIND.cloth, 1);
      if (!o.open) for (const y of [1.0, 1.075]) s.ball(...front(0.008, y, 0.004), 0.006, 0.006, 0.003, V.mul(GL.color(top), 0.4), KIND.shine, 8);
    }
    s.skin([[1.45, 0.062, 0.062, 0], [1.5, 0.053, 0.055, 0.0], [1.56, 0.051, 0.054, 0.004], [1.62, 0.05, 0.056, 0.006]].map(([y, rx, rz, z]) => ({ c: skin, p: ring(0, y, z, rx, rz, 14), b: at(B.spine, B.head, (y - 1.46) / 0.1) })), KIND.skin);
    s.bones = [B.spine, 0, 0];
    if (o.tuck) { s.bones = [B.hips, 0, 0]; const belt = [[0.985, 0.168, 0.128], [1.018, 0.160, 0.124]]; s.skin(belt.map(([y, rx, rz]) => ({ c: o.belt || "#3a2618", p: ring(0, y, 0, (rx + 0.004) * W, rz + 0.004 + belly * 0.5, 28) })), KIND.leather, { ends: [false, false] }); s.box(0, 0.984, 0.133 + belly * 0.5, 0.046, 0.036, 0.008, "#d8b35a", KIND.metal, 0.004); s.bones = [B.spine, 0, 0]; }
    if (o.necklace) { for (let i = 0; i <= 26; i++) { const a = (i / 26 - 0.5) * 2, x = a * 0.066, y = 1.482 - 0.075 * (1 - a * a); s.ball(x, y, front(x, Math.min(y, 1.48), 0.006)[2] + (y > 1.45 ? 0.002 : 0), 0.0042, 0.0042, 0.0042, o.necklace, KIND.metal, 6); } s.ball(0, 1.398, front(0, 1.40, 0.009)[2], 0.0095, 0.012, 0.005, o.stone || o.necklace, KIND.metal, 10); }
    if (o.pocket) piece([[1.335, 0.024, 0.085], [1.352, 0.022, 0.085]], o.pocket, 0.010, KIND.satin, 1);
    if (o.bow) for (const x of [-1, 1]) s.ball(x * 0.022, 1.468, 0.088, 0.022, 0.0135, 0.009, o.bow, KIND.satin, 10, (q) => [q[0], q[1] * (0.45 + 0.6 * Math.max(0, q[0] * x)), q[2]]);
    if (o.shawl) s.skin([[1.40, 0.125, 0.128, 0.012], [1.44, 0.128, 0.128, 0.014], [1.485, 0.106, 0.112, 0.012], [1.525, 0.088, 0.094, 0.008], [1.545, 0.078, 0.083, 0.006]].map(([y, rx, rz, z]) => ({ c: o.shawl, p: ring(0, y, z, rx, rz, 24).map((p, i) => [p[0], p[1] + 0.010 * Math.sin(i * 1.9), p[2]]) })), KIND.cloth, { ends: [false, false] });
    if (o.collar) for (const x of [-1, 1]) s.within([M.move(x * 0.036, 1.482, 0.062), M.turnZ(x * 0.55), M.turnX(-0.5)], () => s.box(0, -0.028, 0, 0.055, 0.052, 0.012, o.collar, KIND.cloth, 0.005));
    if (o.tie) { piece([[1.13, 0.004], [1.17, 0.022], [1.3, 0.017], [1.42, 0.011]], o.tie, 0.011, KIND.cloth, 2); piece([[1.42, 0.012], [1.455, 0.017]], V.mul(GL.color(o.tie), 0.85), 0.014, KIND.cloth, 2); }
    if (o.apron) {
      piece([[0.62, 0.142], [0.76, 0.146], [0.90, 0.142], [1.0, 0.132], [1.08, 0.115], [1.14, 0.095], [1.33, 0.08]], o.apron, 0.009);
      for (const x of [-1, 1]) piece([[1.31, 0.009, x * 0.07], [1.38, 0.009, x * 0.068], [1.44, 0.009, x * 0.06], [1.478, 0.009, x * 0.05]], o.apron, 0.007, KIND.cloth, 1);
    }
    if (o.skirt) s.skin([[o.skirt, 0.215, 0.185], [(o.skirt + 0.95) / 2, 0.195, 0.16], [0.90, 0.172, 0.132], [1.0, 0.150, 0.114]].map(([y, rx, rz], j) => ({ c: o.skirtColor || top, p: ring(0, y, 0, rx * W, rz * W, 24), b: (i) => { const x = Math.cos(i / 24 * Math.PI * 2); return j > 1 ? [B.hips, 0, 0] : at(B.hips, x > 0 ? B.legL : B.legR, (j ? 0.25 : 0.5) * Math.min(1, Math.abs(x) + 0.25)); } })), KIND.cloth, { ends: [false, false] });

    if (o.coat) { const rows = [[o.coat, 0.232, 0.20], [(o.coat + 0.95) / 2, 0.208, 0.172], [0.92, 0.184, 0.146], [1.0, 0.166, 0.131]]; s.skin(rows.map(([y, rx, rz], j) => ({ c: top, p: Array.from({ length: 27 }, (_, i) => { const a = Math.PI / 2 - 0.20 - i / 26 * (Math.PI * 2 - 0.40), f = 1 + (j < 2 ? 0.035 * Math.sin(i * 1.7) : 0); return [Math.cos(a) * rx * W * f, y, Math.sin(a) * rz * f]; }), b: (i) => { const x = Math.cos(Math.PI / 2 - 0.2 - i / 26 * (Math.PI * 2 - 0.4)); return j > 1 ? [B.hips, 0, 0] : at(B.hips, x > 0 ? B.legL : B.legR, (j ? 0.15 : 0.32) * Math.min(1, Math.abs(x) + 0.2)); } })), KIND.cloth, { closed: false }); }

    // arms and hands
    for (const [side, arm, fore, hand] of [[1, B.armL, B.foreL, B.handL], [-1, B.armR, B.foreR, B.handR]]) {
      s.bones = [B.spine, 0, 0]; s.ball(side * 0.146, 1.405, 0, 0.056, 0.052, 0.052, top, KIND.cloth, 14);
      const reach = 1.45 - (o.sleeves ?? 1) * 0.52, thick = 0.92 + 0.08 * W;
      const parts = [[0.925, 0.212, 0.026, 0.021], [0.97, 0.211, 0.029, 0.025], [1.06, 0.207, 0.038, 0.035], [1.12, 0.204, 0.041, 0.039], [1.165, 0.202, 0.040, 0.041], [1.21, 0.199, 0.042, 0.042], [1.29, 0.193, 0.045, 0.047], [1.36, 0.183, 0.050, 0.053], [1.405, 0.170, 0.052, 0.055], [1.438, 0.150, 0.046, 0.050], [1.462, 0.125, 0.030, 0.038]];
      s.skin(cut(parts, reach).map(([y, x, rx, rz]) => { const cloth = y > reach, w = cloth ? 1.12 : 0.98; return { c: cloth ? top : skin, k: cloth ? KIND.cloth : KIND.skin, p: ring(x * side, y, 0, rx * w * thick, rz * w * thick, 12), b: y > 1.34 ? at(B.spine, arm, (1.47 - y) / 0.075 + 0.2) : y > 1.08 ? at(arm, fore, (1.225 - y) / 0.12) : at(fore, hand, (0.96 - y) / 0.04) }; }), KIND.skin);
      if (o.cuffs) { s.bones = [fore, 0, 0]; s.skin([[0.958, 0.0325, 0.029], [0.985, 0.034, 0.030]].map(([y, rx, rz]) => ({ c: o.cuffs, p: ring(0.2105 * side, y, 0, rx, rz, 14) })), KIND.cloth); }
      s.bones = [hand, 0, 0]; const hx = 0.213 * side;
      s.skin([[0.845, 0.017, 0.038], [0.875, 0.019, 0.042], [0.91, 0.019, 0.036], [0.94, 0.021, 0.025]].map(([y, rx, rz]) => ({ c: skin, p: ring(hx, y, 0.008, rx, rz, 12) })), KIND.skin);
      for (let f = 0; f < 4; f++) { const z = -0.022 + f * 0.0195, l = [0.052, 0.066, 0.07, 0.062][f]; s.bar([hx, 0.858, z], [hx - side * 0.007, 0.858 - l * 0.55, z + 0.002], 0.0098, skin, KIND.skin, 7, 0.009); s.ball(hx - side * 0.007, 0.858 - l * 0.55, z + 0.002, 0.009, 0.009, 0.009, skin, KIND.skin, 7); s.bar([hx - side * 0.007, 0.858 - l * 0.55, z + 0.002], [hx - side * 0.017, 0.858 - l, z + 0.002], 0.009, skin, KIND.skin, 7, 0.0075); }
      s.bar([hx - side * 0.004, 0.905, 0.034], [hx - side * 0.016, 0.862, 0.062], 0.0115, skin, KIND.skin, 7, 0.009); s.ball(hx - side * 0.016, 0.862, 0.062, 0.0092, 0.0092, 0.0092, skin, KIND.skin, 7);
      if (o.watch && side > 0) s.within([M.move(0.211, 0.955, 0)], () => { s.bones = [B.foreL, 0, 0]; s.lathe(0, 0, [[0.031, -0.008], [0.031, 0.008]], "#20242a", KIND.shine, 12, 1, 0.9); s.ball(0.03, 0, 0, 0.006, 0.014, 0.014, "#d9dde2", KIND.metal, 10); });
    }

    // the head
    s.bones = [B.head, 0, 0];
    const tone = GL.color(skin), rose = V.mix(tone, [0.55, 0.10, 0.07], 0.5), first = s.count;
    s.ball(HEAD[0], HEAD[1], HEAD[2], SIZE[0], SIZE[1], SIZE[2], (q) => V.mix(V.mul(tone, 1 - 0.16 * hill(q, 0.4, 0.17, 0.2, 0.12)), rose, Math.min(0.6, 0.34 * hill(q, 0.5, -0.2, 0.2, 0.16) + 0.25 * hill(q, 0, -0.17, 0.12, 0.09))).map((v) => v * (1 - (o.stubble || 0) * Math.max(0, Math.min(1, (-q[1] - 0.18) * 4)) * (q[2] > -0.2 ? 1 : 0))), KIND.skin, 76, face, 0.62);
    const deep = V.mul(tone, 0.62), lips = o.lips || V.mix(tone, [0.45, 0.08, 0.07], 0.45), curve = (q) => [q[0], q[1] + (o.smile ?? 1.1) * q[0] * q[0], q[2] - 0.9 * q[0] * q[0]];
    for (const x of [-1, 1]) {
      s.ball(x * 0.0895, 1.664, -0.004, 0.011, 0.027, 0.017, tone, KIND.skin, 12); s.ball(x * 0.0945, 1.664, -0.001, 0.006, 0.016, 0.009, deep, KIND.skin, 8);
      s.ball(x * 0.0365, 1.69, 0.0805, 0.0178, 0.0162, 0.0178, o.eyes || "#5a3a22", KIND.eye, 26, (q) => q, 0.55);
      s.bones = [B.lids, 0, 0]; const lid = (q) => [q[0], Math.max(-0.02, q[1]), q[2]];
      s.ball(x * 0.0365, 1.69, 0.0802, 0.0200, 0.0186, 0.0196, V.mix(V.mul(tone, 0.86), rose, 0.12), KIND.skin, 22, lid);
      { const pts = Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 2.0; return [x * 0.0365 + Math.sin(a) * 0.0203, 1.6900 + 0.0006 * i * (x > 0 ? 1 : -1) * 0, 0.0802 + Math.cos(a) * 0.0200]; }); for (let i = 0; i < 8; i++) s.bar(pts[i], pts[i + 1], o.lashes ? 0.0019 : 0.0012, "#17110e", KIND.cloth, 5); if (o.lashes) for (let i = 0; i < 9; i++) { const p = pts[i], a = (i / 8 - 0.5) * 2.0; s.bar(p, [p[0] + Math.sin(a) * 0.006 + x * 0.0014, p[1] + 0.0022, p[2] + Math.cos(a) * 0.0078], 0.0008, "#17110e", KIND.cloth, 4, 0.0003); } }
      s.bones = [B.head, 0, 0]; s.ball(x * 0.0365, 1.6885, 0.0795, 0.0196, 0.0180, 0.0188, V.mix(tone, rose, 0.18), KIND.skin, 18, (q) => [q[0], Math.min(-0.42 + 0.16 * q[0] * q[0], q[1]), q[2]]);
      if (o.earrings) { s.ball(x * 0.0935, 1.634, 0.0, 0.0052, 0.0052, 0.0052, o.earrings, KIND.metal, 8); if (o.drops) { s.bar([x * 0.0940, 1.632, 0.0], [x * 0.0945, 1.612, 0.0], 0.0011, o.earrings, KIND.metal, 5); s.ball(x * 0.0945, 1.605, 0.0, 0.0062, 0.0085, 0.0062, o.drops, KIND.metal, 10); } }
      s.bones = [B.brows, 0, 0]; s.within([M.move(x * 0.0385, 1.7185, 0.0945), M.turnY(x * 0.42), M.turnZ(-x * 0.10)], () => { const w = o.thick || 1, c = V.mul(GL.color(o.brows || o.hair || "#3a2a1e"), 0.8); for (let i = 0; i < 17; i++) { const f = i / 16, u = (f - 0.5) * 0.043 * x, y = -0.006 * (2 * f - 0.85) ** 2 + 0.0022, h = (0.0050 - 0.0032 * f) * w; s.bar([u, y - h, -0.0055 * (2 * f - 1) ** 2], [u + 0.0062 * x * (0.5 + f), y + h * 0.7, 0.0016 - 0.0055 * (2 * f - 1) ** 2], 0.0014, c, KIND.cloth, 4, 0.0006); } }); s.bones = [B.head, 0, 0];
    }
    s.ball(0, 1.6095, 0.1035, 0.0265, 0.0052, 0.0085, lips, KIND.skin, 18, curve); s.ball(0, 1.6005, 0.1030, 0.0215, 0.0064, 0.0090, V.mul(lips, 1.12), KIND.skin, 18, curve);
    s.bones = [B.mouth, 0, 0]; s.ball(0, 1.6055, 0.1075, 0.0190, 0.0135, 0.0064, "#3b0f10", 0, 14, curve); s.ball(0, 1.6125, 0.1105, 0.0140, 0.0038, 0.0045, "#f1ece4", KIND.shine, 10, curve); s.bones = [B.head, 0, 0];
    if (o.beard) { const from = s.index.length; shell(s, 1.02, V.mul(GL.color(o.beard), 0.7), KIND.cloth, (t) => { const e = (a, b, x) => { const k = Math.max(0, Math.min(1, x)); return a + (b - a) * k * k * (3 - 2 * k); }; return [-1, t > 0.47 ? -0.97 : e(e(-0.60, -0.34, (t - 0.05) / 0.1), 0.08, (t - 0.24) / 0.2)]; }, 0, 48); s.fur(from, o.long || 0.012, 8, { lean: [0, -0.5, 0.2], tip: 1.3 }); }
    if (o.beard || o.mustache) s.ball(0, 1.6255, 0.103, 0.027, 0.0065, 0.0065, V.mul(GL.color(o.mustache || o.beard), 0.8), KIND.hair, 14, (q) => [q[0], q[1] - 0.9 * q[0] * q[0] + 0.4, q[2] - 0.8 * q[0] * q[0]]);
    HAIR[o.style || "short"](s, o.cover || o.hair, o.cover ? o : undefined);
    if (o.glasses) for (const x of [-1, 1]) {
      const c = [x * 0.0375, 1.688, 0.113], N = 18, p = (i) => [c[0] + Math.cos(i / N * Math.PI * 2) * 0.0265, c[1] + Math.sin(i / N * Math.PI * 2) * 0.0225, c[2]];
      for (let i = 0; i < N; i++) s.bar(p(i), p(i + 1), 0.0019, o.glasses, KIND.shine, 5);
      s.bar([x * 0.064, 1.69, 0.112], [x * 0.09, 1.688, 0.01], 0.0018, o.glasses, KIND.shine, 5); if (x > 0) s.bar([-0.0115, 1.691, 0.113], [0.0115, 1.691, 0.113], 0.0018, o.glasses, KIND.shine, 5);
    }
    for (let i = first; i < s.count; i++) { const d = i * GL.STRIDE; if (s.data[d + 12] === B.head || [B.lids, B.mouth, B.brows].includes(s.data[d + 12])) { const w = 1 - s.data[d + 14], p = s.data.slice(d, d + 3), g = grown(p); for (let k = 0; k < 3; k++) s.data[d + k] += (g[k] - p[k]) * w; } }
    if (o.headphones) { s.bones = [B.head, 0, 0]; for (const x of [-1, 1]) { s.ball(x * 0.106, 1.652, 0.0, 0.017, 0.036, 0.032, o.headphones, KIND.shine, 14); s.ball(x * 0.098, 1.652, 0.0, 0.015, 0.040, 0.036, "#1c2026", KIND.leather, 14); } const arc = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return [Math.cos(a) * 0.112, 1.672 + Math.sin(a) * 0.158, -0.006]; }); for (let i = 0; i < 12; i++) s.bar(arc[i], arc[i + 1], 0.0065, o.headphones, KIND.shine, 7); }
    if (o.bag) { // a shoulder bag on the left, with its strap across the body
      s.bones = [B.hips, 0, 0]; s.within([M.move(0.245, 0.80, 0.02), M.turnY(Math.PI / 2)], () => { s.box(0, 0, 0, 0.27, 0.19, 0.085, o.bag, KIND.leather, 0.018); s.box(0, 0.10, 0.046, 0.275, 0.095, 0.012, V.mul(GL.color(o.bag), 0.8), KIND.leather, 0.005); s.box(0, 0.095, 0.055, 0.035, 0.024, 0.008, "#d8b35a", KIND.metal, 0.003); });
      const strap = Array.from({ length: 15 }, (_, i) => { const f = i / 14, y = 0.985 + f * 0.47, x = 0.175 - f * 0.30; return front(Math.max(-0.12, x), y, 0.012); }); for (let i = 0; i < 14; i++) { const y = strap[i][1]; s.bones = at(B.hips, B.spine, (y - 0.96) / 0.2); s.bar(strap[i], strap[i + 1], 0.0075, V.mul(GL.color(o.bag), 0.9), KIND.leather, 6); } s.bones = [B.hips, 0, 0]; s.bar([0.232, 0.985, 0.02], strap[0], 0.0075, V.mul(GL.color(o.bag), 0.9), KIND.leather, 6); }
    if (o.case) { s.bones = [B.handR, 0, 0]; s.box(-0.213, 0.50, 0.01, 0.085, 0.27, 0.37, o.case, KIND.leather, 0.02); s.bar([-0.213, 0.77, -0.055], [-0.213, 0.805, -0.04], 0.007, "#d8b35a", KIND.metal, 6); s.bar([-0.213, 0.77, 0.075], [-0.213, 0.805, 0.06], 0.007, "#d8b35a", KIND.metal, 6); s.bar([-0.213, 0.805, -0.045], [-0.213, 0.805, 0.065], 0.011, V.mul(GL.color(o.case), 0.7), KIND.leather, 7); }
    if (o.guitar) { // held in front of the body, its neck to the left
      s.bones = [B.spine, 0, 0]; s.within([M.move(-0.045, 1.045, 0.205), M.turnZ(0.30), M.turnX(-0.10)], () => {
        const side = (z, k) => ({ c: k ? "#8a4a1f" : "#c98a45", k: KIND.shine, p: Array.from({ length: 36 }, (_, i) => { const a = -i / 36 * Math.PI * 2, c = Math.cos(a), r = c < 0 ? 1.16 : 0.92, waist = 1 - 0.20 * Math.exp(-((c - 0.12) ** 2) * 16); return [c * 0.205, Math.sin(a) * 0.150 * r * waist, z]; }) });
        s.skin([side(-0.045, 1), side(0.045, 1), side(0.047, 0)], KIND.shine); s.within([M.turnX(Math.PI / 2)], () => s.lathe(0.055, 0, [[0.043, 0.0475], [0.043, 0.0495]], "#22140c", 0, 20)); s.box(-0.10, -0.028, 0.052, 0.02, 0.056, 0.012, "#22140c", KIND.wood);
        s.box(0.36, -0.026, 0.040, 0.40, 0.052, 0.024, "#3a2214", KIND.wood, 0.006); s.box(0.61, -0.036, 0.036, 0.13, 0.072, 0.02, "#3a2214", KIND.wood, 0.006); for (let i = 0; i < 6; i++) s.bar([-0.10, -0.020 + i * 0.008, 0.067], [0.56, -0.018 + i * 0.0072, 0.067], 0.0007, "#e9e6df", KIND.metal, 4);
      });
    }
    if (o.extra) o.extra(s, B, ring);
    return s;
  }

  // ------------------------------------------------------------- moving
  const REST = JOINTS.map(() => [0, 0, 0]), sway = (t, a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.73 + b * 2.1) * 0.4;

  // Each way of moving gives the turns of the joints at a moment. "p" is the step, "m" how fast (0 to 1), "seed" makes people differ.
  const WAYS = {
    stand(q, t, a) {
      const b = Math.sin(t * 1.5 + a.seed);
      q.spine = [0.02 + b * 0.012, Math.sin(t * 0.31 + a.seed) * 0.05, 0]; q.head = [Math.sin(t * 0.43 + a.seed) * 0.03, Math.sin(t * 0.27 + a.seed * 2) * 0.12, 0];
      q.armL = [0.04, 0, 0.07 + b * 0.01]; q.armR = [0.04, 0, -0.07 - b * 0.01]; q.foreL = [-0.18, 0, 0]; q.foreR = [-0.18, 0, 0];
      q.hips = [0, 0, Math.sin(t * 0.37 + a.seed) * 0.02]; q.legL = [0, 0, 0.03]; q.legR = [0, 0, -0.03];
    },
    walk(q, t, a) {
      const s = Math.sin(a.p), c = Math.cos(a.p), A = 0.34 + 0.34 * a.m, k = 0.25 + 0.95 * a.m;
      q.legL = [-s * A - 0.05, 0, 0.01]; q.legR = [s * A - 0.05, 0, -0.01];
      q.shinL = [0.12 + Math.max(0, c) ** 1.4 * k, 0, 0]; q.shinR = [0.12 + Math.max(0, -c) ** 1.4 * k, 0, 0];
      q.footL = [-0.05 + Math.max(0, -s) * 0.35 - Math.max(0, s) * 0.12, 0, 0]; q.footR = [-0.05 + Math.max(0, s) * 0.35 - Math.max(0, -s) * 0.12, 0, 0];
      q.armL = [s * A * 0.95, 0, 0.09]; q.armR = [-s * A * 0.95, 0, -0.09]; q.foreL = [-0.3 - 0.75 * a.m + s * 0.15, 0, 0]; q.foreR = [-0.3 - 0.75 * a.m - s * 0.15, 0, 0];
      q.hips = [0, s * 0.1, c * 0.025]; q.spine = [0.05 + 0.09 * a.m, -s * 0.2, 0]; q.head = [-0.04 - 0.05 * a.m, s * 0.1, 0]; q.rise = -0.012 - 0.02 * a.m + 0.022 * Math.cos(a.p * 2 + 0.4);
    },
    talk(q, t, a) {
      WAYS.stand(q, t, a);
      q.armR = [-0.32 + sway(t, 1.7, a.seed) * 0.22, 0, -0.16]; q.foreR = [-1.25 + sway(t, 2.3, a.seed + 1) * 0.42, 0.25, 0]; q.handR = [0, 0, sway(t, 2.9, a.seed) * 0.25];
      q.armL = [-0.2 + sway(t, 1.4, a.seed + 3) * 0.2, 0, 0.14]; q.foreL = [-0.95 + sway(t, 1.9, a.seed + 4) * 0.45, -0.25, 0];
      q.head = [sway(t, 2.1, a.seed) * 0.07, sway(t, 1.1, a.seed + 2) * 0.12, sway(t, 1.3, a.seed) * 0.05]; q.spine = [0.03, sway(t, 0.9, a.seed) * 0.07, 0];
    },
    wave(q, t, a) { WAYS.stand(q, t, a); q.armR = [-0.35, 0, -2.45]; q.foreR = [-0.25, 0, -0.35 + Math.sin(t * 9) * 0.42]; q.handR = [0, 0, Math.sin(t * 9 - 0.6) * 0.3]; q.head = [-0.03, 0.05, 0.06]; },
    cheer(q, t, a) { WAYS.stand(q, t, a); const j = Math.abs(Math.sin(t * 5 + a.seed)); q.armL = [-0.25, 0, 2.55 + j * 0.2]; q.armR = [-0.25, 0, -2.55 - j * 0.2]; q.foreL = [-0.3 - j * 0.35, 0, 0]; q.foreR = [-0.3 - j * 0.35, 0, 0]; q.legL = [-0.25 * (1 - j), 0, 0.03]; q.legR = [-0.25 * (1 - j), 0, -0.03]; q.shinL = [0.5 * (1 - j), 0, 0]; q.shinR = [0.5 * (1 - j), 0, 0]; q.footL = [-0.25 * (1 - j), 0, 0]; q.footR = [-0.25 * (1 - j), 0, 0]; q.rise = j * 0.09 - 0.035 * (1 - j); q.head = [-0.12, 0, 0]; },
    worry(q, t, a) { WAYS.stand(q, t, a); q.spine = [0.13, 0, 0]; q.head = [0.2, Math.sin(t * 1.1) * 0.14, 0]; q.armR = [-0.62, 0, -0.1]; q.foreR = [-2.25, 0.35, 0]; q.armL = [-0.42, 0, 0.02]; q.foreL = [-1.35, -0.9, 0]; },
    think(q, t, a) { WAYS.stand(q, t, a); q.armR = [-0.72, 0, -0.05]; q.foreR = [-2.2, 0.42, 0]; q.armL = [-0.38, 0, 0.0]; q.foreL = [-1.4, -1.05, 0]; q.head = [-0.06, 0.16, 0.08]; },
    sit(q, t, a) { WAYS.stand(q, t, a); q.rise = -0.47; q.legL = [-1.5, 0, 0.07]; q.legR = [-1.5, 0, -0.07]; q.shinL = [1.5, 0, 0]; q.shinR = [1.5, 0, 0]; q.armL = [-0.35, 0, 0.08]; q.armR = [-0.35, 0, -0.08]; q.foreL = [-0.75, -0.2, 0]; q.foreR = [-0.75, 0.2, 0]; },
    carry(q, t, a) { WAYS[a.m > 0.05 ? "walk" : "stand"](q, t, a); q.armL = [-0.42, 0, 0.1]; q.armR = [-0.42, 0, -0.1]; q.foreL = [-1.15, -0.12, 0]; q.foreR = [-1.15, 0.12, 0]; q.spine = [-0.03, 0, 0]; },
    play(q, t, a) { const b = Math.sin(t * 4.2); WAYS.stand(q, t, a); q.armR = [-0.35, 0, -0.22]; q.foreR = [-1.35 + Math.sin(t * 8.4) * 0.16, 1.0, 0]; q.armL = [-0.6, 0, 0.45]; q.foreL = [-1.55, -0.12 + Math.sin(t * 1.05) * 0.1, 0]; q.head = [0.12 + b * 0.06, 0.14, b * 0.05]; q.spine = [0.02, 0.04, b * 0.03]; q.hips = [0, 0, -b * 0.03]; q.rise = -0.008 + b * 0.006; q.legL = [-0.08, 0, 0.05]; q.shinL = [0.12, 0, 0]; },
    dance(q, t, a) { const v = t * 4.2 + a.seed, s = Math.sin(v), d = Math.abs(Math.cos(v)); WAYS.stand(q, t, a); q.hips = [0, s * 0.25, s * 0.1]; q.spine = [0.03, -s * 0.3, -s * 0.1]; q.armL = [-0.7 - s * 0.3, 0, 0.5]; q.armR = [-0.7 + s * 0.3, 0, -0.5]; q.foreL = [-1.6 + s * 0.4, 0, 0]; q.foreR = [-1.6 - s * 0.4, 0, 0]; q.legL = [-0.22 * d - Math.max(0, s) * 0.3, 0, 0.09]; q.legR = [-0.22 * d - Math.max(0, -s) * 0.3, 0, -0.09]; q.shinL = [0.44 * d + Math.max(0, s) * 0.5, 0, 0]; q.shinR = [0.44 * d + Math.max(0, -s) * 0.5, 0, 0]; q.footL = [-0.2 * d, 0, 0]; q.footR = [-0.2 * d, 0, 0]; q.rise = -0.03 * d; q.head = [s * 0.06, -s * 0.1, s * 0.08]; },
    point(q, t, a) { WAYS.stand(q, t, a); q.armR = [-1.45, 0, -0.35]; q.foreR = [-0.12, 0, 0]; q.head = [-0.02, -0.25, 0]; },
    show(q, t, a) { WAYS.stand(q, t, a); q.armR = [-0.55, 0, -0.55]; q.foreR = [-1.0, -0.5, 0]; q.handR = [0, 0, -0.5]; q.armL = [-0.1, 0, 0.1]; q.foreL = [-0.4, 0, 0]; },
    clap(q, t, a) { const c = Math.abs(Math.sin(t * 7 + a.seed)); WAYS.stand(q, t, a); q.armL = [-0.75, 0, 0.12]; q.armR = [-0.75, 0, -0.12]; q.foreL = [-1.25, -0.55 - 0.22 * (1 - c), 0]; q.foreR = [-1.25, 0.55 + 0.22 * (1 - c), 0]; q.head = [-0.05, 0, 0.04]; },
  };

  // One person in the world: where they are, what they do, and the skeleton that follows from it.
  function actor(mesh, o = {}) {
    const now = JOINTS.map(() => [0, 0, 0]), bones = new Float32Array(16 * 20), world = [];
    return {
      ...o, mesh, bones, x: o.x || 0, y: o.y || 0, z: o.z || 0, turn: o.turn || 0, size: o.size || 1, way: o.way || "stand", seed: o.seed ?? Math.random() * 6, p: 0, m: 0, rise: 0,
      voice: 0, mood: o.mood || 0, open: 0, blink: 2 + Math.random() * 3, look: null, gaze: [0, 0], model: M.one(), first: true,
      step(dt, t) {
        const q = {}; WAYS[this.way](q, t, this);
        const quick = this.first ? 1 : 1 - Math.exp(-dt * (this.way === "walk" ? 16 : 9)); this.first = false;
        // look at someone, as far as a neck can turn
        let want = [0, 0];
        if (this.look) {
          const dx = this.look[0] - this.x, dz = this.look[2] - this.z, away = Math.hypot(dx, dz);
          let a = Math.atan2(dx, dz) - this.turn; a = Math.atan2(Math.sin(a), Math.cos(a));
          if (Math.abs(a) < 1.9) want = [Math.max(-1.05, Math.min(1.05, a)), Math.max(-0.35, Math.min(0.4, Math.atan2(this.look[1] - 1.62 * this.size - this.y, away)))];
        }
        const slow = 1 - Math.exp(-dt * 6); this.gaze[0] += (want[0] - this.gaze[0]) * slow; this.gaze[1] += (want[1] - this.gaze[1]) * slow;
        JOINTS.forEach(([name], i) => { const g = q[name] || REST[i]; for (let k = 0; k < 3; k++) now[i][k] += (g[k] - now[i][k]) * quick; });
        this.rise += ((q.rise || 0) - this.rise) * quick;
        this.blink -= dt; if (this.blink < -0.14) this.blink = 1.6 + Math.random() * 3.6;
        const shut = this.blink < 0 ? Math.sin(-this.blink / 0.14 * Math.PI) : 0;
        const loud = this.voice > 0 ? Math.max(0, 0.35 + 0.45 * Math.sin(t * 17 + this.seed) + 0.4 * Math.sin(t * 27.3)) : 0; this.open += (loud - this.open) * (1 - Math.exp(-dt * 26));
        JOINTS.forEach(([name, parent, x, y, z], i) => {
          const r = now[i]; let turn = GL.chain(M.turnY(r[1]), M.turnZ(r[2]), M.turnX(r[0]));
          if (name === "head") turn = GL.chain(M.turnY(this.gaze[0] * 0.75), M.turnX(-this.gaze[1] * 0.8), turn);
          if (name === "spine") turn = GL.chain(M.turnY(this.gaze[0] * 0.25), turn);
          if (name === "lids") turn = M.turnX(-0.46 + shut * 1.02 + (this.sleepy || 0));
          if (name === "mouth") turn = M.size(1 + this.mood * 0.25 - this.open * 0.25, 0.06 + this.open, 0.5 + this.open * 0.5);
          if (name === "brows") turn = GL.chain(M.move(0, this.mood * 0.0045 + this.open * 0.0025, 0));
          const local = GL.chain(M.move(x, y + (parent < 0 ? this.rise : 0), z), turn, M.move(-x, -y, -z));
          world[i] = parent < 0 ? local : M.mul(world[parent], local); bones.set(world[i], i * 16);
        });
        this.model = GL.chain(M.move(this.x, this.y, this.z), M.turnY(this.turn), M.size(this.size));
      },
    };
  }

  return { person, actor, B, JOINTS, WAYS, ring };
})();
