// A small 3D engine: shapes, light, shadows and sky. It knows nothing about the game.
// Everything is made here from numbers. No model, picture or code comes from anywhere else.
"use strict";

const GL = (() => {
  // ------------------------------------------------------------- small mathematics (columns first, as WebGL wants)

  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    unit: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  };
  const M = {
    one: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    move: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
    size: (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
    turnX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
    turnY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
    turnZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    lens(fov, aspect, near, far) {
      const f = 1 / Math.tan(fov / 2), k = 1 / (near - far);
      return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * k, -1, 0, 0, 2 * far * near * k, 0]);
    },
    box(w, h, near, far) { return new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]); },
    look(eye, at, up = [0, 1, 0]) {
      const z = V.unit(V.sub(eye, at)), x = V.unit(V.cross(up, z)), y = V.cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
    },
    at: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]],
    back(m) { // the inverse
      const o = new Float32Array(16), a = m;
      const b = [a[0] * a[5] - a[1] * a[4], a[0] * a[6] - a[2] * a[4], a[0] * a[7] - a[3] * a[4], a[1] * a[6] - a[2] * a[5], a[1] * a[7] - a[3] * a[5], a[2] * a[7] - a[3] * a[6],
        a[8] * a[13] - a[9] * a[12], a[8] * a[14] - a[10] * a[12], a[8] * a[15] - a[11] * a[12], a[9] * a[14] - a[10] * a[13], a[9] * a[15] - a[11] * a[13], a[10] * a[15] - a[11] * a[14]];
      const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
      o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d;
      o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
      o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d;
      o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
      o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d;
      o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
      o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d;
      o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
      return o;
    },
  };
  const chain = (...list) => list.reduce((a, b) => M.mul(a, b));

  const colors = new Map();
  function color(hex) { // "#rrggbb" as light, not as screen values
    if (Array.isArray(hex)) return hex;
    if (hex.c) return color(hex.c); // a fabric
    if (!colors.has(hex)) colors.set(hex, [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }));
    return colors.get(hex);
  }

  // The kinds of surface. The numbers are the ones in the shader below.
  const KIND = { plain: 0, paving: 1, grass: 2, asphalt: 3, brick: 4, wood: 5, water: 6, glass: 7, leaves: 8, lamp: 9, skin: 10, picture: 11, cloth: 12, metal: 13, tiles: 14, plaster: 15, shine: 16, fur: 17, hair: 18, eye: 19, knit: 20, denim: 21, stripe: 22, plaid: 23, floral: 24, satin: 25, leather: 26 };
  // A fabric: its color, its kind and the color of its pattern, packed into one number.
  const fabric = (c, kind, second = "#ffffff") => ({ c, k: KIND[kind], b: parseInt(second.slice(1), 16) });
  const STRIDE = 15; // position 3, normal 3, color 3, kind 1, picture place 2, bones 2, share of the second bone 1

  // ------------------------------------------------------------- shapes

  class Shape {
    constructor() { this.data = []; this.index = []; this.count = 0; this.m = M.one(); this.stack = []; this.bones = [0, 0, 0]; }
    save() { this.stack.push(this.m); return this; }
    load() { this.m = this.stack.pop(); return this; }
    place(...list) { this.m = chain(this.m, ...list); return this; }
    within(list, draw) { this.save().place(...list); draw(this); return this.load(); }

    point(p, n, c, kind, u = 0, v = 0, bones = this.bones) {
      const m = this.m;
      const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
      const q = V.unit([m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]);
      this.data.push(x, y, z, q[0], q[1], q[2], c[0], c[1], c[2], kind, u, v, bones[0], bones[1], bones[2]);
      return this.count++;
    }
    // Four corners, against the clock as seen from outside. uv: [u0, v0, u1, v1] in the picture.
    quad(a, b, c, d, paint, kind = 0, uv = null) {
      const k = color(paint), n = V.unit(V.cross(V.sub(b, a), V.sub(d, a))), t = uv || [0, 0, 0, 0];
      const i = this.point(a, n, k, kind, t[0], t[3]);
      this.point(b, n, k, kind, t[2], t[3]); this.point(c, n, k, kind, t[2], t[1]); this.point(d, n, k, kind, t[0], t[1]);
      this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
      return this;
    }
    tri(a, b, c, paint, kind = 0) {
      const k = color(paint), n = V.unit(V.cross(V.sub(b, a), V.sub(c, a))), i = this.point(a, n, k, kind);
      this.point(b, n, k, kind); this.point(c, n, k, kind);
      this.index.push(i, i + 1, i + 2);
      return this;
    }
    // A box that stands on y. x and z are its middle. "soft" cuts the edges so that they catch the light.
    box(x, y, z, w, h, d, paint, kind = 0, soft = 0) {
      const a = w / 2, c = d / 2, b = Math.min(soft, a * 0.9, c * 0.9, h * 0.45);
      const X = [x - a, x + a], Y = [y, y + h], Z = [z - c, z + c];
      const face = (p, q, r, s) => this.quad(p, q, r, s, paint, kind);
      face([X[0] + b, Y[0] + b, Z[1]], [X[1] - b, Y[0] + b, Z[1]], [X[1] - b, Y[1] - b, Z[1]], [X[0] + b, Y[1] - b, Z[1]]);
      face([X[1] - b, Y[0] + b, Z[0]], [X[0] + b, Y[0] + b, Z[0]], [X[0] + b, Y[1] - b, Z[0]], [X[1] - b, Y[1] - b, Z[0]]);
      face([X[1], Y[0] + b, Z[1] - b], [X[1], Y[0] + b, Z[0] + b], [X[1], Y[1] - b, Z[0] + b], [X[1], Y[1] - b, Z[1] - b]);
      face([X[0], Y[0] + b, Z[0] + b], [X[0], Y[0] + b, Z[1] - b], [X[0], Y[1] - b, Z[1] - b], [X[0], Y[1] - b, Z[0] + b]);
      face([X[0] + b, Y[1], Z[1] - b], [X[1] - b, Y[1], Z[1] - b], [X[1] - b, Y[1], Z[0] + b], [X[0] + b, Y[1], Z[0] + b]);
      if (y > 0.01) face([X[0] + b, Y[0], Z[0] + b], [X[1] - b, Y[0], Z[0] + b], [X[1] - b, Y[0], Z[1] - b], [X[0] + b, Y[0], Z[1] - b]);
      if (b) {
        for (const [i, s] of [[0, -1], [1, 1]]) {
          // edges along the top and the bottom, then the four standing ones
          const zs = Z[i], xs = X[i], zi = zs - s * b, xi = xs - s * b;
          const e = (p, q, r, t) => (s > 0 ? face(p, q, r, t) : face(q, p, t, r));
          e([X[0] + b, Y[1] - b, zs], [X[1] - b, Y[1] - b, zs], [X[1] - b, Y[1], zi], [X[0] + b, Y[1], zi]);
          e([xs, Y[1] - b, Z[1] - b], [xs, Y[1] - b, Z[0] + b], [xi, Y[1], Z[0] + b], [xi, Y[1], Z[1] - b]);
          e([X[0] + b, Y[0], zi], [X[1] - b, Y[0], zi], [X[1] - b, Y[0] + b, zs], [X[0] + b, Y[0] + b, zs]);
          e([xi, Y[0], Z[1] - b], [xi, Y[0], Z[0] + b], [xs, Y[0] + b, Z[0] + b], [xs, Y[0] + b, Z[1] - b]);
        }
        const up = (p, q) => face([p[0], Y[0] + b, p[1]], [q[0], Y[0] + b, q[1]], [q[0], Y[1] - b, q[1]], [p[0], Y[1] - b, p[1]]);
        up([X[1] - b, Z[1]], [X[1], Z[1] - b]); up([X[1], Z[0] + b], [X[1] - b, Z[0]]); up([X[0] + b, Z[0]], [X[0], Z[0] + b]); up([X[0], Z[1] - b], [X[0] + b, Z[1]]);
        for (const [i, sx] of [[0, -1], [1, 1]]) for (const [j, sz] of [[0, -1], [1, 1]]) for (const [k, sy] of [[0, -1], [1, 1]]) {
          const p = [X[i], Y[k] - sy * b, Z[j] - sz * b], q = [X[i] - sx * b, Y[k] - sy * b, Z[j]], r = [X[i] - sx * b, Y[k], Z[j] - sz * b];
          if (sx * sy * sz > 0) this.tri(q, p, r, paint, kind); else this.tri(p, q, r, paint, kind);
        }
      }
      return this;
    }
    // A smooth skin over rings of points. rings: [{ p: [[x, y, z], ...], c: color, b: bones }]; every ring has the same number of points.
    skin(rings, kind = 0, { closed = true, ends = [true, true], flat = false } = {}) {
      const n = rings[0].p.length, first = this.count, start = this.index.length, w = closed ? n + 1 : n;
      const each = (v, i) => (typeof v === "function" ? v(i % n) : v);
      for (const r of rings) for (let i = 0; i < w; i++) { const c = each(r.c, i), uv = r.t ? r.t(i % n) : [c.b || 0, 0]; this.point(r.p[i % n], [0, 1, 0], color(c), r.k === KIND.skin ? r.k : c.k ?? r.k ?? kind, uv[0], uv[1], each(r.b, i) || this.bones); }
      for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i + 1 < w; i++) {
        const a = first + j * w + i, b = a + 1, c = a + w, d = c + 1;
        this.index.push(a, b, d, a, d, c);
      }
      this.soften(first, start, flat);
      const cap = (ring, turn) => {
        const p = ring.p, mid = p.reduce((s, q) => V.add(s, q), [0, 0, 0]).map((v) => v / n), paint = each(ring.c, 0), k = color(paint), look = ring.k === KIND.skin ? ring.k : paint.k ?? ring.k ?? kind, b = each(ring.b, 0) || this.bones, from = this.count, begin = this.index.length;
        const m = this.point(mid, [0, 1, 0], k, look, paint.b || 0, 0, b), at = this.count;
        for (let i = 0; i < n; i++) this.point(p[i], [0, 1, 0], k, look, paint.b || 0, 0, b);
        for (let i = 0; i < n; i++) turn ? this.index.push(m, at + (i + 1) % n, at + i) : this.index.push(m, at + i, at + (i + 1) % n);
        this.soften(from, begin);
      };
      if (closed && ends[0]) cap(rings[0], true);
      if (closed && ends[1]) cap(rings[rings.length - 1], false);
      return this;
    }
    // Normals from the triangles: points in the same place share one, so there is no seam.
    soften(first, start, flat = false) {
      const d = this.data, sum = new Map(), key = (i) => { const o = i * STRIDE; return `${Math.round(d[o] * 5000)},${Math.round(d[o + 1] * 5000)},${Math.round(d[o + 2] * 5000)}`; };
      for (let t = start; t < this.index.length; t += 3) {
        const [a, b, c] = [this.index[t], this.index[t + 1], this.index[t + 2]], P = (i) => [d[i * STRIDE], d[i * STRIDE + 1], d[i * STRIDE + 2]];
        const n = V.cross(V.sub(P(b), P(a)), V.sub(P(c), P(a)));
        for (const i of [a, b, c]) { const k = flat ? i : key(i), s = sum.get(k); if (s) { s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } else sum.set(k, n.slice()); }
      }
      for (let i = first; i < this.count; i++) { const n = V.unit(sum.get(flat ? i : key(i)) || [0, 1, 0]), o = i * STRIDE; d[o + 3] = n[0]; d[o + 4] = n[1]; d[o + 5] = n[2]; }
      return this;
    }
    // Fur: copies of the skin made since "from", each a little further out. The shader leaves only the hairs.
    fur(from, length, layers = 7, { kind = KIND.fur, lean = [0, -0.5, 0], only = null, tip = 1.25 } = {}) {
      const end = this.index.length, d = this.data, map = new Map();
      for (let l = 1; l <= layers; l++) {
        map.clear(); const f = l / layers;
        for (let t = from; t < end; t += 3) {
          const tri = [this.index[t], this.index[t + 1], this.index[t + 2]], long = tri.map((i) => (only ? only([d[i * STRIDE], d[i * STRIDE + 1], d[i * STRIDE + 2]], i) : 1));
          if (Math.max(...long) <= 0.02) continue;
          tri.forEach((i, k) => {
            if (!map.has(i)) {
              const o = i * STRIDE, h = length * Math.max(0, long[k]) * f, n = [d[o + 3], d[o + 4], d[o + 5]], s = 0.62 + (tip - 0.62) * f;
              const q = [n[0] * h + lean[0] * h * f, n[1] * h + lean[1] * h * f, n[2] * h + lean[2] * h * f];
              d.push(d[o] + q[0], d[o + 1] + q[1], d[o + 2] + q[2], n[0], n[1], n[2], d[o + 6] * s, d[o + 7] * s, d[o + 8] * s, kind, f, h, d[o + 12], d[o + 13], d[o + 14]); map.set(i, this.count++);
            }
            this.index.push(map.get(i));
          });
        }
      }
      return this;
    }
    // Rings around an upright line. profile: [[radius, y, color?], ...] from the bottom up.
    lathe(x, z, profile, paint, kind = 0, parts = 20, wide = 1, deep = 1) {
      return this.skin(profile.map(([r, y, c]) => ({ c: c || paint, p: Array.from({ length: parts }, (_, i) => { const a = -i / parts * Math.PI * 2; return [x + Math.cos(a) * r * wide, y, z + Math.sin(a) * r * deep]; }) })), kind, { ends: [profile[0][0] > 0.001, profile[profile.length - 1][0] > 0.001] });
    }
    tube(x, y, z, r, h, paint, kind = 0, parts = 14) { return this.lathe(x, z, [[r, y], [r, y + h]], paint, kind, parts); }
    ball(x, y, z, rx, ry, rz, paint, kind = 0, parts = 14, bend = null, front = 0, zoom = 1) { // "front" puts more of the points on the +z side
      const rows = Math.max(6, Math.round(parts * 0.6)), rings = [];
      for (let j = 0; j <= rows; j++) {
        const t = -Math.PI / 2 + j / rows * Math.PI, r = Math.max(0.0001, Math.cos(t));
        const at = (i) => { let a = -i / parts * Math.PI * 2; if (front) a = Math.PI / 2 + (a - Math.PI / 2) + front * Math.sin(-(a - Math.PI / 2) ); return [Math.cos(a) * r, Math.sin(t), Math.sin(a) * r]; };
        rings.push({ c: typeof paint === "function" ? (i) => paint(at(i)) : paint, t: kind === KIND.eye ? (i) => at(i).map((v) => v * zoom) : null, p: Array.from({ length: parts }, (_, i) => { let q = at(i); if (bend) q = bend(q); return [x + q[0] * rx, y + q[1] * ry, z + q[2] * rz]; }) });
      }
      return this.skin(rings, kind, { ends: [false, false] });
    }
    // A round bar between two points.
    bar(a, b, r, paint, kind = 0, parts = 8, r2 = r) {
      const d = V.unit(V.sub(b, a)), side = V.unit(V.cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), up = V.cross(side, d);
      const ring = (p, q) => ({ c: paint, p: Array.from({ length: parts }, (_, i) => { const t = i / parts * Math.PI * 2; return V.add(p, V.add(V.mul(side, Math.cos(t) * q), V.mul(up, Math.sin(t) * q))); }) });
      return this.skin([ring(a, r), ring(b, r2)], kind);
    }
    // A flat picture that looks toward +z, from the shared sheet of pictures.
    picture(x, y, z, w, h, uv, light = false) { return this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], light ? [2, 2, 2] : "#ffffff", KIND.picture, uv); }
  }

  // ------------------------------------------------------------- the picture on the screen

  const MOVE = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in float aKind;
  layout(location=4) in vec2 aUv; layout(location=5) in vec3 aBone;
  uniform mat4 uView, uModel, uSun; uniform mat4 uBones[20]; uniform float uSkin, uTime;
  out vec3 vPos, vNor, vCol, vShade; out vec2 vUv; flat out int vKind; out vec3 vLocal; flat out vec2 vFlat;
  void main() {
    vec4 p = vec4(aPos, 1.0); vec3 n = aNor;
    if (uSkin > 0.5) { mat4 b = uBones[int(aBone.x)] * (1.0 - aBone.z) + uBones[int(aBone.y)] * aBone.z; p = b * p; n = mat3(b) * n; }
    vLocal = aPos; vFlat = aUv;
    p = uModel * p; n = mat3(uModel) * n; vKind = int(aKind + 0.5);
    if (vKind == 17) vLocal = aPos - aNor * aUv.y;
    if (vKind == 8) { float s = sin(uTime * 1.3 + p.x * 0.7 + p.z * 0.5) + 0.5 * sin(uTime * 2.7 + p.x * 2.1 + p.y); p.xz += s * 0.018 * clamp(p.y - 1.0, 0.0, 4.0) * vec2(0.8, 0.6); }
    vPos = p.xyz; vNor = n; vCol = aCol; vUv = aUv; vec4 s = uSun * vec4(p.xyz + normalize(n) * 0.035, 1.0); vShade = s.xyz * 0.5 + 0.5;
    gl_Position = uView * p;
  }`;
  const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.1 + 3.7) + 0.0625 * noise(p * 8.3); }`;
  const FILM = `
  vec3 film(vec3 c) { c *= uExposure; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }`;
  const SKYCOLOR = `
  vec3 skyColor(vec3 d) {
    float up = clamp(d.y, 0.0, 1.0); vec3 c = mix(uHaze, uSky, pow(up, 0.55));
    float s = max(dot(d, uSunDir), 0.0); c += uSunColor * (0.10 * pow(s, 6.0) + 0.35 * pow(s, 60.0)); return c;
  }`;
  const PAINT = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 vPos, vNor, vCol, vShade; in vec2 vUv; flat in int vKind; in vec3 vLocal; flat in vec2 vFlat; out vec4 oColor;
  uniform vec3 uEye, uSunDir, uSunColor, uSky, uHaze, uGround; uniform float uTime, uExposure, uNight, uFog, uFade; uniform vec4 uTint; uniform vec3 uPaint;
  uniform sampler2DShadow uShadow; uniform sampler2D uPicture, uCorner; uniform vec4 uCornerBox; uniform vec4 uLamps[10]; uniform int uLampCount; uniform vec3 uLampColor;
  ${NOISE}${FILM}${SKYCOLOR}
  float shade(vec3 n) {
    vec3 s = vShade; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
    float bias = 0.0008 + 0.0022 * (1.0 - max(dot(n, uSunDir), 0.0)); vec2 px = 1.0 / vec2(textureSize(uShadow, 0)); float sum = 0.0;
    float a = hash(gl_FragCoord.xy) * 6.283; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
    vec2 o[8] = vec2[8](vec2(.3,.1), vec2(-.4,.35), vec2(.1,-.55), vec2(.7,.5), vec2(-.8,-.2), vec2(.2,.9), vec2(-.3,-.9), vec2(.95,-.35));
    for (int i = 0; i < 8; i++) sum += texture(uShadow, vec3(s.xy + r * o[i] * px * 2.1, s.z - bias));
    float edge = smoothstep(0.42, 0.5, max(abs(s.x - 0.5), abs(s.y - 0.5))); return mix(sum / 8.0, 1.0, edge);
  }
  vec3 bump(vec3 n, float h) { vec3 dx = dFdx(vPos), dy = dFdy(vPos), a = cross(dy, n), b = cross(n, dx); float d = dot(dx, a); return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b)); }
  vec3 second() { float v = floor(vFlat.x + 0.5); return pow(vec3(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0, vec3(2.2)); }
  float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  void main() {
    vec3 n = normalize(vNor), v = normalize(uEye - vPos), c = vCol * uPaint, red = vec3(0.0); float gloss = 0.04, hard = 20.0, wrap = 0.0, glow = 0.0, silk = 0.0;
    if (!gl_FrontFacing) n = -n;
    vec3 L = vLocal; float round_ = L.x + L.z * 0.92; vec3 ln = cross(dFdx(L), dFdy(L)); float seam = abs(ln.x) > 1.6 * abs(ln.z) ? L.z + 0.031 : L.x;
    vec2 flatAt = abs(n.y) > 0.6 ? vPos.xz : (abs(n.x) > abs(n.z) ? vPos.zy : vPos.xy);
    float far = length(uEye - vPos), fine = 1.0 - smoothstep(14.0, 45.0, far);
    if (vKind == 1) { vec2 t = vPos.xz / vec2(0.9, 0.6); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 f = fract(t); float line = smoothstep(0.0, 0.035, min(f.x, 1.0 - f.x)) * smoothstep(0.0, 0.05, min(f.y, 1.0 - f.y)); c *= mix(1.0, (0.72 + 0.28 * line) * (0.9 + 0.2 * hash(floor(t))), fine); c *= 0.92 + 0.16 * fbm(vPos.xz * 0.8); n = bump(n, (0.004 * line + 0.002 * noise(vPos.xz * 11.0)) * fine); gloss = 0.05; }
    else if (vKind == 2) { float g = fbm(vPos.xz * 0.35), b = noise(vPos.xz * 9.0) * fine; c *= 0.72 + 0.5 * g + 0.22 * b; c = mix(c, c * vec3(1.25, 1.12, 0.7), 0.5 * noise(vPos.xz * 0.12)); gloss = 0.0; }
    else if (vKind == 3) { c *= 0.86 + 0.2 * fbm(vPos.xz * 0.6) + 0.14 * (noise(vPos.xz * 24.0) - 0.5) * fine; gloss = 0.06; }
    else if (vKind == 4) { vec2 t = flatAt / vec2(0.25, 0.083); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 f = fract(t); float line = smoothstep(0.0, 0.05, min(f.x, 1.0 - f.x)) * smoothstep(0.0, 0.12, min(f.y, 1.0 - f.y)); c = mix(c * (0.92 + 0.1 * fbm(flatAt)), mix(vec3(0.42, 0.38, 0.34), c * (0.75 + 0.5 * hash(floor(t))), line), fine); n = bump(n, 0.006 * line * fine); gloss = 0.02; }
    else if (vKind == 5) { float t = flatAt.x * 5.0; c *= mix(1.0, 0.86 + 0.14 * smoothstep(0.0, 0.08, fract(t)), fine) * (0.86 + 0.28 * noise(vec2(t * 0.99, flatAt.y * 9.0) * vec2(1.0, 0.35))); gloss = 0.07; }
    else if (vKind == 6) { vec2 w = vPos.xz * 3.0; n = normalize(vec3((noise(w + uTime * 0.9) - 0.5) * 0.35, 1.0, (noise(w.yx - uTime * 0.8) - 0.5) * 0.35)); gloss = 0.9; hard = 180.0; }
    else if (vKind == 7) { gloss = 1.0; hard = 200.0; float room = hash(floor(vPos.xz * 0.45) + floor(vPos.y * 0.4)); glow = uNight * step(0.28, room) * (0.55 + 0.45 * hash(floor(vPos.xz * 0.45) + 3.0)); }
    else if (vKind == 8) { float leaf = noise(vPos.xy * 13.0 + vPos.z * 9.0) * 0.45 + noise(vPos.zy * 27.0 + vPos.x * 11.0) * 0.30 + noise(vPos.xz * 46.0 + vPos.y * 38.0) * 0.25, rim = 1.0 - abs(dot(n, v)); if ((far < 40.0 && leaf < rim * 0.62 - 0.08) || leaf < 1.0 - (far - 1.6) * 0.30) discard; n = normalize(n + (vec3(noise(vPos.yz * 24.0), noise(vPos.xz * 24.0), noise(vPos.xy * 24.0)) - 0.5) * 1.1 * fine); c *= 0.55 + 0.85 * leaf; c = mix(c, c * vec3(1.35, 1.2, 0.55), noise(vPos.xz * 3.0 + vPos.y) * 0.5); wrap = 0.45; gloss = 0.03; }
    else if (vKind == 9) { glow = 0.25 + uNight * 2.4; }
    else if (vKind == 10) { float near = 1.0 - smoothstep(2.0, 7.0, far); c *= 0.95 + 0.10 * noise(L.xy * 60.0 + L.z * 45.0); c.gb *= 1.0 - 0.05 * noise(L.xy * 170.0 + L.z * 90.0) * near; wrap = 0.24; gloss = 0.13; hard = 17.0; red = vec3(0.30, 0.055, 0.02); }
    else if (vKind == 11) { vec4 t = texture(uPicture, vUv); if (t.a < 0.3) discard; c = pow(t.rgb, vec3(2.2)) * min(vCol, vec3(1.0)); glow = vCol.r > 1.5 ? 0.12 + 0.75 * uNight : 0.0; }
    else if (vKind == 12 || vKind >= 20) {
      float near = 1.0 - smoothstep(4.0, 16.0, far), bend = 0.35 + 0.9 * exp(-pow((L.y - 1.18) * 9.0, 2.0)) + 0.9 * exp(-pow((L.y - 0.50) * 9.0, 2.0)) + 0.7 * exp(-pow((L.y - 0.14) * 11.0, 2.0)) + 0.5 * exp(-pow((L.y - 0.88) * 12.0, 2.0));
      float h = 0.0085 * bend * noise(vec2(round_ * 8.0 + L.y * 5.0, L.y * 19.0 - round_ * 6.0)) + 0.0032 * noise(vec2(round_ * 21.0, L.y * 44.0 + round_ * 12.0)); wrap = 0.12; gloss = 0.02;
      float weave = noise(vec2(round_, L.y) * 520.0);
      if (vKind == 20) { float row = abs(fract(seam * 62.0) - 0.5); c *= 0.72 + 0.40 * mix(0.65, abs(sin(L.y * 260.0 + row * 5.0)) * (0.7 + 0.6 * row), near); wrap = 0.3; }
      else if (vKind == 21) { float twill = 0.5 + 0.5 * sin((round_ + L.y) * 1500.0); c *= mix(1.0, 0.82 + 0.34 * twill * weave, near); c = mix(c, c * 1.75 + 0.02, smoothstep(0.45, 0.85, fbm(vec2(round_ * 5.0, L.y * 3.2) + 3.0)) * 0.55); }
      else if (vKind == 22) { float s = abs(fract(seam * 38.0) - 0.5); c = mix(c, second(), smoothstep(0.075, 0.03, s) * 0.55 * near); }
      else if (vKind == 23) { vec2 q = vec2(seam, L.y) * 12.5; vec2 f = abs(fract(q) - 0.5), thin = abs(fract(q + 0.5) - 0.5); c = mix(c, second(), 0.42 * step(f.x, 0.17) + 0.42 * step(f.y, 0.17)); c = mix(c, c * 0.3, 0.55 * max(step(thin.x, 0.025), step(thin.y, 0.025))); }
      else if (vKind == 24) { vec2 q = vec2(seam, L.y) * 19.0; vec2 id = floor(q), f = fract(q) - 0.5 - (vec2(hash(id), hash(id + 7.0)) - 0.5) * 0.42; float a = atan(f.y, f.x), petal = 0.19 + 0.085 * cos(a * 5.0 + hash(id + 3.0) * 6.0), d = length(f); c = mix(c, second() * (0.8 + 0.4 * hash(id + 5.0)), smoothstep(petal, petal - 0.03, d)); c = mix(c, vec3(0.85, 0.5, 0.05), smoothstep(0.075, 0.05, d)); }
      else if (vKind == 25) { gloss = 0.42; hard = 14.0; silk = 0.35; h *= 1.35; }
      else if (vKind == 26) { gloss = 0.38; hard = 34.0; silk = 0.15; h = h * 0.7 + 0.0007 * noise(vec2(round_, L.y) * 260.0) * near; }
      else c *= mix(1.0, 0.93 + 0.14 * weave, near);
      n = bump(n, h);
    }
    else if (vKind == 17) { // a layer of fur: only the hairs that reach this far
      vec3 q = L * 460.0, id = floor(q); float reach = hash3(id), d = length(fract(q) - 0.5); if (reach < vFlat.x * 0.92 || d > 0.86 - 0.52 * vFlat.x) discard; c *= 0.78 + 0.44 * hash3(id + 17.0); wrap = 0.38; gloss = 0.05; hard = 12.0; }
    else if (vKind == 18) { float a = atan(L.x, L.z + 0.02), streak = 0.6 * noise(vec2(a * 34.0, L.y * 9.0)) + 0.4 * noise(vec2(a * 95.0 + 5.0, L.y * 14.0)); n = normalize(n + normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 0.001) * (streak - 0.5) * 0.9); c *= 0.5 + 0.95 * streak; wrap = 0.2; gloss = 0.0; silk = -1.0 - streak; }
    else if (vKind == 19) { vec2 e = vUv - vec2(0.0, 0.02); float d = length(e), a = atan(e.y, e.x); vec3 iris = vCol * (0.65 + 0.9 * noise(vec2(a * 9.0, d * 6.0))) * (0.6 + 0.9 * smoothstep(0.6, 0.2, d)) + vCol * 0.5 * smoothstep(-0.1, -0.5, e.y); vec3 w = vec3(0.80, 0.77, 0.74) * (1.0 - 0.25 * smoothstep(0.4, 1.0, abs(vUv.x))); w = mix(w, vec3(0.75, 0.42, 0.38), 0.25 * smoothstep(0.75, 1.0, abs(vUv.x)));
      c = mix(iris, w, smoothstep(0.52, 0.58, d)); c *= 1.0 - 0.75 * smoothstep(0.44, 0.53, d) * smoothstep(0.62, 0.54, d); c = mix(vec3(0.004), c, smoothstep(0.21, 0.25, d)); c *= 0.55 + 0.45 * smoothstep(0.62, 0.15, vUv.y); c += vec3(1.6) * smoothstep(0.105, 0.07, length(vUv - vec2(0.17, 0.24))) + vec3(0.4) * smoothstep(0.07, 0.03, length(vUv - vec2(-0.16, -0.18))); gloss = 0.5; hard = 90.0; wrap = 0.3; }
    else if (vKind == 13) { gloss = 0.55; hard = 70.0; }
    else if (vKind == 14) { vec2 t = vec2(abs(n.x) > abs(n.z) ? vPos.z : vPos.x, vPos.y * 1.35) / vec2(0.3, 0.2); t.x += 0.5 * mod(floor(t.y), 2.0); c *= mix(1.0, (0.72 + 0.28 * smoothstep(0.0, 0.25, fract(t.y))) * (0.86 + 0.26 * hash(floor(t))), fine); }
    else if (vKind == 15) { c *= 0.93 + 0.12 * fbm(flatAt * 1.7); }
    else if (vKind == 16) { gloss = 0.6; hard = 90.0; }
    float raw = dot(n, uSunDir), lit = clamp((raw + wrap) / (1.0 + wrap), 0.0, 1.0); if (lit > 0.0) lit *= shade(n);
    float corner = 1.0; vec2 q = (vPos.xz - uCornerBox.xy) / uCornerBox.zw;
    if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) corner = mix(texture(uCorner, q).r, 1.0, clamp(vPos.y / 1.6, 0.0, 1.0));
    vec3 around = mix(uGround, uSky * 0.9 + uHaze * 0.35, n.y * 0.5 + 0.5) * corner;
    vec3 light = uSunColor * lit + around;
    if (red.r > 0.0) light += uSunColor * red * smoothstep(-0.35, 0.05, raw) * smoothstep(0.45, 0.05, raw);
    for (int i = 0; i < uLampCount; i++) { vec3 d = uLamps[i].xyz - vPos; float l = length(d); light += uLampColor * uLamps[i].w * max(dot(n, d / l) * 0.8 + 0.2, 0.0) / (1.0 + 0.45 * l * l); }
    vec3 h = normalize(uSunDir + v); float edge = pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 shown = c * light + uSunColor * lit * gloss * pow(max(dot(n, h), 0.0), hard) * 1.4;
    if (silk < 0.0) { vec3 T = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + 0.001); float th = dot(T, normalize(h + n * 0.25 * (silk + 1.5))), s = sqrt(max(0.0, 1.0 - th * th)); shown += (uSunColor * lit * 0.8 + around * 0.35) * (c * 1.6 + 0.02) * pow(s, 42.0) * smoothstep(-0.2, 0.5, dot(n, h)); }
    else if (silk > 0.0) shown += (c + 0.04) * (uSunColor * lit + around) * silk * pow(1.0 - max(dot(n, v), 0.0), 2.0);
    if (vKind == 6 || vKind == 7) { vec3 r = reflect(-v, n); shown = mix(shown * (vKind == 7 ? 0.5 : 1.0), skyColor(normalize(vec3(r.x, abs(r.y), r.z))), clamp(0.16 + 0.8 * edge, 0.0, 1.0) * (1.0 - 0.6 * uNight)); }
    else if (vKind == 13 || vKind == 16) { vec3 r = reflect(-v, n); shown += skyColor(normalize(vec3(r.x, abs(r.y), r.z))) * (0.10 + 0.4 * edge) * (vKind == 13 ? c + 0.15 : vec3(0.5)); }
    else shown += (uSky * 0.35 + uSunColor * 0.12 * lit) * edge * (vKind == 10 || vKind == 12 || vKind >= 17 ? 0.45 : 0.12);
    shown += (vKind == 7 ? vec3(1.0, 0.72, 0.38) : c) * glow;
    shown = mix(shown, uTint.rgb, uTint.a);
    vec3 dir = -v; shown = mix(shown, skyColor(normalize(vec3(dir.x, max(dir.y, 0.02), dir.z))), 1.0 - exp(-pow(far * uFog, 1.6)));
    oColor = vec4(film(shown), 1.0);
  }`;
  const SHADOW = `#version 300 es
  precision mediump float; void main() {}`;
  const SKY = [`#version 300 es
  out vec2 vAt; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; vAt = p; gl_Position = vec4(p, 0.9999, 1.0); }`, `#version 300 es
  precision highp float; in vec2 vAt; out vec4 oColor; uniform mat4 uUndo; uniform vec3 uSunDir, uSunColor, uSky, uHaze, uEye; uniform float uTime, uExposure, uNight, uSpace;
  ${NOISE}${FILM}${SKYCOLOR}
  void main() {
    vec4 a = uUndo * vec4(vAt, -1.0, 1.0), b = uUndo * vec4(vAt, 1.0, 1.0); vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
    vec3 c;
    if (uSpace > 0.5) {
      vec2 g = vec2(atan(d.z, d.x) * 190.0, asin(d.y) * 190.0); float s = hash(floor(g)); vec2 f = fract(g) - 0.5;
      c = vec3(0.008, 0.020, 0.036) + vec3(0.010, 0.024, 0.044) * fbm(d.xy * 3.0 + d.z) + vec3(0.5, 0.6, 0.8) * step(0.991, s) * smoothstep(0.28, 0.0, length(f)) * (0.2 + hash(floor(g) + 9.0));
      float away = length(cross(uEye, d)) - uSpace; c += vec3(0.05, 0.20, 0.42) * exp(-max(away, 0.0) * 11.0) * (dot(uEye, d) < 0.0 ? 1.0 : 0.0); // the air around the globe
    } else {
      c = skyColor(d); float s = max(dot(d, uSunDir), 0.0); c += uSunColor * smoothstep(0.9993, 0.9998, s) * 6.0;
      if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.12) * 0.9 + uTime * 0.004; float k = smoothstep(0.42, 0.78, fbm(p) + 0.1) * smoothstep(0.01, 0.22, d.y); vec3 cloud = mix(uSunColor * 0.42 + uSky * 0.6, uHaze * 1.1, 0.35); c = mix(c, cloud, k * 0.8); }
      c += vec3(0.8) * smoothstep(0.55, 1.0, uNight) * step(0.9975, hash(floor(d.xz / (d.y + 0.4) * 130.0))) * smoothstep(0.1, 0.5, d.y);
    }
    oColor = vec4(film(c), 1.0);
  }`];

  function open(canvas, { shadow = 2048 } = {}) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const build = (vertex, fragment) => {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace("[0]", "")] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    const paint = build(MOVE, PAINT), dark = build(MOVE, SHADOW), sky = build(...SKY), nothing = gl.createVertexArray();

    let size = shadow;
    const depth = gl.createTexture(), frame = gl.createFramebuffer();
    const setShadow = (n) => {
      size = n; gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, n, n, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    setShadow(size);

    const texture = (source, smooth = true) => {
      const t = gl.createTexture();
      const fill = (from) => {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const sharp = gl.getExtension("EXT_texture_filter_anisotropic"); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        if (smooth) gl.generateMipmap(gl.TEXTURE_2D);
      };
      fill(source); return { t, fill };
    };
    const blank = document.createElement("canvas"); blank.width = blank.height = 1; const pen = blank.getContext("2d"); pen.fillStyle = "#fff"; pen.fillRect(0, 0, 1, 1);
    const white = texture(blank, false);

    const upload = (shape) => {
      const a = gl.createVertexArray(), data = new Float32Array(shape.data), index = new Uint32Array(shape.index);
      gl.bindVertexArray(a);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 1, 9], [4, 2, 10], [5, 3, 12]].forEach(([i, n, at]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, at * 4); });
      gl.bindVertexArray(null);
      return { a, n: index.length };
    };

    const ONE = M.one(), WHITE = [1, 1, 1];
    // things: [{ mesh, model, bones, tint, paint, shadow }]. tint covers the light, paint colors the surface. scene: the camera, the light and the pictures.
    function draw(things, s) {
      const w = canvas.width, h = canvas.height;
      const view = M.mul(M.lens(s.fov || 0.8, w / h, s.near || 0.1, s.far || 260), M.look(s.eye, s.at));
      const span = s.shadowSpan || 46, step = span / size, back = 60;
      const turn = M.look(V.mul(s.sun, back), [0, 0, 0]), mid = M.at(turn, s.shadowAt || s.at);
      const lamp = M.mul(M.box(span, span, 1, back * 2.2), M.mul(M.move(-Math.round(mid[0] / step) * step, -Math.round(mid[1] / step) * step, -(mid[2] + back)), turn));
      const run = (prog, seen) => {
        for (const o of things) {
          if (o.hidden || (seen === 0 && o.shadow === false)) continue;
          gl.uniformMatrix4fv(prog.u.uModel, false, o.model || ONE);
          gl.uniform1f(prog.u.uSkin, o.bones ? 1 : 0);
          if (o.bones) gl.uniformMatrix4fv(prog.u.uBones, false, o.bones);
          if (prog.u.uTint) { gl.uniform4fv(prog.u.uTint, o.tint || [0, 0, 0, 0]); gl.uniform3fv(prog.u.uPaint, o.paint || WHITE); }
          gl.bindVertexArray(o.mesh.a); gl.drawElements(gl.TRIANGLES, o.mesh.n, gl.UNSIGNED_INT, 0);
        }
      };
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, size, size); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(dark.p); gl.uniformMatrix4fv(dark.u.uView, false, lamp); gl.uniform1f(dark.u.uTime, s.time);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      if (s.day !== 0) run(dark, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const light = (p) => {
        gl.uniform3fv(p.u.uSunDir, s.sun); gl.uniform3fv(p.u.uSunColor, s.sunColor); gl.uniform3fv(p.u.uSky, s.sky); gl.uniform3fv(p.u.uHaze, s.haze);
        gl.uniform1f(p.u.uTime, s.time); gl.uniform1f(p.u.uExposure, s.exposure || 1); gl.uniform1f(p.u.uNight, s.night || 0);
      };
      gl.useProgram(sky.p); light(sky); gl.uniformMatrix4fv(sky.u.uUndo, false, M.back(view)); gl.uniform1f(sky.u.uSpace, s.space || 0); gl.uniform3fv(sky.u.uEye, s.eye);
      gl.depthMask(false); gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
      gl.useProgram(paint.p); light(paint);
      gl.uniformMatrix4fv(paint.u.uView, false, view); gl.uniformMatrix4fv(paint.u.uSun, false, lamp); gl.uniform3fv(paint.u.uEye, s.eye);
      gl.uniform3fv(paint.u.uGround, s.ground || [0.2, 0.2, 0.2]); gl.uniform1f(paint.u.uFog, s.fog ?? 0.008);
      gl.uniform4fv(paint.u.uCornerBox, s.cornerBox || [0, 0, 1e-6, 1e-6]);
      const lamps = s.lamps || []; gl.uniform1i(paint.u.uLampCount, Math.min(10, lamps.length));
      if (lamps.length) gl.uniform4fv(paint.u.uLamps, lamps.slice(0, 10).flat()); gl.uniform3fv(paint.u.uLampColor, s.lampColor || [1, 0.7, 0.35]);
      [[depth, paint.u.uShadow], [(s.picture || white).t, paint.u.uPicture], [(s.corner || white).t, paint.u.uCorner]].forEach(([t, u], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); });
      gl.activeTexture(gl.TEXTURE0);
      run(paint, 1); gl.bindVertexArray(null);
      return view;
    }
    return { gl, draw, upload, texture, setShadow, get shadow() { return size; } };
  }

  return { V, M, chain, color, fabric, KIND, STRIDE, Shape, open };
})();
