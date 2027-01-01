"use strict";
/* The first page: one fund, every possible start year. */
(() => {
  const { el } = Chart, { pct, signedPct, market } = Page, { around, times } = Pictures, get = (id) => document.getElementById(id);
  const tell = (list, f, extra) => (i) => {
    const m = Model.measures(f, Model.path(market, list[i].start, f.last, extra));
    return { title: `Started in ${list[i].start}`, lines: [["fact", "Against the market (KS-PME)", times(m.pme)], ["model", "Extra a year (Direct Alpha)", signedPct(m.alpha)], ["other", "The market earned a year", pct(Model.marketYearly(market, list[i].start, f.years))]] };
  };
  const items = (list) => list.map((d) => ({ name: String(d.start), value: d.pme, tick: d.start % 5 === 0 ? String(d.start) : "" }));
  const words = (list) => { const won = list.filter((d) => d.pme >= 1).length; return `One bar for each start year from ${list[0].start} to ${list.at(-1).start}. In ${won} of ${list.length} the fund gave at least as much as the market. The table under Go deeper has every number.`; };

  const base = Model.fund({ growth: Model.growthFor(0.15, 10), years: 10 }), all = Model.everyStart(base, market);
  const best = all.reduce((a, b) => (b.pme > a.pme ? b : a)), worst = all.reduce((a, b) => (b.pme < a.pme ? b : a));
  Page.draw(() => around(get("chart"), { items: items(all), label: [all.indexOf(best), all.indexOf(worst)], says: words(all), tell: tell(all, base, 0) }));

  const live = get("live"); let now = null, last = {};
  const funds = new Map(); // the fund depends only on its return and its age, so each one is worked out once
  const fundFor = (r, years) => { const key = `${r} ${years}`; if (!funds.has(key)) funds.set(key, Model.fund({ growth: Model.growthFor(r / 100, years), years })); return funds.get(key); };
  const desk = Page.sliders(get("desk"), (v) => {
    const top = Model.lastStart(market, v.years), box = get("start");
    box.max = top; if (v.start > top) { v.start = top; box.value = top; }
    get("start-hint").textContent = `From 1970 to ${top}, the last year that leaves ${v.years} full years of market returns.`;
    const extra = v.extra / 100, f = fundFor(v.return, v.years), list = Model.everyStart(f, market, extra), m = Model.measures(f, Model.path(market, v.start, f.last, extra));
    const won = list.filter((d) => d.pme >= 1).length, than = extra ? `the market plus ${v.extra} point${v.extra === 1 ? "" : "s"} a year` : "the market", gap = F.round((m.pme - 1) * 100);
    get("result").replaceChildren(
      el("p", "headline", gap === 0 ? `Started in ${v.start}, it ended level with ${than}` : `Started in ${v.start}, it ended ${Math.abs(gap)}% ${gap > 0 ? "ahead of" : "behind"} ${than}`),
      el("p", "", `The stock market earned ${pct(Model.marketYearly(market, v.start, v.years))} a year in those ${v.years} years. On December 31, ${v.start + v.years - 1} the investors had ${F.money(Math.abs(m.ahead), 1)} million ${m.ahead >= 0 ? "more" : "less"} than the same payments would have given in ${than}.`),
      Page.measures([
        [pct(m.irr), "Yearly return", "IRR, internal rate of return", "After fees. It says nothing about the market."],
        [times(m.tvpi), "Money multiple", "TVPI, total value to paid in", `Cash paid out plus the value left, for each $1 paid in.`],
        [times(m.dpi), "Cash paid back so far", "DPI, distributions to paid in", m.rvpi > 0.005 ? `For each $1 paid in. The other ${times(m.rvpi)} is a valuation, not cash.` : "For each $1 paid in. Everything is sold, so it is all cash."],
        [times(m.pme), "Against the market", "KS\u2011PME", `What investors have for each $1 that ${than} would have given them.`],
        [signedPct(m.alpha), "Extra a year", "Direct Alpha", `The same comparison as a yearly rate: what the fund earned on top of ${than}.`],
      ]));
    now = { list, v, f, extra, won };
    get("live-says").textContent = `In ${won} of ${list.length} start years the fund gives at least as much as ${than}.`;
    last = v; paint();
  });
  function paint() {
    const { list, v, f, extra } = now;
    around(live, { items: items(list), chosen: list.findIndex((d) => d.start === v.start), says: words(list), line: extra ? `Market plus ${v.extra}` : "Same as the market", short: true, tell: tell(list, f, extra), pick: (i) => { get("start").value = list[i].start; desk.run(); } });
  }
  Page.draw(paint);
  for (const b of document.querySelectorAll("[data-pick]")) b.addEventListener("click", () => {
    const order = [...now.list].sort((a, c) => a.pme - c.pme); get("start").value = (b.dataset.pick === "best" ? order.at(-1) : order[0]).start; desk.run();
  });
})();
