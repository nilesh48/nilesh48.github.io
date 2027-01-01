"use strict";
/* The pictures and the sliders. Every number comes from model.js, every sentence and table from tables.js. */
(() => {
  const M = Model, { el } = Chart, C = M.CASES, O = M.LOANS.ours, A = { ...M.LOANS.asked, payout: 0 };
  const SAFE = 4.87; // US Treasury, five years, December 30, 2026
  const SAY = {
    loan: (v) => `$${v} million`, percent: (v) => T.percent(v), percent1: (v) => T.percent(v, 1), percent2: (v) => T.percent(v, 2), times: (v) => T.times(v),
    points: (v) => `${F.plain(v, Number.isInteger(v) ? 0 : Number.isInteger(v * 2) ? 1 : 2)} points`, years: (v) => (v === 1 ? "1 year" : `${v} years`), year: (v) => `Year ${v}`,
  };
  const names = [1, 2, 3, 4, 5].map((y) => `Year ${y}`), ticks = names.map((text, i) => ({ i, text })), pick = (years, key) => years.map((y) => y[key]);

  /* A scale with round steps around the numbers. */
  function scale(values) {
    const low = Math.min(0, ...values), high = Math.max(...values, 1), step = [1, 2, 5, 10, 20, 50, 100].find((s) => (high - low) / s <= 5.5) || 200;
    const bottom = Math.floor(low / step) * step, top = Math.ceil(high / step + 0.15) * step, steps = [];
    for (let s = bottom; s <= top + 1e-9; s += step) steps.push(s);
    return { bottom, top, steps, write: (v) => T.money(v, 0), exact: (v) => T.money(v) };
  }
  const withScale = (spec) => ({ names, ticks, ...scale(spec.lines.flatMap((l) => l.values)), ...spec });

  const CHARTS = {
    both() {
      const plan = pick(M.project(O, C.plan), "available"), bad = pick(M.project(O, C.recession), "available");
      const big = pick(M.project(A, C.recession), "needs"), small = pick(M.project(O, C.recession), "needs");
      return withScale({
        says: "Line chart. In the plan the company makes $16 to $18 million a year for its lender. In the recession that falls below $8 million in year 3. The $120 million loan needs about $13 million a year, the $90 million loan about $9 million.",
        lines: [
          { name: "Cash, if the plan holds", kind: "fact", values: plan, at: 4, side: "end" },
          { name: "Cash, in a recession", kind: "model", values: bad, at: 2, side: "middle", below: true },
          { name: "$120 million loan needs", kind: "need", values: big, at: 2, side: "middle" },
          { name: "$90 million loan needs", kind: "small", values: small, at: 0, side: "start", below: true },
        ],
      });
    },
    bank() {
      const line = (c) => pick(M.project(O, c), "cash");
      return withScale({
        says: "Line chart of the money in the bank with the $90 million loan. Plan: it grows to $27 million. Recession: it stays between $8 and $12 million. Very bad: it falls below zero in year 4.",
        levels: [{ at: 0, name: "Empty", left: true }],
        lines: [
          { name: "Plan", kind: "fact", values: line(C.plan), at: 3, side: "end" },
          { name: "Recession", kind: "model", values: line(C.recession), at: 4, side: "end" },
          { name: "Very bad", kind: "need", values: line(C.severe), at: 2, side: "start" },
        ],
      });
    },
    payoff() {
      const at = Array.from({ length: 61 }, (_, i) => i * 5), net = at.map((v) => v * (1 - M.SALE_COST / 100));
      return {
        says: "Line chart. Up to a price of about $95 million the lender gets everything and the owners get nothing. Above that the lender always gets $90 million, and the owners get the rest.",
        names: at.map((v) => `Sold for $${v} million`), ticks: [0, 20, 40, 60].map((i) => ({ i, text: `$${at[i]}` })),
        events: [{ i: 38, text: "Price paid today" }],
        top: 200, bottom: 0, steps: [0, 50, 100, 150, 200], write: (v) => T.money(v, 0), exact: (v) => T.money(v),
        lines: [
          { name: "Lender", kind: "fact", values: net.map((v) => Math.min(v, O.loan)), at: 59, side: "end", below: true },
          { name: "Owners", kind: "model", values: net.map((v) => Math.max(0, v - O.loan)), at: 53, side: "end" },
        ],
      };
    },
  };

  const note = (text) => el("p", "", text), head = (text) => el("p", "headline", text);
  const html = (text) => { const box = el("div"); box.innerHTML = text; return box.firstElementChild; }; // our own tables, numbers only
  const key = (...items) => { const row = el("p", "key"); for (const [kind, text] of items) row.append(el("span", `k-${kind}`, text), " "); return row; };

  const TOOLS = {
    index(v) {
      const terms = { ...O, loan: v.loan, spread: v.spread, base: v.base }, bad = { ...C.recession, fall: v.fall, years: v.years, lost: v.lost, multiple: M.priceAt(v.fall) };
      const r = M.run(terms, bad), plan = M.run(terms, C.plan), low = r.years.find((y) => y.cash === r.cash), far = M.survives(terms, bad);
      const chart = withScale({
        says: `Line chart. Cash in the bad case: ${r.years.map((y) => T.money(y.available)).join(", ")} million. The loan needs ${r.years.map((y) => T.money(y.needs)).join(", ")} million.`,
        events: [...(r.broken ? [{ i: r.broken - 1, text: "Test breaks" }] : []), ...(r.empty ? [{ i: r.empty - 1, text: "Cash runs out" }] : [])],
        lines: [
          { name: "Cash, if the plan holds", kind: "fact", values: pick(plan.years, "available") },
          { name: "Cash, in your bad case", kind: "model", values: pick(r.years, "available") },
          { name: `${SAY.loan(v.loan)} loan needs`, kind: "need", values: pick(r.years, "needs") },
        ],
      });
      return {
        chart, parts: [
          head(T.verdict(r)),
          note((r.cash < -0.05 ? `At the worst point, in year ${low.year}, ${T.million(-r.cash)} is missing.` : `The bank account never ends a year below ${T.million(r.cash)}.`) +
            ` ${far >= 75 ? "Sales could fall 75% and there would still be cash." : `A fall in sales of up to ${T.percent(Math.floor(far))} would leave some cash.`}` +
            ` Sold at the low point for ${F.plain(bad.multiple, Number.isInteger(bad.multiple) ? 0 : 1)} times that year's profit, the company would pay back ${T.percent(Math.floor(r.back + 1e-9))} of the loan.`),
          "chart",
          key(["fact", "Cash, if the plan holds"], ["model", "Cash, in your bad case"], ["need", "What the loan needs"]),
          html(T.bank(r.years)),
        ],
      };
    },
    cases(v) {
      const sets = ["plan", "recession", "severe"].map((k) => [C[k].name, M.project({ ...O, loan: v.loan }, C[k])]), at = sets.map(([name, years]) => [name, years[v.year - 1]]);
      const checks = { cushion: v.cushion, fccr: v.fccr }, line = M.lines(v.loan, M.COMPANY, checks);
      const first = sets.map(([name, years]) => { const r = M.read(years, line.leverage, checks); return `${name}: ${r.broken ? `a covenant breaks in year ${r.broken}` : "no covenant breaks"}, ${r.empty ? `the cash runs out in year ${r.empty}` : "the cash lasts"}.`; });
      return { parts: [
        head(`Year ${v.year}, with a ${SAY.loan(v.loan)} loan`), note(first.join(" ")),
        html(T.cash("From sales to cash", at)), html(T.tests("The five tests. ✕ means it breaks.", at, line)),
      ] };
    },
    return(v) {
      const e = M.earn({ ...v, safe: SAFE }), worth = e.net > SAFE;
      return { parts: [
        head(worth ? `The lender keeps about ${T.percent(e.net, 1)} a year after losses.` : e.net > 0 ? `Not worth it: about ${T.percent(e.net, 1)} a year is left, less than a Treasury bond pays.` : `The lender loses about ${T.percent(-e.net, 1)} a year.`),
        Chart.bars([
          { name: "Yield if everything is paid", value: e.yearly, kind: "fact", says: T.percent(e.yearly, 1) },
          { name: "Expected loss", value: e.loss, kind: "other", says: T.percent(-e.loss, 1) },
          { name: "Left after losses", value: e.net, kind: "model", says: T.percent(e.net, 1) },
          { name: "US Treasury bond, five years", value: SAFE, kind: "other", says: T.percent(SAFE, 1) },
        ]),
        note(e.breakEven === Infinity ? "Nothing is lost in a default, so no chance of default is too high." :
          e.breakEven <= 0 ? "The yield is below the Treasury bond even if nothing ever fails." :
            `The break-even default rate is ${T.percent(e.breakEven, 1)} a year. Above it, a Treasury bond pays more. Over ${SAY.years(v.life)}, ${T.percent(e.sometime)} of such loans would fail.`),
        note(e.good === Infinity || e.good <= 0 ? "" : `One bad loan costs the extra income of ${F.plain(e.good, 1)} good ones.`),
      ] };
    },
  };

  const place = document.getElementById("chart"), result = document.getElementById("result");
  let tool = null;
  const drawAll = () => {
    if (place) Chart.draw(place, CHARTS[place.dataset.chart]());
    const inner = result?.querySelector(".chart");
    if (inner && tool) Chart.draw(inner, tool);
  };
  let wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; drawAll(); } });
  addEventListener("beforeprint", drawAll);

  const asks = document.querySelector("[data-tool]");
  if (asks && result) {
    const inputs = [...asks.querySelectorAll("input")], start = Object.fromEntries(inputs.map((i) => [i.id, i.value]));
    const show = () => {
      const v = Object.fromEntries(inputs.map((i) => [i.id, +i.value]));
      for (const i of inputs) {
        const text = SAY[i.dataset.kind](+i.value);
        document.getElementById(`${i.id}-says`).textContent = text;
        i.setAttribute("aria-valuetext", text);
      }
      const answer = TOOLS[asks.dataset.tool](v);
      tool = answer.chart || null;
      result.replaceChildren(...answer.parts.map((p) => (p === "chart" ? el("div", "chart") : p)));
      if (tool) Chart.draw(result.querySelector(".chart"), tool);
    };
    const put = (values) => { for (const i of inputs) if (i.id in values) i.value = values[i.id]; show(); };
    for (const i of inputs) i.addEventListener("input", show);
    for (const b of asks.querySelectorAll("[data-set]")) b.addEventListener("click", () => put(JSON.parse(b.dataset.set)));
    document.getElementById("reset").addEventListener("click", () => put(start));
    show();
  }
  drawAll();
})();
