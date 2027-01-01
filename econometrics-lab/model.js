"use strict";
/* The sums the pages do while you move a slider. The larger estimates are made in Python (lab/) and arrive in data.js. */
const Lab = (() => {
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

  /* Area under the bell curve to the left of x. Good to about 15 digits: a series near the middle, a fraction in the tails. */
  const normal = (x) => {
    const z = Math.abs(x);
    if (z > 38) return x > 0 ? 1 : 0;
    const d = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
    let tail;
    if (z < 5) { let term = z, sum = z; for (let k = 1; Math.abs(term) > 1e-18 * sum && k < 300; k++) { term *= (z * z) / (2 * k + 1); sum += term; } tail = 0.5 - d * sum; }
    else { let f = z; for (let k = 60; k > 0; k--) f = z + k / f; tail = d / f; }
    return x > 0 ? 1 - tail : tail;
  };

  /* Study 1. Price, tax and packs now; the tax rises by `more`; shops pass all of it on; `response` is the percent change in packs for 1% on the price. */
  const tax = ({ price, tax: now, packs }, { more, response }) => {
    const sold = packs * ((price + more) / price) ** response;
    return { price: price + more, packs: sold, before: now * packs, after: (now + more) * sold, fewer: 1 - sold / packs };
  };
  /* How many places show a break at least as large as this one. */
  const rank = (states, who) => Object.values(states).filter((s) => s.after / s.before >= states[who].after / states[who].before - 1e-12).length;

  /* Study 2. The chance of a recession a year later, and a range from redrawn histories. */
  const chance = ([a, b], spread) => normal(a + b * spread);
  const range = (draws, spread) => { const p = draws.map((d) => chance(d, spread)).sort((a, b) => a - b), at = (q) => p[Math.floor(p.length * q)]; return [at(0.05), at(0.95)]; };
  const count = (ym) => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1;
  /* A recession counts as called only if the alarm came before it began.
     stated [[month, chance]], spells [[first, last]], known: the last month with a recession mark. */
  const record = (stated, spells, known, cut) => {
    const list = stated.map(([m, p]) => [count(m), p]), runs = [], ends = spells.map((s) => s.map(count)), from = list[0][0];
    const calls = ends.filter(([a]) => a >= from).map(([a, b]) => { const top = Math.max(...list.filter(([m]) => m >= a - 6 && m <= Math.min(b, a + 11)).map(([, p]) => p)); return { from: a, top, called: top >= cut }; });
    for (const [m, p] of list) {
      if (p < cut || m > count(known)) continue;
      if (runs.length && m <= runs.at(-1)[1] + 7) runs.at(-1)[1] = m; else runs.push([m, m]);
    }
    return { calls, wrong: runs.filter(([a, b]) => !ends.some(([s, e]) => a - 6 <= e && s <= b + 12)) };
  };

  /* Study 3. Average a year with the Newey and West error, which knows that neighboring months are related. */
  const average = (v, lags = 12) => {
    const m = mean(v), e = v.map((x) => x - m), n = v.length;
    let total = e.reduce((a, x) => a + x * x, 0) / n;
    for (let k = 1; k <= Math.min(lags, n - 1); k++) { let s = 0; for (let i = k; i < n; i++) s += e[i] * e[i - k]; total += (2 * (1 - k / (lags + 1)) * s) / n; }
    return { yearly: 12 * m, error: 12 * Math.sqrt(Math.max(total, 0) / n), months: n };
  };
  const risk = (v) => { const m = mean(v); return Math.sqrt((12 * v.reduce((a, x) => a + (x - m) ** 2, 0)) / (v.length - 1)); };
  const split = ({ start, values }, year) => { const cut = (year + 1 - +start.slice(0, 4)) * 12 - (+start.slice(5, 7) - 1); return [values.slice(0, cut), values.slice(cut)]; };
  const yearsNeeded = (edge, risky) => (((1.959964 + 0.841621) * risky) / edge) ** 2;

  return { mean, normal, tax, rank, chance, range, record, average, risk, split, yearsNeeded };
})();
