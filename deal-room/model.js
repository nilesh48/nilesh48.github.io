"use strict";
/* The whole model. Pure functions: numbers in, numbers out, nothing from the page.
   All money is in millions of US dollars. Rates are written as percentages (4 means 4%).
   One set of inputs feeds the statements, the four values and both bids. */
const Model = (() => {
  /* ---------- Inputs. Every one can be changed. ---------- */
  const BASE = {
    // The business, each forecast year
    growth: 4, margin: 15, costShare: 64.5, wearShare: 2.7, capexShare: 3,
    receivableDays: 57, inventoryDays: 28.5, payableDays: 36, accruedShare: 4.3,
    payout: 75, oldRate: 7, oldRepay: 2, minCash: 5,
    // Tax
    federal: 21, state: 5, interestLimit: 30,
    // The market
    treasury: 5.06, premium: 4.62, overnightGap: -0.86, bondSpread: 1.84,
    // The cost of capital
    extraRisk: 2, debtShare: 20, longGrowth: 2.5,
    // Multiples
    shift: 0, exitMultiple: 8,
    // The fund
    fundBid: 215, seniorTimes: 3.5, notesTimes: 1.25, seniorSpread: 4.75, notesSpread: 6.5,
    adviceFee: 2, loanFee: 2.5, feeLife: 7, yearlyRepay: 1, sweep: 100, rollover: 5, target: 20,
    // The rival
    rivalBid: 250, cashPart: 20, debtPart: 40, savings: 5, oneOffTimes: 1.25,
    customerShare: 25, customerLife: 12, brandShare: 5, brandLife: 15, writeUp: 10, writeUpLife: 8,
    rivalPrice: 42, rivalShares: 30, rivalIncome: 78, rivalGrowth: 5, rivalProfit: 165, rivalInterest: 15,
  };
  const PHASE = [0.3, 0.7, 1, 1, 1];      // share of the savings reached in each year
  const ONE_OFF = [0.6, 0.4, 0, 0, 0];    // when the cost of getting them is paid

  /* ---------- The past, as the company reported it. Invented. ---------- */
  const PAST = {
    years: [2024, 2025, 2026],
    revenue: [193, 201.5, 210], cost: [125.5, 130.5, 135.5], overhead: [39.5, 41.2, 43], wear: [5, 5.3, 5.6],
    interest: [1.7, 1.5, 1.4], tax: [5.3, 5.7, 6.1], capex: [5.8, 6.1, 6.3], repaid: [2, 2, 2], dividend: [12, 13, 14],
    // Balances at the end of 2023 (the opening position), 2024, 2025 and 2026
    cash: [6, 6.1, 6.6, 7.5], receivable: [28.5, 30, 31.5, 32.8], inventory: [9.5, 9.8, 10.2, 10.6], plant: [30, 30.8, 31.6, 32.3],
    payable: [12, 12.4, 12.9, 13.4], accrued: [8, 8.3, 8.7, 9.1], debt: [24, 22, 20, 18], equity: [30, 34, 38.3, 42.7],
  };

  /* Six invented listed companies. profit = EBITDA expected for 2027. */
  const PEERS = [
    { name: "A", does: "Makes and services pumps", value: 1420, revenue: 1050, profit: 168, netDebt: 300, income: 75, beta: 1.15 },
    { name: "B", does: "Repairs factory machines", value: 610, revenue: 520, profit: 78, netDebt: 110, income: 37, beta: 1.05 },
    { name: "C", does: "Makes valves and seals", value: 930, revenue: 640, profit: 103, netDebt: 130, income: 53, beta: 1.1 },
    { name: "D", does: "Maintains plants on site", value: 385, revenue: 450, profit: 54, netDebt: 95, income: 21.5, beta: 1.25 },
    { name: "E", does: "Makes water equipment", value: 1180, revenue: 810, profit: 126, netDebt: 150, income: 70, beta: 1 },
    { name: "F", does: "Repairs motors and gearboxes", value: 270, revenue: 290, profit: 36.5, netDebt: 60, income: 15, beta: 1.2 },
  ];
  /* Six invented past deals. profit = EBITDA of the last 12 months. */
  const DEALS = [
    { year: 2023, does: "Pump service", buyer: "Fund", value: 148, revenue: 128, profit: 19.4 },
    { year: 2024, does: "Valve repair", buyer: "Rival", value: 236, revenue: 185, profit: 27 },
    { year: 2024, does: "Motor repair", buyer: "Fund", value: 96, revenue: 88, profit: 13.1 },
    { year: 2025, does: "Plant maintenance", buyer: "Rival", value: 310, revenue: 262, profit: 37.5 },
    { year: 2025, does: "Industrial seals", buyer: "Rival", value: 205, revenue: 139, profit: 22.3 },
    { year: 2026, does: "Compressor service", buyer: "Fund", value: 171, revenue: 150, profit: 21.6 },
  ];

  const fill = (x) => ({ ...BASE, ...x });
  const sum = (list) => list.reduce((a, b) => a + b, 0);

  /* Quartile as spreadsheets count it: QUARTILE.INC. */
  const quantile = (list, share) => {
    const s = [...list].sort((a, b) => a - b), at = (s.length - 1) * share, low = Math.floor(at);
    return s[low] + (at - low) * ((s[low + 1] ?? s[low]) - s[low]);
  };

  /* Federal and state income tax together. State tax is deductible for federal tax: IRC section 164(a)(3).
     Federal rate: IRC section 11(b). */
  const taxRate = (x) => (x.state + x.federal * (1 - x.state / 100)) / 100;

  /* One year's income tax, with the limit on interest.
     IRC section 163(j)(1): interest is deductible up to 30% of adjusted taxable income.
     163(j)(8)(A)(v): depreciation and amortization are added back (years that begin after 2024), so the base is close to EBITDA.
     163(j)(2): what is over the limit carries forward without an end date. */
  const levy = (x, { profit, wear, other = 0, interest, carried = 0 }) => {
    const limit = Math.max(0, x.interestLimit / 100 * profit), allowed = Math.min(interest + carried, limit);
    const taxable = profit - wear - other - allowed;
    if (taxable < 0) throw new Error("This model does not cover a tax loss.");
    return { limit, allowed, carried: interest + carried - allowed, taxable, tax: taxable * taxRate(x) };
  };

  /* ---------- 1. Three linked statements, before any deal ---------- */
  function statements(input = {}) {
    const x = fill(input), past = PAST.years.map((year, i) => {
      const P = PAST, j = i + 1, r = { year, past: true };
      for (const k of ["revenue", "cost", "overhead", "wear", "interest", "tax", "capex", "repaid", "dividend"]) r[k] = P[k][i];
      for (const k of ["cash", "receivable", "inventory", "plant", "payable", "accrued", "debt", "equity"]) r[k] = P[k][j];
      r.credit = 0; r.drawn = 0;
      r.openCash = P.cash[i];
      r.dReceivable = P.receivable[j] - P.receivable[i]; r.dInventory = P.inventory[j] - P.inventory[i];
      r.dPayable = P.payable[j] - P.payable[i]; r.dAccrued = P.accrued[j] - P.accrued[i];
      return r;
    });
    const rows = [...past];
    let carried = 0;
    for (let n = 1; n <= 5; n++) {
      const a = rows.at(-1), r = { year: a.year + 1, past: false };
      r.revenue = a.revenue * (1 + x.growth / 100);
      r.cost = r.revenue * x.costShare / 100;
      r.overhead = r.revenue * (100 - x.costShare - x.margin) / 100;
      r.wear = r.revenue * x.wearShare / 100;
      r.interest = (a.debt + a.credit) * x.oldRate / 100;             // on the opening balance
      const t = levy(x, { profit: r.revenue - r.cost - r.overhead, wear: r.wear, interest: r.interest, carried });
      carried = t.carried; r.tax = t.tax;
      const income = r.revenue - r.cost - r.overhead - r.wear - r.interest - r.tax;
      r.capex = r.revenue * x.capexShare / 100;
      r.plant = a.plant + r.capex - r.wear;
      r.receivable = r.revenue * x.receivableDays / 365;
      r.inventory = r.cost * x.inventoryDays / 365;
      r.payable = r.cost * x.payableDays / 365;
      r.accrued = r.revenue * x.accruedShare / 100;
      r.dReceivable = r.receivable - a.receivable; r.dInventory = r.inventory - a.inventory;
      r.dPayable = r.payable - a.payable; r.dAccrued = r.accrued - a.accrued;
      r.repaid = Math.min(x.oldRepay, a.debt); r.debt = a.debt - r.repaid;
      r.openCash = a.cash;
      // Cash left above the minimum. Short: draw on the credit line. Over: repay the line, then pay the dividend.
      const spare = a.cash + income + r.wear - r.dReceivable - r.dInventory + r.dPayable + r.dAccrued - r.capex - r.repaid - x.minCash;
      r.drawn = spare < 0 ? -spare : -Math.min(a.credit, spare);
      r.credit = a.credit + r.drawn;
      r.dividend = Math.min(Math.max(0, income) * x.payout / 100, Math.max(0, spare + Math.min(0, r.drawn)));
      r.equity = a.equity + income - r.dividend;
      r.cash = null;
      rows.push(r);
      derive(r);
      r.cash = r.closeCash;
      derive(r);
    }
    past.forEach(derive);
    return rows;
  }
  /* Every subtotal and both checks. */
  function derive(r) {
    r.gross = r.revenue - r.cost; r.profit = r.gross - r.overhead; r.operating = r.profit - r.wear;
    r.before = r.operating - r.interest; r.income = r.before - r.tax;
    r.working = r.receivable + r.inventory - r.payable - r.accrued;
    r.dWorking = r.dReceivable + r.dInventory - r.dPayable - r.dAccrued;
    r.fromWork = r.income + r.wear - r.dWorking;
    r.fromInvesting = -r.capex;
    r.fromFunding = -r.repaid + r.drawn - r.dividend;
    r.change = r.fromWork + r.fromInvesting + r.fromFunding;
    r.closeCash = r.openCash + r.change;
    r.assets = r.cash + r.receivable + r.inventory + r.plant;
    r.owed = r.payable + r.accrued + r.credit + r.debt;
    r.balanceCheck = r.assets - r.owed - r.equity;
    r.cashCheck = r.closeCash - r.cash;
  }

  /* The profit that buyers accept for 2026: last year's revenue at the chosen margin. */
  const baseProfit = (x) => PAST.revenue[2] * x.margin / 100;

  /* ---------- 2. Discounted cash flow ---------- */
  function capitalCost(input = {}) {
    const x = fill(input), t = taxRate(x);
    const peers = PEERS.map((p) => { const ratio = p.netDebt / (p.value - p.netDebt); return { ...p, ratio, bare: p.beta / (1 + (1 - t) * ratio) }; });
    const bare = quantile(peers.map((p) => p.bare), 0.5), ratio = x.debtShare / (100 - x.debtShare);
    const beta = bare * (1 + (1 - t) * ratio);
    const equity = x.treasury + beta * x.premium + x.extraRisk;
    const debt = x.treasury + x.bondSpread, debtAfter = debt * (1 - t);
    const rate = equity * (1 - x.debtShare / 100) + debtAfter * x.debtShare / 100;
    return { peers, bare, beta, equity, debt, debtAfter, rate };
  }
  function dcf(input = {}, move = { rate: 0, growth: 0, multiple: 0 }) {
    const x = fill(input), t = taxRate(x), cost = capitalCost(x), rate = cost.rate + move.rate, r = rate / 100, g = (x.longGrowth + move.growth) / 100;
    if (r - g < 0.01) throw new Error("The cost of capital must be at least one point above long-run growth.");
    const rows = statements(x).filter((y) => !y.past).map((y, i) => {
      const after = y.operating * (1 - t), free = after + y.wear - y.capex - y.dWorking, factor = (1 + r) ** -(i + 0.5);
      return { year: y.year, profit: y.profit, operating: y.operating, tax: y.operating * t, after, wear: y.wear, capex: y.capex, dWorking: y.dWorking, free, factor, worth: free * factor, used: y.working + y.plant };
    });
    const last = rows.at(-1), near = sum(rows.map((y) => y.worth)), half = (1 + r) ** 0.5, end = (1 + r) ** -5;
    // After 2031 the business grows at g. Its net assets must grow at g too, and that costs cash.
    const nextAfter = last.after * (1 + g), nextInvest = last.used * g, nextFree = nextAfter - nextInvest;
    const byGrowth = nextFree / (r - g) * half;                         // at the end of 2031. Cash arrives mid-year, hence half a year
    const multiple = x.exitMultiple + x.shift + move.multiple, byMultiple = multiple * last.profit;
    return {
      cost, rate, rows, near, nextAfter, nextInvest, nextFree, byGrowth, byMultiple, multiple, end,
      impliedMultiple: byGrowth / last.profit,
      impliedGrowth: 100 * (byMultiple * r - half * last.after) / (byMultiple + half * (last.after - last.used)),
      valueGrowth: near + byGrowth * end, valueMultiple: near + byMultiple * end,
      value: near + (byGrowth + byMultiple) / 2 * end,
      laterShare: 100 * ((byGrowth + byMultiple) / 2 * end) / (near + (byGrowth + byMultiple) / 2 * end),
    };
  }
  /* The bar for this method: one point on the cost of capital, half a point on growth and half a turn on the multiple. */
  function dcfRange(input = {}) {
    return { low: dcf(input, { rate: 1, growth: -0.5, multiple: -0.5 }).value, middle: dcf(input).value, high: dcf(input, { rate: -1, growth: 0.5, multiple: 0.5 }).value };
  }

  /* ---------- 3. Multiples ---------- */
  function multiples(input = {}) {
    const x = fill(input), rows = statements(x), next = rows[3], netDebt = PAST.debt[3] - PAST.cash[3], at = baseProfit(x);
    const peers = PEERS.map((p) => ({ ...p, equity: p.value - p.netDebt, byProfit: p.value / p.profit, byRevenue: p.value / p.revenue, byIncome: (p.value - p.netDebt) / p.income }));
    const deals = DEALS.map((d) => ({ ...d, byProfit: d.value / d.profit, byRevenue: d.value / d.revenue }));
    const spread = (list, key) => [0.25, 0.5, 0.75].map((q) => quantile(list.map((p) => p[key]), q));
    const range = (times, base, add = 0) => { const [low, middle, high] = times.map((m) => m * base + add); return { low, middle, high }; };
    const peerTimes = spread(peers, "byProfit").map((m) => m + x.shift), dealTimes = spread(deals, "byProfit").map((m) => m + x.shift);
    return {
      peers, deals, netDebt, peerTimes, dealTimes, nextProfit: next.profit, lastProfit: at,
      peerValue: range(peerTimes, next.profit), dealValue: range(dealTimes, at),
      revenueTimes: spread(peers, "byRevenue"), incomeTimes: spread(peers, "byIncome"),
      byRevenue: range(spread(peers, "byRevenue"), next.revenue), byIncome: range(spread(peers, "byIncome"), next.income, netDebt),
    };
  }

  /* ---------- 4. The fund's bid: a leveraged buyout ---------- */
  function buyout(input = {}, price) {
    const x = fill(input), P = price ?? x.fundBid, ops = statements(x).slice(3), E0 = baseProfit(x), t = taxRate(x);
    const working0 = PAST.receivable[3] + PAST.inventory[3] - PAST.payable[3] - PAST.accrued[3], plant0 = PAST.plant[3];
    const senior0 = x.seniorTimes * E0, notes = x.notesTimes * E0, loanFee = (senior0 + notes) * x.loanFee / 100, adviceFee = P * x.adviceFee / 100;
    const uses = P + x.minCash + adviceFee + loanFee, equity = uses - senior0 - notes, management = Math.max(0, Math.min(x.rollover, equity)), fund = equity - management;
    const overnight = x.treasury + x.overnightGap, seniorRate = overnight + x.seniorSpread, notesRate = x.treasury + x.notesSpread;
    const goodwill = P - working0 - plant0, rows = [];
    let s = { senior: senior0, credit: 0, cash: x.minCash, carried: 0, feeLeft: loanFee, worth: equity - adviceFee, deferred: 0 };
    ops.forEach((y, i) => {
      const interest = (s.senior + s.credit) * seniorRate / 100 + notes * notesRate / 100;    // on opening balances, so nothing runs in a circle
      const feeCost = i < x.feeLife ? loanFee / x.feeLife : 0;
      // Loan fees are deducted over the life of the loan and are not interest for the limit: T.D. 9905, 85 FR 56686 (2020).
      const tax = levy(x, { profit: y.profit, wear: y.wear, other: feeCost, interest, carried: s.carried });
      const free = y.profit - tax.tax - y.capex - y.dWorking - interest;                     // cash before any loan is repaid
      const must = Math.min(s.senior, senior0 * x.yearlyRepay / 100), spare = s.cash + free - must - x.minCash;
      const drawn = spare < 0 ? -spare : -Math.min(s.credit, spare);
      const extra = Math.min(s.senior - must, Math.max(0, spare + Math.min(0, drawn)) * x.sweep / 100);
      const senior = s.senior - must - extra, credit = s.credit + drawn, cash = s.cash + free - must - extra + drawn;
      const deferred = tax.carried * t, feeLeft = s.feeLeft - feeCost;
      const income = y.profit - y.wear - feeCost - interest - tax.tax + deferred - s.deferred, worth = s.worth + income;
      const owed = senior + credit + notes, netDebt = owed - cash;
      const saleValue = (x.exitMultiple + x.shift) * y.profit, left = Math.max(0, saleValue - netDebt), times = equity > 0 ? left / equity : 0;
      rows.push({ year: y.year, profit: y.profit, wear: y.wear, capex: y.capex, dWorking: y.dWorking, used: y.working + y.plant, interest, feeCost, ...tax, free, must, extra, drawn, senior, notes, credit, cash, owed, netDebt, income, deferred, feeLeft, worth,
        cover: y.profit / interest, debtTimes: owed / y.profit, saleValue, left, times, yearly: 100 * (times ** (1 / (i + 1)) - 1),
        check: cash + y.working + y.plant + goodwill + feeLeft + deferred - owed - worth });
      s = { senior, credit, cash, carried: tax.carried, feeLeft, worth, deferred };
    });
    const last = rows.at(-1), E5 = last.profit, m0 = P / E0, m1 = x.exitMultiple + x.shift, debt0 = senior0 + notes, k = (1 + x.target / 100) ** 5;
    /* The loans depend on profit, not on price, so the highest price needs no search: what the sale leaves, moved back five years at the target return. */
    const highest = (goal) => Math.max(0, (last.left / (1 + goal / 100) ** 5 + debt0 - x.minCash - loanFee) / (1 + x.adviceFee / 100));
    return {
      price: P, E0, m0, m1, senior0, notes, loanFee, adviceFee, uses, equity, management, fund, seniorRate, notesRate, overnight, goodwill, rows,
      sources: senior0 + notes + management + fund, sourcesCheck: senior0 + notes + management + fund - uses,
      equityShare: 100 * equity / uses, debt0, times: last.times, yearly: last.yearly, left: last.left, lost: last.left <= 0,
      split: { growth: (E5 - E0) * m0, multiple: (m1 - m0) * E5, debt: (debt0 - x.minCash) - last.netDebt, fees: -(adviceFee + loanFee) },
      gain: last.saleValue - last.netDebt - equity,
      highest: highest(x.target), highestAt: highest,
      // The same, if the next buyer pays no higher multiple than the fund did. The floor: a sale that leaves nothing after the loans.
      flat: Math.max((debt0 - x.minCash - loanFee - last.netDebt / k) / ((1 + x.adviceFee / 100) - E5 / (E0 * k)), (debt0 - x.minCash - loanFee) / (1 + x.adviceFee / 100)),
      short: Math.max(...rows.map((r) => r.credit)),
    };
  }

  /* ---------- 5. The rival's bid: a merger ---------- */
  function merger(input = {}, price) {
    const x = fill(input), P = price ?? x.rivalBid, t = taxRate(x), ops = statements(x).slice(3), d = dcf(x), r = d.rate / 100;
    const fee = P * x.adviceFee / 100, uses = P + fee, cash = uses * x.cashPart / 100, debt = uses * x.debtPart / 100, stock = uses - cash - debt;
    const newShares = stock / x.rivalPrice, debtRate = x.treasury + x.bondSpread, cashRate = x.treasury + x.overnightGap;
    // What the price buys. A share purchase without a section 338 election leaves the old tax values in place.
    const working = PAST.receivable[3] + PAST.inventory[3] - PAST.payable[3] - PAST.accrued[3], plant = PAST.plant[3];
    const writeUp = plant * x.writeUp / 100, customers = P * x.customerShare / 100, brand = P * x.brandShare / 100;
    const raised = writeUp + customers + brand, deferred = raised * t, goodwill = P - working - plant - raised + deferred;
    const wearOff = (i) => (i < x.customerLife ? customers / x.customerLife : 0) + (i < x.brandLife ? brand / x.brandLife : 0) + (i < x.writeUpLife ? writeUp / x.writeUpLife : 0);
    let deferredLeft = deferred;
    const rows = ops.map((y, i) => {
      const alone = x.rivalIncome * (1 + x.rivalGrowth / 100) ** i, aloneShare = alone / x.rivalShares;
      const saved = x.savings * PHASE[i], oneOff = x.savings * x.oneOffTimes * ONE_OFF[i], wear = wearOff(i), interest = debt * debtRate / 100, lostInterest = cash * cashRate / 100;
      const added = y.operating + saved - oneOff - wear - interest - lostInterest, income = alone + added * (1 - t), shares = x.rivalShares + newShares;
      const perShare = income / shares, clean = (income + (wear + oneOff) * (1 - t)) / shares;
      deferredLeft -= wear * t;
      return { year: y.year, alone, aloneShare, operating: y.operating, saved, oneOff, wear, interest, lostInterest, added, income, shares, perShare, clean,
        change: 100 * (perShare / aloneShare - 1), cleanChange: 100 * (clean / aloneShare - 1), deferredLeft,
        // Yearly savings (at full speed) that leave earnings per share unchanged
        needed: PHASE[i] === 1 ? ((aloneShare * shares - alone) / (1 - t) - (y.operating - wear - interest - lostInterest)) : null,
        onPrice: 100 * (y.operating + saved) * (1 - t) / (uses + x.savings * x.oneOffTimes * (1 - t)),
        limitRoom: x.interestLimit / 100 * (x.rivalProfit * (1 + x.rivalGrowth / 100) ** i + y.profit) - x.rivalInterest - interest };
    });
    // Savings stay flat in dollars after 2031. Cash arrives mid-year.
    const factor = (i) => (1 + r) ** -(i + 0.5);
    const savingsWorth = sum(rows.map((y, i) => y.saved * (1 - t) * factor(i))) + x.savings * (1 - t) / r * (1 + r) ** 0.5 * (1 + r) ** -5;
    const oneOffWorth = sum(rows.map((y, i) => y.oneOff * (1 - t) * factor(i)));
    const worth = d.value + savingsWorth - oneOffWorth;
    // The price at which earnings per share in the third year are unchanged. Everything in it is a straight line in the price.
    const third = rows[2], f = 1 + x.adviceFee / 100, perDollar = (x.customerShare / x.customerLife + x.brandShare / x.brandLife) / 100 + f * (x.debtPart * debtRate + x.cashPart * cashRate) / 1e4;
    const sharesPer = f * (100 - x.debtPart - x.cashPart) / 100 / x.rivalPrice;
    const evenPrice = (third.operating + third.saved - writeUp / x.writeUpLife) * (1 - t) / (perDollar * (1 - t) + third.aloneShare * sharesPer);
    return {
      price: P, fee, uses, cash, debt, stock, newShares, debtRate, cashRate, sourcesCheck: cash + debt + newShares * x.rivalPrice - uses,
      working, plant, writeUp, customers, brand, raised, deferred, goodwill, splitCheck: working + plant + raised + goodwill - deferred - P,
      rows, third, capitalRate: d.rate, alone: d.value, savingsWorth, oneOffWorth, worth, gain: worth - uses,
      highest: worth / f, evenPrice, sharedShare: 100 * (P - d.value) / (savingsWorth - oneOffWorth || 1),
      ownersShare: 100 * newShares / (x.rivalShares + newShares), priceEarnings: x.rivalPrice / (x.rivalIncome / x.rivalShares),
    };
  }

  /* ---------- 6. Everything on one page ---------- */
  function summary(input = {}) {
    const x = fill(input), value = dcfRange(x), m = multiples(x), fund = buyout(x), rival = merger(x), netDebt = m.netDebt;
    const bars = [
      { key: "dcf", ...value }, { key: "peers", ...m.peerValue }, { key: "deals", ...m.dealValue },
      { key: "fund", low: fund.highestAt(x.target + 5), middle: null, high: fund.highest },
    ];
    const middles = bars.slice(0, 3).map((b) => b.middle);
    return { bars, low: Math.min(...middles), high: Math.max(...middles), fund: fund.highest, rival: rival.highest, rivalBare: value.middle / (1 + x.adviceFee / 100),
      winner: rival.highest >= fund.highest ? "rival" : "fund", gap: Math.abs(rival.highest - fund.highest), rate: rival.capitalRate, netDebt };
  }

  return { BASE, PAST, PEERS, DEALS, PHASE, ONE_OFF, fill, quantile, taxRate, levy, statements, baseProfit, capitalCost, dcf, dcfRange, multiples, buyout, merger, summary };
})();
