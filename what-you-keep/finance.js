// Money over time: present value, future value and the internal rate of return.
// Plain arithmetic. Nothing here reads or changes the page.
//
// A flow is money on one side of the investor's pocket: negative when it is
// paid in, positive when it comes back. Rates are fractions: 0.08 is 8%.
"use strict";

const Finance = (() => {
  const DAY = 86400000;

  // What the flows are worth on the first date. "at" counts years from then.
  const worth = (rate, flows) => flows.reduce((sum, f) => sum + f.amount / Math.pow(1 + rate, f.at), 0);

  // Dated flows to flows with "at" in years of 365 days, the common spreadsheet rule.
  function fromDates(rows) {
    if (!rows.length) return [];
    const time = rows.map((r) => Date.UTC(...r.date.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0))));
    const first = Math.min(...time);
    return rows.map((r, i) => ({ at: (time[i] - first) / DAY / 365, amount: r.amount })).sort((a, b) => a.at - b.at);
  }

  // Every rate at which the flows are worth exactly zero, from -99.99% to
  // 1,000,000% a year. Usually there is one. When the sign of the flows changes
  // more than once there can be several, or none, and no single one is "the" return.
  function rates(flows) {
    const live = flows.filter((f) => f.amount !== 0);
    if (!live.some((f) => f.amount < 0) || !live.some((f) => f.amount > 0)) return [];
    // Walk along log(1 + rate), so that small and very large rates are both covered.
    const f = (x) => worth(Math.exp(x) - 1, live);
    const low = Math.log(0.0001), high = Math.log(10001), steps = 2400;
    const found = [];
    let a = low, fa = f(a);
    for (let i = 1; i <= steps; i += 1) {
      const b = low + ((high - low) * i) / steps;
      const fb = f(b);
      if (fa === 0) found.push(a);
      else if (fa * fb < 0) {
        let lo = a, hi = b, flo = fa;
        for (let k = 0; k < 200 && hi - lo > 1e-15; k += 1) {
          const mid = (lo + hi) / 2, fm = f(mid);
          if (fm === 0) { lo = mid; hi = mid; } else if (flo * fm < 0) hi = mid; else { lo = mid; flo = fm; }
        }
        found.push((lo + hi) / 2);
      }
      a = b; fa = fb;
    }
    return found.map((x) => Math.exp(x) - 1);
  }
  // The one rate, or null when there is none or more than one.
  const irr = (flows) => { const all = rates(flows); return all.length === 1 ? all[0] : null; };

  // One amount today, equal payments, one amount at the end. All of them are
  // counted in the investor's favor, so: future = present grown + payments grown.
  // "rate" is per period, "early" means payments at the start of each period.
  const growth = (rate, periods) => Math.pow(1 + rate, periods);
  const stream = (rate, periods, early) => (rate === 0 ? periods : ((growth(rate, periods) - 1) / rate) * (early ? 1 + rate : 1));
  const future = ({ present, payment, rate, periods, early = false }) => present * growth(rate, periods) + payment * stream(rate, periods, early);
  const present = ({ future: end, payment, rate, periods, early = false }) => (end - payment * stream(rate, periods, early)) / growth(rate, periods);

  return { worth, fromDates, rates, irr, growth, stream, future, present };
})();
