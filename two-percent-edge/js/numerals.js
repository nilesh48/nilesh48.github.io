// Numerals drawn like the painted lines on a table. No font files needed.
// Each glyph is a set of strokes on a grid 100 units high.
const NS = "http://www.w3.org/2000/svg";
export const GLYPHS = {
  0: { w: 60, d: ["M10 32a20 20 0 0 1 40 0v36a20 20 0 0 1-40 0z"] },
  1: { w: 44, d: ["M8 27L26 12V95"] },
  2: { w: 60, d: ["M10 34v-2a20 20 0 0 1 40 0c0 17-39 33-39 56h44"] },
  3: { w: 60, d: ["M10 30a20 18 0 1 1 20 18h-5", "M29 48h1a20 20 0 1 1-20 22"] },
  4: { w: 62, d: ["M42 95V12L9 67H58"] },
  5: { w: 60, d: ["M51 12H14V47H29a20.5 20.5 0 1 1-20 25"] },
  6: { w: 60, d: ["M42 9C24 24 10 44 10 68", "M30 48a20 20 0 1 1 0 40a20 20 0 1 1 0-40z"] },
  7: { w: 56, d: ["M4 12H49L22 95"] },
  8: { w: 60, d: ["M30 12a17 18 0 1 1 0 36a17 18 0 1 1 0-36z", "M30 48a20 20 0 1 1 0 40a20 20 0 1 1 0-40z"] },
  9: { w: 60, d: ["M18 91C36 76 50 56 50 32", "M30 12a20 20 0 1 1 0 40a20 20 0 1 1 0-40z"] },
  "%": { w: 88, d: ["M22 12a12 14 0 1 1 0 28a12 14 0 1 1 0-28z", "M66 60a12 14 0 1 1 0 28a12 14 0 1 1 0-28z", "M68 7L20 93"] },
  ".": { w: 21, d: ["M10.5 81.5v13"] },
  ",": { w: 23, d: ["M14 82L7 101"] },
  "×": { w: 60, d: ["M12 42L48 84", "M48 42L12 84"] },
  "<": { w: 56, d: ["M46 28L12 53L46 78"] },
  ">": { w: 56, d: ["M10 28L44 53L10 78"] },
};
const GAP = 4;

export function layout(text) {
  let x = 0;
  const parts = [];
  for (const ch of String(text)) {
    const g = GLYPHS[ch];
    if (!g) continue;
    parts.push({ x, g });
    x += g.w + GAP;
  }
  return { parts, width: Math.max(0, x - GAP) };
}

/** Put a painted numeral inside `el`, with the plain text kept for screen readers. */
export function paint(el, text, stroke = 13) {
  if (el.dataset.painted === text) return;
  el.dataset.painted = text;
  const { parts, width } = layout(text);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `3 0 ${Math.max(1, width - 6)} 100`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "numeral");
  for (const { x, g } of parts) {
    for (const d of g.d) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("transform", `translate(${x} 0)`);
      p.setAttribute("stroke-width", stroke);
      svg.append(p);
    }
  }
  const words = document.createElement("span");
  words.className = "sr";
  words.textContent = text;
  el.replaceChildren(svg, words);
}

const cache = new Map();
function samples(d) {
  if (!cache.has(d)) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    const len = p.getTotalLength();
    const n = Math.max(8, Math.round(len / 3));
    cache.set(d, Array.from({ length: n + 1 }, (_, i) => {
      const q = p.getPointAtLength((len * i) / n);
      return [q.x, q.y];
    }));
  }
  return cache.get(d);
}

const unit = (x, y) => { const n = Math.hypot(x, y); return n ? [x / n, y / n] : [0, 0]; };

/** Ribbons in table coordinates (metres), so the numeral can be painted on the table in perspective. */
export function ribbons(text, { cx, cy, height, stroke = 13, side = false }) {
  const { parts, width } = layout(text);
  const k = height / 100;
  const out = [];
  for (const { x, g } of parts) {
    for (const d of g.d) {
      const pts = samples(d);
      const closed = /z$/i.test(d);
      const left = [], right = [];
      pts.forEach(([px, py], i) => {
        const a = pts[i ? i - 1 : closed ? pts.length - 2 : 0];
        const b = pts[i < pts.length - 1 ? i + 1 : closed ? 1 : i];
        const u1 = unit(px - a[0], py - a[1]), u2 = unit(b[0] - px, b[1] - py);
        const mx = u1[0] + u2[0], my = u1[1] + u2[1];
        const n = Math.hypot(mx, my) || 1;
        const end = !(u1[0] || u1[1]) || !(u2[0] || u2[1]);
        const reach = (stroke / 2) * (end ? 1 : Math.min(1.7, 2 / n));   // keep square corners square
        const ox = (-my / n) * reach, oy = (mx / n) * reach;
        const put = (qx, qy) => {
          const right = (qx + x - width / 2) * k, up = (50 - qy) * k;
          return side ? [cx - up, cy + right] : [cx + right, cy + up];   // readable from the side, or from your end
        };
        left.push(put(px + ox, py + oy));
        right.push(put(px - ox, py - oy));
      });
      out.push(left.concat(right.reverse()));
    }
  }
  return out;
}
