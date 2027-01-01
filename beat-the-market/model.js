"use strict";
/* The sums behind all four pages: numbers in, numbers out. Nothing here draws or reads the page.
   Money is in millions of dollars. Nothing is rounded here. Rounding happens once, when a number is shown.

   Time. Every payment happens on the last day of a quarter, after the market closes.
   Quarter 1 ends on March 31 of the start year. A fund looked at after 10 years is looked at on
   December 31, at the end of quarter 40. Market level 0 is December 31, 1969. */
const Model = (() => {
  /* The invented fund. Ten companies, $8.5 million each. "first" is added to the yearly growth in a
     company's first three years, "later" after that. Growth itself is one number for the whole fund. */
  const FUND = {
    size: 100, cost: 8.5, fee: 0.02, investing: 20, hurdle: 0.08, share: 0.2, fast: 12,
    companies: [
      { name: "Car parts maker", buy: 1, hold: 20, first: 0, later: 0 },
      { name: "School software", buy: 3, hold: 26, first: 0.40, later: -0.10 },
      { name: "Dental clinics", buy: 5, hold: 18, first: 0.04, later: 0.04 },
      { name: "Furniture chain", buy: 7, hold: 24, first: -0.30, later: -0.30 },
      { name: "Pet food brand", buy: 9, hold: 18, first: 0.02, later: 0.02 },
      { name: "Truck repair shops", buy: 11, hold: 26, first: -0.05, later: -0.05 },
      { name: "Payroll service", buy: 13, hold: 22, first: 0.08, later: 0.08 },
      { name: "Bakery supplier", buy: 15, hold: 24, first: -0.12, later: -0.12 },
      { name: "Medical testing lab", buy: 17, hold: 26, first: 0, later: 0 },
      { name: "Water filter maker", buy: 19, hold: 28, first: -0.02, later: -0.02 },
    ],
  };
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const FIRST_YEAR = 1970;

  /* Monthly returns in percent, from January 1970, become one level for the end of each quarter. */
  function levels(months) {
    const out = [1];
    let level = 1;
    months.forEach((r, i) => { level *= 1 + r / 100; if (i % 3 === 2) out.push(level); });
    return out;
  }
  /* The market's level at the end of each quarter of one fund. extra: points a year asked for on top of the market. */
  const path = (market, start, quarters, extra = 0) => {
    const first = (start - FIRST_YEAR) * 4;
    if (!Number.isInteger(first) || first < 0 || first + quarters >= market.length) throw new RangeError(`There are no market returns for ${quarters} quarters from the start of ${start}.`);
    return Array.from({ length: quarters + 1 }, (_, q) => market[first + q] * (1 + extra) ** (q / 4));
  };
  /* The last start year whose review date, December 31, is inside the data. */
  const lastStart = (market, years) => FIRST_YEAR + Math.floor((market.length - 1) / 4) - years;
  const marketYearly = (market, start, years) => { const p = path(market, start, years * 4); return (p[years * 4] / p[0]) ** (1 / years) - 1; };

  const grown = (c, growth, quarters) =>
    Math.max(0, 1 + growth + c.first) ** (Math.min(quarters, FUND.fast) / 4) * Math.max(0, 1 + growth + c.later) ** (Math.max(0, quarters - FUND.fast) / 4);

  /* One payment to share between the investors and the manager.
     First the investors get back what they paid in plus the hurdle. Then the manager catches up to 20% of all profit. Then 80/20. */
  function divide(amount, s) {
    const back = Math.min(amount, s.owed);
    const need = Math.max(0, (FUND.share * (s.out + back + s.carry - s.paid) - s.carry) / (1 - FUND.share));
    const catchUp = Math.min(amount - back, need), rest = amount - back - catchUp;
    return { back, catchUp, rest, investors: back + (1 - FUND.share) * rest, manager: catchUp + FUND.share * rest };
  }

  /* The fund, quarter by quarter. Index 0 is not used, so that index 1 is quarter 1.
     line: {quarters, rate}  payments of the first five years are borrowed first and asked for later, with interest.
     mark: 0.2 means that what is left is valued 20% higher.  companies: another list, for example with an earlier sale. */
  function fund({ growth, years, line = { quarters: 0, rate: 0 }, mark = 0, companies = FUND.companies }) {
    if (!Number.isInteger(years) || years < 6 || years > 12) throw new RangeError(`The fund can be looked at after 6 to 12 whole years, not after ${years}.`);
    if (!Number.isInteger(line.quarters) || line.quarters < 0 || line.quarters > 8) throw new RangeError("Investors can pay in 0 to 8 whole quarters later.");
    if (!(growth >= -1) || !(mark >= -1)) throw new RangeError("Growth and the change in value cannot be less than -100%.");
    const last = years * 4, zero = () => new Array(last + 1).fill(0);
    const spent = zero(), paid = zero(), out = zero(), carry = zero(), gain = zero(), fees = zero(), owed = zero(), sold = zero(), steps = [];
    const end = (c) => c.buy + c.hold;
    for (let q = 1; q <= last; q++) {
      const held = companies.filter((c) => c.buy < q && end(c) >= q).length * FUND.cost; // owned since the day before
      fees[q] = FUND.fee / 4 * (q <= FUND.investing ? FUND.size : held);
      spent[q] = fees[q] + companies.filter((c) => c.buy === q).length * FUND.cost;
      const late = q <= FUND.investing ? line.quarters : 0, when = Math.min(last, q + late); // a loan still open at the end is repaid that day
      paid[when] += spent[q] * (1 + line.rate) ** ((when - q) / 4);
    }
    const s = { owed: 0, out: 0, carry: 0, paid: 0 };
    for (let q = 1; q <= last; q++) {
      s.owed = s.owed * (1 + FUND.hurdle) ** 0.25 + paid[q];
      s.paid += paid[q];
      for (const c of companies) if (end(c) === q) { const v = FUND.cost * grown(c, growth, c.hold); sold[q] += v; gain[q] += v - FUND.cost; }
      if (sold[q] > 0) {
        const d = divide(sold[q], s);
        out[q] = d.investors; carry[q] = d.manager;
        s.owed = Math.max(0, s.owed - d.investors); s.out += d.investors; s.carry += d.manager;
        steps.push({ q, sold: sold[q], ...d });
      }
      owed[q] = s.owed;
    }
    const open = companies.filter((c) => c.buy <= last && end(c) > last);
    const worth = sum(open.map((c) => FUND.cost * grown(c, growth, last - c.buy))) * (1 + mark);
    const left = divide(worth, s);
    return {
      years, last, spent, paid, out, carry, gain, fees, owed, sold, steps, worth, left: left.investors, accrued: left.manager,
      openGain: worth - open.length * FUND.cost, paidIn: s.paid, paidOut: s.out, carryPaid: s.carry, interest: s.paid - sum(spent),
      list: companies.filter((c) => c.buy <= last).map((c) => { const is = end(c) <= last, n = is ? c.hold : last - c.buy;
        return { name: c.name, buy: c.buy, sold: is ? end(c) : null, cost: FUND.cost, value: FUND.cost * grown(c, growth, n) * (is ? 1 : 1 + mark), quarters: n }; }),
    };
  }

  /* All yearly rates at which the payments are worth nothing together. flows[i] is paid at time i, in quarters.
     Looks from -99.99% to 1,000,000% a year. One answer is normal. None and several are possible. */
  function irr(flows) {
    if (!flows.some((v) => v > 0) || !flows.some((v) => v < 0)) return { rates: [], rate: null, why: "none" };
    const value = (logRate) => { const x = Math.exp(-logRate / 4); let v = 0; for (let i = flows.length - 1; i >= 0; i--) v = v * x + flows[i]; return v; };
    const rates = [], low = Math.log(1e-4), high = Math.log(1e4), step = (high - low) / 2000;
    const cross = (lo, hi, sign) => { for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (value(m) * sign > 0) lo = m; else hi = m; } rates.push(Math.expm1((lo + hi) / 2)); };
    const tiny = 1e-13 * flows.reduce((s, v) => s + Math.abs(v), 0);
    let z = low, fz = Infinity, a = low, fa = value(a);
    for (let n = 1; n <= 2000; n++) {
      const b = low + n * step, fb = value(b), sign = Math.sign(fa);
      if (fb === 0) rates.push(Math.expm1(b));
      else if (fa * fb < 0) cross(a, b, fa);
      // The line turned back just before zero. Look closer: it may touch zero once, or cross it twice, between two steps.
      else if (sign && fz * sign > fa * sign && fa * sign < fb * sign) {
        let lo = z, hi = b;
        for (let k = 0; k < 80; k++) { const m = (hi - lo) / 3; if (value(lo + m) * sign < value(hi - m) * sign) hi -= m; else lo += m; }
        const turn = (lo + hi) / 2, least = value(turn) * sign;
        if (least < -tiny) { cross(z, turn, sign); cross(turn, b, -sign); } else if (least <= tiny) rates.push(Math.expm1(turn));
      }
      z = a; fz = fa; a = b; fa = fb;
    }
    return { rates, rate: rates.length === 1 ? rates[0] : null, why: rates.length === 1 ? "" : rates.length ? "several" : "none" };
  }

  /* The five measures. market: from path(). */
  function measures(f, market) {
    const grow = (q) => market[f.last] / market[q], net = [], moved = [];
    let inThen = 0, outThen = 0;
    for (let q = 1; q <= f.last; q++) {
      inThen += f.paid[q] * grow(q); outThen += f.out[q] * grow(q);
      net.push(f.out[q] - f.paid[q] + (q === f.last ? f.left : 0));
      moved.push((f.out[q] - f.paid[q]) * grow(q) + (q === f.last ? f.left : 0));
    }
    const yearly = irr(net), alpha = irr(moved);
    return {
      irr: yearly.rate, irrAll: yearly, tvpi: (f.paidOut + f.left) / f.paidIn, dpi: f.paidOut / f.paidIn, rvpi: f.left / f.paidIn,
      pme: (outThen + f.left) / inThen, alpha: alpha.rate, alphaAll: alpha, inThen, outThen, ahead: outThen + f.left - inThen, profit: f.paidOut + f.left - f.paidIn, net, moved,
    };
  }
  /* KS-PME alone, for the long row of start years. */
  function pme(f, market) {
    let a = 0, b = 0;
    for (let q = 1; q <= f.last; q++) { a += f.out[q] / market[q]; b += f.paid[q] / market[q]; }
    return (a + f.left / market[f.last]) / b;
  }
  const everyStart = (f, market, extra = 0) => {
    const list = [];
    for (let y = FIRST_YEAR; y <= lastStart(market, f.years); y++) list.push({ start: y, pme: pme(f, path(market, y, f.last, extra)) });
    return list;
  };

  /* The growth of the companies, before fees, that gives the investors this yearly return after fees.
     More growth never lowers what investors get, so halving the range finds the smallest growth that does it. */
  function growthFor(target, years) {
    let lo = -0.6, hi = 3;
    const value = (g) => { const f = fund({ growth: g, years }); let v = f.left * (1 + target) ** (-f.last / 4); for (let q = 1; q <= f.last; q++) v += (f.out[q] - f.paid[q]) * (1 + target) ** (-q / 4); return v; };
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (value(m) < -1e-9) lo = m; else hi = m; }
    return hi;
  }
  /* The same list with one company sold sooner. Index 1 is the fund's best company. */
  const soldAfter = (index, quarters, companies = FUND.companies) => companies.map((c, i) => (i === index ? { ...c, hold: quarters } : c));

  /* Tax, at a simple level. Federal tax only, top rates, tax year 2026 and later. Sources are on after-tax.html.
     gain: long-term gain on shares. business: a share of business income. dividend: dividends of an index fund. */
  const INVESTORS = {
    person: { name: "A person in the US", gain: 0.20 + 0.038, business: 0.37 + 0.038, dividend: 0.20 + 0.038 }, // sections 1(h)(1)(D), 1(h)(11), 1(j)(2), 1411(a)(1)
    endowment: { name: "A US endowment", gain: 0, business: 0.21, dividend: 0 },                              // sections 512(b)(1), 512(b)(5), 512(c)(1), 511(a)(1), 11(b)
    foreign: { name: "A foreign company", gain: 0, business: 1 - (1 - 0.21) * (1 - 0.30), dividend: 0.30 },   // sections 881(a)(1), 864(b)(2), 882(a)(1), 11(b), 884(a)
    none: { name: "Before tax", gain: 0, business: 0, dividend: 0 },
  };
  /* An index fund that gets these payments (index 1 is quarter 1) and sells everything on the last day.
     Dividends are taxed when paid and the rest is put back in. The gain is taxed at the sale. */
  function indexFund(payments, market, last, who, dividends) {
    let value = 0, basis = 0, paid = 0;
    for (let q = 1; q <= last; q++) {
      if (q > 1) {
        const due = value * dividends / 4, tax = due * who.dividend;
        value = value * market[q] / market[q - 1] - tax; basis += due - tax; paid += tax;
      }
      value += payments[q]; basis += payments[q];
    }
    const tax = who.gain * Math.max(0, value - basis);
    return { before: value, tax: paid + tax, after: value - tax };
  }
  /* business: the part of the fund's profit that is business income. dividends: what the index fund pays out a year. */
  function afterTax(f, market, who, { business, dividends }) {
    const rate = (1 - business) * who.gain + business * who.business, out = f.out.slice(), taxes = new Array(f.last + 1).fill(0);
    let total = 0, top = 0;
    for (let q = 1; q <= f.last; q++) {                       // tax falls due only when all gains so far pass their earlier high
      total += f.gain[q] - f.carry[q];
      if (q === f.last) total += f.openGain - f.accrued;      // what is left counts as sold at its value
      const due = Math.max(0, total - top); top = Math.max(top, total);
      taxes[q] = rate * due;
      if (q < f.last) out[q] -= taxes[q];
    }
    const left = f.left - taxes[f.last], tax = sum(taxes), profit = f.paidOut + f.left - f.paidIn;
    const fundEnds = indexFund(out, market, f.last, who, dividends).after + left, indexEnds = indexFund(f.paid, market, f.last, who, dividends);
    const flows = f.paid.slice(1).map((v, i) => out[i + 1] - v + (i + 1 === f.last ? left : 0));
    const marketProfit = indexFund(f.paid, market, f.last, INVESTORS.none, dividends).after - f.paidIn;
    return { rate, tax, taxes, taxed: top, profit, kept: (profit - tax) / profit, multiple: (f.paidIn + profit - tax) / f.paidIn, irr: irr(flows).rate,
      fundEnds, indexEnds: indexEnds.after, pme: fundEnds / indexEnds.after, indexProfit: marketProfit, indexKept: (indexEnds.after - f.paidIn) / marketProfit };
  }

  return { FUND, FIRST_YEAR, INVESTORS, levels, path, lastStart, marketYearly, grown, divide, fund, irr, measures, pme, everyStart, growthFor, soldAfter, indexFund, afterTax, sum };
})();
