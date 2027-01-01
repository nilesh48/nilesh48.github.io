"use strict";
/* Joins the sums to the page: the charts, the sliders and the sentences that answer them. */
(() => {
  const { el } = Chart, $ = (id) => document.getElementById(id), T = DATA.tobacco, R = DATA.recession, U = DATA.rules, page = document.body.dataset.note;
  const pct = (d) => (v) => F.plain(v, d) + "%";
  const ym = (n) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`, num = (m) => +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1;
  const signed = (v, d) => F.signed(v, d) + "%";

  /* The charts */
  const years = Array.from({ length: T.years[1] - T.years[0] + 1 }, (_, i) => T.years[0] + i);
  const tobacco = (who = "CA") => {
    const s = T.states[who], top = Math.max(140, Math.ceil(Math.max(...s.real, ...s.other) / 40) * 40), ends = s.real.at(-1) < s.other.at(-1), at = years.length - 7;
    return {
      names: years.map(String), says: `Packs sold per person in ${s.name} and in its stand-in, 1970 to 2000. The table under Go deeper has California's numbers.`,
      lines: [{ name: "Stand-in, from other states", brief: "Stand-in", kind: "model", values: s.other, at, side: "middle", below: !ends }, { name: s.name, kind: "fact", values: s.real, at, side: "middle", below: ends }],
      events: [{ i: 1989 - T.years[0], text: who === "CA" ? "The law starts" : "No law here" }], ticks: [1970, 1980, 1990, 2000].map((y) => ({ i: y - T.years[0], text: String(y) })),
      bottom: 0, top, steps: Array.from({ length: top / 40 + 1 }, (_, i) => i * 40).concat(top % 40 ? [top] : []), write: (v) => F.plain(v), exact: (v) => `${F.plain(v, 1)} packs`,
    };
  };
  const recession = (cut = R.cut) => {
    const first = num(R.stated[0][0]), at = (m) => Math.max(0, num(m) - first);
    return {
      names: R.stated.map(([m]) => `Said for ${F.month(m)}`), says: "The chance of a recession stated a year before each month since 1973. Gray bands are recessions. The highest recent point is in 2024, with no band.",
      lines: [{ name: "Chance stated a year before", kind: "model", values: R.stated.map(([, p]) => 100 * p) }],
      bands: R.spells.filter(([, b]) => num(b) >= first).map(([a, b]) => [at(a), at(b) + 1]), levels: [{ at: 100 * cut, name: `Alarm at ${F.plain(100 * cut)}%`, brief: "Alarm", i: at("2014-01") }],
      ticks: [1980, 1990, 2000, 2010, 2020].map((y) => ({ i: at(`${y}-01`), text: String(y) })), bottom: 0, top: 100, steps: [0, 25, 50, 75, 100], write: pct(0), exact: pct(0),
    };
  };
  const path = () => {
    const v = DATA.path.values, back = DATA.path.back;
    return {
      names: v.map((_, i) => { const y = (i + 1 - back) / 12; return Math.abs(y) < 0.04 ? "The year of the paper ends" : `${F.plain(Math.abs(y), 1)} years ${y < 0 ? "before" : "after"}`; }),
      says: "The average gain of five investing rules, added up month by month. The line climbs steeply before the papers and slowly after them.",
      lines: [{ name: "Average of five rules", kind: "fact", values: v }], events: [{ i: back - 1, text: "The papers come out" }],
      ticks: [0, 120, back - 1, back + 119].map((i, k) => ({ i, text: ["20 years before", "10", "0", "10 after"][k] })), bottom: 0, top: 160, steps: [0, 40, 80, 120, 160], write: pct(0), exact: pct(1),
    };
  };
  const rule = (name, year) => {
    const { start, values } = U[name], first = num(start + "-01"), sum = []; values.reduce((a, v) => { sum.push(a + v); return a + v; }, 0);
    const top = Math.ceil(Math.max(...sum) / 100) * 100, low = Math.min(...sum) < -5 ? -50 : 0, step = top > 400 ? 200 : 100, i = (y) => y * 12 - first;
    return {
      names: sum.map((_, k) => F.month(ym(first + k))), says: "The rule's gains added up month by month, with a line at the year you chose.", lines: [{ name: "Gains so far", kind: "fact", values: sum }],
      events: [{ i: Math.min(sum.length - 1, i(year + 1)), text: year === U[name].paper ? `Paper, ${year}` : `End of ${year}` }], ticks: [1940, 1960, 1980, 2000, 2020].filter((y) => i(y) > 0).map((y) => ({ i: i(y), text: String(y) })),
      bottom: low, top, steps: Array.from({ length: Math.floor(top / step) + 1 }, (_, k) => k * step), write: pct(0), exact: pct(0),
    };
  };
  const CHARTS = { tobacco: () => tobacco(), recession: () => recession(), rules: path };

  const drawn = new Map(), draw = (place, spec) => { drawn.set(place, spec); Chart.draw(place, spec); };
  if ($("chart")) draw($("chart"), CHARTS[page]());
  const minis = () => { for (const m of document.querySelectorAll("[data-mini]")) Chart.draw(m, CHARTS[m.dataset.mini](), true); };
  minis();
  const again = () => { for (const [place, spec] of drawn) Chart.draw(place, spec); minis(); };
  let wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; again(); } });
  addEventListener("beforeprint", again);

  /* The answers. Each gets the values of its own controls. */
  const fill = (place, says, more, bars, ...rest) => place.replaceChildren(el("p", "headline", says), el("p", "", more), ...(bars ? [Chart.bars(bars.map(([name, value, kind, text]) => ({ name, value, kind, says: text })))] : []), ...rest);
  const TOOLS = {
    state(v, out) {
      const s = T.states[v.state], gap = s.real.at(-1) - s.other.at(-1), place = Lab.rank(T.states, v.state), law = v.state === "CA", bad = s.before > 2 * T.states.CA.before;
      draw($("state-chart"), tobacco(v.state));
      fill(out, `${F.plain(Math.abs(gap), 1)} packs ${gap < 0 ? "fewer" : "more"} than its stand-in by 2000`,
        law ? "This state had the law. Now pick one that did not." : bad ? "This state had no such law. But its stand-in was a poor match even before 1989, so the gap says little." : "This state had no such law, so the gap comes from something else. Gaps like this show how much luck is in the method.",
        [["Usual miss, 1970 to 1988", s.before, "other", `${F.plain(s.before, 1)} packs`], ["Usual gap, 1989 to 2000", s.after, law ? "fact" : "model", `${F.plain(s.after, 1)} packs`]],
        el("p", "", `The gap grew ${F.plain(s.after / s.before, 1)} times. That is number ${place} of ${Object.keys(T.states).length} places. The stand-in is made of ${Object.entries(s.weights).filter(([, w]) => w >= 0.05).map(([n, w]) => `${n} (${F.plain(100 * w)}%)`).join(", ")}${Object.values(s.weights).some((w) => w < 0.05) ? " and small parts of others" : ""}.`));
    },
    tax(v, out) {
      const r = Lab.tax(T.today, { more: v.more, response: -v.response }), change = r.after - r.before;
      fill(out, v.more === 0 ? "No change" : `${F.plain(100 * r.fewer)}% fewer packs, and ${change >= 0 ? `${F.plain(100 * change / r.before)}% more` : `${F.plain(-100 * change / r.before)}% less`} tax money`,
        `A pack goes from ${F.money(T.today.price, 2)} to ${F.money(r.price, 2)}. Packs sold per person go from ${F.plain(T.today.packs, 1)} to ${F.plain(r.packs, 1)}.`,
        [["State tax per person before", r.before, "fact", F.money(r.before, 2)], ["State tax per person after", r.after, "model", F.money(r.after, 2)]]);
    },
    spread(v, out) {
      const p = 100 * Lab.chance(R.full, v.spread), [a, b] = Lab.range(R.draws, v.spread).map((x) => 100 * x), fed = 100 * Lab.chance(R.published, v.spread);
      fill(out, `A ${F.plain(p)}% chance of a recession a year later`, `Redraw history and the answer moves between ${F.plain(a)}% and ${F.plain(b)}%. The model is less sure than one number makes it look.`,
        [["This study, all years", p, "model", `${F.plain(p)}%`], ["With the New York Fed's years", fed, "fact", `${F.plain(fed)}%`]], el("p", "", v.spread < 0 ? "Three-month loans pay more than ten-year loans. This is the famous warning sign." : "Ten-year loans pay more than three-month loans. That is the normal state of things."));
    },
    alarm(v, out) {
      const r = Lab.record(R.stated, R.spells, R.known, v.cut / 100), called = r.calls.filter((c) => c.called).length, list = el("ul", "calls");
      draw($("alarm-chart"), recession(v.cut / 100));
      for (const c of r.calls) { const row = el("li"); row.append(el("b", "", c.called ? "✓ Called" : "✕ Missed"), document.createTextNode(`${F.month(ym(c.from))} (${F.plain(100 * c.top)}%)`)); list.append(row); }
      fill(out, `${called} of ${r.calls.length} recessions called, ${r.wrong.length} false alarm${r.wrong.length === 1 ? "" : "s"}`, "Each line shows when a recession began and the highest chance stated before it began.", null, list,
        el("p", "", r.wrong.length ? `False alarms: ${r.wrong.map(([a, b]) => (a === b ? F.month(ym(a)) : `${F.month(ym(a))} to ${F.month(ym(b))}`)).join("; ")}.` : "No false alarms, but look at how many were missed."));
    },
    rule(v, out) {
      const [old, late] = Lab.split(U[v.rule], v.year), a = Lab.average(old), b = Lab.average(late), net = b.yearly - v.cost, risky = Lab.risk(late), need = net > 0 ? Lab.yearsNeeded(net, risky) : Infinity;
      draw($("rule-chart"), rule(v.rule, v.year));
      const low = net - 1.96 * b.error, high = net + 1.96 * b.error;
      fill(out, `${signed(net, 1)} a year after ${v.year}`, `The data fits anything from ${signed(low, 1)} to ${signed(high, 1)}. ${low > 0 ? "So the gain is hard to explain by luck alone." : high < 0 ? "So it lost money, and that is hard to explain by luck alone." : "Zero is inside that range, so luck alone could explain it."}`,
        [[`Before the end of ${v.year}`, a.yearly, "other", signed(a.yearly, 1)], [`After ${v.year}, before costs`, b.yearly, "fact", signed(b.yearly, 1)], [`After ${v.year}, after your costs`, net, "model", signed(net, 1)]],
        el("p", "", need === Infinity ? "Nothing is left after costs." : `To be sure of a gain this small, you would need about ${F.plain(need, need > 1000 ? -2 : need > 100 ? -1 : 0)} years of data. You have ${F.plain(b.months / 12)}.`));
    },
  };
  const SAY = { dollars: (v) => F.money(v, 2), response: (v) => `${F.plain(10 * v, 0)}% fewer packs`, points: (v) => `${F.signed(v, 2)} points`, percent: (v) => `${F.plain(v)}%`, percent1: (v) => `${F.plain(v, 1)}%`, plain: (v) => String(v) };

  for (const desk of document.querySelectorAll("[data-tool]")) {
    const inputs = [...desk.querySelectorAll("input, select")], start = inputs.map((i) => i.value), out = desk.querySelector(".answer");
    const show = () => {
      for (const i of inputs) if (i.type === "range") { const text = SAY[i.dataset.kind](+i.value); $(`${i.id}-says`).textContent = text; i.setAttribute("aria-valuetext", text); }
      TOOLS[desk.dataset.tool](Object.fromEntries(inputs.map((i) => [i.id, i.type === "range" ? +i.value : i.value])), out);
    };
    for (const i of inputs) i.addEventListener("input", () => { if (i.id === "rule") $("year").value = U[i.value].paper; show(); });
    desk.querySelector("button").addEventListener("click", () => { inputs.forEach((i, k) => { i.value = start[k]; }); show(); });
    show();
  }
})();
