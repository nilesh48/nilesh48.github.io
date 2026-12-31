// Follows an investment year by year, with and without tax.
// Plain arithmetic. Nothing here reads or changes the page.
//
// One year works like this. The payout is a percentage of the value at the start
// of the year and arrives on its last day. The price changes by "growth" over the
// year. Tax on the payout is paid out of the payout. The rest buys more of the
// investment, or is taken in cash. Everything is sold the day after the last year
// ends, so each piece was held for more than one year.
"use strict";

const Invest = (() => {
  // What a payout can be made of, in the order the page lists it.
  const KINDS = [
    { key: "interest", name: "Ordinary income from US interest" },
    { key: "ordinary", name: "Other ordinary income" },
    { key: "qualified", name: "Qualified dividends" },
    { key: "reit", name: "REIT dividends with the 20% deduction" },
    { key: "longDist", name: "Long-term gains paid out" },
    { key: "shortDist", name: "Short-term gains paid out" },
    { key: "treasury", name: "US Treasury interest" },
    { key: "muniHome", name: "Tax-exempt interest from your state" },
    { key: "muniAway", name: "Tax-exempt interest from other states" },
    { key: "capital", name: "Return of your own money" },
  ];

  // Starting numbers. They are invented round numbers, not forecasts. Four of
  // them return the same 8% before tax, so that only the tax differs.
  const CHOICES = {
    index: { name: "US stock index fund", payout: 1.2, growth: 6.8, mix: { qualified: 95, ordinary: 5 }, uk: "fund" },
    active: { name: "Actively managed stock fund", payout: 6, growth: 2, mix: { longDist: 75, shortDist: 8, qualified: 14, ordinary: 3 }, uk: "fund" },
    stock: { name: "One US company's stock", payout: 1.5, growth: 6.5, mix: { qualified: 100 }, uk: "share" },
    bdc: { name: "Business development company (BDC)", payout: 10, growth: -1, mix: { interest: 80, ordinary: 18, qualified: 2 }, uk: "share" },
    reit: { name: "Real estate investment trust (REIT)", payout: 4, growth: 3.5, mix: { reit: 70, longDist: 15, capital: 15 }, uk: "share", reit: true },
    bond: { name: "Corporate bond fund", payout: 5, growth: 0, mix: { interest: 90, ordinary: 10 }, uk: "interest" },
    treasury: { name: "US Treasury fund", payout: 4, growth: 0, mix: { treasury: 100 }, uk: "interest" },
    muni: { name: "Municipal bond fund", payout: 3.3, growth: 0, mix: { muniHome: 10, muniAway: 90 }, uk: "interest" },
    foreign: { name: "Foreign mutual fund (a PFIC)", payout: 0, growth: 8, mix: {}, uk: "fund", foreign: true },
  };

  const TAXES = ["federal", "niit", "state", "city", "withheld", "home"];
  const FREE = { federal: 0, niit: 0, state: 0, city: 0, withheld: 0, home: 0, total: 0 };
  const sum = (list, pick) => list.reduce((total, x) => total + pick(x), 0);
  const plus = (a, b) => Object.fromEntries([...TAXES, "total"].map((k) => [k, a[k] + b[k]]));
  const minus = (a, b) => Object.fromEntries([...TAXES, "total"].map((k) => [k, a[k] - b[k]]));

  // The tax rules for one investor, as one function: (income, sale) => taxes.
  // who.us says which rules apply. sale: [{ gain, years }].
  const rulesFor = (who, fund) => (who.us
    ? (income, sale = []) => Tax.added(who, { ...income, longGain: (income.longGain || 0) + sum(sale, (s) => s.gain) })
    : (income, sale = []) => Tax.abroad(who, fund, income, sale));
  const noTax = () => FREE;

  // The same plan, with each part of the payout named as this investor's tax rules see it.
  function asTaxed(plan, who) {
    const as = Tax.throughFund(who, plan.mix), mix = {};
    for (const [kind, share] of Object.entries(plan.mix)) mix[as[kind] || kind] = (mix[as[kind] || kind] || 0) + share;
    return { ...plan, mix };
  }

  // plan: { amount, years, payout, growth, mix, reinvest, foreign, interestRate }
  function follow(plan, taxes) {
    const lots = [{ units: plan.amount, basis: plan.amount, bought: 0 }];
    const flows = [{ at: 0, amount: -plan.amount }];
    const rows = [];
    let price = 1, totals = FREE, sale = null;
    for (let year = 1; year <= plan.years; year += 1) {
      const units = sum(lots, (l) => l.units);
      const start = units * price;
      const perUnit = (price * plan.payout) / 100;
      const income = {};
      for (const { key } of KINDS) if (plan.mix[key]) income[key] = (units * perUnit * plan.mix[key]) / 100;
      // A return of the investor's own money is not income. It lowers the cost
      // of the shares. Past zero it is a gain: 26 U.S.C. 301(c).
      const back = income.capital || 0;
      delete income.capital;
      if (back) {
        let extra = 0;
        for (const lot of lots) {
          const part = (back * lot.units) / units;
          extra += Math.max(0, part - lot.basis);
          lot.basis = Math.max(0, lot.basis - part);
        }
        if (extra > 0) income.longGain = extra;
      }
      price *= 1 + plan.growth / 100;
      const payout = units * perUnit;
      const onPayout = taxes(income);
      const row = { year, start, payout, change: units * price - start, tax: onPayout, end: units * price, cash: 0, income };
      if (year < plan.years) {
        const net = payout - onPayout.total;
        if (plan.reinvest) { lots.push({ units: net / price, basis: net, bought: year }); row.end += net; } else { flows.push({ at: year, amount: net }); row.cash = net; }
        totals = plus(totals, onPayout);
      } else {
        const proceeds = units * price;
        const basis = sum(lots, (l) => l.basis);
        const pieces = lots.map((l) => ({ gain: l.units * price - l.basis, years: year - l.bought, basis: l.basis, proceeds: l.units * price }));
        const all = plan.foreign
          ? taxes({ ...income, pfic: { gain: proceeds - basis, years: plan.years, rate: plan.interestRate } })
          : taxes(income, pieces);
        sale = { proceeds, basis, gain: proceeds - basis, pieces, tax: minus(all, onPayout), all };
        totals = plus(totals, all);
        row.cash = payout + proceeds - all.total;
        flows.push({ at: year, amount: row.cash });
      }
      rows.push(row);
    }
    const end = flows[flows.length - 1].amount;
    const received = sum(flows.slice(1), (f) => f.amount);
    const rate = plan.reinvest || plan.years === 1 ? (end > 0 ? Math.pow(end / plan.amount, 1 / plan.years) - 1 : null) : Finance.irr(flows);
    return { flows, rows, sale, totals, end, received, rate };
  }

  // The same investment without and with tax. "lost" is the growth that never
  // happened because tax was paid along the way instead of at the end.
  const afterTax = (plan, who, fund) => follow(asTaxed(plan, who), rulesFor(who, fund));
  function compare(plan, who, fund) {
    const before = follow(plan, noTax);
    const after = afterTax(plan, who, fund);
    return { before, after, lost: before.received - after.received - after.totals.total };
  }

  // What the next $1,000 of each kind of income would cost this investor, in percent.
  const nextThousand = (who, fund, kinds, income) => kinds.map((key) => ({ key, ...Tax.next(who, fund, key, income) }));

  return { KINDS, CHOICES, TAXES, FREE, rulesFor, follow, afterTax, compare, nextThousand };
})();
