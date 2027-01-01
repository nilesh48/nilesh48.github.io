"use strict";
/* Joins the models to the page: the charts, the sliders and the sentence that answers them. */
(() => {
  const M = Models, D = DATA, { el } = Chart, note = document.body.dataset.note;
  const years = (list, every, from) => list.flatMap((m, i) => (m.endsWith("-01") && +m.slice(0, 4) >= from && (+m.slice(0, 4) - from) % every === 0 ? [{ i, text: m.slice(0, 4) }] : []));
  const usd = (d) => (v) => F.money(v, d), pct = (d) => (v) => F.plain(v, d) + "%";

  /* The charts */
  const oil = () => {
    const days = D.oil.rows.map((r) => r[0]), at = (day) => days.findIndex((d) => d >= day), f = D.oil.f;
    return {
      names: days.map(F.day), says: "Oil price for each day of 2026. The table under Go deeper has the numbers.",
      lines: [{ name: "Oil", kind: "fact", values: D.oil.rows.map((r) => r[1]) }],
      levels: [{ at: f.open, name: `Calm ${F.money(f.open)}` }, { at: f.attack, name: `Crisis ${F.money(f.attack)}`, left: true }],
      events: [["2026-02-28", "War begins"], ["2026-06-17", "Agreement"], ["2026-07-08", "Deal fails"], ["2026-09-05", "Fighting grows"]].map(([d, text]) => ({ i: at(d), text })),
      ticks: [["2026-01-01", "Jan"], ["2026-04-01", "Apr"], ["2026-07-01", "Jul"], ["2026-10-01", "Oct"]].map(([d, text]) => ({ i: at(d), text })),
      bottom: 40, top: 140, steps: [40, 60, 80, 100, 120, 140], write: usd(0), exact: usd(2),
    };
  };
  const gas = () => {
    const rows = D.gas.rows, cost = rows.map((r) => M.gas({ us: r[1], europe: r[2], ship: D.gas.ship }, D.gas.f).cost), n = rows.length;
    return {
      names: rows.map((r) => F.month(r[0])), says: "Two lines since 2019: the gas price in Europe and the cost of bringing US gas there.",
      lines: [{ name: "Price in Europe", kind: "fact", values: rows.map((r) => r[2]), at: rows.findIndex((r) => r[0] === "2023-02"), side: "start" }, { name: "Cost to bring US gas", kind: "model", values: cost, at: Math.round(n * 0.62), side: "start", below: true }],
      ticks: years(rows.map((r) => r[0]), 2, 2019), bottom: 0, top: 80, steps: [0, 20, 40, 60, 80], write: usd(0), exact: usd(2),
    };
  };
  const fed = () => {
    const rows = D.fed.rows, rule = rows.map((r) => M.taylor({ inflation: r[1], unemployment: r[2], neutral: D.fed.neutral }, D.fed.f));
    return {
      names: rows.map((r) => F.month(r[0])), says: "Two lines since 2021: the Fed's interest rate and the rate the rule suggests.",
      lines: [{ name: "The Fed's rate", kind: "fact", values: rows.map((r) => r[3]), at: rows.length - 1, side: "end", below: true }, { name: "The rule", kind: "model", values: rule, at: rows.findIndex((r) => r[0] === "2022-10") }],
      ticks: years(rows.map((r) => r[0]), 1, 2021), bottom: 0, top: 12, steps: [0, 2, 4, 6, 8, 10, 12], write: pct(0), exact: pct(2),
    };
  };
  const rowsOf = (a, b) => D.gold.rows.filter((r) => r[0] >= a && r[0] <= b), pattern = M.pattern(rowsOf("2007-01", "2021-12").map((r) => [r[1], r[2]]));
  const gold = () => {
    const rows = D.gold.rows.filter((r) => r[0] >= "2007");
    return {
      names: rows.map((r) => F.month(r[0])), says: "Two lines since 2007: the gold price and the price the old pattern suggests. They move together until 2022.",
      lines: [{ name: "The old pattern", kind: "model", values: rows.map((r) => M.patternPrice(pattern, r[2])), at: rows.length - 1, side: "end", below: true }, { name: "Gold", kind: "fact", values: rows.map((r) => r[1]), at: rows.findIndex((r) => r[0] === "2024-10"), side: "end" }],
      ticks: years(rows.map((r) => r[0]), 4, 2007), bottom: 0, top: 6000, steps: [0, 1000, 2000, 3000, 4000, 5000, 6000], write: usd(0),
    };
  };
  const stocks = () => {
    const rows = D.stocks.rows, usual = M.mean(rows.map((r) => r[1]));
    return {
      names: rows.map((r) => F.quarter(r[0])), says: "Company profits as a share of the US economy since 1947. The last point is the highest.",
      lines: [{ name: "Profits", kind: "fact", values: rows.map((r) => r[1]) }], levels: [{ at: usual, name: `Average ${F.plain(usual, 1)}%`, left: false }],
      ticks: years(rows.map((r) => r[0]), 20, 1960), bottom: 0, top: 15, steps: [0, 5, 10, 15], write: pct(0), exact: pct(1),
    };
  };
  const curve = (choice) => {
    const steps = Array.from({ length: 41 }, (_, i) => i / 2), at = (g) => M.buyout({ ...choice, growth: g }, D.buyout.f).yearly;
    const values = steps.map(at), top = Math.max(30, Math.ceil(Math.max(...values) / 10) * 10), bottom = Math.min(0, Math.max(-30, Math.floor(Math.min(...values) / 10) * 10));
    return {
      names: steps.map((g) => `Profit grows ${F.plain(g, 1)}% a year`), says: "The faster profit grows, the more the owners earn.",
      lines: [{ name: "Owners earn", kind: "model", values: values.map((v) => (v < bottom ? null : v)) }],
      levels: [{ at: 8.75, name: "EA's riskiest bonds pay 8.75%" }, { at: 20, name: "A usual goal: 20%", left: true }],
      ticks: [0, 5, 10, 15, 20].map((g) => ({ i: g * 2, text: `${g}%${g === 20 ? " growth" : ""}` })), dot: { i: choice.growth * 2, at: Math.max(bottom, at(choice.growth)) },
      bottom, top, steps: Array.from({ length: (top - bottom) / 10 + 1 }, (_, i) => bottom + i * 10), write: pct(0), exact: pct(1),
    };
  };
  const first = { growth: 4, savings: 0.7, multiple: 16.2, years: 5, stock: true };
  const startups = () => ({
    names: D.startups.rows.map((r) => r[0]), columns: true, says: "AI against everyone else in 2024, 2025 and the first nine months of 2026.",
    lines: [{ name: "Outside AI", short: "Others", kind: "fact", values: D.startups.rows.map((r) => r[2]) }, { name: "AI companies", short: "AI", kind: "other", values: D.startups.rows.map((r) => r[1]) }],
    ticks: D.startups.rows.map((r, i) => ({ i, text: i === 2 ? "2026, to Sept" : r[0] })), bottom: 0, top: 760, steps: [0], write: usd(0),
  });
  const CHARTS = { hormuz: oil, gas, fed, gold, stocks, buyout: () => curve(first), startups };

  /* The sliders. Each answer: a sentence, figures, and bars to compare. */
  const TOOLS = {
    hormuz(v) {
      const f = D.oil.f, r = M.oil(v, f);
      return { says: `Your oil price: ${F.money(r.price)}`, more: `That is ${F.money(Math.abs(r.price - f.today))} ${r.price < f.today ? "less" : "more"} than on December 29. The chance that nothing changes is ${r.same}%.`,
        bars: [["Calm", f.open, "other"], ["Your price", r.price, "model"], ["December 29", f.today, "fact"], ["Crisis", f.attack, "other"]].map(([name, value, kind]) => ({ name, value, kind, says: F.money(value) })),
        after: `A gallon of gasoline would cost about ${F.money(r.pump, 2)}. ${Math.abs(r.inflation) < 0.05 ? "Inflation would hardly change." : `That alone moves yearly inflation by about ${F.signed(r.inflation, 1)} points.`}` };
    },
    gas(v) {
      const r = M.gas(v, D.gas.f), good = r.left >= 0;
      return { says: good ? `${F.money(r.cargo)} million is left on one ship` : `Each ship loses ${F.money(-r.cargo)} million`, more: good ? `Bringing the gas costs ${F.money(r.cost, 2)}. It sells for ${F.money(v.europe, 2)}. That leaves ${F.money(r.left, 2)} on each unit.` : `Bringing the gas costs ${F.money(r.cost, 2)}, more than the ${F.money(v.europe, 2)} it sells for. The ships would stay at home.`,
        bars: [["The gas", r.fuel, "model"], ["Cooling it", r.chill, "model"], ["Shipping and landing", r.ship, "model"], [good ? "What is left" : "The loss", Math.abs(r.left), good ? "fact" : "bad"]].map(([name, value, kind]) => ({ name, value, kind, says: F.money(value, 2) })) };
    },
    fed(v) {
      const rate = M.taylor(v, D.fed.f), mid = (D.fed.low + D.fed.high) / 2, steps = F.round((rate - mid) / 0.25);
      return { says: `The rule says ${F.plain(rate, 1)}%`, more: steps === 0 ? "That is where the Fed's rate is now." : `That is about ${Math.abs(steps)} quarter-point ${steps > 0 ? "increase" : "cut"}${Math.abs(steps) === 1 ? "" : "s"} away from the Fed's rate.`,
        bars: [["The Fed's rate now", mid, "fact"], ["The rule", rate, "model"], ["The rule, if jobs count twice", M.balanced(v, D.fed.f), "model"]].map(([name, value, kind]) => ({ name, value, kind, says: F.plain(value, 1) + "%" })) };
    },
    gold(v) {
      const base = M.patternPrice(pattern, v.real), price = base * v.extra, now = D.gold.rows.at(-1)[1], high = Math.max(...D.gold.rows.map((r) => r[1]));
      return { says: `Your gold price: ${F.money(price, -1)}`, more: `The old pattern gives ${F.money(base, -1)}. Your price is ${F.plain(v.extra, 1)} times that.`,
        bars: [["The old pattern alone", base, "other"], ["Your price", price, "model"], ["November 2026", now, "fact"], ["February 2026, the highest month", high, "fact"]].map(([name, value, kind]) => ({ name, value, kind, says: F.money(value, -1) })) };
    },
    stocks(v) {
      const level = M.index(v, D.stocks.f), now = 7331.44, change = (level / now - 1) * 100;
      return { says: `Your S&P 500: ${F.plain(level, -1)}`, more: Math.abs(change) < 0.5 ? "That is about where it is now." : `That is ${F.plain(Math.abs(change))}% ${change > 0 ? "above" : "below"} the level on December 30.`,
        bars: [["Your level", level, "model"], ["December 30, 2026", now, "fact"], ["Usual margin and usual price", M.index({ margin: 11.3, multiple: 19.1 }, D.stocks.f), "other"]].map(([name, value, kind]) => ({ name, value, kind, says: F.plain(value, -1) })) };
    },
    buyout(v) {
      const r = M.buyout(v, D.buyout.f), lost = r.owners <= 0;
      draw(curve(v));
      return { says: lost ? "The owners lose everything" : r.yearly < 0 ? `The owners lose ${F.plain(-r.yearly, 1)}% a year` : `The owners earn ${F.plain(r.yearly, 1)}% a year`, more: lost ? "The company sells for less than its loans." : `They put in $36 billion and get back ${F.money(r.owners, 1)} billion. The chart above moves with you.`,
        bars: [["The company sells for", r.value, "model"], ["Loans still to repay", r.rows.at(-1).debt, "other"], ["Left for the owners", r.owners, "model"], ["The owners paid", D.buyout.f.equity, "fact"]].map(([name, value, kind]) => ({ name, value, kind, says: `${F.money(value, 1)} billion` })) };
    },
    startups(v) {
      const r = M.startup(v, D.startups.f), b = (x) => (x >= 1000 ? `${F.money(x / 1000, 1)} trillion` : `${F.money(x, x < 100 ? 1 : 0)} billion`);
      return { says: `It must sell for ${b(r)}`, more: `That is ${F.plain(r / v.price, 1)} times the price today. Only then do the winners pay for the losers.`,
        bars: [["Price today", v.price, "fact"], ["Needed at the sale", r, "model"]].map(([name, value, kind]) => ({ name, value, kind, says: b(value) })) };
    },
  };
  const SAY = {
    percent: (v) => `${v}%`, percent1: (v) => `${F.plain(v, 1)}%`, money2: usd(2), times: (v) => `${F.plain(v, 1)} times`,
    billions: (v) => `${F.money(v, 1)} billion`, years: (v) => `${v} years`,
  };

  const place = document.getElementById("chart");
  let now = null;
  const draw = (spec) => { now = spec; Chart.draw(place, spec); };
  const drawAll = () => {
    if (place && now) Chart.draw(place, now);
    for (const m of document.querySelectorAll("[data-mini]")) Chart.draw(m, CHARTS[m.dataset.mini](), true);
  };
  if (place) draw(CHARTS[note]());
  drawAll();
  let wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; drawAll(); } });
  addEventListener("beforeprint", drawAll);

  const result = document.getElementById("result");
  if (!result) return;
  const inputs = [...document.querySelectorAll(".asks input")], start = inputs.map((i) => (i.type === "checkbox" ? i.checked : i.value));
  const show = () => {
    const v = Object.fromEntries(inputs.map((i) => [i.id, i.type === "checkbox" ? i.checked : +i.value]));
    for (const i of inputs) if (i.type === "range") {
      const text = SAY[i.dataset.kind](+i.value);
      document.getElementById(`${i.id}-says`).textContent = text;
      i.setAttribute("aria-valuetext", text);
    }
    const r = TOOLS[note](v);
    result.replaceChildren(el("p", "headline", r.says), el("p", "", r.more), Chart.bars(r.bars), ...(r.after ? [el("p", "", r.after)] : []));
  };
  const chances = ["open", "attack"].map((id) => document.getElementById(id));
  for (const i of inputs) i.addEventListener("input", () => {
    const other = chances.includes(i) && chances.find((c) => c !== i); // two chances can never add up to more than 100
    if (other && +i.value + +other.value > 100) other.value = 100 - i.value;
    show();
  });
  document.getElementById("reset").addEventListener("click", () => { inputs.forEach((i, k) => { if (i.type === "checkbox") i.checked = start[k]; else i.value = start[k]; }); show(); });
  show();
})();
