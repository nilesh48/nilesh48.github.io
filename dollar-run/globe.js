// The globe: countries as raised pieces of land, their colors, and the ships, planes and coins that move over it.
"use strict";

const Globe = (() => {
  const { V, M, KIND, Shape } = GL, RAD = Math.PI / 180;
  const on = (lon, lat, r = 1) => { const c = Math.cos(lat * RAD); return [c * Math.sin(lon * RAD) * r, Math.sin(lat * RAD) * r, c * Math.cos(lon * RAD) * r]; };
  const place = (p) => { const l = V.len(p); return [Math.atan2(p[0], p[2]) / RAD, Math.asin(p[1] / l) / RAD]; };

  // The rings of a country in degrees. In the file each point is a step from the one before, in tenths of a degree.
  const known = new Map(), rings = (land) => { if (!known.has(land.c)) known.set(land.c, open(land)); return known.get(land.c); };
  const open = (land) => (land.land || []).map((poly) => poly.map((flat) => { const out = []; let x = 0, y = 0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; out.push([x / 10, y / 10]); } return out; }));
  const area = (ring) => { let s = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const inRing = (ring, x, y) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit; } return hit; };

  // A hole is joined to its outer ring by a cut, so that one ring is left.
  function join(poly) {
    let outer = area(poly[0]) > 0 ? poly[0].slice() : poly[0].slice().reverse();
    for (const hole of poly.slice(1)) { const h = area(hole) < 0 ? hole : hole.slice().reverse(); let best = [0, 0, 1e9]; outer.forEach((a, i) => h.forEach((b, j) => { const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; if (d < best[2]) best = [i, j, d]; })); const [i, j] = best; outer = [...outer.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...outer.slice(i)]; }
    return outer;
  }
  // Cuts a ring into triangles by taking off one corner after the other.
  function triangles(ring) {
    const left = ring.map((_, i) => i), out = [], turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = left.length * left.length;
    while (left.length > 3 && guard-- > 0) {
      let cut = false;
      for (let i = 0; i < left.length; i++) {
        const [p, q, r] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]], a = ring[p], b = ring[q], c = ring[r]; if (turn(a, b, c) <= 1e-9) continue;
        if (left.some((k) => { const d = ring[k]; return k !== p && k !== q && k !== r && !(d[0] === a[0] && d[1] === a[1]) && !(d[0] === b[0] && d[1] === b[1]) && !(d[0] === c[0] && d[1] === c[1]) && turn(a, b, d) >= 0 && turn(b, c, d) >= 0 && turn(c, a, d) >= 0; })) continue;
        out.push([p, q, r]); left.splice(i, 1); cut = true; break;
      }
      if (!cut) left.splice(left.findIndex((_, i) => Math.abs(turn(ring[left[(i + left.length - 1) % left.length]], ring[left[i]], ring[left[(i + 1) % left.length]])) < 1e-6), 1);
    }
    if (left.length === 3) out.push(left); return out;
  }

  const TOP = 1.006, LOW = 0.88, LONG = 0.075;
  // One country: its upper side follows the curve of the globe, its walls go down into the sea, and a dark line marks the border.
  function country(land) {
    // Antarctica lies around the pole. There a map of longitudes and latitudes breaks, so it is drawn on a flat disc seen from above.
    const pole = land.c === "ATA", there = pole ? (p, r) => on(Math.atan2(-p[1], p[0]) / RAD, Math.hypot(p[0], p[1]) - 90, r) : (p, r) => on(p[0], p[1], r), polys = pole ? rings(land).map((poly) => poly.map((ring) => ring.filter((p) => p[1] > -89 && p[0] > -179.9).map(([x, y]) => [(90 + y) * Math.cos(x * RAD), -(90 + y) * Math.sin(x * RAD)]))) : rings(land);
    const s = new Shape(), white = [1, 1, 1], dark = [0.32, 0.32, 0.34], wall = [0.55, 0.55, 0.56];
    for (const poly of polys) {
      const ring = join(poly), seen = new Map(), at = (p) => { const key = p[0] * 1e5 + p[1]; if (!seen.has(key)) seen.set(key, s.point(there(p, TOP), there(p), white, 0)); return seen.get(key); };
      const split = (a, b, c) => { const l = [[a, b], [b, c], [c, a]].map(([p, q]) => V.len(V.sub(there(p), there(q)))), m = Math.max(...l); if (m < LONG) { s.index.push(at(a), at(b), at(c)); return; } const i = l.indexOf(m), [p, q, r] = i === 0 ? [a, b, c] : i === 1 ? [b, c, a] : [c, a, b], h = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; split(p, h, r); split(h, q, r); };
      for (const [a, b, c] of triangles(ring)) split(ring[a], ring[b], ring[c]);
      for (const line of poly) {
        const way = line === poly[0] ? (area(line) > 0 ? line : line.slice().reverse()) : area(line) < 0 ? line : line.slice().reverse(), pts = [];
        way.forEach((a, i) => { const b = way[(i + 1) % way.length], n = Math.max(1, Math.ceil(V.len(V.sub(there(a), there(b))) / LONG)); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
        const inward = pts.map((p, i) => { const a = there(pts[(i + pts.length - 1) % pts.length]), b = there(pts[(i + 1) % pts.length]), up = there(p); return V.unit(V.cross(up, V.sub(b, a))); });
        pts.forEach((p, i) => {
          const j = (i + 1) % pts.length, q = pts[j], a = there(p, TOP + 0.0006), b = there(q, TOP + 0.0006), w = 0.0030; if (!pole && Math.abs(p[0]) > 179.9 && Math.abs(q[0]) > 179.9) return; // the cut along the date line is not a border
          const k = [s.point(a, there(p), dark, 0), s.point(b, there(q), dark, 0), s.point(V.add(b, V.mul(inward[j], w)), there(q), dark, 0), s.point(V.add(a, V.mul(inward[i], w)), there(p), dark, 0)]; s.index.push(k[0], k[1], k[2], k[0], k[2], k[3]);
          s.quad(there(p, LOW), there(q, LOW), there(q, TOP + 0.0006), there(p, TOP + 0.0006), wall);
        });
      }
    }
    if (!land.land) { const up = on(...land.at), side = V.unit(V.cross([0, 1, 0], up)), top = V.cross(up, side), R = 0.0125, disc = (r, h) => Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2; return V.add(V.mul(up, h), V.add(V.mul(side, Math.cos(a) * r), V.mul(top, Math.sin(a) * r))); }); s.skin([{ c: wall, p: disc(R, LOW) }, { c: wall, p: disc(R, TOP + 0.004) }, { c: dark, p: disc(R, TOP + 0.0042) }, { c: dark, p: disc(R * 0.82, TOP + 0.0042) }, { c: white, p: disc(R * 0.8, TOP + 0.0044) }], 0, { flat: true }); }
    return s;
  }
  // Which country is at this place? Small ones first, because they are only a dot.
  const find = (lon, lat) => { const p = on(lon, lat); let dot = null, best = 0.022; for (const l of LANDS) if (!l.land) { const d = V.len(V.sub(on(...l.at), p)); if (d < best) { best = d; dot = l; } } if (best < 0.0125) return dot; return LANDS.find((l) => rings(l).some((poly) => inRing(poly[0], lon, lat) && !poly.slice(1).some((h) => inRing(h, lon, lat)))) || dot; };

  // ------------------------------------------------------------- figures into colors and heights
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const TONE = { gain: "#1f6fd6", calm: "#dcd6c8", loss: "#e2571a", low: "#dfe5ea", high: "#1257ab", none: "#59626b", shut: "#1d2227" };
  // t: from -1 to 1 for gains and losses, from 0 to 1 for amounts
  const tone = (t, amount) => (t === null || t === undefined ? TONE.none : amount ? hex(mix(rgb(TONE.low), rgb(TONE.high), Math.min(1, Math.max(0, t)))) : hex(mix(rgb(TONE.calm), rgb(t < 0 ? TONE.loss : TONE.gain), Math.min(1, Math.abs(t)) ** 0.7)));

  // What a change does first, in percent of GDP, before anybody reacts: how much a country sells minus how much it buys, times the change.
  const C = WORLD.change, past = (l, k) => (l.past && l.past[k] !== undefined ? l.past[k] : null);
  const EFFECT = {
    strait: (l) => (WORLD.behind.includes(l.c) ? "shut" : l.fuel ? l.fuel[0] * C.oil : null), harvest: (l) => (past(l, "food21") === null ? null : past(l, "food21") * C.food), building: (l) => (past(l, "metal14") === null ? null : past(l, "metal14") * C.copper),
    rate: (l) => (past(l, "debt21") === null ? null : -past(l, "debt21") * C.rate / 100), airports: (l) => past(l, "growth20"), magnets: (l) => (past(l, "rare25") === null ? 0 : past(l, "rare25")), tariff: (l) => (l.sells ? l.sells[0] : null),
  };
  // The figure at which the color is full, and whether it is an amount instead of a gain or loss.
  const SCALE = { strait: [5], harvest: [1], building: [4], rate: [4], airports: [12], magnets: [70, 1], tariff: [70, 1] };

  return { on, place, rings, triangles, join, area, country, find, tone, TONE, EFFECT, SCALE, RAD };
})();
