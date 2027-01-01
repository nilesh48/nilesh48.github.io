"use strict";
/* Three kinds of picture: a line chart that shows its numbers under the pointer, bars that start and
   end anywhere on one scale, and a plain row of bars.
   Blue is the base. Orange is the thing to notice. Gray is a measure to compare with. */
const Chart = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const make = (tag, attributes = {}, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const el = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = name; if (text !== undefined) e.textContent = text; return e; };

  /* spec: names[], lines [{name, kind, values}], levels [{at, name}], ticks [{i, text}], events [{i, text}],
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
        if (!mini) svg.append(make("text", { class: "strong halo " + (level.left ? "start" : "end"), x: level.left ? pad.l + 4 : width, y: y(level.at) - 7 }, level.name));
      }
      for (const line of spec.lines) {
        let path = "", pen = "M";
        line.values.forEach((v, i) => { if (v === null) { pen = "M"; return; } path += `${pen}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = "L"; });
        svg.append(make("path", { class: `line k-${line.kind}`, d: path }));
        if (!mini && line.at !== undefined) svg.append(make("text", { class: `strong halo ${line.side || "start"}`, x: x(line.at), y: y(line.values[line.at]) + (line.below ? 24 : -10) }, line.name));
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

  /* Bars that lie on one scale: a range of values for each method, or steps that add up to a total.
     rows [{name, low, high, middle, kind, says}]. says: one label at the end, in place of both ends.
     marks [{at, text, kind}] are lines across all rows. from, to, step, write. */
  function field(place, spec) {
    const width = Math.round(place.clientWidth) || 320, narrow = width < 480, side = narrow ? 0 : spec.side || 190, tall = narrow ? 62 : 50, thick = 24;
    const pad = { l: side + 4, r: 4, b: 26 }, w = width - pad.l - pad.r, x = (v) => pad.l + (v - spec.from) / (spec.to - spec.from) * w;
    const lanes = [], marks = [...(spec.marks || [])].sort((a, b) => a.at - b.at).map((m) => {
      const wide = m.text.length * 7.3, at = x(m.at), end = at + wide > width, from = end ? at - wide : at;
      let lane = lanes.findIndex((taken) => from > taken + 10); if (lane < 0) lane = lanes.length;
      lanes[lane] = from + wide; return { ...m, x: at, end, lane };
    });
    const top = marks.length ? 14 + 18 * lanes.length : 4, height = top + tall * spec.rows.length + pad.b, floor = height - pad.b;
    const svg = make("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": spec.says });
    const skip = Math.max(narrow ? spec.skip || 1 : 1, Math.ceil(56 / (x(spec.from + spec.step) - x(spec.from))));     // numbers need 56 pixels each
    for (let v = spec.from; v <= spec.to + 1e-9; v += spec.step) {
      svg.append(make("line", { class: "grid", x1: x(v), x2: x(v), y1: top, y2: floor }));
      const edge = x(v) - 20 < 0 ? "start" : x(v) + 20 > width ? "end" : "middle";
      if (Math.round((v - spec.from) / spec.step) % skip === 0) svg.append(make("text", { class: edge, x: x(v), y: height - 7 }, spec.write(v)));
    }
    const labels = [];                                                   // drawn last, so that no line crosses a number
    spec.rows.forEach((r, i) => {
      const y = top + tall * i + (narrow ? 26 : (tall - thick) / 2), a = x(Math.min(r.low, r.high)), b = x(Math.max(r.low, r.high)), mid = y + thick / 2 + 5;
      labels.push(make("text", { class: "strong halo", x: 0, y: narrow ? y - 7 : mid }, r.name));
      svg.append(make("rect", { class: `k-${r.kind}`, x: a, y, width: Math.max(2, b - a), height: thick, rx: 2 }));
      if (r.middle != null) svg.append(make("line", { class: "middle-line", x1: x(r.middle), x2: x(r.middle), y1: y - 3, y2: y + thick + 3 }));
      const label = (text, at, to) => {
        const t = make("text", { class: `halo value ${to}`, x: at, y: mid }, text);
        labels.push(t);
      };
      if (r.says !== undefined) {
        const wide = String(r.says).length * 9, fits = b + 8 + wide < width;
        if (!fits && b - a > wide + 16) labels.push(make("text", { class: `inside-bar end k-${r.kind}`, x: b - 8, y: mid }, r.says));
        else label(r.says, fits ? b + 8 : a - 8, fits ? "start" : "end");
      } else { label(spec.write(r.low), a - 7, "end"); label(spec.write(r.high), b + 7, "start"); }
    });
    for (const m of marks) {
      const y = 12 + 18 * m.lane;
      svg.append(make("line", { class: `mark k-${m.kind}`, x1: m.x, x2: m.x, y1: y + 5, y2: floor }));
      labels.push(make("text", { class: `strong halo ${m.end ? "end" : "start"}`, x: m.x, y }, m.text));
    }
    svg.append(...labels);
    place.replaceChildren(svg);
  }
  return { draw, field, bars, el };
})();
