"use strict";
/* Two kinds of picture: a line chart that shows its numbers under the pointer, and a row of bars.
   Blue is what happened. Orange is what a model says. Gray is a measure to compare with. */
const Chart = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const make = (tag, attributes = {}, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const el = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = name; if (text !== undefined) e.textContent = text; return e; };

  /* spec: names[], bands [[from, to]], lines [{name, kind, values}], levels [{at, name}] (brief: a shorter name for a small screen), ticks [{i, text}], events [{i, text}],
     top, bottom, steps[], write(v), columns (true: stacked columns), dot {i, at} */
  function draw(place, spec, mini = false) {
    const width = Math.round(place.clientWidth) || 320, tall = mini ? 96 : Math.round(Math.max(270, Math.min(380, width * 0.56)));
    const pad = mini ? { l: 0, r: 4, t: 6, b: 4 } : { l: spec.columns ? 0 : Math.max(46, 14 + 7.4 * Math.max(...spec.steps.map((s) => spec.write(s).length))), r: 6, t: 18, b: 28 };
    /* The words above the chart go in as many rows as they need, so that none covers another. */
    const row = [], events = mini ? [] : (spec.events || []).map((e) => {
      const at = pad.l + e.i / (spec.names.length - 1) * (width - pad.l - pad.r), wide = e.text.length * 7, end = at + wide > width, from = end ? at - wide : at;
      let lane = row.findIndex((taken) => from > taken + 8); if (lane < 0) lane = row.length;
      row[lane] = from + wide; return { at, end, lane, text: e.text };
    });
    if (row.length) pad.t = 12 + 16 * row.length;
    const n = spec.names.length, w = width - pad.l - pad.r, h = tall - pad.t - pad.b;
    const x = (i) => pad.l + (spec.columns ? (i + 0.5) / n : i / (n - 1)) * w, y = (v) => pad.t + h - (v - spec.bottom) / (spec.top - spec.bottom) * h;
    const svg = make("svg", { viewBox: `0 0 ${width} ${tall}`, width, height: tall, role: "img", "aria-label": spec.says || "" });
    if (!mini) {
      for (const s of spec.steps) {
        svg.append(make("line", { class: s === spec.bottom ? "axis" : "grid", x1: pad.l, x2: width, y1: y(s), y2: y(s) }));
        if (!spec.columns) svg.append(make("text", { class: "end", x: pad.l - 8, y: y(s) + 4 }, spec.write(s)));
      }
      /* On a small screen, a word under the chart that would touch the next one is left out. */
      let free = 1e9;
      for (const t of [...(spec.ticks || [])].reverse()) {
        const side = spec.columns ? "middle" : t.i === 0 ? "start" : t.i === n - 1 ? "end" : "middle", wide = t.text.length * 7.2;
        const from = x(t.i) - (side === "start" ? 0 : side === "end" ? wide : wide / 2);
        if (from + wide > free - 6) continue;
        free = from;
        svg.append(make("text", { x: x(t.i), y: tall - 6, class: side }, t.text));
      }
      for (const e of events) {
        svg.append(make("line", { class: "event", x1: e.at, x2: e.at, y1: 16 + 16 * e.lane, y2: pad.t + h }));
        svg.append(make("text", { class: e.end ? "end" : "start", x: e.at, y: 12 + 16 * e.lane }, e.text));
      }
    }
    /* Gray bands mark stretches of time, such as recessions. */
    for (const [from, to] of spec.bands || []) svg.append(make("rect", { class: "band", x: x(from), y: pad.t, width: Math.max(2, x(to) - x(from)), height: h }));
    if (spec.columns) {
      const wide = Math.min(mini ? 60 : 110, w / n * 0.62);
      for (let i = 0; i < n; i++) {
        let from = 0;
        for (const line of spec.lines) {
          const v = line.values[i], a = y(from + v), b = y(from);
          svg.append(make("rect", { class: `k-${line.kind}`, x: x(i) - wide / 2, y: a, width: wide, height: Math.max(0, b - a - (from ? 2 : 0)) }));
          if (!mini) svg.append(make("text", { class: "in middle", x: x(i), y: (a + b) / 2 + 5 }, `${line.short} ${spec.write(v)}`));
          from += v;
        }
        if (!mini) svg.append(make("text", { class: "strong middle", x: x(i), y: y(from) - 8 }, `${spec.write(from)} in all`));
      }
    } else {
      for (const level of spec.levels || []) {
        svg.append(make("line", { class: "level", x1: pad.l, x2: width, y1: y(level.at), y2: y(level.at) }));
        if (!mini) svg.append(make("text", { class: "strong halo " + (level.i ? "middle" : level.left ? "start" : "end"), x: level.i ? x(level.i) : level.left ? pad.l + 4 : width, y: y(level.at) - 7 }, width < 500 && level.brief || level.name));
      }
      for (const line of spec.lines) {
        let path = "", pen = "M";
        line.values.forEach((v, i) => { if (v === null) { pen = "M"; return; } path += `${pen}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = "L"; });
        svg.append(make("path", { class: `line k-${line.kind}`, d: path }));
        if (!mini && line.at !== undefined) svg.append(make("text", { class: `strong halo ${line.side || "start"}`, x: x(line.at), y: y(line.values[line.at]) + (line.below ? 24 : -10) }, width < 500 && line.brief || line.name));
      }
      if (spec.dot) svg.append(make("circle", { class: "dot k-model", cx: x(spec.dot.i), cy: y(spec.dot.at), r: mini ? 4 : 7 }));
    }
    place.replaceChildren(svg);
    if (mini) return;
    /* A name that would run past the edge moves inside. */
    for (const t of svg.querySelectorAll("text")) {
      const box = t.getBBox(), over = Math.max(0, box.x + box.width - width) || Math.min(0, box.x);
      if (over) t.setAttribute("x", t.getAttribute("x") - over);
    }
    const cross = make("line", { class: "cross", y1: pad.t, y2: pad.t + h }), tip = el("div", "tip");
    const hide = () => { cross.remove(); tip.remove(); };
    svg.addEventListener("pointermove", (e) => {
      const box = svg.getBoundingClientRect(), p = (e.clientX - box.left) / box.width * width - pad.l;
      const i = Math.max(0, Math.min(n - 1, spec.columns ? Math.floor(p / w * n) : Math.round(p / w * (n - 1))));
      tip.replaceChildren(el("strong", "", spec.names[i]), ...spec.lines.filter((l) => l.values[i] !== null).map((l) => {
        const row = el("span", `k-${l.kind}`); row.append(el("span", "", l.name), el("b", "", (spec.exact || spec.write)(l.values[i]))); return row;
      }));
      if (!spec.columns) { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); svg.append(cross); }
      place.append(tip);
      tip.style.left = `${x(i) > width / 2 ? Math.max(0, x(i) - tip.offsetWidth - 12) : Math.min(width - tip.offsetWidth, x(i) + 12)}px`;
    });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("pointercancel", hide);
  }

  /* rows [{name, value, kind, says}] as plain bars on one scale. parts: one bar cut into pieces. */
  function bars(rows) {
    const list = el("dl", "bars"), most = Math.max(...rows.map((r) => Math.max(0, r.value)), 1e-9);
    for (const r of rows) {
      const value = el("dd"), mark = el("i", `k-${r.kind}`);
      mark.style.width = `${Math.max(0, r.value) / most * 100}%`;
      value.append(mark, el("b", "", r.says));
      list.append(el("dt", "", r.name), value);
    }
    return list;
  }
  return { draw, bars, el };
})();
