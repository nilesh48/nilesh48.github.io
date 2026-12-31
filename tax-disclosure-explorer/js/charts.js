import { el, svg, PARTS, REST, money, pct } from "./common.js";

// ---- Tooltip: one element, shown for hover and keyboard focus alike ----
let tip;
export function showTip(x, y, title, rows) {
  if (!tip) { tip = el("div", { class: "tip", role: "status" }); document.body.append(tip); }
  tip.replaceChildren(el("div", {}, title), ...rows.map((r) => el("div", { class: "row" },
    r.cls ? el("span", { class: `key line ${r.cls}` }) : null,
    el("strong", {}, r.value), el("span", {}, r.label))));
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - box.width - 8))}px`;
  tip.style.top = `${y + 18 + box.height > innerHeight ? Math.max(8, y - box.height - 14) : y + 18}px`;
}
export function hideTip() { if (tip) tip.hidden = true; }
addEventListener("scroll", hideTip, { passive: true });
addEventListener("keydown", (e) => { if (e.key === "Escape") hideTip(); });

function hover(node, title, rows) {
  node.addEventListener("pointermove", (e) => showTip(e.clientX, e.clientY, title, rows));
  node.addEventListener("pointerleave", hideTip);
  node.addEventListener("focus", () => {
    const b = node.getBoundingClientRect();
    showTip(b.left + b.width / 2, b.bottom - 10, title, rows);
  });
  node.addEventListener("blur", hideTip);
}

export function legend(items) {
  return el("ul", { class: "legend" }, items.map((i) =>
    el("li", {}, el("span", { class: `key ${i.line ? "line " : ""}${i.cls}` }), i.label)));
}

/** One whole split into parts. values: {federal, state, foreign, rest}; negatives cannot be drawn. */
export function segments(values, { tall = false, title = "", withRest = false, names = PARTS } = {}) {
  const parts = [...names, ...(withRest ? [REST] : [])]
    .map((p) => ({ ...p, value: values[p.key] }))
    .filter((p) => p.value > 0);
  const whole = parts.reduce((s, p) => s + p.value, 0);
  const name = `${title ? `${title}: ` : ""}${parts.map((p) =>
    `${p.label} ${money(p.value)}, ${pct(p.value / whole)}`).join("; ")}`;
  const bar = el("div", { class: `seg ${tall ? "tall" : "thin"}`, role: "img", "aria-label": name });
  for (const p of parts) {
    const share = p.value / whole;
    const block = el("span", { class: p.cls, style: `flex:${share} 1 0`, tabindex: tall ? "0" : null },
      tall ? el("b", {}, pct(share, 0)) : null);
    hover(block, p.label, [{ value: money(p.value), label: `${pct(share)} of the total` }]);
    bar.append(block);
  }
  if (tall) {
    // A label that does not fit is removed rather than cropped.
    const fit = () => bar.querySelectorAll("span > b").forEach((b) => {
      b.hidden = false;
      b.hidden = b.offsetWidth > b.parentElement.clientWidth;
    });
    new ResizeObserver(() => requestAnimationFrame(fit)).observe(bar);
  }
  return bar;
}

/** Ranked horizontal bars on one zero baseline. rows: [{name, href, value, label, tip}] */
export function bars(rows, { max, cls = "k-paid" } = {}) {
  const top = max ?? Math.max(...rows.map((r) => r.value));
  return el("ul", { class: "bars" }, rows.map((r) => {
    // 72% leaves room for the value beside the longest bar.
    const bar = el("span", { class: `bar ${r.cls ?? cls}`, style: `width:${(Math.max(0, r.value) / top) * 72}%` });
    const row = el("li", {},
      el("span", { class: "name" }, r.href ? el("a", { href: r.href }, r.name) : r.name),
      el("span", { class: "track" }, bar, el("span", { class: "val" }, r.label)));
    if (r.tip) hover(row, r.name, r.tip);
    return row;
  }));
}

function niceStep(span, target) {
  const raw = span / target, mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
}

/**
 * Lines over fiscal years. series: [{label, cls, stroke, values:[number|null]}].
 * Years with no figure are left as gaps, never joined across.
 */
export function lines(years, series, options = {}) {
  const box = el("div", { class: "chart" });
  let width = 0;
  // Redrawing waits for the next frame, so the chart never resizes itself while being measured.
  new ResizeObserver(() => requestAnimationFrame(() => {
    const now = Math.round(box.clientWidth);
    if (now && now !== width) { width = now; hideTip(); box.replaceChildren(drawLines(years, series, options, width)); }
  })).observe(box);
  return box;
}

function drawLines(years, series, { format = (v) => money(v, { short: true }), full = money,
  label, height = 260, zero = true, ceiling }, W) {
  const H = height, L = 58, R = 14, T = 14, B = 28;
  const all = series.flatMap((s) => s.values).filter((v) => v !== null);
  let lo = Math.min(...all, zero ? 0 : Infinity), hi = ceiling ?? Math.max(...all, zero ? 0 : -Infinity);
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo, 4);
  lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step;
  const x = (i) => years.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (years.length - 1);
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label, tabindex: "0" });
  for (let v = lo; v <= hi + step / 1e6; v += step) {
    const at = Math.abs(v) < step / 1e6 ? 0 : v;
    root.append(svg("line", { class: at === 0 ? "axis" : "grid", x1: L, x2: W - R, y1: y(at), y2: y(at) }));
    const t = svg("text", { x: L - 8, y: y(at) + 4, "text-anchor": "end" }); t.textContent = format(at); root.append(t);
  }
  const every = Math.ceil((years.length * 44) / (W - L - R));
  years.forEach((year, i) => {
    if ((years.length - 1 - i) % every) return;
    const t = svg("text", { x: x(i), y: H - 8, "text-anchor": "middle" }); t.textContent = year; root.append(t);
  });
  const cross = svg("line", { class: "cross", y1: T, y2: H - B, visibility: "hidden" });
  root.append(cross);
  for (const s of series) {
    let d = "", pen = false;
    s.values.forEach((v, i) => {
      if (v === null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true;
    });
    root.append(svg("path", { d, fill: "none", style: `stroke:var(${s.stroke})`, "stroke-width": 2,
      "stroke-linejoin": "round", "stroke-linecap": "round" }));
    s.values.forEach((v, i) => {
      if (v === null) return;
      root.append(svg("circle", { cx: x(i), cy: y(v), r: 4, style: `fill:var(${s.stroke});stroke:var(--surface);stroke-width:2` }));
    });
  }
  const point = (i, px, py) => {
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    showTip(px, py, String(years[i]), series.map((s) => ({ cls: s.cls, value: s.values[i] === null ? "not in this data" : full(s.values[i]), label: s.label })));
  };
  const leave = () => { cross.setAttribute("visibility", "hidden"); hideTip(); };
  root.addEventListener("pointermove", (e) => {
    const b = root.getBoundingClientRect(), at = ((e.clientX - b.left) / b.width) * W;
    let best = 0; years.forEach((_, i) => { if (Math.abs(x(i) - at) < Math.abs(x(best) - at)) best = i; });
    focus = best; point(best, e.clientX, e.clientY);
  });
  root.addEventListener("pointerleave", leave); root.addEventListener("blur", leave);
  let focus = years.length - 1;
  const show = () => { const b = root.getBoundingClientRect(); point(focus, b.left + (x(focus) / W) * b.width, b.top + 40); };
  root.addEventListener("focus", () => { if (root.matches(":focus-visible")) show(); });
  root.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault(); focus = Math.max(0, Math.min(years.length - 1, focus + move)); show();
  });
  return root;
}

/** A table twin for a chart. columns: [{label, num}], rows: arrays of strings or nodes. */
export function table(caption, columns, rows, { open = false, bare = false, summary = "Show the numbers as a table" } = {}) {
  const t = el("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": caption },
    el("table", {}, el("caption", { class: "sr" }, caption),
      el("thead", {}, el("tr", {}, columns.map((c) => el("th", { scope: "col", class: c.num ? "n" : null }, c.label)))),
      el("tbody", {}, rows.map((r) => el("tr", { class: r.total ? "total" : null }, (r.cells ?? r).map((cell, i) =>
        el(i === 0 ? "th" : "td", { scope: i === 0 ? "row" : null, class: columns[i].num ? "n" : null }, cell)))))));
  return bare ? t : el("details", { open }, el("summary", {}, summary), t);
}
