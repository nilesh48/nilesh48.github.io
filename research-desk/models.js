"use strict";
/* The sums behind the seven notes: numbers in, numbers out. Nothing here draws or reads the page. */
const Models = (() => {
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

  /* 1. Oil. Three outcomes, each with a price that 2026 already showed. */
  function oil({ open, attack }, f) { // open and attack are chances in percent
    const same = 100 - open - attack;
    if (same < 0) return null;
    const price = (open * f.open + same * f.now + attack * f.attack) / 100;
    const pump = f.pump + (price - f.today) / 42;           // 42 gallons in a barrel
    const inflation = (pump - f.pump) / f.pumpDec * f.gasWeight; // points on the yearly rate
    return { same, price, pump, inflation };
  }
  /* If only the open price and the attack price were possible: the chance of attack today's price implies. */
  const oilImplied = (f) => (f.today - f.open) / (f.attack - f.open);

  /* 2. Gas. The cost of one million British thermal units (MMBtu), landed in Europe. */
  function gas({ us, europe, ship }, f) {
    const fuel = us * f.feed, cost = fuel + f.chill + ship;
    const left = europe - cost;
    return { fuel, chill: f.chill, ship, cost, left, cargo: left * f.cargo, times: europe / us };
  }

  /* 3. Interest rates. The balanced-approach rule and the Taylor rule, as the Fed describes them,
     with the gap in output replaced by twice the gap in unemployment (Okun's rule of thumb). */
  const taylor = ({ inflation, unemployment, neutral }, f) =>
    neutral + inflation + 0.5 * (inflation - 2) + (f.normal - unemployment);
  const balanced = ({ inflation, unemployment, neutral }, f) =>
    neutral + inflation + 0.5 * (inflation - 2) + 2 * (f.normal - unemployment);

  /* 4. Gold. A straight line through the logarithm of the price and the real yield. */
  function pattern(rows) { // [[gold, yield], ...]
    const x = rows.map((r) => r[1]), y = rows.map((r) => Math.log(r[0])), mx = mean(x), my = mean(y);
    const slope = mean(x.map((v, i) => (v - mx) * (y[i] - my))) / mean(x.map((v) => (v - mx) ** 2));
    const start = my - slope * mx;
    const missed = mean(y.map((v, i) => (v - start - slope * x[i]) ** 2)), all = mean(y.map((v) => (v - my) ** 2));
    return { start, slope, fit: 1 - missed / all };
  }
  const patternPrice = (p, real) => Math.exp(p.start + p.slope * real);
  function steps(rows) { // the same line through the changes from one month to the next
    const d = rows.slice(1).map((r, i) => [r[1] - rows[i][1], Math.log(r[0] / rows[i][0])]);
    const mx = mean(d.map((v) => v[0])), my = mean(d.map((v) => v[1]));
    return mean(d.map((v) => (v[0] - mx) * (v[1] - my))) / mean(d.map((v) => (v[0] - mx) ** 2));
  }

  function stepsFit(rows) { // how much of the monthly changes that line explains
    const d = rows.slice(1).map((r, i) => [r[1] - rows[i][1], Math.log(r[0] / rows[i][0])]);
    const mx = mean(d.map((v) => v[0])), my = mean(d.map((v) => v[1])), sum = (f) => d.reduce((a, v) => a + f(v[0] - mx, v[1] - my), 0);
    return sum((a, b) => a * b) ** 2 / (sum((a) => a * a) * sum((_, b) => b * b));
  }

  /* 5. Stocks. The index is sales for one index share, times the part kept as profit, times the price of a dollar of profit. */
  const index = ({ margin, multiple }, f) => f.sales * (margin / 100) * multiple;

  /* 6. The buyout, year by year, in billions of dollars. */
  function buyout({ growth, savings, multiple, years, stock = true }, f) {
    let debt = f.debt;
    const rows = [];
    for (let t = 1; t <= years; t++) {
      const up = (1 + growth / 100) ** t;
      const earned = f.profit * up + savings * (t === 1 ? 0.5 : 1);
      const staff = stock ? f.staff * up : 0;
      const interest = debt * f.rate;
      const cap = Math.max(0, 0.3 * (earned - staff));      // section 163(j)
      const allowed = Math.min(interest, cap);
      const tax = Math.max(0, earned - staff - f.wear - allowed) * f.tax;
      const free = earned - staff - interest - tax - f.build;
      debt -= free;
      rows.push({ t, earned, staff, interest, lost: interest - allowed, tax, build: f.build, free, debt });
    }
    const last = f.profit * (1 + growth / 100) ** years + savings;
    const value = last * multiple, owners = value - debt;
    return { rows, value, owners, times: owners / f.equity, yearly: owners > 0 ? ((owners / f.equity) ** (1 / years) - 1) * 100 : -100 };
  }
  /* What the owners' shares, and the whole company, must be worth for a given return. The years may end part of the way through one. */
  function buyoutNeeds(target, choice, f) {
    const whole = Math.ceil(choice.years), { rows } = buyout({ ...choice, years: whole }, f), before = whole > 1 ? rows.at(-2).debt : f.debt;
    const owners = f.equity * (1 + target / 100) ** choice.years, debt = before + (rows.at(-1).debt - before) * (choice.years - whole + 1);
    return { owners, company: owners + debt };
  }

  /* 7. Startups. What a winner must sell for so that the whole basket earns the return. */
  const startup = ({ price, target, years, odds }, f) =>
    price * (1 + target / 100) ** years / (1 - f.dilution) / (odds / 100);

  return { oil, oilImplied, gas, taylor, balanced, pattern, patternPrice, steps, stepsFit, index, buyout, buyoutNeeds, startup, mean };
})();
