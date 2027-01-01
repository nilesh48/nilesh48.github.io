"use strict";
/* Joins the model to the page: the sliders, the charts, the tables and the sentence that answers them.
   Each slider has the name of an input of the model. Nothing is calculated here. */
(() => {
  const M = Model, { el } = Chart, page = document.body.dataset.page, $ = (id) => document.getElementById(id);
  const m0 = (v) => F.money(v, 0), m1 = (v) => F.money(v, 1), n1 = (v) => F.plain(v, 1), p1 = (v) => `${F.plain(v, 1)}%`, x1 = (v) => `${F.plain(v, 1)}×`, mill = (v) => `${F.money(v, 0)} million`, mill1 = (v) => `${F.money(v, 1)} million`;
  const SAY = {
    percent: (v) => `${F.plain(v, v % 1 ? 1 : 0)}%`, percent2: (v) => `${F.plain(v, 2)}%`, points: (v) => `${F.plain(v, 1)} points`, million: mill, million1: mill1,
    times: (v) => `${F.plain(v, v * 4 % 2 ? 2 : 1)} times`, turns: (v) => (v === 0 ? "as today" : `${F.signed(v, 1)} times`), days: (v) => `${v} days`, years: (v) => `${v} years`,
  };

  /* A table. rows: [label, values, kind]. Values are written by `write`, or are words already. */
  function table(caption, heads, rows, { kind = "", write = n1, first = "", mark = -1 } = {}) {
    const t = el("table", kind), head = el("thead"), top = el("tr"), body = el("tbody");
    t.append(el("caption", "", caption));
    top.append(el("th", "", first)); top.firstChild.scope = "col";
    heads.forEach((h, i) => { const c = el("th", `n${i > mark && mark >= 0 ? " f" : ""}`, Array.isArray(h) ? h[0] : h); if (Array.isArray(h)) c.append(el("span", "", h[1])); c.scope = "col"; top.append(c); });
    head.append(top); t.append(head, body);
    for (const [label, values, style = "", how = write] of rows) {
      const r = el("tr", style), h = el("th", "", label); h.scope = "row"; r.append(h);
      values.forEach((v, i) => r.append(el("td", `n${i > mark && mark >= 0 ? " f" : ""}`, v === null ? "" : typeof v === "number" ? how(v) : v)));
      body.append(r);
    }
    return t;
  }
  const put = (id, ...parts) => $(id)?.replaceChildren(...parts);
  /* A scale in steps of 50 that leaves a sixth of its width free on the sides where numbers stand beside the bars. */
  const round50 = (low, high, left = true) => {
    let from = Math.max(0, Math.floor((low - (left ? 30 : 80)) / 50) * 50), to = Math.ceil((high + (left ? 30 : 20)) / 50) * 50;
    while (to - high < (to - from) / 6) to += 50;
    while (left && from > 0 && low - from < (to - from) / 6) from -= 50;
    return { from, to, step: 50, skip: 2, write: m0 };
  };
  const facts = (rows) => { const d = el("dl", "facts"); for (const [a, b] of rows) d.append(el("dt", "", a), el("dd", "", b)); return d; };
  const bar = (name, value, kind, says) => ({ name, value, kind, says });
  const answer = (says, more, ...rest) => {
    const box = $("result"), chart = box.querySelector(".chart");
    box.replaceChildren(el("p", "headline", says), el("p", "", more), ...rest.filter(Boolean), ...(chart ? [chart] : []));
    return chart;
  };
  const NAMES = { dcf: "Future cash (DCF)", peers: "Listed companies", deals: "Past deals", fund: "Fund, 20% to 25%" };

  /* ---------- The football field ---------- */
  function footballField(x) {
    const s = M.summary(x), goal = M.fill(x).target, rows = s.bars.map((b) => ({ ...b, name: b.key === "fund" ? `Fund, ${goal + 5}% to ${goal}%` : NAMES[b.key], kind: b.key === "fund" ? "other" : "fact" }));
    const all = [...s.bars.flatMap((b) => [b.low, b.high]), s.fund, s.rival];
    return { s, spec: { rows, marks: [{ at: s.fund, text: `Fund: ${m0(s.fund)}`, kind: "ink" }, { at: s.rival, text: `Rival: ${m0(s.rival)}`, kind: "model" }], ...round50(Math.min(...all), Math.max(...all)),
      says: `Value in millions of dollars. ${s.bars.map((b) => `${b.key === "fund" ? "What the fund could pay" : NAMES[b.key]}: ${m0(b.low)} to ${m0(b.high)}`).join(". ")}. The fund's highest price is ${m0(s.fund)}, the rival's ${m0(s.rival)}.` } };
  }

  /* ---------- Statement tables ---------- */
  function statementTables(x) {
    const rows = M.statements(x), heads = rows.map((r) => [String(r.year), r.past ? "reported" : "forecast"]), at = (k, sign = 1) => rows.map((r) => sign * r[k]), o = { kind: "statement", mark: 2 };
    put("income", table("Income statement, in millions of dollars", heads, [
      ["Revenue", at("revenue")], ["Cost of services", at("cost", -1)], ["Gross profit", at("gross"), "total"], ["Overheads", at("overhead", -1)],
      ["EBITDA", at("profit"), "total"], ["Depreciation", at("wear", -1)], ["Operating profit (EBIT)", at("operating"), "total"], ["Interest", at("interest", -1)],
      ["Profit before tax", at("before"), "total"], ["Income tax", at("tax", -1)], ["Net income", at("income"), "total"],
    ], o));
    put("balance", table("Balance sheet on December 31, in millions of dollars", heads, [
      ["Cash", at("cash")], ["Customers owe (receivables)", at("receivable")], ["Parts in stock (inventory)", at("inventory")], ["Equipment, after wear", at("plant")], ["Total assets", at("assets"), "total"],
      ["Owed to suppliers (payables)", at("payable")], ["Owed to staff and others (accrued)", at("accrued")], ["Credit line", at("credit")], ["Bank loan", at("debt")], ["Owners' equity", at("equity")],
      ["Total liabilities and equity", rows.map((r) => r.owed + r.equity), "total"], ["Check: assets less the rest", at("balanceCheck"), "zero"],
    ], o));
    put("cash", table("Cash flow statement, in millions of dollars", heads, [
      ["Net income", at("income")], ["Depreciation, which costs no cash", at("wear")], ["Receivables", at("dReceivable", -1)], ["Inventory", at("dInventory", -1)], ["Payables", at("dPayable")], ["Accrued", at("dAccrued")],
      ["Cash from operations", at("fromWork"), "total"], ["New equipment", at("capex", -1)], ["Cash from investing", at("fromInvesting"), "total"],
      ["Bank loan repaid", at("repaid", -1)], ["Credit line, drawn or repaid", at("drawn")], ["Dividends", at("dividend", -1)], ["Cash from financing", at("fromFunding"), "total"],
      ["Change in cash", at("change"), "total"], ["Cash at the start", at("openCash")], ["Cash at the end", at("closeCash"), "total"], ["Check: cash here less cash on the balance sheet", at("cashCheck"), "zero"],
    ], o));
    return rows;
  }
  const cashSteps = (y) => {
    const steps = [["EBITDA", y.profit, "fact"], ["Interest", -y.interest, "other"], ["Income tax", -y.tax, "other"], ["New equipment", -y.capex, "other"], ["Working capital", -y.dWorking, "other"]];
    let at = 0;
    const rows = steps.map(([name, v, kind], i) => { const low = i ? at : 0, high = low + v; at = high; return { name, low, high, kind, says: i ? (v <= 0 ? `−${m1(-v)}` : `+${m1(v)}`) : m1(v) }; });
    rows.push({ name: "Left for the owners", low: 0, high: at, kind: "model", says: m1(at) });
    return { rows, left: at };
  };
  const stepChart = (steps, year) => ({ rows: steps.rows, from: Math.min(0, Math.floor(steps.left / 10) * 10), to: Math.ceil(steps.rows[0].high / 10) * 10 + (steps.rows[0].high % 10 > 7 ? 10 : 0), step: 10, write: m0, side: 170,
    says: `Where the ${year} EBITDA goes, in millions of dollars. ${steps.rows.map((r) => `${r.name}: ${r.says}`).join(". ")}.` });

  /* ---------- Value ---------- */
  function valueTables(x) {
    const d = M.dcf(x), m = M.multiples(x), c = d.cost, years = d.rows.map((r) => String(r.year)), at = (k, sign = 1) => d.rows.map((r) => sign * r[k]);
    put("dcf-table", table("Free cash flow, in millions of dollars", years, [
      ["EBITDA", at("profit")], ["Depreciation", at("wear", -1)], ["Operating profit (EBIT)", at("operating"), "total"], ["Tax on it, as if there were no loans", at("tax", -1)], ["After tax (NOPAT)", at("after"), "total"],
      ["Depreciation added back", at("wear")], ["New equipment", at("capex", -1)], ["Working capital", at("dWorking", -1)], ["Free cash flow", at("free"), "total"],
      ["Discount factor, middle of the year", at("factor"), "", (v) => F.plain(v, 4)], ["Worth today", at("worth"), "total"],
    ], { kind: "statement" }));
    put("end-table", table("After 2031 (terminal value), in millions of dollars", ["By growth", "By multiple"], [
      ["Value at the end of 2031", [d.byGrowth, d.byMultiple]], ["Worth today", [d.byGrowth * d.end, d.byMultiple * d.end]], ["Cash of 2027 to 2031, worth today", [d.near, d.near]], ["Value of the company", [d.valueGrowth, d.valueMultiple], "total"],
      ["Means a sale at this multiple of EBITDA", [x1(d.impliedMultiple), x1(d.multiple)]], ["Means growth for ever of", [p1(M.fill(x).longGrowth), p1(d.impliedGrowth)]],
    ], { kind: "short-table" }));
    put("peers-table", table("Six invented listed companies, in millions of dollars", ["Value (EV)", "Revenue 2027", "EBITDA 2027", "EV ÷ EBITDA", "EV ÷ revenue", "Price ÷ earnings", "Beta", "Beta, no loans"], [
      ...c.peers.map((p, i) => [`${p.name}: ${p.does}`, [F.plain(p.value), F.plain(p.revenue), F.plain(p.profit, 1), x1(m.peers[i].byProfit), F.plain(m.peers[i].byRevenue, 2) + "×", x1(m.peers[i].byIncome), F.plain(p.beta, 2), F.plain(p.bare, 2)]]),
      ["Low quarter", [null, null, null, x1(m.peerTimes[0]), F.plain(m.revenueTimes[0], 2) + "×", x1(m.incomeTimes[0]), null, null]], ["Middle (median)", [null, null, null, x1(m.peerTimes[1]), F.plain(m.revenueTimes[1], 2) + "×", x1(m.incomeTimes[1]), null, F.plain(c.bare, 2)], "total"], ["High quarter", [null, null, null, x1(m.peerTimes[2]), F.plain(m.revenueTimes[2], 2) + "×", x1(m.incomeTimes[2]), null, null]],
    ], { kind: "statement" }));
    put("deals-table", table("Six invented past deals, in millions of dollars", ["Year", "Buyer", "Price (EV)", "Revenue", "EBITDA", "EV ÷ EBITDA"], [
      ...m.deals.map((d, i) => [`${i + 1}: ${d.does}`, [String(d.year), d.buyer, F.plain(d.value), F.plain(d.revenue), F.plain(d.profit, 1), x1(d.byProfit)]]),
      ["Low quarter", [null, null, null, null, null, x1(m.dealTimes[0])]], ["Middle (median)", [null, null, null, null, null, x1(m.dealTimes[1])], "total"], ["High quarter", [null, null, null, null, null, x1(m.dealTimes[2])]],
    ], { kind: "statement" }));
    return { d, m, c };
  }
  const rateChart = (c, x) => {
    const beta = c.beta * x.premium, a = x.treasury, b = a + beta;
    return { rows: [
      { name: "10-year Treasury", low: 0, high: a, kind: "fact", says: F.plain(a, 2) + "%" }, { name: "Risk of shares", low: a, high: b, kind: "fact", says: "+" + F.plain(beta, 2) },
      { name: "Small and private", low: b, high: c.equity, kind: "model", says: "+" + F.plain(x.extraRisk, 2) }, { name: "Cost of equity", low: 0, high: c.equity, kind: "other", says: F.plain(c.equity, 2) + "%" },
      { name: "Cost of debt, after tax", low: 0, high: c.debtAfter, kind: "other", says: F.plain(c.debtAfter, 2) + "%" }, { name: "Mix: cost of capital", low: 0, high: c.rate, kind: "model", says: F.plain(c.rate, 2) + "%" },
    ], from: 0, to: 2 * Math.ceil(c.equity * 0.62), step: 2, skip: 2, side: 185, write: (v) => `${v}%`, says: `The cost of capital, step by step. Treasury ${F.plain(a, 2)}%, risk of shares ${F.plain(beta, 2)}, small and private ${F.plain(x.extraRisk, 2)}: cost of equity ${F.plain(c.equity, 2)}%. Cost of debt after tax ${F.plain(c.debtAfter, 2)}%. Mixed 80 to 20: ${F.plain(c.rate, 2)}%.` };
  };
  const threeBars = (x, d, m) => {
    const r = M.dcfRange(x), rows = [["Future cash (DCF)", r], ["Listed companies", m.peerValue], ["Past deals", m.dealValue]].map(([name, v]) => ({ name, ...v, kind: "fact" }));
    return { rows, ...round50(Math.min(...rows.map((v) => v.low)), Math.max(...rows.map((v) => v.high))), says: `Value in millions of dollars. ${rows.map((v) => `${v.name}: ${m0(v.low)} to ${m0(v.high)}, middle ${m0(v.middle)}`).join(". ")}.` };
  };

  /* ---------- The fund ---------- */
  function fundTables(x) {
    const b = M.buyout(x), years = b.rows.map((r) => String(r.year)), at = (k, sign = 1) => b.rows.map((r) => sign * r[k]), free = M.buyout({ ...x, interestLimit: 1000 });
    put("sources-uses", table("Where the money comes from", ["$ million", "Share"], [
      ["Senior loan", [b.senior0, p1(100 * b.senior0 / b.uses)]], ["Junior notes", [b.notes, p1(100 * b.notes / b.uses)]], ["Managers keep a stake (rollover)", [b.management, p1(100 * b.management / b.uses)]], ["The fund's own money (equity)", [b.fund, p1(100 * b.fund / b.uses)]], ["Total", [b.sources, "100.0%"], "total"],
    ], { kind: "short-table" }), table("Where it goes", ["$ million", "Share"], [
      ["Price of the company", [b.price, p1(100 * b.price / b.uses)]], ["Cash left in the company", [M.fill(x).minCash, p1(100 * M.fill(x).minCash / b.uses)]], ["Advisers' fees", [b.adviceFee, p1(100 * b.adviceFee / b.uses)]], ["Loan fees", [b.loanFee, p1(100 * b.loanFee / b.uses)]], ["Total", [b.uses, "100.0%"], "total"],
    ], { kind: "short-table" }));
    const goals = [0, 2, 4, 6, 8], times = [6, 7, 8, 9, 10], now = M.fill(x), grid = table(`Yearly return at a price of ${m0(now.fundBid)} million`, goals.map((g) => `${g}% growth`),
      times.map((m) => [`${m}× EBITDA`, goals.map((g) => p1(M.buyout({ ...x, growth: g, exitMultiple: m }).yearly))]), { kind: "grid-table", first: "Sold at" });
    grid.querySelectorAll("tbody tr").forEach((tr, i) => tr.querySelectorAll("td").forEach((td, j) => {
      if (M.buyout({ ...x, growth: goals[j], exitMultiple: times[i] }).yearly >= now.target) td.classList.add("hit");
      if (goals[j] === now.growth && times[i] === now.exitMultiple) td.classList.add("here");
    }));
    put("return-grid", grid);
    put("loans", table("The loans, in millions of dollars", years, [
      ["EBITDA", at("profit")], ["Interest, on the balance at the start of the year", at("interest", -1)], ["Income tax", at("tax", -1)], ["New equipment", at("capex", -1)], ["Working capital", at("dWorking", -1)], ["Cash before repaying loans", at("free"), "total"],
      ["Senior loan: 1% a year", at("must", -1)], ["Senior loan: all other spare cash (sweep)", at("extra", -1)], ["Credit line, drawn or repaid", at("drawn")],
      ["Senior loan at the end", at("senior"), "total"], ["Junior notes", at("notes")], ["Credit line", at("credit")], ["Cash at the end", at("cash")], ["Loans ÷ EBITDA", at("debtTimes"), "", x1], ["EBITDA ÷ interest", at("cover"), "", x1],
    ], { kind: "statement" }));
    put("limit", table("The limit on interest, section 163(j), in millions of dollars", years, [
      ["Interest of the year", at("interest")], ["Limit: 30% of EBITDA", at("limit")], ["Interest deducted", at("allowed"), "total"], ["Carried to later years", at("carried")],
      ["EBITDA", at("profit")], ["Depreciation", at("wear", -1)], ["Loan fees, spread over 7 years", at("feeCost", -1)], ["Interest deducted", at("allowed", -1)], ["Taxable income", at("taxable"), "total"],
      ["Income tax at 24.95%", at("tax"), "total"], ["Tax if there were no limit", free.rows.map((r) => r.tax)], ["Extra tax because of the limit", b.rows.map((r, i) => r.tax - free.rows[i].tax), "total"],
    ], { kind: "statement" }));
    const last3 = b.rows.slice(2);
    put("sooner", table("If the fund sells sooner", last3.map((r) => `End of ${r.year}`), [
      ["Company sold for", last3.map((r) => r.saleValue)], ["Loans less cash", last3.map((r) => -r.netDebt)], ["Left for the owners", last3.map((r) => r.left), "total"], ["Times their money", last3.map((r) => r.times), "", x1], ["Return a year", last3.map((r) => r.yearly), "total", p1],
    ], { kind: "short-table" }));
    put("fund-balance", table("Balance sheet after the purchase, in millions of dollars", years, [
      ["Cash", at("cash")], ["Working capital and equipment", at("used")], ["Goodwill and customer relationships", b.rows.map(() => b.goodwill)], ["Loan fees not yet expensed", at("feeLeft")], ["Deferred tax asset: interest to deduct later", at("deferred")],
      ["Loans", at("owed", -1)], ["Equity", at("worth", -1)], ["Check", at("check"), "zero"],
    ], { kind: "statement" }));
    return b;
  }
  const priceCurve = (x) => {
    const steps = Array.from({ length: 131 }, (_, i) => 170 + i), now = M.fill(x), all = steps.map((p) => M.buyout(x, p)), values = all.map((b) => (b.equity > 5 && !b.lost ? b.yearly : null)), known = values.filter((v) => v !== null);
    const top = Math.min(60, Math.max(30, Math.ceil(Math.max(...known, 0) / 10) * 10)), bottom = Math.max(-20, Math.min(0, Math.floor(Math.min(...known, 0) / 10) * 10)), at = steps.indexOf(Math.round(now.fundBid)), dot = values[at];
    return { names: steps.map((p) => `Price: ${m0(p)} million`), says: "The higher the price, the lower the fund's yearly return.",
      lines: [{ name: "The fund earns", kind: "model", values: values.map((v) => (v === null || v > top || v < bottom ? null : v)) }], levels: [{ at: now.target, name: `Goal: ${now.target}% a year` }],
      ticks: [170, 200, 250, 300].map((p) => ({ i: p - 170, text: m0(p) + (p === 300 ? " million" : "") })), ...(dot !== null && dot >= bottom && dot <= top ? { dot: { i: at, at: dot } } : {}),
      bottom, top, steps: Array.from({ length: (top - bottom) / 10 + 1 }, (_, i) => bottom + i * 10), write: (v) => F.plain(v) + "%", exact: p1 };
  };

  /* ---------- The rival ---------- */
  function rivalTables(x) {
    const r = M.merger(x), now = M.fill(x), years = r.rows.map((y) => String(y.year)), at = (k, sign = 1) => r.rows.map((y) => sign * y[k]);
    const ladder = [230, 250, 270, 290, 310, 330, 350].map((p) => M.merger(x, p)), body = table("In millions of dollars", ["Earnings per share, 2029", "Value for the rival", "Return on the price, 2029", "Verdict"], ladder.map((d) => {
      const good = d.gain >= 0, up = d.third.change >= 0;
      return [m0(d.price), [(up ? "+" : "") + p1(d.third.change), (d.gain >= 0 ? "+" : "") + F.money(d.gain, 1), p1(d.third.onPrice), good ? "Adds value" : up ? "Looks good, is bad" : "Bad on both"]];
    }), { kind: "grid-table", first: "Price" });
    body.querySelectorAll("td:last-child").forEach((td) => td.classList.add("flag", td.textContent === "Adds value" ? "good" : "poor"));
    put("ladder", body);
    put("rival-sources", table("Where the money comes from", ["$ million"], [["Cash the rival has", [r.cash]], [`New loans at ${F.plain(r.debtRate, 2)}%`, [r.debt]], [`New shares: ${F.plain(r.newShares, 2)} million at ${F.money(now.rivalPrice, 2)}`, [r.stock]], ["Total", [r.cash + r.debt + r.stock], "total"]], { kind: "short-table" }),
      table("Where it goes", ["$ million"], [["Price of the company", [r.price]], ["Advisers' fees", [r.fee]], ["Total", [r.uses], "total"]], { kind: "short-table" }));
    put("price-split", table("What the price buys (purchase price allocation)", ["$ million"], [
      ["Working capital, as in the books", [r.working]], ["Equipment, as in the books", [r.plant]], ["Equipment, raised to today's value", [r.writeUp]], ["Customer relationships, 12 years", [r.customers]], ["Brand, 15 years", [r.brand]],
      ["Deferred tax liability", [-r.deferred]], ["Goodwill: what is left", [r.goodwill]], ["Price", [r.price], "total"], ["Check", [r.splitCheck], "zero"],
    ], { kind: "short-table" }));
    put("per-share", table("Earnings per share, year by year", years, [
      ["Rival's net income, alone", at("alone")], ["Tarnwick's operating profit", at("operating")], ["Savings", at("saved")], ["Cost of getting the savings", at("oneOff", -1)], ["Wear of customer relationships, brand and raised equipment", at("wear", -1)], ["Interest on new loans", at("interest", -1)], ["Interest lost on the cash used", at("lostInterest", -1)],
      ["Added before tax", at("added"), "total"], ["Net income together", at("income"), "total"], ["Shares, in millions", at("shares"), "", (v) => F.plain(v, 2)], ["Earnings per share, alone", at("aloneShare"), "", (v) => F.money(v, 2)], ["Earnings per share, together", at("perShare"), "total", (v) => F.money(v, 2)], ["Change", at("change"), "total", (v) => (v > 0 ? "+" : "") + p1(v)],
      ["Change, without wear and one-time costs", at("cleanChange"), "", (v) => (v > 0 ? "+" : "") + p1(v)], ["Return on the price (ROIC)", at("onPrice"), "", p1], ["Deferred tax liability left", at("deferredLeft")],
    ], { kind: "statement" }));
    return r;
  }
  const twoTests = (r, price) => {
    const high = Math.max(r.highest, r.evenPrice), low = Math.min(r.highest, r.evenPrice);
    const scale = round50(low, high, false);
    return { rows: [{ name: "Adds value, up to", low: scale.from, high: r.highest, kind: "model", says: m0(r.highest) }, { name: "Lifts earnings per share, up to", low: scale.from, high: r.evenPrice, kind: "other", says: m0(r.evenPrice) }],
      marks: price >= scale.from && price <= scale.to ? [{ at: price, text: `Price: ${m0(price)}`, kind: "ink" }] : [], ...scale, side: 218, says: `Prices in millions of dollars. The deal adds value up to ${m0(r.highest)}. It lifts earnings per share up to ${m0(r.evenPrice)}.` };
  };

  /* ---------- What each page does with the sliders ---------- */
  const PAGES = {
    index(x, first) {
      const { s, spec } = footballField(x), rival = s.winner === "rival", best = Math.max(s.fund, s.rival);
      if (first) Chart.field($("chart"), spec);
      const chart = answer(s.gap < 1 ? `About level: ${mill(best)}` : rival ? `The rival can pay more: ${mill(s.rival)}` : `The fund can pay more: ${mill(s.fund)}`,
        s.gap < 1 ? "The two highest prices are less than $1 million apart." : `That is ${mill(s.gap)} more than the ${rival ? "fund" : "rival"}. The company itself is worth about ${s.high - s.low < 1 ? m0(s.low) : `${m0(s.low)} to ${m0(s.high)}`} million.`);
      Chart.field(chart, spec);
      put("field-table", table("The chart as numbers, in millions of dollars", ["Low", "Middle", "High"], [...s.bars.map((b) => [b.key === "fund" ? `What the fund can pay at a return of ${M.fill(x).target + 5}% and ${M.fill(x).target}%` : NAMES[b.key], [b.low, b.middle, b.high]]), ["Fund's highest price", [null, null, s.fund], "total"], ["Rival's highest price", [null, null, s.rival], "total"]], { kind: "short-table" }));
    },
    statements(x, first) {
      const rows = statementTables(x), y = rows[3], steps = cashSteps(y), off = (k) => Math.max(...rows.map((r) => Math.abs(r[k])));
      const tie = el("dl", `tie${off("balanceCheck") < 0.0005 && off("cashCheck") < 0.0005 ? "" : " broken"}`);
      tie.id = "tie"; tie.append(el("dt", "", "Assets less liabilities and equity, largest gap in 8 years"), el("dd", "", n1(off("balanceCheck"))), el("dt", "", "Cash flow less balance sheet cash, largest gap in 8 years"), el("dd", "", n1(off("cashCheck"))));
      if (first) Chart.field($("chart"), stepChart(steps, y.year));
      const chart = answer(steps.left >= 0 ? `${mill1(steps.left)} is left in 2027` : `The company is ${mill1(-steps.left)} short in 2027`, rows.some((r) => r.credit > 0) ? "Cash runs low, so the company draws on its credit line." : `The company repays ${m1(y.repaid)} million of its loan and pays its owners ${m1(y.dividend)} million.`, tie);
      Chart.field(chart, stepChart(steps, y.year));
    },
    value(x, first) {
      const { d, m, c } = valueTables(x), full = M.fill(x);
      if (first) Chart.field($("chart"), threeBars(x, d, m));
      Chart.field($("rate-chart"), rateChart(c, full));
      answer(`Future cash is worth ${mill(d.value)}`, `At a cost of capital of ${p1(d.rate)}. ${F.plain(d.laterShare)}% of it comes after 2031.`,
        Chart.bars([bar("End value by growth", d.valueGrowth, "model", m0(d.valueGrowth)), bar("End value by multiple", d.valueMultiple, "model", m0(d.valueMultiple)), bar("Listed companies, middle", m.peerValue.middle, "fact", m0(m.peerValue.middle)), bar("Past deals, middle", m.dealValue.middle, "fact", m0(m.dealValue.middle))]),
        facts([[`Growing ${p1(full.longGrowth)} for ever means a sale at`, `${x1(d.impliedMultiple)} EBITDA`], [`A sale at ${x1(d.multiple)} EBITDA means growing for ever at`, p1(d.impliedGrowth)]]));
    },
    fund(x, first) {
      const b = fundTables(x), full = M.fill(x);
      Chart.draw($("chart"), priceCurve(x));
      const split = [["Profit grows", b.split.growth, "fact"], ["Loans are repaid", b.split.debt, "other"], [b.split.multiple < 0 ? "Sold at a lower multiple" : "Sold at a higher multiple", b.split.multiple, "model"], ["Fees", b.split.fees, "bad"]];
      const silly = b.equity <= 5;
      answer(silly ? "The loans pay for almost everything" : b.lost ? "The fund loses everything" : b.yearly < 0 ? `The fund loses ${p1(-b.yearly)} a year` : `The fund earns ${p1(b.yearly)} a year`,
        silly ? "No lender would agree to that. Choose a higher price or a smaller loan." : b.lost ? "The company sells for less than its loans." : `The owners put in ${m0(b.equity)} million and get back ${m0(b.left)} million, ${F.plain(b.times, 1)} times their money. ${b.yearly >= full.target ? "That reaches the goal." : "That misses the goal."}`,
        silly || b.lost ? null : Chart.bars(split.map(([name, v, kind]) => bar(name, Math.abs(v), v < 0 ? "bad" : kind, (v < 0 ? "−" : "+") + F.money(Math.abs(v), 1)))),
        facts([[`Highest price for ${full.target}% a year`, `${m0(b.highest)} million`], ["Highest price, if it is sold at the multiple it was bought for", b.flat > 0 ? `${m0(b.flat)} million` : "none"], ["EBITDA ÷ interest, first year", x1(b.rows[0].cover)], ...(b.short > 0.05 ? [["Cash runs short: credit line used", `${m0(b.short)} million`]] : [])]));
    },
    rival(x, first) {
      const r = rivalTables(x), up = r.third.change >= 0, good = r.gain >= 0;
      if (first) Chart.field($("chart"), twoTests(M.merger(x, 330), 330));
      const chart = answer(good && up ? "A good deal on both tests" : good ? "A good deal that looks bad" : up ? "It looks good, and is a bad deal" : "A bad deal on both tests",
        `Earnings per share ${up ? "rise" : "fall"} ${p1(Math.abs(r.third.change))} in 2029. The rival's owners ${good ? "gain" : "lose"} ${mill(Math.abs(r.gain))} of value.`,
        facts([["Earnings per share in 2029, alone and together", `${F.money(r.third.aloneShare, 2)} → ${F.money(r.third.perShare, 2)}`], ["Value of the business with savings", `${m1(r.worth)} million`], ["Price and fees", `${m1(r.uses)} million`], ["Return on the price in 2029", p1(r.third.onPrice)], ["Cost of capital", p1(r.capitalRate)], ["Savings needed to keep earnings per share level", r.third.needed <= 0 ? "none" : `${m1(r.third.needed)} million a year`]]));
      Chart.field(chart, twoTests(r, r.price));
    },
    memo() {},
  };

  const sliders = [...document.querySelectorAll('input[type="range"]')], read = () => Object.fromEntries(sliders.map((s) => [s.id, +s.value]));
  const draw = (first) => {
    for (const s of sliders) { const says = SAY[s.dataset.kind](+s.value); $(`${s.id}-says`).textContent = says; s.setAttribute("aria-valuetext", says); }
    PAGES[page](read(), first);
  };
  sliders.forEach((s) => s.addEventListener("input", () => draw(false)));
  $("reset")?.addEventListener("click", () => { for (const s of sliders) s.value = s.defaultValue; draw(false); });
  $("print")?.addEventListener("click", () => window.print());
  draw(true);
  /* On a new width, the first chart goes back to the first numbers and the other one follows the sliders. */
  let width = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === width) return;
    width = innerWidth;
    const now = read(), chart = $("chart");
    if (chart && page !== "fund" && page !== "memo") { PAGES[page](Object.fromEntries(sliders.map((s) => [s.id, +s.defaultValue])), true); PAGES[page](now, false); } else draw(false);
  });
})();
