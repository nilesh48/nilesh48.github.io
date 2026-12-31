// The first page: reads the boxes, asks Invest for the numbers and shows them.
"use strict";

(() => {
  const { at, node, row, cell, head, label, body } = Page;
  const { money, percent } = Format;
  const { box, picked } = Investor;
  const PERCENT = { min: 0, max: 100, unit: "%", places: 2 };

  function choose(key) {
    const c = Invest.CHOICES[key];
    at("payout").value = String(c.payout);
    at("growth").value = String(c.growth);
    for (const { key: kind } of Invest.KINDS) at(`mix-${kind}`).value = String(c.mix[kind] || 0);
    at("about").textContent = Words.ABOUT[key];
  }

  function readPlan() {
    const c = Invest.CHOICES[at("choice").value];
    at("field-interestRate").hidden = !c.foreign;
    for (const id of ["field-payout", "field-reinvest"]) at(id).hidden = Boolean(c.foreign);
    at("mix").hidden = Boolean(c.foreign);
    const boxes = {
      amount: box("amount", { min: 100, max: 100000000, unit: "$", places: 0 }),
      years: box("years", { min: 1, max: 40, places: 0 }),
      payout: c.foreign ? { ok: true, value: 0 } : box("payout", { min: 0, max: 30, unit: "%" }),
      growth: box("growth", { min: -50, max: 50, unit: "%" }),
    };
    if (c.foreign) boxes.interestRate = box("interestRate", { min: 0, max: 20, unit: "%" });
    const parts = Invest.KINDS.map(({ key }) => [key, box(`mix-${key}`, PERCENT)]);
    const mix = Object.fromEntries(parts.map(([key, b]) => [key, b.value]));
    const total = parts.reduce((sum, [, b]) => sum + b.value, 0);
    const adds = c.foreign || boxes.payout.value === 0 || Math.abs(total - 100) < 0.005;
    at("problem-mix").hidden = adds;
    at("problem-mix").textContent = adds ? "" : `These parts add up to ${percent(total, 0)}. They must add up to 100%.`;
    if (!adds) at("mix").open = true;
    const v = Object.fromEntries(Object.entries(boxes).map(([k, b]) => [k, b.value]));
    return {
      ok: adds && [...Object.values(boxes), ...parts.map(([, b]) => b)].every((b) => b.ok), adds, fund: c,
      plan: { ...v, mix: c.foreign ? {} : mix, reinvest: picked("reinvest") === "yes", foreign: Boolean(c.foreign), payout: v.payout },
    };
  }
  const planFor = (key, plan) => { const c = Invest.CHOICES[key]; return { ...plan, payout: c.payout, growth: c.growth, mix: c.mix, foreign: Boolean(c.foreign), interestRate: plan.interestRate ?? 7 }; };

  // A bar for the return before tax, split into what the investor keeps and tax.
  function returns(name, after, before, scale, you, both) {
    const kept = Math.max(0, after ?? 0), all = Math.max(kept, before);
    return Page.barRow(name, [["keep", kept / scale], ["soft", (all - kept) / scale]], after === null ? "All lost" : Words.rate(after), both ? `of ${Words.rate(before)}` : "", you);
  }

  function investors(who, by) {
    if (!who.us || by === "place") {
      const us = who.us ? who : Investor.START;
      const abroad = [["IN", "30"], ["GB", "higher"], ["SG"], ["AE"]].map(([country, band]) => ({ us: false, country, band, reporting: true, homeDividends: 0, homeGains: 0 }));
      const states = who.us ? Object.keys(Rates.STATES).filter((s) => s !== "other" || who.state === "other") : ["none", "NYC"];
      const rows = states.map((state) => ({ name: Rates.STATES[state].short, who: { ...us, state }, you: who.us && state === who.state }));
      for (const w of abroad) {
        const mine = !who.us && w.country === who.country;
        rows.push({ name: Rates.COUNTRIES[w.country].name, who: mine ? who : w, you: mine });
      }
      if (!who.us && !rows.some((r) => r.you)) rows.push({ name: Words.place(who), who, you: true });
      return rows;
    }
    if (by === "status") return [["single", "Single"], ["joint", "Married, filing together"], ["separate", "Married, filing separately"], ["head", "Head of household"]].map(([status, name]) => ({ name, who: { ...who, status }, you: status === who.status }));
    const steps = [0, 50000, 100000, 200000, 400000, 700000, 1000000, 5000000];
    const list = [...new Set([...steps, who.income])].sort((a, b) => a - b);
    return list.map((income) => ({ name: money(income), who: { ...who, income }, you: income === who.income }));
  }

  const CHANGES = { place: "The same investment, held by someone who lives elsewhere.", status: "The same person and income, filing in another way.", income: "The same person, with more or less other income." };
  function showOthers(plan, who, fund, result) {
    at("compare").hidden = !who.us;
    at("changes").textContent = CHANGES[who.us ? picked("compare") : "place"];
    let list = investors(who, picked("compare"));
    if (plan.foreign) list = list.filter((r) => r.who.us);
    const rows = list.map((r) => ({ ...r, after: r.you ? result.after.rate : Invest.afterTax(plan, r.who, fund).rate }));
    if (picked("compare") === "place" || !who.us) rows.sort((a, b) => (b.after ?? -1) - (a.after ?? -1));
    const before = result.before.rate, scale = Math.max(before, ...rows.map((r) => r.after ?? 0), 0.0001);
    const bars = (some) => some.map((r) => returns(r.name, r.after, before, scale, r.you));
    const group = (text) => { const th = node("th", text); th.colSpan = 3; th.scope = "rowgroup"; return row([th], "group"); };
    const home = rows.filter((r) => r.who.us), away = rows.filter((r) => !r.who.us);
    at("others").replaceChildren(...(away.length ? [group("US taxpayer, living in"), ...bars(home), group("Not a US taxpayer, living in"), ...bars(away)] : bars(home)));
    const notes = [];
    const assumed = (country) => away.some((r) => r.who.country === country && !r.you);
    if (assumed("IN")) notes.push("India: other income of ₹24 lakh to ₹50 lakh.");
    if (assumed("GB")) notes.push(`United Kingdom: higher rate${fund.uk === "share" ? "" : ", and a fund with UK reporting status"}.`);
    if (!who.us) notes.push("US taxpayers: single, with $200,000 of other income.");
    at("others-note").textContent = notes.join(" ");
  }

  function showChoices(plan, who) {
    const mine = at("choice").value;
    const rows = Object.entries(Invest.CHOICES).filter(([, c]) => who.us || !c.foreign).map(([key, c]) => {
      const p = planFor(key, plan), r = Invest.compare(p, who, c);
      return { name: c.name, after: r.after.rate, before: r.before.rate, you: key === mine };
    }).sort((a, b) => (b.after ?? -1) - (a.after ?? -1));
    const scale = Math.max(...rows.map((r) => r.before), 0.0001);
    at("choices").replaceChildren(...rows.map((r) => returns(r.name, r.after, r.before, scale, r.you, true)));
  }

  function showChart(plan, who, fund) {
    const ends = [{ year: 0, before: plan.amount, after: plan.amount }];
    for (let years = 1; years <= plan.years; years += 1) {
      const r = Invest.compare({ ...plan, years }, who, fund);
      ends.push({ year: years, before: r.before.received, after: r.after.received });
    }
    const top = Math.max(...ends.map((e) => Math.max(e.before, e.after))) * 1.04;
    const short = (n) => (n >= 1e6 ? `$${Format.number(n / 1e6, n % 1e6 ? (n % 1e5 ? 2 : 1) : 0)}M` : n >= 1000 ? `$${Format.number(n / 1000, n % 1000 ? 1 : 0)}K` : money(n));
    const draw = () => Chart.draw(at("chart"), {
      xs: ends.map((e) => e.year), top, whole: true, xTicks: 5,
      areas: [{ color: "soft", from: ends.map((e) => Math.min(e.before, e.after)), to: ends.map((e) => Math.max(e.before, e.after)) }],
      lines: [{ color: "before", values: ends.map((e) => e.before) }, { color: "keep", values: ends.map((e) => e.after) }],
      xText: (t) => (t === 0 ? "Start" : `Year ${t}`), yText: short,
      tip: (i) => ({ title: i ? `Sold after year ${ends[i].year}` : "Start", rows: [["Before tax", money(ends[i].before), "before"], ["After tax", money(ends[i].after), "keep"]] }),
      label: `Line chart. After ${plan.years} years: ${money(ends[plan.years].before)} before tax and ${money(ends[plan.years].after)} after tax. The table called Year by year has every value.`,
    });
    draw();
    redraw = draw;
    return ends;
  }
  let redraw = () => {};

  function showPaper(plan, who, fund, all) {
    at("paper-says").textContent = who.us
      ? `Two tax returns for year ${plan.years}, side by side. The difference is the tax this investment adds in that year. ${Words.investor(who)}.`
      : `The tax for year ${plan.years}, when everything is sold. ${Words.investor(who, fund)}.`;
    Page.paper(at("paper"), who, Words.lines(who, all));
  }

  function showRules(plan, who, fund) {
    const kinds = Invest.KINDS.filter(({ key }) => plan.payout > 0 && plan.mix[key] > 0);
    const as = Tax.throughFund(who, plan.mix), counts = (key) => as[key] || key;
    const costs = Invest.nextThousand(who, fund, [...kinds.map((k) => counts(k.key)).filter((k) => k !== "capital"), "longGain"]);
    const cost = (key) => (counts(key) === "capital" ? percent(0) : percent(costs.find((c) => c.key === counts(key)).total));
    const rows = kinds.map(({ key, name }) => row([label(name, Words.rule(key, who, fund, as)), cell(percent(plan.mix[key], 0)), cell(cost(key))]));
    rows.push(row(plan.foreign ? [label("Gain when you sell", "Earlier years at 37%, plus interest"), cell(""), cell("")] : [label("Gain when you sell", Words.rule("longGain", who, fund)), cell(""), cell(cost("longGain"))]));
    at("rules").replaceChildren(head([["Kind of income"], ["Share of payout", 1], ["Tax on the next $1,000", 1]]), body(rows));
  }

  function showYears(plan, { after }, ends) {
    const rows = after.rows.map((r, i) => row([label(String(r.year)), ...[r.start, r.payout, r.tax.total, r.change, r.end, ends[i + 1].before, ends[i + 1].after].map((n) => cell(money(n)))]));
    at("by-year").replaceChildren(head([["Year"], ["Value at the start", 1], ["Payout", 1], ["Tax on the payout", 1], ["Price change", 1], ["Value at the end", 1], ["If sold then, before tax", 1], ["If sold then, after tax", 1]]), body(rows));
  }

  function update() {
    const investor = Investor.read(Invest.CHOICES[at("choice").value]), asked = readPlan();
    const { plan, fund } = asked, { who } = investor;
    const answer = at("answer");
    answer.classList.toggle("old", !asked.adds);
    if (!asked.adds) return;
    if (plan.foreign && !who.us) { at("choice").value = "index"; choose("index"); update(); return; }
    const result = Invest.compare(plan, who, fund);
    at("before").textContent = Words.rate(result.before.rate);
    at("after").textContent = result.after.rate === null ? "All lost" : Words.rate(result.after.rate);
    at("says").textContent = Words.detail(plan, result);
    at("short").textContent = Words.headline(result);

    Page.parts(at("bar"), at("parts"), Words.parts(plan, result));
    Page.notes(at("notes"), Words.notes(plan, who, fund, result));

    const about = `${fund.name}: ${money(plan.amount)} for ${plan.years} ${plan.years === 1 ? "year" : "years"}, ${plan.payout}% paid out each year, price change of ${plan.growth}% a year, payouts ${plan.reinvest ? "buy more" : "taken as cash"}. ${Words.investor(who, fund)}.`;
    for (const id of ["paper", "by-year"]) at(id).dataset.about = about;
    const ends = showChart(plan, who, fund);
    showOthers(plan, who, fund, result);
    showChoices(plan, who);
    showPaper(plan, who, fund, result.after.sale.all);
    showRules(plan, who, fund);
    showYears(plan, result, ends);
  }

  function lockForeign() {
    const us = picked("who") === "us";
    at("choice").querySelector('option[value="foreign"]').disabled = !us;
  }
  function start() {
    at("choice").value = "index";
    choose("index");
    at("amount").value = "100,000"; at("years").value = "10"; at("interestRate").value = "7";
    document.querySelector('input[name="reinvest"][value="yes"]').checked = true;
    document.querySelector('input[name="compare"][value="place"]').checked = true;
    at("mix").open = false;
    Investor.reset();
    lockForeign();
    update();
  }

  for (const [key, c] of Object.entries(Invest.CHOICES)) at("choice").add(new Option(c.name, key));
  Investor.fill();
  at("choice").addEventListener("input", () => choose(at("choice").value));
  at("asks").addEventListener("input", () => { lockForeign(); update(); });
  at("asks").addEventListener("submit", (event) => event.preventDefault());
  at("compare").addEventListener("change", update);
  at("reset").addEventListener("click", start);
  Chart.follow(at("chart"), () => redraw());
  start();
})();
