// The town: streets, houses, trees and everything that stands still, and which places cannot be walked on.
// One unit is one meter. The main street runs along x. North is -z. The square lies north of the street, in the middle.
"use strict";

const Town = (() => {
  const { V, M, KIND, Shape } = GL;
  const SIZE = { x0: -58, x1: 58, z0: -44, z1: 24 };

  // ------------------------------------------------------------- one sheet with every sign and picture
  const SHEET = 2048, places = {};
  function signs() {
    const c = document.createElement("canvas"); c.width = c.height = SHEET;
    const p = c.getContext("2d"); let x = 0, y = 0, row = 0;
    const put = (name, w, h, draw) => {
      if (x + w > SHEET) { x = 0; y += row + 8; row = 0; }
      p.save(); p.translate(x, y); p.beginPath(); p.rect(0, 0, w, h); p.clip(); draw(p, w, h); p.restore();
      places[name] = [(x + 1) / SHEET, (y + 1) / SHEET, (x + w - 1) / SHEET, (y + h - 1) / SHEET]; x += w + 8; row = Math.max(row, h);
    };
    const words = (text, back, ink, font = "800") => (q, w, h) => {
      if (back) { q.fillStyle = back; q.fillRect(0, 0, w, h); }
      const lines = text.split("|"); q.fillStyle = ink; q.textAlign = "center"; q.textBaseline = "middle";
      let size = h / lines.length * 0.74; q.font = `${font} ${size}px system-ui, sans-serif`;
      const widest = Math.max(...lines.map((l) => q.measureText(l).width)); if (widest > w * 0.9) { size *= w * 0.9 / widest; q.font = `${font} ${size}px system-ui, sans-serif`; }
      lines.forEach((l, i) => q.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.04));
    };
    put("cafe", 640, 110, words("MAYA'S COFFEE", "#0b3f34", "#fff4dc"));
    put("books", 520, 110, words("PAGE ONE BOOKS", "#5b2333", "#ffe9d0"));
    put("bank", 640, 96, words("MAPLE STREET BANK", null, "#39424e", "700"));
    put("hall", 520, 96, words("CITY HALL", null, "#39424e", "700"));
    put("studio", 520, 110, words("LINE & DOT STUDIO", "#14181c", "#ffffff"));
    put("music", 520, 110, words("BLUE NOTE MUSIC", "#1b3f6b", "#ffffff"));
    put("grocery", 520, 110, words("CORNER GROCERY", "#1f6b3a", "#ffffff"));
    put("garage", 420, 120, words("ORBIT LAB", "#e2571a", "#ffffff"));
    put("office", 520, 110, words("YOUR TAX OFFICE", "#155a98", "#ffffff"));
    put("sale", 260, 200, words("FOR|SALE", "#155a98", "#ffffff"));
    put("sold", 260, 200, words("SOLD", "#0b7a4b", "#ffffff"));
    put("fund", 420, 110, words("SUMMIT FUND", null, "#ffffff", "700"));
    put("menu", 200, 280, (q, w, h) => { q.fillStyle = "#20262b"; q.fillRect(0, 0, w, h); q.fillStyle = "#fff4dc"; q.font = "700 34px system-ui"; q.textAlign = "center"; q.fillText("TODAY", w / 2, 50); q.font = "500 25px system-ui"; ["Coffee  4", "Tea  3", "Cake  5", "Soup  7"].forEach((l, i) => q.fillText(l, w / 2, 105 + i * 44)); });
    put("k1", 200, 260, (q, w, h) => { q.fillStyle = "#fdfdfb"; q.fillRect(0, 0, w, h); q.strokeStyle = q.fillStyle = "#23303c"; q.lineWidth = 3; q.strokeRect(8, 8, w - 16, h - 16); q.font = "800 38px system-ui"; q.fillText("K-1", 22, 54); q.lineWidth = 2; for (let i = 0; i < 7; i++) { q.globalAlpha = 0.5; q.strokeRect(20, 74 + i * 24, 76, 17); q.fillRect(108, 80 + i * 24, 40 + (i * 37) % 38, 5); } });
    put("paper", 128, 170, (q, w, h) => { q.fillStyle = "#fdfdfb"; q.fillRect(0, 0, w, h); q.fillStyle = "#8b949d"; for (let i = 0; i < 9; i++) q.fillRect(14, 18 + i * 16, 60 + (i * 29) % 40, 5); });
    put("coin", 128, 128, (q, w) => { q.clearRect(0, 0, w, w); q.fillStyle = "#e0a100"; q.beginPath(); q.arc(64, 64, 62, 0, 7); q.fill(); q.fillStyle = "#ffcf3d"; q.beginPath(); q.arc(64, 64, 50, 0, 7); q.fill(); q.fillStyle = "#8a5f00"; q.font = "800 78px system-ui"; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText("$", 64, 68); });
    put("note", 128, 128, (q) => { q.clearRect(0, 0, 128, 128); q.fillStyle = "#257de0"; q.font = "700 120px system-ui"; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText("♪", 64, 68); });
    put("ask", 128, 128, (q) => { q.clearRect(0, 0, 128, 128); q.fillStyle = "#f47230"; q.beginPath(); q.arc(64, 64, 62, 0, 7); q.fill(); q.fillStyle = "#ffffff"; q.font = "800 92px system-ui"; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText("?", 64, 70); });
    put("done", 128, 128, (q) => { q.clearRect(0, 0, 128, 128); q.fillStyle = "#0b7a4b"; q.beginPath(); q.arc(64, 64, 62, 0, 7); q.fill(); q.strokeStyle = "#ffffff"; q.lineWidth = 14; q.lineCap = q.lineJoin = "round"; q.beginPath(); q.moveTo(36, 66); q.lineTo(56, 88); q.lineTo(94, 42); q.stroke(); });
    put("white", 32, 32, (q) => { q.fillStyle = "#ffffff"; q.fillRect(0, 0, 32, 32); });
    put("clock", 256, 256, (q) => { q.clearRect(0, 0, 256, 256); q.fillStyle = "#fbf6e9"; q.beginPath(); q.arc(128, 128, 124, 0, 7); q.fill(); q.lineWidth = 9; q.strokeStyle = "#2b3138"; q.stroke(); for (let i = 0; i < 12; i++) { q.save(); q.translate(128, 128); q.rotate(i * Math.PI / 6); q.fillStyle = "#2b3138"; q.fillRect(-5, -112, 10, i % 3 ? 14 : 26); q.restore(); } });
    // the big screen on the bank: a date and a line, for the day the story turns to it
    const screen = (name, day, up) => put(name, 512, 300, (q, w, h) => { q.fillStyle = "#0d1a26"; q.fillRect(0, 0, w, h); q.fillStyle = "#8fc5ff"; q.font = "700 40px system-ui"; q.fillText(day, 26, 58); q.strokeStyle = up ? "#3ddc97" : "#ffb02e"; q.lineWidth = 9; q.lineJoin = "round"; q.beginPath(); [0.62, 0.55, 0.66, 0.5, 0.56, 0.4, 0.47, 0.3, up ? 0.12 : 0.36].forEach((v, i) => q[i ? "lineTo" : "moveTo"](30 + i * 56, 60 + v * 220)); q.stroke(); q.fillStyle = up ? "#3ddc97" : "#ffb02e"; q.font = "800 38px system-ui"; q.textAlign = "right"; q.fillText(up ? "MORE THAN ONE YEAR" : "ONE YEAR OR LESS", w - 26, h - 20); });
    screen("early", "MARCH 10, 2026", false); screen("late", "MARCH 11, 2026", true);
    return c;
  }

  // ------------------------------------------------------------- building blocks
  const rnd = (seed) => { let s = seed; return () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; };
  const WALL = { brick: "#a4573f", red: "#8e4335", sand: "#d9c4a0", cream: "#efe6d2", blue: "#8fa9bd", sage: "#a9b79a", rose: "#d9a79a", stone: "#cfc9bb", dark: "#4a5058", white: "#f2efe8" };

  // A window with a frame, a sill and glass, on a wall that looks toward +z.
  function pane(s, x, y, z, w, h, { frame = "#f4f1ea", cross = true, arch = false, shutters = null, box = null } = {}) {
    s.quad([x - w / 2, y, z - 0.02], [x + w / 2, y, z - 0.02], [x + w / 2, y + h, z - 0.02], [x - w / 2, y + h, z - 0.02], "#26343f", KIND.glass);
    const f = 0.075;
    s.box(x - w / 2, y - f, z, f, h + 2 * f, 0.14, frame); s.box(x + w / 2, y - f, z, f, h + 2 * f, 0.14, frame);
    s.box(x, y + h, z, w + 3 * f, f * 1.6, 0.2, frame); s.box(x, y - f * 1.4, z + 0.04, w + 4 * f, f * 1.2, 0.26, frame);
    if (cross) { s.box(x, y, z - 0.02, 0.045, h, 0.06, frame); s.box(x, y + h * 0.56, z - 0.02, w, 0.045, 0.06, frame); }
    if (shutters) for (const k of [-1, 1]) { s.box(x + k * (w / 2 + 0.27), y - 0.02, z + 0.02, 0.42, h + 0.04, 0.05, shutters); for (let i = 0; i < 7; i++) s.box(x + k * (w / 2 + 0.27), y + 0.1 + i * (h - 0.15) / 7, z + 0.05, 0.32, 0.05, 0.02, V.mul(GL.color(shutters), 0.75)); }
    if (box) { s.box(x, y - 0.3, z + 0.16, w * 0.95, 0.2, 0.24, "#7a4a2c", KIND.wood); for (let i = 0; i < 6; i++) { s.ball(x - w * 0.4 + i * w * 0.16, y - 0.05, z + 0.18, 0.12, 0.12, 0.11, "#4c7a35", KIND.leaves, 7); s.ball(x - w * 0.4 + i * w * 0.16 + 0.04, y + 0.03, z + 0.24, 0.055, 0.055, 0.055, box, KIND.leaves, 6); } }
  }
  function door(s, x, z, w, h, paint, { glass = true } = {}) {
    s.box(x, 0, z - 0.02, w + 0.24, h + 0.14, 0.12, "#f4f1ea"); s.box(x, 0.02, z + 0.05, w, h, 0.08, paint, KIND.wood);
    if (glass) s.quad([x - w * 0.32, h * 0.42, z + 0.1], [x + w * 0.32, h * 0.42, z + 0.1], [x + w * 0.32, h * 0.9, z + 0.1], [x - w * 0.32, h * 0.9, z + 0.1], "#26343f", KIND.glass);
    s.ball(x + w * 0.38, h * 0.46, z + 0.13, 0.035, 0.035, 0.035, "#d8b35a", KIND.metal, 8); s.box(x, 0, z + 0.35, w + 0.5, 0.12, 0.6, "#bdb6a8");
  }
  function awning(s, x, y, z, w, deep, a, b) {
    const n = Math.round(w / 0.42), step = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = x - w / 2 + i * step, x1 = x0 + step, c = i % 2 ? b : a;
      s.quad([x0, y - 0.5, z + deep], [x1, y - 0.5, z + deep], [x1, y, z], [x0, y, z], c, KIND.cloth); s.quad([x0, y - 0.02, z], [x1, y - 0.02, z], [x1, y - 0.52, z + deep], [x0, y - 0.52, z + deep], c, KIND.cloth);
      s.quad([x0, y - 0.72, z + deep], [x1, y - 0.72, z + deep], [x1, y - 0.5, z + deep], [x0, y - 0.5, z + deep], c, KIND.cloth); s.quad([x1, y - 0.72, z + deep - 0.01], [x0, y - 0.72, z + deep - 0.01], [x0, y - 0.5, z + deep - 0.01], [x1, y - 0.5, z + deep - 0.01], c, KIND.cloth);
    }
  }
  function gable(s, w, d, y, h, paint, wall, over = 0.35) { // a roof with its ridge along x
    const a = w / 2 + over, c = d / 2 + over, t = 0.14, low = y - over * h / (d / 2);
    s.quad([-a, low, c], [a, low, c], [a, y + h, 0], [-a, y + h, 0], paint, KIND.tiles); s.quad([a, low, -c], [-a, low, -c], [-a, y + h, 0], [a, y + h, 0], paint, KIND.tiles);
    s.quad([-a, low - t, c], [a, low - t, c], [a, low, c], [-a, low, c], "#efe9dc"); s.quad([a, low - t, -c], [-a, low - t, -c], [-a, low, -c], [a, low, -c], "#efe9dc");
    s.quad([a, low - t, c], [-a, low - t, c], [-a, y + h - t, 0], [a, y + h - t, 0], "#d8d0c0"); s.quad([-a, low - t, -c], [a, low - t, -c], [a, y + h - t, 0], [-a, y + h - t, 0], "#d8d0c0");
    for (const k of [-1, 1]) { const x = k * w / 2, e = k * a, tri = [[x, y, d / 2], [x, y, -d / 2], [x, y + h, 0]]; k > 0 ? s.tri(...tri, wall[0], wall[1]) : s.tri(tri[1], tri[0], tri[2], wall[0], wall[1]); for (const f of [-1, 1]) { const q = [[e, low - t, f * c], [e, low + 0.02, f * c], [e, y + h + 0.02, 0], [e, y + h - t, 0]]; s.quad(...(k * f > 0 ? [q[0], q[3], q[2], q[1]] : q), "#efe9dc"); } }
  }
  function tree(s, x, z, h, seed, paint = "#5d8a3a") {
    const r = rnd(seed * 991 + 7), lean = (r() - 0.5) * 0.3;
    s.skin([[0, 0.22], [0.25, 0.15], [h * 0.3, 0.115], [h * 0.52, 0.09]].map(([y, w]) => ({ c: "#6b5038", p: People.ring(x + lean * y / h, y, z, w * h / 5, w * h / 5, 9) })), KIND.wood);
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(), l = h * 0.2; s.bar([x + lean * 0.4, h * 0.42, z], [x + Math.cos(a) * l, h * 0.6, z + Math.sin(a) * l], 0.05, "#6b5038", KIND.wood, 6, 0.025); }
    const base = GL.color(paint);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + r(), up = i / 12, out = Math.sin(Math.PI * (0.18 + up * 0.75)) * h * 0.23 * (0.75 + r() * 0.5), w = h * (0.125 + r() * 0.065), k = 0.8 + r() * 0.4 + up * 0.12;
      s.ball(x + lean + Math.cos(a) * out, h * (0.46 + up * 0.46), z + Math.sin(a) * out, w, w * 0.86, w, [base[0] * k, base[1] * k, base[2] * k], KIND.leaves, 9, (q) => { const b = 1 + 0.13 * Math.sin(q[0] * 7 + i) * Math.sin(q[1] * 8 + i * 2) + 0.08 * Math.sin(q[2] * 13); return [q[0] * b, q[1] * b, q[2] * b]; });
    }
  }
  function lamp(s, x, z) {
    s.lathe(x, z, [[0.16, 0], [0.15, 0.12], [0.075, 0.3], [0.05, 0.5], [0.042, 3.0], [0.07, 3.06], [0.03, 3.12]], "#23292f", KIND.metal, 10);
    s.lathe(x, z, [[0.10, 3.12], [0.165, 3.46]], "#ffe2a8", KIND.lamp, 8); s.lathe(x, z, [[0.2, 3.46], [0.05, 3.62], [0.012, 3.76]], "#23292f", KIND.metal, 8);
  }
  function bench(s, x, z, turn) { s.within([M.move(x, 0, z), M.turnY(turn)], () => { for (let i = 0; i < 4; i++) s.box(0, 0.45, -0.18 + i * 0.12, 1.7, 0.045, 0.095, "#8a5a34", KIND.wood, 0.01); for (let i = 0; i < 3; i++) s.box(0, 0.62 + i * 0.13, -0.27 - i * 0.03, 1.7, 0.095, 0.04, "#8a5a34", KIND.wood, 0.01); for (const k of [-0.72, 0.72]) { s.bar([k, 0, 0.2], [k, 0.46, 0.2], 0.03, "#23292f", KIND.metal, 6); s.bar([k, 0, -0.25], [k, 0.95, -0.34], 0.03, "#23292f", KIND.metal, 6); s.bar([k, 0.44, -0.24], [k, 0.44, 0.22], 0.025, "#23292f", KIND.metal, 6); } }); }
  function table(s, x, z, cloth = null) { s.lathe(x, z, [[0.24, 0], [0.22, 0.03], [0.03, 0.06], [0.03, 0.72], [0.4, 0.73], [0.4, 0.76]], cloth || "#e9e2d3", 0, 18); for (const a of [0.4, 3.5]) { const cx = x + Math.cos(a) * 0.75, cz = z + Math.sin(a) * 0.75; s.within([M.move(cx, 0, cz), M.turnY(-a - Math.PI / 2)], () => { s.box(0, 0.44, 0, 0.42, 0.045, 0.42, "#b98b5a", KIND.wood, 0.012); s.box(0, 0.7, -0.2, 0.42, 0.24, 0.03, "#b98b5a", KIND.wood, 0.012); for (const i of [-1, 1]) for (const j of [-1, 1]) s.bar([i * 0.17, 0, j * 0.17], [i * 0.17, j < 0 ? 0.92 : 0.45, j * 0.17 - (j < 0 ? 0.03 : 0)], 0.016, "#2b3138", KIND.metal, 6); }); } s.lathe(x + 0.12, z, [[0.045, 0.765], [0.055, 0.86]], "#ffffff", KIND.shine, 10); s.lathe(x - 0.1, z + 0.12, [[0.045, 0.765], [0.055, 0.86]], "#ffffff", KIND.shine, 10); }
  function pot(s, x, z, bloom = "#d2553f", k = 1) { s.lathe(x, z, [[0.2 * k, 0], [0.27 * k, 0.42 * k], [0.29 * k, 0.45 * k], [0.24 * k, 0.45 * k]], "#b0633e", KIND.plaster, 14); for (let i = 0; i < 9; i++) { const a = i * 2.4, o = i ? 0.17 * k : 0; s.ball(x + Math.cos(a) * o, (0.56 + (i % 3) * 0.08) * k, z + Math.sin(a) * o, 0.13 * k, 0.13 * k, 0.13 * k, "#4c7a35", KIND.leaves, 7); s.ball(x + Math.cos(a) * o * 1.2, (0.69 + (i % 3) * 0.08) * k, z + Math.sin(a) * o * 1.2, 0.05 * k, 0.05 * k, 0.05 * k, bloom, KIND.leaves, 6); } }

  function car(paint, van = false) { // looks toward +x, about 4.2 long
    const s = new Shape(), side = (rows, w, p, kind) => { // an outline seen from the side, given depth
      const n = rows.length; for (let i = 0; i < n; i++) { const a = rows[i], b = rows[(i + 1) % n]; s.quad([a[0], a[1], -w], [b[0], b[1], -w], [b[0], b[1], w], [a[0], a[1], w], p, kind); }
      const mid = rows.reduce((q, v) => [q[0] + v[0] / n, q[1] + v[1] / n], [0, 0]); for (let i = 0; i < n; i++) { const a = rows[i], b = rows[(i + 1) % n]; s.tri([mid[0], mid[1], w], [a[0], a[1], w], [b[0], b[1], w], p, kind); s.tri([mid[0], mid[1], -w], [b[0], b[1], -w], [a[0], a[1], -w], p, kind); }
    };
    if (van) { side([[-2.3, 0.35], [2.3, 0.35], [2.35, 1.0], [1.75, 1.2], [1.3, 2.15], [-2.3, 2.2]], 0.92, paint, KIND.shine); s.quad([1.79, 1.24, 0.8], [1.79, 1.24, -0.8], [1.38, 2.04, -0.8], [1.38, 2.04, 0.8], "#1c2a35", KIND.glass); for (const k of [-1, 1]) { const q = [[0.75, 1.2, k * 0.93], [1.66, 1.2, k * 0.93], [1.3, 2.0, k * 0.93], [0.75, 2.0, k * 0.93]]; s.quad(...(k > 0 ? q : q.reverse()), "#1c2a35", KIND.glass); } } else {
      side([[-2.1, 0.32], [2.1, 0.32], [2.14, 0.66], [1.95, 0.82], [0.95, 0.92], [-1.75, 0.95], [-2.12, 0.86]], 0.86, paint, KIND.shine);
      side([[-1.7, 0.92], [1.0, 0.9], [0.35, 1.38], [-1.05, 1.42]], 0.76, paint, KIND.shine);
      s.quad([1.02, 0.95, 0.68], [1.02, 0.95, -0.68], [0.43, 1.37, -0.68], [0.43, 1.37, 0.68], "#1c2a35", KIND.glass); s.quad([-1.7, 0.97, -0.68], [-1.7, 0.97, 0.68], [-1.12, 1.4, 0.68], [-1.12, 1.4, -0.68], "#1c2a35", KIND.glass);
      for (const k of [-1, 1]) for (const q of [[[-1.45, 0.97], [-0.42, 0.97], [-0.42, 1.35], [-1.0, 1.36]], [[-0.32, 0.97], [0.8, 0.96], [0.3, 1.33], [-0.32, 1.35]]]) { const p = q.map(([x, y]) => [x, y, k * 0.77]); s.quad(...(k > 0 ? p : p.reverse()), "#1c2a35", KIND.glass); }
    }
    const L = van ? 2.33 : 2.12, W = van ? 0.9 : 0.84;
    for (const k of [-1, 1]) { s.box(L - 0.02, 0.62, k * (W - 0.2), 0.06, 0.13, 0.28, "#fff6df", KIND.lamp); s.box(-L + 0.02, 0.66, k * (W - 0.16), 0.06, 0.13, 0.24, "#c22a1e", KIND.lamp); for (const x of [-L * 0.62, L * 0.62]) { s.within([M.move(x, 0.33, k * (W - 0.06)), M.turnX(Math.PI / 2)], () => { s.lathe(0, 0, [[0.27, -0.1], [0.33, -0.08], [0.33, 0.08], [0.27, 0.1]], "#17191c", 0, 18); s.lathe(0, 0, [[0.19, -0.115], [0.19, 0.115]], "#b9c0c7", KIND.metal, 12); }); } }
    return s;
  }

  // ------------------------------------------------------------- the whole town
  function build() {
    const s = new Shape(), walls = [], lamps = [], spots = {};
    const block = (x, z, w, d) => walls.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
    // ground
    s.quad([-90, -0.02, 60], [90, -0.02, 60], [90, -0.02, -90], [-90, -0.02, -90], "#7f9a55", KIND.grass);
    s.quad([-90, 0, 4], [90, 0, 4], [90, 0, -4], [-90, 0, -4], "#4d5156", KIND.asphalt);
    for (const z of [-3.75, 3.75]) s.quad([-90, 0.006, z + 0.06], [90, 0.006, z + 0.06], [90, 0.006, z - 0.06], [-90, 0.006, z - 0.06], "#d9d6cd", KIND.asphalt);
    for (let x = -88; x < 88; x += 4) if (Math.abs(x) > 3.5) s.quad([x, 0.006, 0.07], [x + 2, 0.006, 0.07], [x + 2, 0.006, -0.07], [x, 0.006, -0.07], "#e4c56a", KIND.asphalt);
    for (const [z0, z1] of [[-10, -4], [4, 9.4]]) { s.box(0, 0, (z0 + z1) / 2, 180, 0.12, z1 - z0, "#c4bba9", KIND.paving); s.box(0, 0, z1 < 0 ? -4.06 : 4.06, 180, 0.13, 0.22, "#a8a294"); }
    for (const cx of [-26, 0, 26]) for (let i = 0; i < 7; i++) s.quad([cx - 1.6, 0.012, 3.35 - i * 1.0], [cx + 1.6, 0.012, 3.35 - i * 1.0], [cx + 1.6, 0.012, 2.85 - i * 1.0], [cx - 1.6, 0.012, 2.85 - i * 1.0], "#eceae3", KIND.asphalt);
    // the square
    s.box(0, 0, -22, 31, 0.12, 24, "#d2c6b0", KIND.paving); s.lathe(0, -21, [[7.6, 0.02], [7.6, 0.135]], "#b99f82", KIND.paving, 48);
    for (const [x, z, w, d] of [[-12.2, -27.5, 5.6, 11], [12.2, -27.5, 5.6, 11]]) { s.box(x, 0.1, z, w, 0.14, d, "#6f9447", KIND.grass); s.box(x, 0.1, z - d / 2, w + 0.2, 0.2, 0.16, "#b3a994"); s.box(x, 0.1, z + d / 2, w + 0.2, 0.2, 0.16, "#b3a994"); s.box(x - w / 2, 0.1, z, 0.16, 0.2, d, "#b3a994"); s.box(x + w / 2, 0.1, z, 0.16, 0.2, d, "#b3a994"); block(x, z, w, d); }

    // the fountain. Its water is drawn by the game, once the city can pay for it.
    s.lathe(0, -21, [[2.9, 0.1], [3.0, 0.55], [2.96, 0.62], [2.6, 0.62], [2.6, 0.3]], "#d8d0c0", KIND.plaster, 40); s.lathe(0, -21, [[0.55, 0.2], [0.3, 0.55], [0.22, 1.3], [0.5, 1.5], [1.25, 1.72], [1.28, 1.8], [1.1, 1.8], [0.2, 1.66]], "#d8d0c0", KIND.plaster, 28); s.lathe(0, -21, [[0.16, 1.66], [0.12, 2.3], [0.4, 2.46], [0.42, 2.52], [0.05, 2.5]], "#d8d0c0", KIND.plaster, 20); block(0, -21, 5.6, 5.6); block(0, -21, 6.1, 3.0); block(0, -21, 3.0, 6.1);
    spots.fountain = [0, 1.4, -21];

    // City hall, at the far side of the square
    s.within([M.move(0, 0, -39)], () => {
      s.box(0, 0, 0, 25, 7.6, 9, WALL.stone, KIND.plaster); s.box(0, 0, 0, 25.5, 0.9, 9.5, "#b7ae9c", KIND.plaster); s.box(0, 7.6, 0, 26, 0.5, 10, "#e5dfd0", 0, 0.06); s.box(0, 8.1, 0, 25, 0.5, 9, "#d9d2c2");
      for (const x of [-10.6, -8.2, -5.8, 5.8, 8.2, 10.6]) { pane(s, x, 1.5, 4.56, 1.25, 2.1); pane(s, x, 4.7, 4.56, 1.25, 1.9); }
      for (let i = 0; i < 5; i++) s.box(0, i * 0.18, 6.9 - i * 0.36, 10.2 - i * 0.1, 0.18, 4.6 - i * 0.72, "#d8d1c2", KIND.plaster);
      for (const x of [-3.9, -2.3, -0.75, 0.75, 2.3, 3.9]) s.lathe(x, 6.3, [[0.46, 0.9], [0.46, 1.05], [0.36, 1.12], [0.35, 3.0], [0.30, 6.1], [0.42, 6.2], [0.46, 6.36]], "#ece6d9", KIND.plaster, 18);
      s.box(0, 6.36, 5.4, 9.6, 0.85, 3.4, "#e5dfd0", 0, 0.05); s.picture(0, 6.45, 7.12, 4.4, 0.66, places.hall);
      s.tri([-5, 7.2, 7.15], [5, 7.2, 7.15], [0, 9.3, 7.15], "#dcd5c5", KIND.plaster); s.quad([0, 9.42, 7.4], [5.2, 7.15, 7.4], [5.2, 7.15, 3.4], [0, 9.42, 3.4], "#6d7b83", KIND.tiles); s.quad([-5.2, 7.15, 7.4], [0, 9.42, 7.4], [0, 9.42, 3.4], [-5.2, 7.15, 3.4], "#6d7b83", KIND.tiles);
      door(s, 0, 4.6, 1.9, 3.3, "#5d3a25");
      s.box(0, 8.4, -0.5, 4.6, 3.4, 4.6, "#ded7c8", KIND.plaster); s.box(0, 11.8, -0.5, 5, 0.35, 5, "#ece6d9", 0, 0.05); s.box(0, 12.1, -0.5, 3.8, 3, 3.8, "#ded7c8", KIND.plaster); s.picture(0, 12.5, 1.43, 2.2, 2.2, places.clock, true); s.box(0, 15.1, -0.5, 4.3, 0.3, 4.3, "#ece6d9", 0, 0.05); s.lathe(0, -0.5, [[2.0, 15.4], [1.9, 16.1], [1.3, 17.2], [0.4, 17.9], [0.08, 18.6], [0.03, 20.2]], "#4d8071", KIND.metal, 20);
      s.bar([0, 13.6, 1.46], [0, 14.35, 1.46], 0.035, "#2b3138", 0, 6); s.bar([0, 13.6, 1.47], [0.5, 13.8, 1.47], 0.045, "#2b3138", 0, 6);
    }); block(0, -38.4, 25.6, 11.4); spots.hall = [0, 5, -34];

    // One house of the street. face: +1 looks south (north side of the street), -1 looks north.
    const house = (x, face, w, floors, paint, kind, o = {}) => {
      const d = o.deep || 9, z = face > 0 ? -10 - d / 2 : 9.4 + d / 2, H = 3.9 + floors * 3.1;
      s.within([M.move(x, 0, z), M.turnY(face > 0 ? 0 : Math.PI)], () => {
        const f = d / 2; s.box(0, 0, 0, w, H, d, paint, kind); s.box(0, 0, 0, w + 0.06, 0.55, d + 0.06, "#8f887a", KIND.plaster);
        if (o.shop) {
          s.box(0, 0.12, f + 0.05, w - 0.3, 3.5, 0.16, o.front || "#22303a", 0, 0.03);
          const dx = o.door ?? w * 0.3, wide = w - 2.6, at = dx > 0 ? -0.95 : 0.95; s.quad([at - wide / 2 + 0.2, 0.75, f + 0.15], [at + wide / 2 - 0.2, 0.75, f + 0.15], [at + wide / 2 - 0.2, 2.65, f + 0.15], [at - wide / 2 + 0.2, 2.65, f + 0.15], "#2a3843", KIND.glass);
          for (let i = 1; i < Math.round(wide / 1.5); i++) s.box(at - wide / 2 + 0.2 + i * (wide - 0.4) / Math.round(wide / 1.5), 0.72, f + 0.16, 0.06, 1.96, 0.06, o.front || "#22303a");
          s.box(at, 0.62, f + 0.2, wide, 0.12, 0.26, "#efe9dc", 0, 0.02); door(s, dx, f + 0.1, 1.05, 2.35, o.doorPaint || "#7a2f2a");
          { const wide = Math.min(4.75, w * 0.72); s.picture(0, 2.88, f + 0.15, wide, wide * 0.17, places[o.shop], true); }
          if (o.awning) awning(s, at, 2.86, f + 0.12, wide + 0.3, 1.35, ...o.awning);
        } else { door(s, o.door ?? 0, f, 1.15, 2.4, o.doorPaint || "#27506b"); for (const k of [-1, 1]) pane(s, k * w * 0.32, 1.1, f + 0.04, 1.3, 1.6, { shutters: o.shutters, box: o.bloom }); }
        const n = Math.max(2, Math.round(w / 2.5));
        for (let j = 0; j < floors; j++) for (let i = 0; i < n; i++) pane(s, (i + 0.5) * w / n - w / 2, 4.45 + j * 3.1, f + 0.04, 1.15, 1.75, { shutters: o.shutters, box: (i + j) % 2 ? null : o.bloom });
        s.box(0, 3.72, f + 0.06, w + 0.1, 0.24, 0.24, "#ece6d9", 0, 0.03);
        for (const k of [-1, 1]) for (let j = 0; j < floors; j++) s.within([M.turnY(k * Math.PI / 2)], () => { for (const q of [-0.24, 0.24]) pane(s, q * d, 4.45 + j * 3.1, w / 2 + 0.04, 1.05, 1.65); });
        if (o.gable) { gable(s, w, d, H, o.gable, o.roof || "#8a4b38", [paint, kind]); s.box(w * 0.28, H + o.gable * 0.35, -d * 0.12, 0.75, o.gable * 0.95, 0.75, WALL.brick, KIND.brick); s.box(w * 0.28, H + o.gable * 1.3, -d * 0.12, 0.9, 0.14, 0.9, "#cfc6b4"); }
        else { s.box(0, H, 0, w + 0.45, 0.42, d + 0.45, o.trim || "#ece6d9", 0, 0.06); s.box(0, H + 0.42, 0, w, 0.45, d, paint, kind); for (let i = 0; i < Math.floor(w / 0.6); i++) s.box(-w / 2 + 0.35 + i * 0.6, H - 0.18, f + 0.12, 0.16, 0.2, 0.18, o.trim || "#ece6d9"); if (o.tank) { s.lathe(-w * 0.2, -1, [[0.95, H + 1.9], [0.95, H + 3.5], [0.05, H + 4.2]], "#7a5a3c", KIND.wood, 16); for (const a of [0.8, 2.4, 4, 5.5]) s.bar([-w * 0.2 + Math.cos(a) * 0.8, H + 0.8, -1 + Math.sin(a) * 0.8], [-w * 0.2 + Math.cos(a) * 0.7, H + 1.95, -1 + Math.sin(a) * 0.7], 0.06, "#3a4046", KIND.metal, 6); } }
      }); block(x, z, w + 0.2, d + 0.3); return [x, z];
    };
    const { plaster, brick } = KIND;
    // north side, from west to east
    house(-51, 1, 10, 1, WALL.cream, plaster, { gable: 2.8, shutters: "#3d6b5c", bloom: "#d2553f", doorPaint: "#3d6b5c" });
    house(-40.4, 1, 8.6, 2, WALL.brick, brick, { shop: "books", awning: ["#5b2333", "#f0e2c8"], front: "#3a1b24", tank: true });
    house(-30.6, 1, 10.2, 1, WALL.sage, plaster, { shop: "cafe", awning: ["#0b5c4b", "#fff4dc"], front: "#0b3f34", gable: 2.6, roof: "#7a4434", bloom: "#f2a600" }); spots.cafe = [-30.6, 2.4, -9.6];
    house(-20.7, 1, 8.8, 2, WALL.sand, plaster, { shop: "office", front: "#123f6b", doorPaint: "#c8892f", bloom: "#e86a8a" }); spots.office = [-20.7, 2, -9.6];
    // the bank
    s.within([M.move(21.4, 0, -15)], () => {
      s.box(0, 0, 0, 11, 8.4, 10, WALL.stone, KIND.plaster); s.box(0, 0, 0, 11.4, 1, 10.4, "#a9a08e", KIND.plaster); for (const x of [-4.2, -1.9, 1.9, 4.2]) s.lathe(x, 5.35, [[0.48, 0.12], [0.48, 0.4], [0.37, 0.5], [0.36, 3], [0.31, 6.3], [0.46, 6.5], [0.5, 6.7]], "#ece6d9", KIND.plaster, 18);
      s.box(0, 6.7, 5.1, 11.2, 0.9, 1.6, "#e5dfd0", 0, 0.05); s.picture(0, 6.82, 5.92, 7.4, 0.66 * 1.1, places.bank); s.box(0, 8.4, 0, 11.8, 0.5, 10.8, "#ece6d9", 0, 0.06); door(s, 0, 5, 1.7, 3.2, "#3a4d44"); for (const x of [-3.05, 3.05]) { pane(s, x, 1.4, 5.04, 1.0, 2.4); pane(s, x, 4.4, 5.04, 1.0, 1.5); } for (let i = 0; i < 2; i++) s.box(0, 0.12, 5.9 - i * 0.3, 11, 0.16 * (i + 1), 1.2, "#d8d1c2");
      s.within([M.turnY(-Math.PI / 2)], () => { s.box(-0.6, 3.2, 5.6, 6.0, 3.6, 0.22, "#14181c", KIND.shine, 0.05); });
    }); block(21.4, -15, 11.6, 10.8); block(21.4, -9.6, 11.4, 1.3); spots.screen = [15.6, 5, -14.4]; spots.bank = [21.4, 3, -9];
    house(33.4, 1, 11, 1, WALL.dark, plaster, { shop: "studio", front: "#14181c", doorPaint: "#e2571a", trim: "#3a4046" }); spots.studio = [33.4, 4.6, -9.6];
    // the tower
    s.within([M.move(46.5, 0, -17)], () => { s.box(0, 0, 0, 12, 1.2, 12, "#3a4046", KIND.metal); s.box(0, 1.2, 0, 11.4, 33, 11.4, "#5c7688", KIND.glass); for (let j = 0; j < 11; j++) s.box(0, 1.2 + j * 3, 0, 11.7, 0.22, 11.7, "#c9d2d9", KIND.metal); for (const r of [0, 1, 2, 3]) s.within([M.turnY(r * Math.PI / 2)], () => { for (let i = 0; i < 6; i++) s.box(-5.7 + i * 2.28, 1.2, 5.75, 0.12, 33, 0.1, "#c9d2d9", KIND.metal); }); s.box(0, 34.2, 0, 11.8, 0.7, 11.8, "#c9d2d9", KIND.metal); s.box(0, 34.9, 0, 5, 2.4, 5, "#3a4046", KIND.metal); s.bar([0, 37, 0], [0, 43, 0], 0.09, "#c9d2d9", KIND.metal, 6); s.box(0, 1.0, 6.4, 5, 0.16, 1.6, "#c9d2d9", KIND.metal); s.box(0, 1.2, 5.85, 4.4, 1.05, 0.14, "#14181c", KIND.shine); s.picture(0, 1.28, 5.94, 3.6, 0.9, places.fund, true); }); block(46.5, -17, 12.6, 12.6); spots.tower = [46.5, 12, -11];
    // south side
    house(-49, -1, 9.4, 1, WALL.rose, plaster, { gable: 2.9, shutters: "#5a6f82", bloom: "#ffffff", doorPaint: "#5a6f82" });
    house(-37, -1, 10, 1, WALL.white, plaster, { gable: 3.0, roof: "#5b6670", shutters: "#27506b", bloom: "#d2553f", doorPaint: "#b3261e" }); spots.house = [-37, 2.6, 9.6];
    house(-25.6, -1, 8.8, 2, WALL.red, brick, { shop: "grocery", awning: ["#1f6b3a", "#f6f3e8"], front: "#17492a", tank: true });
    house(-15.4, -1, 9.6, 1, WALL.sand, plaster, { shutters: "#7a4434", bloom: "#f2a600", doorPaint: "#7a4434" });
    house(-5.2, -1, 9, 2, WALL.blue, plaster, { shop: "music", front: "#1b3f6b", awning: ["#1b3f6b", "#e9eef4"] }); spots.music = [-5.2, 2, 9.6];
    house(5.4, -1, 9.6, 2, WALL.brick, brick, { shutters: "#2b3138", doorPaint: "#0b5c4b", tank: true });
    house(16.4, -1, 10, 1, WALL.cream, plaster, { gable: 2.7, roof: "#7a4434", shutters: "#7d3f3a", bloom: "#e86a8a", doorPaint: "#7d3f3a" });
    // the garage where a company starts
    s.within([M.move(31, 0, 14.5), M.turnY(Math.PI)], () => { s.box(0, 0, 0, 12, 4.4, 9, "#c7ccd0", KIND.plaster); s.box(0, 4.4, 0, 12.4, 0.3, 9.4, "#3a4046", KIND.metal, 0.04); s.box(-1.4, 0.05, 4.55, 6.4, 3.2, 0.1, "#8e989f", KIND.metal); for (let i = 0; i < 6; i++) s.box(-1.4, 0.1 + i * 0.52, 4.62, 6.3, 0.05, 0.04, "#6d767d"); door(s, 4.2, 4.5, 1.1, 2.3, "#e2571a"); s.picture(-1.4, 3.4, 4.56, 3.1, 0.88, places.garage, true); s.box(3.4, 4.7, -1, 3, 0.35, 3, "#3a4046", KIND.metal); }); block(31, 14.5, 12.2, 9.4); spots.garage = [27.6, 5, 15.5]; spots.pad = [27.6, 5.05, 15.5];
    house(45, -1, 11, 2, WALL.stone, plaster, { trim: "#d9d2c2", doorPaint: "#3a4d44" });

    // things on the pavement
    for (const x of [-46, -35.6, -25.6, -15.4, 15.6, 27.4, 39.5, 52]) { lamp(s, x, -4.7); lamps.push([x, 3.3, -4.7]); block(x, -4.7, 0.35, 0.35); }
    for (const x of [-42.8, -31, -20.4, -10.2, 0.2, 10.8, 23.4, 38]) { lamp(s, x, 4.8); lamps.push([x, 3.3, 4.8]); block(x, 4.8, 0.35, 0.35); }
    for (const [x, z] of [[-8.6, -14], [8.6, -14], [-8.6, -30.6], [8.6, -30.6]]) { lamp(s, x, z); lamps.push([x, 3.3, z]); block(x, z, 0.35, 0.35); }
    [[-12.2, -24.6, 6.4], [-12.4, -30.4, 7.2], [12.2, -24.4, 6.8], [12.4, -30.2, 6.2]].forEach(([x, z, h], i) => tree(s, x, z, h, i + 3, i % 2 ? "#6a9440" : "#5d8a3a"));
    [-41, -12.4, 40.4].forEach((x, i) => { tree(s, x, -5.3, 4.8, i + 11, "#7ba04a"); s.box(x, 0.12, -5.3, 1.2, 0.05, 1.2, "#6b5038"); block(x, -5.3, 0.7, 0.7); });
    [-15.4, 5.6, 17, 47].forEach((x, i) => { tree(s, x, 5.3, 4.6, i + 21, "#86a44c"); s.box(x, 0.12, 5.3, 1.2, 0.05, 1.2, "#6b5038"); block(x, 5.3, 0.7, 0.7); });
    for (const [x, z, r] of [[-5.6, -15.2, 0.75], [5.6, -15.2, -0.75], [-5.8, -27, Math.PI - 0.75], [5.8, -27, Math.PI + 0.75], [11.5, -8.8, 0], [-45, 8.6, Math.PI]]) { bench(s, x, z, r); block(x, z, 1.5, 1.5); }
    for (const [x, z] of [[-34, -7.7], [-31.7, -7.4]]) { table(s, x, z); block(x, z, 1.3, 1.3); }
    pot(s, -36.0, -9.3, "#f2a600"); pot(s, -25.7, -9.3); pot(s, -24.4, -9.3, "#e86a8a"); pot(s, 28.4, -9.2, "#ffffff"); pot(s, 38.4, -9.2, "#ffffff"); pot(s, -3.2, -13.4, "#f2a600", 1.5); pot(s, 3.2, -13.4, "#f2a600", 1.5); block(-3.2, -13.4, 1, 1); block(3.2, -13.4, 1, 1);
    s.within([M.move(-25.9, 0.12, -7.4), M.turnY(0.35)], () => { s.within([M.turnX(-0.16)], () => { s.box(0, 0, 0, 0.62, 0.92, 0.04, "#7a4a2c", KIND.wood); s.picture(0, 0.06, 0.025, 0.54, 0.76, places.menu); }); s.within([M.turnX(0.16)], () => s.box(0, 0, -0.3, 0.62, 0.92, 0.04, "#7a4a2c", KIND.wood)); }); block(-25.9, -7.5, 0.7, 0.6);
    // fruit in front of the grocery
    [["#d2553f", -28], ["#f2a600", -27], ["#6a9440", -26]].forEach(([c, x]) => { s.within([M.move(x, 0.12, 8.5), M.turnX(-0.25)], () => { s.box(0, 0.45, 0, 0.92, 0.22, 0.7, "#b98b5a", KIND.wood); s.box(0, 0, 0, 0.8, 0.45, 0.5, "#8a5a34", KIND.wood); for (let i = 0; i < 24; i++) s.ball(-0.36 + (i % 6) * 0.145, 0.7 + (i % 2) * 0.03, -0.24 + Math.floor(i / 6) * 0.155, 0.075, 0.075, 0.075, c, KIND.shine, 8); }); }); block(-27, 8.6, 3.1, 1);
    s.lathe(-10.6, -8.9, [[0.3, 0.12], [0.33, 0.95], [0.36, 0.98], [0.3, 0.98]], "#27506b", KIND.metal, 14); block(-10.6, -8.9, 0.7, 0.7); // a mailbox-blue bin
    s.box(18.9, 0.12, 6.6, 0.5, 1.15, 0.42, "#155a98", KIND.shine, 0.06); s.within([M.move(18.9, 1.27, 6.6), M.turnZ(0)], () => s.ball(0, 0, 0, 0.25, 0.16, 0.21, "#155a98", KIND.shine, 14)); block(18.9, 6.6, 0.6, 0.6);
    // Ben's boxes
    [[22.6, 8.0, 0.2, 0], [23.2, 7.7, -0.3, 0], [22.8, 7.9, 0.5, 1], [22.1, 8.5, 0.1, 0], [23.6, 8.4, 0.7, 0], [23.3, 8.2, 0.2, 1], [22.7, 8.05, -0.2, 2]].forEach(([x, z, r, up]) => s.within([M.move(x, 0.12 + up * 0.4, z), M.turnY(r)], () => { s.box(0, 0, 0, 0.56, 0.38, 0.42, "#b58a5a", 0, 0.012); s.box(0, 0.15, 0, 0.565, 0.05, 0.425, "#d9c9a8"); s.picture(0, 0.06, 0.216, 0.16, 0.2, places.paper); })); block(22.9, 8.2, 2.2, 1.5);
    // hedges, gardens and far away hills
    for (const x of [-43.4, -31.2]) { s.box(x, 0, 14, 0.9, 1.1, 9, "#4f7a35", KIND.leaves, 0.12); block(x, 14, 1, 9); }
    for (let i = 0; i < 26; i++) { const r = rnd(i + 40), x = -86 + i * 7 + r() * 3, back = i % 2; tree(s, x, back ? -50 - r() * 10 : 27 + r() * 9, 6 + r() * 4, i + 60, ["#5d8a3a", "#6a9440", "#4f7a35"][i % 3]); }
    for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI * 2, r = rnd(i + 90), R = 150 + r() * 30; s.ball(Math.cos(a) * R, -8, Math.sin(a) * R - 10, 44 + r() * 26, 16 + r() * 15, 40, i % 2 ? "#6f8f66" : "#7f9c72", KIND.grass, 18); }
    [[-74, -30, 14], [-70, 22, 11], [70, -34, 18], [74, 22, 12], [-24, -56, 13], [26, -58, 17], [62, -52, 24], [-60, -54, 12]].forEach(([x, z, h], i) => { s.box(x, 0, z, 11, h, 10, [WALL.sand, WALL.blue, WALL.rose, WALL.cream][i % 4], KIND.plaster); for (let j = 1; j < h / 3; j++) for (let k = 0; k < 4; k++) s.quad([x - 4.2 + k * 2.4, j * 3, z + 5.03], [x - 3 + k * 2.4, j * 3, z + 5.03], [x - 3 + k * 2.4, j * 3 + 1.6, z + 5.03], [x - 4.2 + k * 2.4, j * 3 + 1.6, z + 5.03], "#2a3843", KIND.glass); s.box(x, h, z, 11.4, 0.4, 10.4, "#ece6d9"); });
    // the ends of the street
    block(-57, 0, 2, 60); block(57, 0, 2, 60); block(-16, -34, 1.2, 30); block(16, -34, 1.2, 24);
    return { shape: s, walls, lamps, spots };
  }

  // ------------------------------------------------------------- where one can walk
  function paths(walls, r = 0.42) {
    const step = 0.5, w = Math.round((SIZE.x1 - SIZE.x0) / step), h = Math.round((SIZE.z1 - SIZE.z0) / step);
    const shut = (x, z) => x < SIZE.x0 + 1.5 || x > SIZE.x1 - 1.5 || z < -34 || z > 9.0 || walls.some((b) => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r);
    const free = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) free[j * w + i] = shut(SIZE.x0 + (i + 0.5) * step, SIZE.z0 + (j + 0.5) * step) ? 0 : 1;
    const cell = (x, z) => [Math.max(0, Math.min(w - 1, Math.floor((x - SIZE.x0) / step))), Math.max(0, Math.min(h - 1, Math.floor((z - SIZE.z0) / step)))];
    const near = (x, z) => { const [i, j] = cell(x, z); if (free[j * w + i]) return [i, j]; for (let d = 1; d < 40; d++) { let best = null, far = 1e9; for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== d) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= w || q >= h || !free[q * w + p]) continue; const e = a * a + b * b; if (e < far) { far = e; best = [p, q]; } } if (best) return best; } return [i, j]; };
    const at = (i, j) => [SIZE.x0 + (i + 0.5) * step, SIZE.z0 + (j + 0.5) * step];
    const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2); for (let i = 1; i < n; i++) { const [p, q] = cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (!free[q * w + p]) return false; } return true; };
    function way(x, z, X, Z) { // a list of points, without needless corners
      const [si, sj] = near(x, z), [gi, gj] = near(X, Z), start = sj * w + si, goal = gj * w + gi;
      const cost = new Float64Array(w * h).fill(1e9), done = new Uint8Array(w * h), from = new Int32Array(w * h).fill(-1), heap = [[0, start]]; cost[start] = 0;
      const push = (v) => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
      while (heap.length) {
        const [, n] = pop(); if (n === goal) break; if (done[n]) continue; done[n] = 1; const i = n % w, j = (n - i) / w;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= w || q >= h) continue; const m = q * w + p; if (!free[m] || (a && b && (!free[j * w + p] || !free[q * w + i]))) continue;
          const road = Math.abs(SIZE.z0 + (q + 0.5) * step) < 4 ? 1.7 : 1, c = cost[n] + Math.hypot(a, b) * road; if (c < cost[m] - 1e-6) { cost[m] = c; from[m] = n; push([c + Math.hypot(gi - p, gj - q), m]); }
        }
      }
      if (from[goal] < 0 && goal !== start) return []; const list = []; for (let n = goal; n >= 0; n = from[n]) list.push(at(n % w, Math.floor(n / w))); list.reverse(); list[0] = [x, z];
      const out = [list[0]]; let k = 0; while (k < list.length - 1) { let j = Math.min(list.length - 1, k + 40); while (j > k + 1 && !clear(list[k], list[j])) j--; out.push(list[j]); k = j; } return out.slice(1);
    }
    const open = (x, z) => { const [i, j] = cell(x, z); return free[j * w + i] === 1; };
    return { way, open, near: (x, z) => at(...near(x, z)) };
  }

  return { SIZE, places, signs, build, paths, car, tree, pot, WALL, rnd };
})();
