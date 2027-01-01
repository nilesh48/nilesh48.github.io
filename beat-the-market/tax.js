"use strict";
/* The same fund and the same index fund, for three investors, after US federal tax. */
(() => {
  const { el } = Chart, { pct, market } = Page, { around, times } = Pictures, get = (id) => document.getElementById(id), KINDS = ["person", "endowment", "foreign"];
  const work = (v) => {
    const f = Model.fund({ growth: Model.growthFor(v.return / 100, 10), years: 10 }), path = Model.path(market, v.start, f.last), choice = { business: v.business / 100, dividends: v.dividends / 100 };
    return { before: Model.measures(f, path), each: KINDS.map((k) => ({ ...Model.INVESTORS[k], ...Model.afterTax(f, path, Model.INVESTORS[k], choice) })) };
  };
  const names = ["Person in the US", "US endowment", "Foreign company"], ticks = (place) => (place.clientWidth < 460 ? ["No tax", "Person", "Endowment", "Foreign"] : ["Before tax", ...names]);
  const bars = (r, place) => [r.before.pme, ...r.each.map((d) => d.pme)].map((value, i) => ({ name: ["Before tax", ...names][i], tick: ticks(place)[i], value, kind: i ? (value < 1 ? "model" : "fact") : "other" }));
  const says = (r) => `Against an index fund: before tax ${times(r.before.pme)}, ${r.each.map((d, i) => `${names[i]} ${times(d.pme)}`).join(", ")}.`;
  const first = work({ return: 15, start: 2016, business: 10, dividends: 2 });
  Page.draw(() => around(get("chart"), { items: bars(first, get("chart")), label: [0, 1, 2, 3], says: says(first), line: "Same as an index fund" }));

  let now = first;
  const paint = () => around(get("live"), { items: bars(now, get("live")), label: [0, 1, 2, 3], says: says(now), line: "", short: true });
  Page.sliders(get("desk"), (v) => {
    const r = now = work(v), caption = el("caption", "", "Left of each $100 of profit, and the fund's yearly return, after tax"), won = r.each.filter((d) => d.pme > 1).length, t = el("table", "compare"), head = el("tr"), thead = el("thead"), body = el("tbody");
    for (const [i, text] of ["Investor", "Through the fund", "Through an index fund", "Fund, a year"].entries()) { const th = el("th", i ? "n" : "", text); th.scope = "col"; head.append(th); }
    r.each.forEach((d, i) => { const tr = el("tr"), th = el("th", "", names[i]); th.scope = "row"; tr.append(th, ...[F.money(d.kept * 100), F.money(d.indexKept * 100), pct(d.irr)].map((x) => el("td", "n", x))); body.append(tr); });
    thead.append(head); t.append(caption, thead, body);
    const count = ["none of the three ends ahead of the index fund", "one of the three ends ahead of the index fund", "two of the three end ahead of the index fund", "all three end ahead of the index fund"][won];
    get("result").replaceChildren(el("p", "headline", `After tax, ${count}`), el("p", "", `Before tax, the fund gives ${times(r.before.pme)} what the index fund gives. The bars show the same after tax.`), t);
    paint();
  });
  Page.draw(paint);
})();
