"use strict";
/* The sums the pages do while you move a slider. The same sums are written in Python (lab/), and the tests compare the two. */
const Lab = (() => {
  /* Area under the bell curve to the left of x. A series near the middle, a fraction in the tails. */
  const normal = (x) => {
    const z = Math.abs(x);
    if (z > 38) return x > 0 ? 1 : 0;
    const d = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
    let tail;
    if (z < 3) { let term = z, sum = z; for (let k = 1; Math.abs(term) > 1e-18 * sum && k < 300; k++) { term *= (z * z) / (2 * k + 1); sum += term; } tail = 0.5 - d * sum; }
    else { let f = z; for (let k = 120; k > 0; k--) f = z + k / f; tail = d / f; }
    return x > 0 ? 1 - tail : tail;
  };
  /* The way back: the point with this share of the curve to its left. Halving the range 80 times is enough. */
  const point = (p) => { let a = -40, b = 40; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (normal(m) < p) a = m; else b = m; } return (a + b) / 2; };

  /* Random numbers that are the same on every visit for the same start number. */
  const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const bell = (roll) => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());

  /* Study 1. Chances of 0, 1, ... n failures. link 0: one by one. Above 0: one shared piece of luck moves every loan. */
  const choose = (n) => { const c = [1]; for (let k = 1; k <= n; k++) c.push((c[k - 1] * (n - k + 1)) / k); return c; };
  const binomial = (n, p, c = choose(n)) => c.map((x, k) => x * p ** k * (1 - p) ** (n - k));
  const share = (p, link) => { const at = point(p), a = Math.sqrt(link), b = Math.sqrt(1 - link); return (z) => normal((at + a * z) / b); };
  const failures = (n, p, link) => {
    const c = choose(n);
    if (link <= 0) return binomial(n, p, c);
    const out = new Array(n + 1).fill(0), fails = share(p, link);
    let all = 0;
    for (let z = -8; z <= 8.0001; z += 0.02) { const w = Math.exp((-z * z) / 2), one = binomial(n, fails(z), c); all += w; for (let k = 0; k <= n; k++) out[k] += w * one[k]; }
    return out.map((v) => v / all);
  };
  const beyond = (chances) => { const out = []; let sum = 0; for (let k = chances.length - 1; k >= 0; k--) { out[k] = sum; sum += chances[k]; } return out; };
  const ruleLink = (p) => { const w = (1 - Math.exp(-50 * p)) / (1 - Math.exp(-50)); return 0.12 * w + 0.24 * (1 - w); };
  /* Made-up years: how many of n loans fail in each. The same rolls are used for both stories. */
  const years = (many, n, p, link, seed) => {
    const roll = dice(seed * 7919), fails = share(p, link), alone = [], linked = [];
    for (let y = 0; y < many; y++) {
      const q = fails(bell(roll)); let a = 0, b = 0;
      for (let i = 0; i < n; i++) { const r = roll(); a += r < p; b += r < q; }
      alone.push(a); linked.push(b);
    }
    return { alone, linked };
  };

  /* Study 2. Years between falls of this size, if days follow the bell curve. */
  const fall = ({ mean, spread }, size) => normal((-size - mean) / spread);

  /* Study 3. The IRS rule for a sample: Rev. Proc. 2011-42, section 4.02(2)(c). */
  const allowed = (estimate, precision) => (precision <= 0.1 ? estimate : precision < 0.15 ? estimate - ((precision - 0.1) / 0.05) * precision * estimate : estimate * (1 - precision));
  const split = (values, edges) => { const g = [...edges, Infinity].map(() => []); for (const v of values) g[edges.filter((e) => Math.abs(v) >= e).length].push(v); return g; };
  const shareOut = (groups, n, fewest = 100) => {
    const large = groups.at(-1).length, small = groups.slice(0, -1), left = n - large, least = Math.min(fewest, Math.floor(left / small.length)), spare = left - least * small.length;
    const weight = small.map((g) => g.reduce((a, v) => a + Math.abs(v), 0)), all = weight.reduce((a, b) => a + b, 0), take = weight.map((w) => least + Math.floor((spare * w) / all));
    take[weight.indexOf(Math.max(...weight))] += left - take.reduce((a, b) => a + b, 0);
    return [...take, large];
  };
  /* Student's t, 95% one side, from the bell curve's point. Good to four digits for 60 degrees of freedom and more. */
  const sure = (sizes) => { const z = 1.6448536, df = sizes.reduce((a, b) => a + b, 0) - sizes.length; return Math.min(...sizes) >= 100 ? z : z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df); };
  const pick = (from, k, roll) => { const a = from.slice(); for (let i = 0; i < k; i++) { const j = i + Math.floor(roll() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, k); };
  /* One sample. A receipt is its dollars; a staff party is written as a negative number. */
  const sample = (groups, take, roll) => {
    let total = 0, squares = 0;
    groups.forEach((g, i) => {
      const k = take[i], x = (k === g.length ? g : pick(g, k, roll)).map((v) => (v < 0 ? -v : 0)), m = x.reduce((a, b) => a + b, 0) / k;
      total += g.length * m;
      if (k < g.length) squares += (g.length * (g.length - k) * x.reduce((a, v) => a + (v - m) ** 2, 0)) / (k - 1) / k;
    });
    const factor = sure(take.filter((k, i) => k < groups[i].length)), off = factor * Math.sqrt(squares), precision = off / total;
    return { estimate: total, low: total - off, high: total + off, precision, use: allowed(total, precision) };
  };

  /* Study 4. Of `cases`, a share `rate` is bad; the alarm rings for `caught` of those and `wrong` of the rest. */
  const alarm = (cases, { rate, caught, wrong }) => { const bad = cases * rate, hit = bad * caught, noise = (cases - bad) * wrong; return { hit, missed: bad - hit, noise, share: hit + noise ? hit / (hit + noise) : 0 }; };

  return { normal, point, dice, failures, beyond, ruleLink, years, fall, allowed, split, shareOut, sure, sample, alarm };
})();
