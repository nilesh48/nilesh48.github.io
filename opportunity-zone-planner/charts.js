// Charts drawn as SVG from the engine's results. Hover, touch or use the arrow keys.
import { compact, el, signed, svg, usd } from "./dom.js";

function ticks(low, high, count = 4) {
  const span = high - low || 1;
  const power = 10 ** Math.floor(Math.log10(span / count));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => span / s <= count);
  const out = [];
  for (let v = Math.floor(low / step) * step; v < high + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

function frame(box, rows, values, { height, floor }) {
  const width = box.clientWidth;
  const marks = ticks(Math.min(floor ?? Infinity, ...values), Math.max(floor ?? -Infinity, ...values));
  const [low, high] = [marks[0], marks.at(-1)];
  const left = 14 + Math.max(...marks.map((m) => compact(m).length)) * 7.2;
  const pad = { left, right: 8, top: 26, bottom: 38 };
  const slot = (width - pad.left - pad.right) / rows.length;
  const x = (year) => pad.left + (year - rows[0].year + 0.5) * slot;
  const y = (v) => pad.top + (high - v) / (high - low || 1) * (height - pad.top - pad.bottom);
  const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, height, "aria-hidden": "true" });

  for (const m of marks) {
    root.append(svg("line", { class: m === 0 ? "axis" : "g", x1: pad.left, x2: width - pad.right, y1: y(m), y2: y(m) }));
    root.append(svg("text", { x: pad.left - 8, y: y(m) + 4, "text-anchor": "end" }, compact(m)));
  }
  const every = [1, 2, 5, 10].find((n) => slot * n >= 26) ?? 10;
  for (const r of rows) {
    if (every === 1 || r.year % every === 0) {
      root.append(svg("text", { x: x(r.year), y: height - pad.bottom + 17, "text-anchor": "middle" }, r.year));
    }
  }
  root.append(svg("text", { x: pad.left + (width - pad.left - pad.right) / 2, y: height - 3, "text-anchor": "middle" }, "Years until the sale"));
  return { root, x, y, slot, pad, width, height };
}

// A bar with 4px rounded corners at the data end and a square foot at zero.
function column(x, w, y0, y1) {
  const r = Math.min(4, w / 2, Math.abs(y1 - y0));
  const s = y1 < y0 ? 1 : -1;
  return `M${x},${y0} V${y1 + s * r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + s * r} V${y0} Z`;
}

function hover(box, f, rows, chosen, title, onMove) {
  const cross = svg("line", { class: "cross", y1: f.pad.top - 6, y2: f.height - f.pad.bottom, visibility: "hidden" });
  f.root.append(cross);
  const tip = el("div", { class: "tip" });
  tip.hidden = true;
  const spoken = el("p", { class: "sr", "aria-live": "polite" });
  let at = chosen;

  function go(year, speak) {
    at = Math.max(rows[0].year, Math.min(rows.at(-1).year, year));
    const r = rows.find((row) => row.year === at);
    const px = f.x(at);
    cross.setAttribute("x1", px);
    cross.setAttribute("x2", px);
    cross.setAttribute("visibility", "visible");
    tip.replaceChildren(
      el("div", {}, `Sold after ${at} years`),
      el("div", {}, el("span", { class: "key key-zone" }), el("b", {}, usd(r.zone)), " fund"),
      el("div", {}, el("span", { class: "key key-ord" }), el("b", {}, usd(r.ordinary)), " pay now"),
      el("div", {}, el("b", {}, signed(r.gap)), " fund's lead"));
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = `${px + 12 + w > f.width ? Math.max(0, px - 12 - w) : px + 12}px`;
    if (speak) spoken.textContent = `Sold after ${at} years: fund ${usd(r.zone)}, pay now ${usd(r.ordinary)}, fund's lead ${signed(r.gap)}.`;
    onMove?.(at);
  }
  function leave() {
    tip.hidden = true;
    cross.setAttribute("visibility", "hidden");
    onMove?.(null);
  }
  box.replaceChildren(f.root, tip, spoken);
  box.tabIndex = 0;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", `${title}. Use the left and right arrow keys to read each year.`);
  box.onpointermove = box.onpointerdown = (e) => {
    const px = e.clientX - box.getBoundingClientRect().left;
    go(rows[0].year + Math.floor((px - f.pad.left) / f.slot));
  };
  box.onpointerleave = leave;
  box.onfocus = () => { if (box.matches(":focus-visible")) go(chosen, true); };
  box.onblur = leave;
  box.onkeydown = (e) => {
    const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: rows[0].year, End: rows.at(-1).year }[e.key];
    if (next !== undefined) { e.preventDefault(); go(next, true); }
    if (e.key === "Escape") leave();
  };
}

