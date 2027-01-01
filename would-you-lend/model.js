"use strict";
/* The whole calculation behind "Would you lend?". Plain arithmetic, nothing here reads or changes a page.
   Money is in millions of dollars. Every rate, share and fall is in percent (5.75 means 5.75%).

   Tax rules, read on January 1, 2027:
     26 U.S.C. 11(b)          21% federal rate
     26 U.S.C. 163(j)(1),(2)  interest is deductible up to 30% of adjusted taxable income; the rest carries forward
     26 U.S.C. 163(j)(8)      that income is counted before depreciation and amortization, for tax years that begin
                              after December 31, 2024 (Public Law 119-21, section 70303)
     26 U.S.C. 168(k)(1)(A)   equipment acquired after January 19, 2025 is deducted in full in its first year
     26 U.S.C. 172(a)(2)      a carried-forward loss can offset at most 80% of a later year's income
     Nebraska                 3.99% for tax years that begin on or after January 1, 2027 (Department of Revenue) */
const Model = (() => {
  const YEARS = 5;

  /* Latchford Door Company is invented. So is the deal. */
  const COMPANY = {
    sales: 160, margin: 15, growth: 3,      // last twelve months, and the plan
    equipment: 3, stock: 15,                // equipment bought, and money tied up in stock and unpaid bills, % of sales
    oldWear: 2,                             // yearly tax depreciation left on older equipment
    multiple: 8, costs: 5, cash: 5,         // price as a multiple of EBITDA, deal costs, cash left in the company
    newDoors: 60, customer: 28,             // share of sales: doors for new trucks, and the biggest customer
    sellerEbitda: 26.5,                     // what the seller's papers show, with savings not made yet
  };
  const RULES = { federal: 21, state: 3.99, limit: 30, lossCap: 80 };
  /* The price of the loan is the same in both. payout: the share of spare cash the owners may take out. */
  const TERMS = { base: 4.2, floor: 1, spread: 5.75, discount: 2, repay: 1, sweep: 50, payout: 0 };
  const LOANS = { asked: { ...TERMS, loan: 120, payout: 50 }, ours: { ...TERMS, loan: 90 } };
  const TESTS = { cushion: 30, fccr: 1.1 };
  /* fall: sales lost against the plan. lost: points of profit margin lost. multiple: what a buyer would pay then. */
  const CASES = {
    plan: { name: "Plan", fall: 0, years: 0, lost: 0, multiple: 8 },
    recession: { name: "Recession", fall: 25, years: 2, lost: 5, multiple: 7 },
    severe: { name: "Very bad", fall: 40, years: 3, lost: 8, multiple: 6 },
  };
  /* For a fall between the cases, the price lies between theirs: 8, 7 and 6 times EBITDA at falls of 0%, 25% and 40%. */
  function priceAt(fall) {
    const { plan: a, recession: b, severe: c } = CASES, between = (x, y) => x.multiple + (y.multiple - x.multiple) * (fall - x.fall) / (y.fall - x.fall);
    return fall <= b.fall ? between(a, b) : fall <= c.fall ? between(b, c) : c.multiple;
  }
  const SALE_COST = 5;  // what a forced sale costs, % of the price
  const START = 2;      // the first bad year

  const taxRate = (r = RULES) => r.federal / 100 + r.state / 100 * (1 - r.federal / 100);

  /* How much of a bad year's loss counts in each year: all of it, then half in the year after, then nothing. */
  const depth = (year, c) => year >= START && year < START + c.years ? 1 : c.years > 0 && year === START + c.years ? 0.5 : 0;

  /* One year's tax. interest: this year's. carried: interest from earlier years. losses: losses from earlier years. */
  function tax({ ebitda, wear, interest, carried = 0, losses = 0, limited = true }, r = RULES) {
    const limit = limited ? r.limit / 100 * Math.max(0, ebitda) : Infinity;
    const deducted = Math.min(interest + carried, limit);
    const income = ebitda - wear - deducted;
    const used = income > 0 ? Math.min(losses, r.lossCap / 100 * income) : 0;
    return {
      limit, deducted, income, used,
      carried: interest + carried - deducted,
      losses: losses - used + Math.max(0, -income),
      bill: Math.max(0, income - used) * taxRate(r),
    };
  }

  /* Five years for one loan in one case. Interest is paid on the balance at the start of the year, in cash, and the
     loan is repaid at the end of the year. Cash may go below zero: that is money the company does not have. */
  function project(terms, c, company = COMPANY, rules = RULES, limited = true) {
    const t = { ...TERMS, ...terms }, rate = Math.max(t.base, t.floor) + t.spread;
    let debt = t.loan, cash = company.cash, before = company.sales;
    let carried = 0, losses = 0, freeLosses = 0;
    const years = [];
    for (let year = 1; year <= YEARS; year++) {
      const d = depth(year, c), planned = company.sales * (1 + company.growth / 100) ** year;
      const sales = planned * (1 - c.fall / 100 * d), margin = company.margin - c.lost * d;
      const ebitda = sales * margin / 100, equipment = sales * company.equipment / 100;
      const stock = (sales - before) * company.stock / 100;
      before = sales;

      const opening = debt, interest = opening * rate / 100, discount = t.loan * t.discount / 100 / YEARS;
      const wear = equipment + company.oldWear;
      const bill = tax({ ebitda, wear, interest: interest + discount, carried, losses, limited }, rules);
      const free = tax({ ebitda, wear, interest: interest + discount, losses: freeLosses, limited: false }, rules);
      ({ carried, losses } = bill); freeLosses = free.losses;

      const available = ebitda - bill.bill - equipment - stock;
      const repay = Math.min(opening, t.loan * t.repay / 100), needs = interest + repay;
      const left = available - needs;
      const spare = Math.max(0, Math.min(left, cash + left - company.cash));
      const extra = Math.min(spare * t.sweep / 100, opening - repay), dividend = spare * t.payout / 100;
      const start = cash;
      cash += left - extra - dividend;
      debt = opening - repay - extra;

      const value = Math.max(0, c.multiple * ebitda);
      years.push({
        year, sales, margin, ebitda, equipment, stock, wear, opening, interest, discount, rate,
        limit: bill.limit, deducted: bill.deducted, income: bill.income, carried, losses, tax: bill.bill, taxFree: free.bill,
        profit: ebitda - wear - interest - discount,
        available, repay, needs, left, extra, dividend, start, cash, debt, value,
        leverage: debt <= 0 ? 0 : ebitda > 0 ? debt / ebitda : Infinity,
        coverage: interest > 0 ? ebitda / interest : Infinity,
        fccr: needs > 0 ? (ebitda - equipment - bill.bill) / needs : Infinity,
        dscr: needs > 0 ? available / needs : Infinity,
        ltv: debt <= 0 ? 0 : value > 0 ? debt / value * 100 : Infinity,
        back: debt > 0 ? Math.min(100, value * (1 - SALE_COST / 100) / debt * 100) : 100,
      });
    }
    return years;
  }

  /* The debt test is set so that profit can fall by the cushion first, rounded down to a quarter turn. */
  const debtTest = (loan, company = COMPANY, tests = TESTS) => {
    const ebitda = company.sales * company.margin / 100;
    return Math.floor(loan / ebitda / (1 - tests.cushion / 100) * 4 + 1e-9) / 4;
  };
  const breaks = (y, level, tests = TESTS) => y.leverage > level + 1e-9 || y.fccr < tests.fccr - 1e-9;

  /* What a lender wants to know first: when a test breaks, when the cash is gone, and the worst reading of each. */
  function read(years, level, tests = TESTS) {
    const first = (test) => { const y = years.find(test); return y ? y.year : null; };
    const low = (key) => Math.min(...years.map((y) => y[key])), high = (key) => Math.max(...years.map((y) => y[key]));
    return {
      level, broken: first((y) => breaks(y, level, tests)), empty: first((y) => y.cash < -1e-9),
      cash: low("cash"), leverage: high("leverage"), coverage: low("coverage"), fccr: low("fccr"), dscr: low("dscr"),
      ltv: high("ltv"), back: low("back"),
      tax: years.reduce((s, y) => s + y.tax, 0), taxFree: years.reduce((s, y) => s + y.taxFree, 0),
    };
  }
  const run = (terms, c, company, rules, limited) => {
    const years = project(terms, c, company, rules, limited);
    return { years, ...read(years, debtTest(terms.loan, company)) };
  };

  /* How far EBITDA can fall below the plan, in one year, before each test breaks. The year's debt, interest, equipment
     and stock stay as planned; the tax bill moves. lines: the level at which each test counts as broken. */
  function falls(y, earlier, lines, terms, c = CASES.plan, rules = RULES) {
    const t = taxRate(rules), all = y.interest + y.discount + earlier;
    /* Cash before debt service, after tax, must equal `need`. Tax is the largest of three straight lines
       (nothing due, all interest deducted, interest capped), so the answer is the largest of three solutions. */
    const solve = (need) => Math.max(need, (need - t * (y.wear + all)) / (1 - t), (need - t * y.wear) / (1 - t * (1 - rules.limit / 100)));
    const at = {
      leverage: y.debt / lines.leverage,
      coverage: y.interest * lines.coverage,
      fccr: solve(lines.fccr * y.needs + y.equipment),
      dscr: solve(lines.dscr * y.needs + y.equipment + y.stock),
      ltv: y.debt / (c.multiple * lines.ltv / 100),
    };
    return Object.fromEntries(Object.entries(at).map(([k, v]) => [k, { ebitda: v, fall: (1 - v / y.ebitda) * 100 }]));
  }
  const lines = (loan, company = COMPANY, tests = TESTS) => ({ leverage: debtTest(loan, company, tests), coverage: 1, fccr: tests.fccr, dscr: 1, ltv: 100 });

  /* The largest number from low to high that passes. passes(low) must be true for an answer above low. */
  function most(passes, low, high) {
    if (passes(high)) return high;
    for (let i = 0; i < 60; i++) { const mid = (low + high) / 2; if (passes(mid)) low = mid; else high = mid; }
    return low;
  }
  /* How far sales can fall before the cash is gone. The margin falls with them, in the same proportion as in the case. */
  const survives = (terms, c, company = COMPANY) => {
    const each = c.fall > 0 ? c.lost / c.fall : CASES.recession.lost / CASES.recession.fall;
    return most((fall) => project(terms, { ...c, years: c.years || CASES.recession.years, fall, lost: fall * each }, company).every((y) => y.cash >= 0), 0, 75);
  };
  /* The loan is sized on the recession. Two tests, and the smaller answer decides, rounded down to $5 million. */
  function size(terms = LOANS.ours, c = CASES.recession, company = COMPANY) {
    const cash = most((loan) => project({ ...terms, loan }, c, company).every((y) => y.cash >= company.cash), 1, 400);
    const value = most((loan) => project({ ...terms, loan }, c, company).every((y) => y.back >= 100 - 1e-9), 1, 400);
    return { cash, value, loan: Math.floor(Math.min(cash, value) / 5 + 1e-9) * 5 };
  }

  /* Where the money comes from and where it goes on the first day. */
  function deal(loan, terms = TERMS, company = COMPANY) {
    const ebitda = company.sales * company.margin / 100, price = ebitda * company.multiple, discount = loan * terms.discount / 100;
    const uses = price + company.costs + discount + company.cash;
    return { ebitda, price, costs: company.costs, discount, cash: company.cash, uses, loan, owners: uses - loan, turns: loan / ebitda, share: loan / price * 100 };
  }

  const present = (flows, rate) => flows.reduce((s, x, i) => s + x / (1 + rate) ** i, 0);
  /* The yearly return of a list of payments, one a year, the first one paid out. */
  function irr(flows) {
    let low = -0.99, high = 10;
    if (flows.slice(1).every((x) => x <= 0)) return -100;
    for (let i = 0; i < 200; i++) { const mid = (low + high) / 2; if (present(flows, mid) > 0) low = mid; else high = mid; }
    return low * 100;
  }
  /* What the owners earn a year if the plan holds and the company is sold after five years at the price paid. */
  function owners(terms, company = COMPANY) {
    const years = project(terms, CASES.plan, company), last = years[YEARS - 1], put = deal(terms.loan, { ...TERMS, ...terms }, company).owners;
    const flows = [-put, ...years.map((y) => y.dividend)];
    flows[YEARS] += last.value - last.debt + last.cash;
    return { put, flows, yearly: irr(flows) };
  }

  /* The lender's side, for each $100 of loan. chance: yearly chance of default. back: % of the loan that comes back. */
  function earn({ base, floor = TERMS.floor, spread, discount, life, chance, back, safe }) {
    const coupon = Math.max(base, floor) + spread, paid = 100 - discount;
    const flows = [-paid, ...Array.from({ length: life }, (_, i) => coupon + (i === life - 1 ? 100 : 0))];
    const yearly = irr(flows), share = 100 - back, loss = chance * share / 100;
    /* The same question as a tree: in each year the loan either pays, or fails at the year's end and returns `back`. */
    let alive = 1; const tree = [-paid];
    for (let i = 1; i <= life; i++) { const fails = alive * chance / 100; alive -= fails; tree.push(fails * back + alive * (coupon + (i === life ? 100 : 0))); }
    return {
      coupon, yearly, fromDiscount: yearly - coupon, loss, net: yearly - loss, over: yearly - loss - safe,
      breakEven: share > 0 ? (yearly - safe) / share * 100 : Infinity, toZero: share > 0 ? yearly / share * 100 : Infinity,
      good: yearly > safe ? share / ((yearly - safe) * life) : Infinity,
      best: coupon * life + discount, worst: paid, tree: irr(tree), sometime: (1 - (1 - chance / 100) ** life) * 100,
    };
  }
  /* A chance over several years, as the same chance in each year. */
  const each = (together, years) => (1 - (1 - together / 100) ** (1 / years)) * 100;

  return { YEARS, START, SALE_COST, COMPANY, RULES, TERMS, LOANS, TESTS, CASES, priceAt, taxRate, depth, tax, project, read, run, debtTest, breaks, lines, falls, most, survives, size, deal, irr, owners, earn, each };
})();
