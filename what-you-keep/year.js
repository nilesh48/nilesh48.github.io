// The second page: the tax one year of investment income adds.
"use strict";

(() => {
  const { at, node, row, cell, head, label, body } = Page;
  const { money, percent } = Format;
  const { box, picked } = Investor;
  const START = { qualified: "8,000", ordinary: "1,000", reit: "3,000", longDist: "6,000", interest: "5,000", treasury: "4,000", muniHome: "0", muniAway: "0", shortGain: "-4,000", longGain: "20,000", shortCarry: "0", longCarry: "0", itemized: "0" };
  const US_ONLY = ["muniHome", "muniAway", "shortCarry", "longCarry"];
  const NAMES = {
    interest: "Interest", ordinary: "Other dividends", reit: "REIT dividends", qualified: "Qualified dividends", longDist: "Gains paid by funds",
    treasury: "US Treasury interest", muniHome: "Tax-exempt interest, your state", muniAway: "Tax-exempt interest, other states",
    shortGain: "Short-term gain on a sale", longGain: "Long-term gain on a sale",
  };
  let redraw = () => {};

  function read() {
    // Interest typed here is the person's own, and the two sales are separate.
    const source = at("source").value, fund = { uk: source === "reit" ? "share" : source, reit: source === "reit", direct: true };
    const { who } = Investor.read(fund);
    const income = {};
    for (const key of Object.keys(START)) {
      if (key === "itemized" || (!who.us && US_ONLY.includes(key))) continue;
      const sale = key === "shortGain" || key === "longGain";
      income[key] = box(key, { min: sale ? -100000000 : 0, max: 100000000, unit: "$", places: 2 }).value;
    }
    if (who.us) who.itemized = box("itemized", { min: 0, max: 100000000, unit: "$", places: 2 }).value;
    return { who, income, fund };
  }

  function showNext(who, fund, income) {
    const india = who.country === "IN" && fund.uk !== "interest";
    // Only India taxes a sale by how long the shares were held.
    const kinds = Object.keys(NAMES).filter((k) => who.us || !(US_ONLY.includes(k) || (k === "shortGain" && !india)));
    const costs = Invest.nextThousand(who, fund, kinds, income);
    const place = who.us ? who.state !== "none" : false;
    const columns = who.us
      ? [["Federal", (t) => t.federal], ["3.8% tax", (t) => t.niit], ...(place ? [[who.state === "NYC" ? "State and city" : "State", (t) => t.state + t.city]] : [])]
      : [["US tax", (t) => t.withheld], ["Tax at home", (t) => t.home]];
    const abroad = india ? { shortGain: "Gain on shares held 24 months or less", longGain: "Gain on shares held for longer" } : { longGain: "Gain on a sale" };
    const name = (key) => (who.us ? NAMES[key] : abroad[key] || NAMES[key]);
    at("next").replaceChildren(
      head([["Kind of income"], ...columns.map(([c]) => [c, 1]), ["All", 1], ["A 5% yield leaves", 1]]),
      body(costs.map((c) => row([label(name(c.key)), ...columns.map(([, pick]) => cell(percent(pick(c)))), cell(percent(c.total)), cell(percent(5 * (1 - c.total / 100), 2))]))),
    );
  }

  // The US tax on the same income for owners in other countries.
  function showTreaties(who, fund, income) {
    const countries = [...new Set(["JP", "CA", "GB", "IN", "SG", "AE", "BR", who.country])];
    const rows = countries.map((country) => ({ country, name: Words.place({ country }), rate: Rates.COUNTRIES[country].dividends, tax: Tax.abroad({ country }, fund, income).withheld }));
    rows.sort((a, b) => a.rate - b.rate || a.name.localeCompare(b.name));
    const scale = Math.max(1, ...rows.map((r) => r.tax));
    at("treaties").replaceChildren(...rows.map((r) => Page.barRow(r.name, [["federal", r.tax / scale]], money(r.tax), percent(r.rate, 0), r.country === who.country)));
  }

  // The rate on the next $1,000 at every level of other income.
  function showChart(who, income) {
    const kind = at("kind").value;
    const end = Math.max(1000000, Math.ceil((who.income * 1.25) / 100000) * 100000), step = end / 200;
    const xs = Array.from({ length: 201 }, (_, i) => i * step);
    const rates = xs.map((x) => Tax.next({ ...who, income: x }, null, kind, income));
    const layer = (pick) => rates.map((r) => Math.max(0, pick(r)));
    const parts = [["Federal", "federal", layer((r) => r.federal)], ["3.8% tax", "niit", layer((r) => r.niit)], [who.state === "NYC" ? "State and city" : "State", "state", layer((r) => r.state + r.city)]].filter(([, , v]) => v.some((x) => x > 0.005));
    let from = xs.map(() => 0);
    const areas = parts.map(([, color, values]) => { const to = values.map((v, i) => v + from[i]); const area = { color, from, to }; from = to; return area; });
    const top = Math.max(10, ...from) * 1.08;
    at("rate-legend").replaceChildren(...parts.map(([name, color]) => node("li", name, `c-${color}`)));
    const short = (n) => (n >= 1e6 ? `$${Format.number(n / 1e6, n % 1e6 ? 1 : 0)}M` : n ? `$${Format.number(n / 1000)}K` : "$0");
    const here = Tax.next(who, null, kind, income).total;
    redraw = () => Chart.draw(at("chart"), {
      xs, top, areas, xTicks: 5, xText: short, yText: (v) => percent(v, 0),
      mark: { at: who.income, text: `You: ${percent(here)}` },
      tip: (i) => ({ title: `${money(xs[i])} of other income`, rows: [...parts.map(([name, color, v]) => [name, percent(v[i]), color]), ["All", percent(rates[i].total)]] }),
      label: `Area chart of the tax on the next $1,000 of ${NAMES[kind].toLowerCase()} at each level of other income up to ${money(end)}. At your income it is ${percent(here)}.`,
    });
    redraw();
    at("steps").replaceChildren(...Words.steps(who).map((text) => node("li", text)));
  }

  function update() {
    const { who, income, fund } = read();
    const total = Object.entries(income).reduce((sum, [key, n]) => (key.endsWith("Carry") ? sum : sum + n), 0);
    const t = who.us ? Tax.added(who, income) : Tax.abroad(who, fund, income, Tax.sales(income));
    at("tax").textContent = money(t.total);
    at("share").textContent = total > 0 ? percent((t.total / total) * 100) : "\u2013";
    at("says").textContent = Words.yearSays(total, t);
    at("short").textContent = `Tax this income adds: ${money(t.total)}`;
    Page.parts(at("bar"), at("parts"), Words.yearly(total, t));
    Page.notes(at("notes"), Words.yearNotes(who, t, fund, income));
    if (who.us) showChart(who, income);
    else showTreaties(who, fund, income);
    showNext(who, fund, income);
    at("paper-says").textContent = who.us
      ? `Two tax returns side by side: one without the investment income and one with it. The difference is the tax it adds. ${Words.investor(who)}.`
      : `US tax first, then the tax at home. ${Words.investor(who, fund)}.`;
    Page.paper(at("paper"), who, Words.lines(who, t));
    for (const id of ["paper", "next"]) at(id).dataset.about = `${Words.investor(who, fund)}.`;
  }

  function start() {
    for (const [key, value] of Object.entries(START)) at(key).value = value;
    at("source").value = "fund"; at("kind").value = "interest";
    Investor.reset();
    update();
  }

  Investor.fill();
  for (const [key, name] of Object.entries(NAMES)) at("kind").add(new Option(name, key));
  at("asks").addEventListener("input", update);
  at("asks").addEventListener("submit", (event) => event.preventDefault());
  at("kind").addEventListener("input", update);
  at("reset").addEventListener("click", start);
  Chart.follow(at("chart"), () => redraw());
  start();
})();