// A gap too small to call is grey, so the chart never claims more than the headline would.
const BAR = { zone: "var(--zone)", ordinary: "var(--ord)", even: "var(--control)" };

export function drawGap(box, data, chosen) {
  if (!box.clientWidth) return;
  const rows = data.map((r) => ({ ...r, value: Number(r.gap) }));
  const f = frame(box, rows, rows.map((r) => r.value), { height: 248, floor: 0 });
  const w = Math.min(24, Math.max(2, f.slot - 2));
  const bars = new Map();
  for (const r of rows) {
    const bar = svg("path", { d: column(f.x(r.year) - w / 2, w, f.y(0), f.y(r.value)), fill: BAR[r.winner] });
    bars.set(r.year, bar);
    f.root.append(bar);
  }
  const mine = rows.find((r) => r.year === chosen);
  const top = Math.min(f.y(mine.value), f.y(0));
  const label = signed(mine.value) + (f.width > 420 ? `, year ${chosen}` : "");
  const half = label.length * 3.6;
  const tx = Math.max(f.pad.left + half, Math.min(f.width - f.pad.right - half, f.x(chosen)));
  f.root.append(svg("text", { class: "strong", x: tx, y: top - 7, "text-anchor": "middle" }, label));
  const dim = (on) => { for (const [year, bar] of bars) bar.setAttribute("opacity", year === on ? 1 : 0.55); };
  dim(chosen);
  hover(box, f, rows, chosen, "Who is ahead, by year of sale", (year) => dim(year ?? chosen));
}

export function drawValues(box, data, chosen) {
  if (!box.clientWidth) return;
  const rows = data;
  const all = rows.flatMap((r) => [Number(r.zone), Number(r.ordinary)]);
  const f = frame(box, rows, all, { height: 300 });
  for (const [key, color] of [["ordinary", "--ord"], ["zone", "--zone"]]) {
    const d = rows.map((r, i) => `${i ? "L" : "M"}${f.x(r.year)},${f.y(Number(r[key]))}`).join("");
    f.root.append(svg("path", { d, fill: "none", stroke: `var(${color})`, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  }
  const dots = {};
  for (const [key, color] of [["ordinary", "--ord"], ["zone", "--zone"]]) {
    dots[key] = svg("circle", { r: 4.5, fill: `var(${color})`, stroke: "var(--page)", "stroke-width": 2 });
    f.root.append(dots[key]);
  }
  const place = (year) => {
    const r = rows.find((row) => row.year === year);
    for (const key of ["ordinary", "zone"]) {
      dots[key].setAttribute("cx", f.x(year));
      dots[key].setAttribute("cy", f.y(Number(r[key])));
    }
  };
  place(chosen);
  hover(box, f, rows, chosen, "What each choice leaves, by year of sale", (year) => place(year ?? chosen));
}

// Signed horizontal bars around one shared zero line.
export function drawSplit(box, parts) {
  const values = parts.map((p) => Number(p[1]));
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  const span = high - low || 1;
  // Leave room for the widest label on each side, in percent of the track.
  const narrow = box.clientWidth <= 592;
  const track = Math.max(120, box.clientWidth - (narrow ? 0 : 204));
  const room = (sign) => Math.max(0, ...values.filter((v) => v * sign > 0)
    .map((v) => (signed(v).length * 9 + 14) / track * 100));
  const [left, right] = [room(-1), room(1)];
  const scale = Math.max(4, 100 - left - right) / span;
  const zero = left - low * scale;
  box.replaceChildren(...parts.map(([label, raw, total]) => {
    const v = Number(raw);
    const size = Math.abs(v) * scale;
    const fill = el("span", { class: "fill", style:
      `left:${v >= 0 ? zero : zero - size}%;width:${size}%;background:var(${v >= 0 ? "--zone" : "--ord"});` +
      `border-radius:${v >= 0 ? "0 4px 4px 0" : "4px 0 0 4px"}` });
    const value = el("span", { class: "value", style: v >= 0
      ? `left:calc(${zero + size}% + 8px)` : `right:calc(${100 - zero + size}% + 8px)` }, signed(v));
    return el("div", { class: `bar-row${total ? " total" : ""}` }, el("span", {}, label),
      el("div", { class: "bar-track" }, el("span", { class: "zero", style: `left:${zero}%` }), fill, value));
  }));
}
