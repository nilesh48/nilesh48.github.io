// A small chart with a readout that follows the pointer. The same numbers are
// always in a table on the page too.
"use strict";

const Chart = (() => {
  const NS = "http://www.w3.org/2000/svg";
  function add(parent, name, attributes = {}, text) {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  // Round steps for an axis: 1, 2, 2.5 or 5 times a power of ten.
  function ticks(max, count) {
    const rough = max / count, power = Math.pow(10, Math.floor(Math.log10(rough)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough - 1e-9);
    return Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) => i * step);
  }

  // o.xs       the positions along the bottom, from left to right
  // o.areas    [{ color, from: [...], to: [...] }]
  // o.lines    [{ color, values: [...] }]
  // o.top      the highest value the chart must show
  // o.xTicks   how many steps along the bottom; o.whole: whole numbers only
  // o.xText, o.yText   write a position or a value
  // o.mark     { at, text }: a line at one position
  // o.tip(i)   { title, rows: [[name, value, color]] }
  function draw(holder, o) {
    const width = Math.max(260, holder.clientWidth), height = Math.round(Math.min(430, Math.max(230, width * 0.6)));
    const yTicks = ticks(o.top, 4);
    const left = Math.max(...yTicks.map((t) => o.yText(t).length)) * 8 + 10, right = 12, above = o.mark ? 26 : 10, below = 28;
    const first = o.xs[0], last = o.xs[o.xs.length - 1];
    const x = (v) => left + ((v - first) / (last - first || 1)) * (width - left - right);
    const y = (v) => height - below - (v / o.top) * (height - above - below);

    holder.replaceChildren();
    const svg = add(holder, "svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": o.label });
    for (const t of yTicks) {
      add(svg, "line", { x1: left, x2: width - right, y1: y(t), y2: y(t), class: t === 0 ? "axis" : "grid" });
      add(svg, "text", { x: left - 8, y: y(t) + 4, class: "tick end" }, o.yText(t));
    }
    let steps = ticks(last - first, Math.min(o.xTicks || 5, Math.floor((width - left) / 80))).map((t) => first + t);
    if (o.whole) steps = steps.filter((t) => Number.isInteger(t));
    for (const t of steps) add(svg, "text", { x: x(t), y: height - 8, class: `tick ${x(t) > width - 34 ? "end" : t === first ? "start" : "middle"}` }, o.xText(t));

    const path = (values) => values.map((v, i) => `${i ? "L" : "M"}${x(o.xs[i]).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    for (const a of o.areas || []) {
      const back = a.from.map((v, i) => `L${x(o.xs[i]).toFixed(1)} ${y(v).toFixed(1)}`).reverse().join("");
      add(svg, "path", { d: `${path(a.to)}${back}Z`, class: `area c-${a.color}` });
    }
    for (const l of o.lines || []) add(svg, "path", { d: path(l.values), class: `line c-${l.color}` });
    if (o.mark) {
      const at = x(Math.min(last, Math.max(first, o.mark.at)));
      add(svg, "line", { x1: at, x2: at, y1: above - 6, y2: height - below, class: "mark" });
      const side = at > width * 0.72 ? "end" : at < width * 0.28 ? "start" : "middle";
      add(svg, "text", { x: at, y: 13, class: `tick strong ${side}` }, o.mark.text);
    }

    // The readout
    const cross = add(svg, "line", { y1: above, y2: height - below, class: "cross", visibility: "hidden" });
    const dots = (o.lines || []).map((l) => add(svg, "circle", { r: 4.5, class: `dot c-${l.color}`, visibility: "hidden" }));
    const tip = document.createElement("div");
    tip.className = "tip";
    tip.hidden = true;
    holder.append(tip);
    const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); dots.forEach((d) => d.setAttribute("visibility", "hidden")); };
    function show(event) {
      const box = svg.getBoundingClientRect();
      const at = first + (((event.clientX - box.left) * (width / box.width) - left) / (width - left - right)) * (last - first);
      let i = 0;
      for (let k = 1; k < o.xs.length; k += 1) if (Math.abs(o.xs[k] - at) < Math.abs(o.xs[i] - at)) i = k;
      const place = x(o.xs[i]);
      cross.setAttribute("x1", place); cross.setAttribute("x2", place); cross.setAttribute("visibility", "visible");
      dots.forEach((d, k) => { d.setAttribute("cx", place); d.setAttribute("cy", y(o.lines[k].values[i])); d.setAttribute("visibility", "visible"); });
      const { title, rows } = o.tip(i);
      const head = document.createElement("strong");
      head.textContent = title;
      const lines = rows.map(([name, value, color]) => {
        const line = document.createElement("span");
        if (color) line.className = `key c-${color}`;
        const label = document.createElement("span"), amount = document.createElement("b");
        label.textContent = name; amount.textContent = value;
        line.append(label, amount);
        return line;
      });
      tip.replaceChildren(head, ...lines);
      tip.hidden = false;
      const scale = box.width / width, wide = tip.offsetWidth;
      const from = place * scale + 14 + wide > box.width ? place * scale - 14 - wide : place * scale + 14;
      tip.style.setProperty("left", `${Math.max(0, from)}px`);
      tip.style.setProperty("top", `${above * scale}px`);
    }
    svg.addEventListener("pointermove", show);
    svg.addEventListener("pointerdown", show);
    svg.addEventListener("pointerleave", hide);
  }

  // Draws again when the space for the chart gets wider or narrower.
  function follow(holder, again) {
    let seen = holder.clientWidth;
    window.addEventListener("resize", () => { if (holder.clientWidth !== seen) { seen = holder.clientWidth; again(); } });
  }
  return { ticks, draw, follow };
})();
