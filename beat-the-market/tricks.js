"use strict";
/* Three ways to change a yearly return. The companies and the start year stay the same. */
(() => {
  const { el } = Chart, { pct, market } = Page, { cash, changes, byYear, times } = Pictures, get = (id) => document.getElementById(id);
  const START = 2016, growth = Model.growthFor(0.15, 10), at = (f) => Model.measures(f, Model.path(market, START, f.last));
  const base = Model.fund({ growth, years: 10 }), plain = at(base);
  const usd = (v) => `${F.money(v, 1)}M`;

  const word = (a, b, d) => { const x = F.round(a, d), y = F.round(b, d); return y > x ? "higher" : y < x ? "lower" : "the same"; };
  function table(from, to, name) {
    const t = el("table", "compare"), head = el("tr"), body = el("tbody");
    for (const [text, kind] of [["Measure", ""], ["Plain fund", "k-other"], [name, "k-model"], ["Now it is", "word"]]) { const th = el("th", text === "Measure" ? "" : `n ${kind}`, text); th.scope = "col"; head.append(th); }
    const rows = [["Yearly return (IRR)", from.irr, to.irr, pct, 3], ["Money multiple (TVPI)", from.tvpi, to.tvpi, times, 2], ["Cash paid back (DPI)", from.dpi, to.dpi, times, 2], ["Against the market (KS-PME)", from.pme, to.pme, times, 2], ["Profit for investors", from.profit, to.profit, usd, 1]];
    for (const [label, a, b, say, d] of rows) { const tr = el("tr"), th = el("th", "", label); th.scope = "row"; tr.append(th, el("td", "n", say(a)), el("td", "n now", say(b)), el("td", "n word", a === null || b === null ? "" : word(a, b, d))); body.append(tr); }
    const thead = el("thead"); thead.append(head); t.append(thead, body); return t;
  }
  function tool(id, name, make, say) {
    let drawnFund = base;
    const before = byYear(base), paint = () => cash(get(`${id}-cash`), { plain: id === "value" ? byYear(now.from) : before, changed: byYear(drawnFund), names: ["Plain", name], says: `Payments by year, for the plain fund and with this change. The table beside it has the totals.` });
    let now = { from: base };
    Page.sliders(get(`${id}-desk`), (v) => {
      const { fund, from = base } = make(v); drawnFund = fund; now = { from };
      const a = from === base ? plain : at(from), b = at(fund), [headline, more] = say(v, a, b, fund);
      get(`${id}-result`).replaceChildren(el("p", "headline", headline), el("p", "", more), table(a, b, name));
      paint();
    });
    Page.draw(paint);
  }
  const points = (a, b) => F.round((b.irr - a.irr) * 100, 1), moved = (a, b) => { const p = points(a, b); return p === 0 ? "does not change" : `goes ${p > 0 ? "up" : "down"} ${F.plain(Math.abs(p), 1)} point${Math.abs(p) === 1 ? "" : "s"}`; };
  const profit = (a, b) => { const p = F.round(b.profit - a.profit, 1); return p === 0 ? "Profit stays the same." : `Investors make ${F.money(Math.abs(p), 1)} million ${p > 0 ? "more" : "less"}.`; };

  tool("line", "Credit line", (v) => ({ fund: Model.fund({ growth, years: 10, line: { quarters: v.delay, rate: v.interest / 100 } }) }),
    (v, a, b, f) => [`The yearly return ${moved(a, b)}`, v.delay ? `The bank earns ${F.money(f.interest, 1)} million of interest. ${profit(a, b)}` : "With no delay, nothing changes."]);
  tool("early", "Early sale", (v) => ({ fund: Model.fund({ growth, years: 10, companies: Model.soldAfter(1, v.held) }) }),
    (v, a, b, f) => { const c = f.list[1]; return [`The yearly return ${moved(a, b)}`, v.held === 26 ? "This is the plain fund: the company is sold after 6.5 years for 5.70 times its cost." : `School software is sold for ${F.money(c.value, 1)} million, ${times(c.value / c.cost)} its cost. ${profit(a, b)}`]; });
  tool("value", "New value", (v) => ({ fund: Model.fund({ growth, years: v.age, mark: v.mark / 100 }), from: Model.fund({ growth, years: v.age }) }),
    (v, a, b) => [`The yearly return ${moved(a, b)}`, `After ${v.age} years, ${F.plain(b.rvpi / b.tvpi * 100)}% of the total value is an estimate. The cash paid back is the same ${times(b.dpi)}.`]);

  const line = at(Model.fund({ growth, years: 10, line: { quarters: 4, rate: 0.07 } })), early = at(Model.fund({ growth, years: 10, companies: Model.soldAfter(1, 12) })), value = at(Model.fund({ growth, years: 10, mark: 0.2 }));
  const names = ["Borrow first, one year", "Sell the best one early", "Value the rest 20% higher"], sets = [line, early, value];
  Page.draw(() => {
    changes(get("return-change"), { says: "Change in the yearly return for each of the three ways. All go up.", rows: sets.map((m, i) => ({ name: names[i], value: (m.irr - plain.irr) * 100, text: `+${F.plain((m.irr - plain.irr) * 100, 1)} points`, kind: "model" })) });
    changes(get("profit-change"), { says: "Change in real profit for each of the three ways. Two go down, one does not move.", rows: sets.map((m, i) => { const v = i === 2 ? 0 : m.profit - plain.profit; return { name: names[i], value: v, text: v ? `${F.money(v, 1)} million` : "$0", kind: "fact" }; }) });
  });
})();
