// Small SVG charts with hover, keyboard reading and a table for every chart.
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  parent?.append(n);
  return n;
};

/**
 * A plotting area that redraws itself when its box changes size.
 * `draw(plot)` receives scales and helpers; call `chart.update(options)` with new data.
 */
export class Chart {
  constructor(host, draw, options = {}) {
    this.host = host; this.draw = draw; this.o = options;
    host.classList.add("chart");
    this.svg = el("svg", { role: "img", tabindex: "0" }, host);
    if (options.height) this.svg.setAttribute("height", options.height);      // hold the space before the first drawing
    this.tip = document.createElement("div");
    this.tip.className = "tip"; this.tip.hidden = true;
    host.append(this.tip);
    this.index = -1;
    const at = (e) => {
      const r = this.svg.getBoundingClientRect();
      this.show(this.nearest(e.clientX - r.left, e.clientY - r.top));
    };
    this.svg.addEventListener("pointermove", at);
    this.svg.addEventListener("pointerdown", at);
    this.svg.addEventListener("pointerleave", () => this.hide());
    this.svg.addEventListener("focus", () => { if (this.svg.matches(":focus-visible")) this.show(this.index < 0 ? 0 : this.index); });
    this.svg.addEventListener("blur", () => this.hide());
    this.svg.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!d || !this.stops?.length) return;
      e.preventDefault();
      this.show((Math.max(0, this.index) + d + this.stops.length) % this.stops.length);
    });
    new ResizeObserver(() => this.render()).observe(host);
  }

  update(options) { Object.assign(this.o, options); this.render(); }

  render() {
    const width = Math.floor(this.host.clientWidth);
    if (!width || this.busy) return;
    const height = this.o.height || Math.round(Math.max(220, Math.min(360, width * 0.52)));
    this.svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    this.svg.setAttribute("width", width); this.svg.setAttribute("height", height);
    if (this.o.label) this.svg.setAttribute("aria-label", this.o.label);
    this.svg.replaceChildren();
    this.stops = [];
    const m = { t: 14, r: 14, b: 40, l: 44, ...this.o.margin };
    const p = {
      width, height, m, el, svg: this.svg, x0: m.l, x1: width - m.r, y0: height - m.b, y1: m.t,
      stops: this.stops, small: width < 480,
    };
    this.plot = p;
    this.draw(p, this.o);
    this.over = el("g", { class: "over" }, this.svg);
    this.hide();
  }

  nearest(x, y) {
    let best = -1, d = 1e9;
    this.stops.forEach((s, i) => {
      const q = s.r ? Math.hypot(s.x - x, s.y - y) : Math.abs(s.x - x);
      if (q < d) { d = q; best = i; }
    });
    return best;
  }

  show(i) {
    const s = this.stops?.[i];
    if (!s) return;
    this.index = i;
    this.over.replaceChildren();
    const p = this.plot;
    if (s.band) el("rect", { x: s.x - s.band / 2, y: p.y1, width: s.band, height: p.y0 - p.y1, class: "hoverband" }, this.over);
    else if (!s.r) el("line", { x1: s.x, x2: s.x, y1: p.y1, y2: p.y0, class: "cross" }, this.over);
    for (const d of s.dots || []) el("circle", { cx: d.x ?? s.x, cy: d.y, r: 5, class: `dot ${d.c}` }, this.over);
    if (s.r) el("circle", { cx: s.x, cy: s.y, r: s.r + 4, class: "halo" }, this.over);
    this.tip.replaceChildren();
    const head = document.createElement("strong");
    head.textContent = s.title;
    this.tip.append(head);
    for (const [name, value, cls] of s.rows || []) {
      const row = document.createElement("span");
      row.className = "tiprow";
      const key = document.createElement("i"); key.className = cls || "nokey";
      const a = document.createElement("span"); a.textContent = name;
      const b = document.createElement("b"); b.textContent = value;
      row.append(key, a, b);
      this.tip.append(row);
    }
    this.tip.hidden = false;
    const w = this.tip.offsetWidth, h = this.tip.offsetHeight;
    let left = s.x + 14;
    if (left + w > p.width) left = s.x - w - 14;
    this.tip.style.left = `${Math.max(0, Math.min(p.width - w, left))}px`;
    this.tip.style.top = `${Math.max(0, Math.min(p.height - h, (s.dots?.[0]?.y ?? s.y ?? p.y1) - h / 2))}px`;
  }
  hide() { this.tip.hidden = true; this.over?.replaceChildren(); }
}

export const linear = (a, b, c, d) => (v) => c + ((v - a) / (b - a)) * (d - c);
export const log = (a, b, c, d) => (v) => c + ((Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a))) * (d - c);

export function yAxis(p, scale, ticks, format, title) {
  for (const t of ticks) {
    const y = scale(t);
    el("line", { x1: p.x0, x2: p.x1, y1: y, y2: y, class: "grid" }, p.svg);
    el("text", { x: p.x0 - 8, y: y + 4, class: "tick end" }, p.svg, format(t));
  }
  if (title) el("text", { x: 0, y: p.y1 - 12, class: "axis" }, p.svg, title);
}
export function xAxis(p, scale, ticks, format, title) {
  for (const t of ticks) el("text", { x: scale(t), y: p.y0 + 18, class: "tick mid" }, p.svg, format(t));
  if (title) el("text", { x: (p.x0 + p.x1) / 2, y: p.height - 4, class: "axis mid" }, p.svg, title);
}
export const path = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
export function line(p, points, cls) { return el("path", { d: path(points), class: `line ${cls}` }, p.svg); }
export function band(p, upper, lower, cls) {
  return el("path", { d: `${path(upper)}${path([...lower].reverse()).replace("M", "L")}Z`, class: `wash ${cls}` }, p.svg);
}
export function reference(p, y, text, side = "end") {
  el("line", { x1: p.x0, x2: p.x1, y1: y, y2: y, class: "ref" }, p.svg);
  el("text", { x: side === "end" ? p.x1 : p.x0 + 4, y: y - 6, class: `tick ${side === "end" ? "end" : ""}` }, p.svg, text);
}
/** Column with a rounded top and a square foot. */
export function column(p, x, y, w, cls) {
  const h = p.y0 - y, r = Math.min(4, w / 2, Math.max(0, h));
  if (h <= 0) return;
  el("path", { d: `M${x} ${p.y0}V${y + r}q0 ${-r} ${r} ${-r}H${x + w - r}q${r} 0 ${r} ${r}V${p.y0}z`, class: `col ${cls}` }, p.svg);
}

/** Every chart has its numbers in a plain table. */
export function table(host, caption, head, rows) {
  let d = host.querySelector(":scope > details.numbers");
  if (!d) {
    d = document.createElement("details");
    d.className = "numbers";
    const s = document.createElement("summary"); s.textContent = "Show the numbers";
    const box = document.createElement("div"); box.className = "scroll"; box.tabIndex = 0;
    d.append(s, box);
    host.append(d);
  }
  const t = document.createElement("table");
  t.createCaption().textContent = caption;
  const tr = t.createTHead().insertRow();
  for (const h of head) { const th = document.createElement("th"); th.scope = "col"; th.textContent = h; tr.append(th); }
  const body = t.createTBody();
  for (const r of rows) {
    const row = body.insertRow();
    r.forEach((v, i) => { const c = i ? row.insertCell() : row.appendChild(document.createElement("th")); if (!i) c.scope = "row"; c.textContent = v; });
  }
  d.querySelector(".scroll").replaceChildren(t);
}
export { el };
