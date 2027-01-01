"use strict";
/* What the pages share: sliders that say their value, pictures that are drawn again when the screen changes. */
const Page = (() => {
  const pct = (v, d = 1) => (v === null ? "No single answer" : `${F.plain(v * 100, d)}%`);
  const signedPct = (v, d = 1) => (v === null ? "No single answer" : `${F.signed(v * 100, d)}%`);
  const SAY = {
    year: (v) => `${v}`, percent: (v) => `${v}%`, percent1: (v) => `${F.plain(v, 1)}%`, years: (v) => `${v} years`, points: (v) => `${v} point${v === 1 ? "" : "s"} a year`,
    months: (v) => (v ? `${v * 3} months` : "No delay"), held: (v) => `${F.plain(v / 4, v % 4 ? (v % 2 ? 2 : 1) : 0)} years`, change: (v) => (v ? `${F.signed(v)}%` : "As reported"),
  };
  const drawn = [];
  const draw = (work) => { drawn.push(work); work(); };
  let wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; drawn.forEach((w) => w()); } });
  addEventListener("beforeprint", () => drawn.forEach((w) => w()));

  /* All sliders inside one element. show(values) runs at the start and after each change. */
  function sliders(box, show) {
    const inputs = [...box.querySelectorAll('input[type="range"]')], first = inputs.map((i) => i.value);
    const values = () => Object.fromEntries(inputs.map((i) => [i.id, +i.value]));
    const run = () => {
      show(values());
      for (const i of inputs) { const text = SAY[i.dataset.kind](+i.value); document.getElementById(`${i.id}-says`).textContent = text; i.setAttribute("aria-valuetext", text); }
    };
    for (const i of inputs) i.addEventListener("input", run);
    const reset = () => { inputs.forEach((i, k) => { if (i.id === "start") i.max = Math.max(i.max, first[k]); i.value = first[k]; }); run(); };
    box.querySelector("[data-reset]")?.addEventListener("click", reset);
    run();
    return { run, inputs };
  }
  /* The five measures, one line each: [value, name, professional name, sentence] */
  function measures(rows) {
    const list = Chart.el("dl", "measures");
    for (const [value, name, term, says] of rows) {
      const line = Chart.el("div"), dt = Chart.el("dt", "", `${name} `), v = Chart.el("dd", "big", value);
      dt.append(Chart.el("small", "", term)); line.append(dt, v, Chart.el("dd", "says", says)); list.append(line);
    }
    return list;
  }
  const level = () => { const m = Model.levels(MARKET.months); return m; };
  return { pct, signedPct, draw, sliders, measures, market: level() };
})();
