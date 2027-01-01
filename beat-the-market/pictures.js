"use strict";
/* The pictures of this project. Blue is the fund or what happened, gray is something to compare with,
   orange is the thing to notice. The sign, the words and the tables say the same without color. */
const Pictures = (() => {
  const { el } = Chart, NS = "http://www.w3.org/2000/svg";
  const make = (tag, attributes = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };
  const widthOf = (place) => Math.round(place.clientWidth) || 320;
  const start = (place, width, height, says) => { const svg = make("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": says }); place.replaceChildren(svg); return svg; };
  /* Words that would run past the edge move inside. */
  const keepIn = (svg, width) => { for (const t of svg.querySelectorAll("text")) { const b = t.getBBox(), over = Math.max(0, b.x + b.width - width) || Math.min(0, b.x); if (over) t.setAttribute("x", t.getAttribute("x") - over); } };
  /* The numbers under the pointer. lines: [[kind, name, text]] */
  function hover(place, svg, width, count, x, tell, pick) {
    const tip = el("div", "tip"); let lit = [];
    const at = (e) => { const box = svg.getBoundingClientRect(); return x((e.clientX - box.left) / box.width * width); };
    const hide = () => { tip.remove(); lit.forEach((r) => r.classList.remove("lit")); lit = []; };
    svg.addEventListener("pointermove", (e) => {
      const i = at(e); if (i < 0 || i >= count) return hide();
      const { title, lines, left } = tell(i);
      lit.forEach((r) => r.classList.remove("lit")); lit = [...svg.querySelectorAll(`[data-i="${i}"]`)]; lit.forEach((r) => r.classList.add("lit"));
      tip.replaceChildren(el("strong", "", title), ...lines.map(([kind, name, text]) => { const row = el("span", `k-${kind}`); row.append(el("span", "", name), el("b", "", text)); return row; }));
      place.append(tip);
      tip.style.left = `${Math.max(0, Math.min(width - tip.offsetWidth, left > width / 2 ? left - tip.offsetWidth - 14 : left + 14))}px`;
    });
    svg.addEventListener("pointerleave", hide); svg.addEventListener("pointercancel", hide);
    if (pick) svg.addEventListener("click", (e) => { const i = at(e); if (i >= 0 && i < count) pick(i); });
  }
  const times = (v, d = 2) => `${F.plain(v, d)}\u00d7`;

  /* Bars that grow up or down from 1.0, "the same as the market".
     items [{name, value, tick}], chosen: index or -1, label: indexes with a number on them */
  function around(place, { items, chosen = -1, label = [], says, line = "Same as the market", tell, pick, short = false }) {
    const width = widthOf(place), height = short ? Math.round(Math.max(210, Math.min(290, width * 0.48))) : Math.round(Math.max(270, Math.min(380, width * 0.54)));
    const values = items.map((d) => d.value), most = Math.max(1.05, ...values), least = Math.min(0.95, ...values);
    const step = most - least > 2.4 ? 1 : most - least > 1.1 ? 0.5 : most - least > 0.5 ? 0.2 : most - least > 0.25 ? 0.1 : 0.05;
    const top = Math.ceil(most / step + 0.25) * step, bottom = Math.max(0, Math.floor(least / step - 0.25) * step);
    const pad = { l: 46, r: 4, t: 10, b: 28 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b, n = items.length, band = w / n;
    const y = (v) => pad.t + h - (v - bottom) / (top - bottom) * h, x = (i) => pad.l + (i + 0.5) * band;
    const svg = start(place, width, height, says);
    for (let k = Math.round(bottom / step); k <= Math.round(top / step); k++) {
      const v = k * step;
      if (Math.abs(v - 1) > 1e-9) svg.append(make("line", { class: "grid", x1: pad.l, x2: width, y1: y(v), y2: y(v) }));
      svg.append(make("text", { class: Math.abs(v - 1) > 1e-9 ? "end" : "end strong", x: pad.l - 8, y: y(v) + 4 }, times(v, step < 0.1 ? 2 : 1)));
    }
    const wide = Math.min(90, Math.max(2, band > 14 ? band * 0.62 : band - 2)), marks = new Set([...label, chosen].filter((i) => i >= 0));
    items.forEach((d, i) => {
      const a = y(Math.max(1, d.value)), b = y(Math.min(1, d.value));
      svg.append(make("rect", { class: `k-${i === chosen ? "model" : d.kind || (d.value >= 1 ? "fact" : "other")}`, "data-i": i, x: x(i) - wide / 2, y: a, width: wide, height: Math.max(1, b - a) }));
    });
    svg.append(make("line", { class: "same", x1: pad.l, x2: width, y1: y(1), y2: y(1) }));
    /* The name of the line goes where the last bars are not. */
    const tail = items.slice(-Math.ceil(150 / band)), up = tail.filter((d) => d.value >= 1).length >= tail.length / 2, near = chosen >= n - tail.length;
    const under = near ? items[chosen].value >= 1 : up;
    if (line) svg.append(make("text", { class: "strong halo end", x: width, y: under ? y(1) + 18 : y(1) - 8 }, line));
    for (const i of marks) {
      const d = items[i], text = n > 12 ? `${d.name}: ${times(d.value)}` : times(d.value);
      /* Above (or below) every bar that the words would touch, also when the words move in from the edge. */
      const half = text.length * 3.9, center = Math.max(pad.l + half, Math.min(width - half, x(i))), near = items.filter((_, k) => Math.abs(x(k) - center) < half + band / 2).map((e) => e.value);
      svg.append(make("text", { class: "strong halo middle", x: center, y: d.value >= 1 ? y(Math.max(...near)) - 8 : y(Math.min(...near)) + 17 }, text));
    }
    let free = -1e9;
    items.forEach((d, i) => {
      if (!d.tick) return;
      const half = d.tick.length * 3.7; if (x(i) - half < free + 8) return;
      free = x(i) + half; svg.append(make("text", { class: "middle", x: x(i), y: height - 6 }, d.tick));
    });
    keepIn(svg, width);
    hover(place, svg, width, n, (px) => (px < pad.l ? -1 : Math.floor((px - pad.l) / band)), (i) => ({ left: x(i), ...(tell ? tell(i) : { title: items[i].name, lines: [["fact", "Against the market", times(items[i].value)]] }) }), pick);
  }

  /* Money in below the line, money out above it, one place for each year, and what is still owned at the end.
     plain and changed: {paid: [], out: [], left} by year */
  function cash(place, { plain, changed = null, says, names = ["The fund", "Changed"] }) {
    const width = widthOf(place), height = Math.round(Math.max(230, Math.min(320, width * 0.46))), n = plain.paid.length + 1;
    const sets = changed ? [["other", plain], ["model", changed]] : [["fact", plain]];
    const ups = sets.flatMap(([, s]) => [...s.out, s.left]), downs = sets.flatMap(([, s]) => s.paid), steps = [10, 20, 50, 100, 200, 500];
    const most = Math.max(...ups, 1), deep = Math.max(...downs, 1), step = steps.find((s) => (most + deep) / s <= 7) || 1000;
    const top = Math.ceil(most / step) * step, bottom = -Math.ceil(deep / step) * step;
    const pad = { l: 46, r: 4, t: 10, b: 28 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b, band = w / n;
    const y = (v) => pad.t + h - (v - bottom) / (top - bottom) * h, x = (i) => pad.l + (i + 0.5) * band, svg = start(place, width, height, says);
    for (let v = bottom; v <= top; v += step) {
      if (v) svg.append(make("line", { class: "grid", x1: pad.l, x2: width, y1: y(v), y2: y(v) }));
      svg.append(make("text", { class: "end", x: pad.l - 8, y: y(v) + 4 }, `$${Math.abs(v)}`));
    }
    const wide = Math.min(changed ? 22 : 40, band * (changed ? 0.36 : 0.62));
    const put = (i, k, from, to, kind, open) => { if (Math.abs(to - from) < 1e-9) return; const left = x(i) + (changed ? (k ? 1 : -wide - 1) : -wide / 2); svg.append(make("rect", { class: `k-${kind}${open ? " open" : ""}`, "data-i": i, x: left, y: y(Math.max(from, to)), width: wide, height: Math.abs(y(from) - y(to)) })); };
    sets.forEach(([kind, s], k) => {
      s.out.forEach((v, i) => put(i, k, 0, v, kind));
      s.paid.forEach((v, i) => put(i, k, 0, -v, changed ? kind : "other"));
      put(n - 1, k, 0, s.left, kind, true);
    });
    svg.append(make("line", { class: "same", x1: pad.l, x2: width, y1: y(0), y2: y(0) }));
    for (let i = 0; i < n; i++) if (band > 30 || i === n - 1 || (n - i) % 2) svg.append(make("text", { class: "middle", x: x(i), y: height - 6 }, i === n - 1 ? "Left" : i === 0 && band > 48 ? "Year 1" : String(i + 1)));
    keepIn(svg, width);
    const usd = (v) => `${F.money(v, 1)} million`;
    hover(place, svg, width, n, (px) => (px < pad.l ? -1 : Math.floor((px - pad.l) / band)), (i) => ({
      left: x(i), title: i === n - 1 ? "Still owned at the end" : `Year ${i + 1}`,
      lines: sets.flatMap(([kind, s], k) => { const who = changed ? `${names[k]}: ` : ""; return i === n - 1 ? [[kind, `${who}value left`, usd(s.left)]] : [[kind, `${who}paid out`, usd(s.out[i])], [changed ? kind : "other", `${who}paid in`, usd(s.paid[i])]]; }),
    }));
  }

  /* A few changes, more to the right and less to the left. rows [{name, value, text, kind}] */
  function changes(place, { rows, says }) {
    const width = widthOf(place), line = 74, height = rows.length * line, svg = start(place, width, height, says);
    const room = 118, most = Math.max(0, ...rows.map((r) => r.value)), least = Math.min(0, ...rows.map((r) => r.value)), side = least < 0 ? "left" : "right";
    const scale = (width - room) / Math.max(most, -least, 1e-9), zero = side === "right" ? 1 : width - 1;
    rows.forEach((r, i) => {
      const top = i * line + 20, long = Math.max(0, Math.abs(r.value) * scale);
      svg.append(make("text", { class: side === "right" ? "strong" : "strong end", x: zero, y: top - 5 }, r.name));
      if (long) svg.append(make("rect", { class: `k-${r.kind}`, x: side === "right" ? zero : zero - long, y: top, width: long, height: 32 }));
      svg.append(make("line", { class: "same", x1: zero, x2: zero, y1: top - 2, y2: top + 34 }));
      svg.append(make("text", { class: side === "right" ? "strong" : "strong end", x: side === "right" ? zero + long + 8 : zero - long - 8, y: top + 21 }, r.text));
    });
    keepIn(svg, width);
  }

  const byYear = (f) => { const add = (list) => Array.from({ length: f.years }, (_, y) => Model.sum(list.slice(y * 4 + 1, y * 4 + 5))); return { paid: add(f.paid), out: add(f.out), left: f.left }; };
  return { around, cash, changes, byYear, times };
})();
