"use strict";
/* Joins the sums to the page: the charts, the sliders and the sentences that answer them. */
(() => {
  const { el } = Chart, $ = (id) => document.getElementById(id), L = DATA.loans, C = DATA.crash, R = DATA.receipts, A = DATA.alarm, page = document.body.dataset.note;
  const pct = (d) => (v) => F.plain(v, d) + "%", count = (v) => F.plain(v), log = Math.log10;
  /* Large numbers of years in words: 19 million, 2,800, 97. */
  const rough = (x) => { const k = 10 ** Math.max(0, Math.floor(log(x)) - 1); return Math.round(x / k) * k; };
  const big = (x) => (x >= 1e15 ? "more than a million billion" : x >= 1e12 ? `${count(rough(x / 1e12))} trillion` : x >= 1e9 ? `${count(rough(x / 1e9))} billion` : x >= 1e6 ? `${count(rough(x / 1e6))} million` : count(x >= 1000 ? rough(x) : x));
  const once = (chance) => (chance > 0.5 ? `in ${F.plain(100 * chance)} of 100 years` : 1 / chance < 9.5 ? `once in ${F.plain(1 / chance, 1)} years` : `once in ${big(1 / chance)} years`);

  /* The charts */
  const loans = () => {
    const names = L.rates.map((_, i) => String(L.first + i)), at = (y) => y - L.first;
    return {
      names, says: "Share of business loans that US banks wrote off each year, 1985 to 2025. It moves between 0.2% and 2.3%, with waves around 1991, 2002 and 2009. Gray bands are recessions.", bands: L.bands,
      lines: [{ name: "If loans failed one by one", brief: "One by one", kind: "model", values: L.rates.map(() => L.average), at: at(2015), side: "middle" }, { name: "Written off", kind: "fact", values: L.rates, at: at(2009), side: "start" }],
      ticks: [1990, 2000, 2010, 2020].map((y) => ({ i: at(y), text: String(y) })), bottom: 0, top: 2.5, steps: [0, 0.5, 1, 1.5, 2, 2.5], write: pct(1), exact: pct(2),
    };
  };
  const tail = ({ fail, link, cushion }) => {
    const most = 30, low = -7, keep = (v) => v.slice(0, most + 1).map((c) => (c > 1e-30 ? log(c) : null)), alone = Lab.beyond(Lab.failures(100, fail, 0)), linked = Lab.beyond(Lab.failures(100, fail, link));
    const a = keep(alone), b = keep(linked), end = a.findLastIndex((v) => v >= low);
    return {
      alone, linked,
      spec: {
        names: a.map((_, k) => `More than ${k} of 100 fail`), says: "How often more than a number of loans fail in one year, for loans that fail one by one and for linked loans. The linked line falls much more slowly.",
        lines: [{ name: "One by one", kind: "other", values: a, at: Math.max(1, Math.round(end * 0.6)), side: "end", below: true }, { name: "Linked", kind: "model", values: b, at: Math.min(most - 3, 18), side: "start" }],
        events: [{ i: cushion, text: "Your cushion" }], ticks: [0, 10, 20, 30].map((i) => ({ i, text: i ? String(i) : "0 failures" })), bottom: low, top: 0, steps: [-6, -4, -2, 0], write: (v) => (v === 0 ? "always" : `1 in ${count(10 ** -v)}`), exact: (v) => `1 in ${big(Math.max(1, 10 ** -v))}`,
      },
    };
  };
  const story = ({ alone, linked }, cushion) => {
    const top = Math.max(20, Math.ceil((Math.max(...linked, ...alone) + 1) / 10) * 10), worst = linked.indexOf(Math.max(...linked));
    return {
      names: linked.map((_, i) => `Year ${i + 1}`), says: "Failures in each of 50 made-up years. The linked line has quiet years and a few very bad ones.",
      lines: [{ name: "One by one", kind: "other", values: alone }, { name: "Linked", kind: "model", values: linked, at: worst, side: worst > 35 ? "end" : "start" }], levels: [{ at: cushion, name: `Cushion: ${cushion} failures`, brief: "Cushion" }],
      ticks: [0, 9, 19, 29, 39, 49].map((i) => ({ i, text: i ? String(i + 1) : "Year 1" })), bottom: 0, top, steps: Array.from({ length: top / 10 + 1 }, (_, i) => i * 10), write: count,
    };
  };
  const crash = (size) => {
    const low = -2, bell = C.sizes.map((s) => log(Lab.fall(C, s) * C.days)), times = (v) => (v < 0.01 ? "almost no" : F.plain(v, v < 0.095 ? 2 : v < 9.5 ? 1 : 0));
    return {
      names: C.sizes.map((s) => `Falls of ${F.plain(s, 2)}% or more`), says: "Number of days with a fall of at least each size, 1926 to 2026. The real line falls slowly to 4 days at 10%. The bell curve drops under one hundredth of a day at 5.25%.",
      lines: [{ name: "The bell curve", brief: "Bell curve", kind: "model", values: bell, at: 12, side: "end", below: true }, { name: "Real days", kind: "fact", values: C.counts.map(log), at: 20, side: "start" }],
      events: size ? [{ i: Math.min(40, (size - 1) * 4), text: `−${F.plain(size, 1)}%` }] : [], ticks: [1, 3, 5, 7, 9, 11].map((s) => ({ i: (s - 1) * 4, text: `−${s}%` })), bottom: low, top: 4, steps: [-2, -1, 0, 1, 2, 3, 4], write: (v) => String(F.plain(10 ** v, v < 0 ? -v : 0)), exact: (v) => `${times(10 ** v)} days`,
    };
  };
  const limit = (kind, share) => {
    const values = C.limits[kind][share], top = Math.ceil((Math.max(...values) + 2) / 10) * 10, step = top > 30 ? 10 : 5, fair = 252 * share;
    return {
      names: values.map((_, i) => String(C.first + i)), says: `How many days a year went past the limit, ${C.first} to 2026, with a line at the number that the limit promises.`,
      lines: [{ name: "Days past the limit", kind: "fact", values }], levels: [{ at: fair, name: `Promised: about ${F.plain(fair, share < 0.05 ? 1 : 0)} a year`, brief: "Promised", i: 30 }],
      ticks: [1940, 1960, 1980, 2000, 2020].map((y) => ({ i: y - C.first, text: String(y) })), bottom: 0, top, steps: Array.from({ length: top / step + 1 }, (_, i) => i * step), write: count,
    };
  };
  const alarm = (share = A.stolen / (A.stolen + A.false)) => {
    const n = Math.round(100 * share);
    return { says: `Of 100 alarms, ${n} are real and ${100 - n} are false.`, squares: [{ many: n, kind: "fact", name: `${n} real: a stolen identity` }, { many: 100 - n, kind: "model", name: `${100 - n} false: an honest person` }] };
  };
  const receipts = (kind, read) => ({
    names: R.read.map((n) => `${count(n)} receipts read`), says: "Margin of error by number of receipts read. Chosen by size, it reaches 10% at about 770 receipts. Picked blindly, at about 2,740.",
    lines: [{ name: "Picked blindly", kind: "other", values: R.plain, at: 20, side: "start" }, { name: "Chosen by size", kind: "model", values: R.size, at: 24, side: "start", below: true }],
    levels: [{ at: 10, name: "10%: the IRS accepts the estimate", brief: "IRS line: 10%", i: 42, below: true }], dot: kind ? { i: (read - 200) / 50, at: R[kind][(read - 200) / 50] } : undefined,
    ticks: [200, 1000, 2000, 3000].map((n) => ({ i: (n - 200) / 50, text: count(n) })), bottom: 0, top: 50, steps: [0, 10, 20, 30, 40, 50], write: pct(0), exact: pct(1),
  });
  const draws = (list) => {
    const k = (v) => v / 1000, missed = list.map((s) => s.low > R.party), low = list.map((s) => k(s.low)), high = list.map((s) => k(s.high)), bottom = Math.max(0, Math.floor(Math.min(...low) / 50) * 50), top = Math.ceil(Math.max(...high) / 50) * 50;
    return {
      names: list.map((_, i) => `Sample ${i + 1}`), says: "Forty samples of the same receipts. Each line runs from the low limit to the high limit, with a dot at the estimate. The dashed line is the truth.", lines: [],
      spans: { kind: missed.map((m) => (m ? "bad" : "model")), low, high, at: list.map((s) => k(s.estimate)) }, levels: [{ at: k(R.party), name: "The truth", left: true }],
      ticks: [0, 9, 19, 29, 39].map((i) => ({ i, text: i ? String(i + 1) : "Sample 1" })), bottom, top, steps: Array.from({ length: Math.round((top - bottom) / 50) + 1 }, (_, i) => bottom + i * 50).filter((_, i) => top - bottom <= 300 || i % 2 === 0), write: (v) => `$${count(v)}k`, exact: (v) => F.money(1000 * v),
    };
  };
  const CHARTS = { loans, crash: () => crash(), alarm: () => alarm(), receipts: () => receipts() };

  const drawn = new Map(), draw = (place, spec) => { drawn.set(place, spec); Chart.draw(place, spec); };
  if ($("chart")) draw($("chart"), CHARTS[page]());
  const minis = () => { for (const m of document.querySelectorAll("[data-mini]")) Chart.draw(m, CHARTS[m.dataset.mini](), true); };
  minis();
  const again = () => { for (const [place, spec] of drawn) Chart.draw(place, spec); minis(); };
  let wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; again(); } });
  addEventListener("beforeprint", again);

  /* The answers. Each gets the values of its own controls. */
  const fill = (place, says, more, bars, ...rest) => place.replaceChildren(el("p", "headline", says), el("p", "", more), ...(bars ? [Chart.bars(bars.map(([name, value, kind, text]) => ({ name, value, kind, says: text })))] : []), ...rest);
  const groups = Lab.split(R.values, R.edges), whole = [R.values];
  const TOOLS = {
    pool(v, out) {
      const fail = v.fail / 100, { alone, linked, spec } = tail({ ...v, fail }), a = alone[v.cushion], b = linked[v.cushion], times = b / a, rule = Lab.ruleLink(fail);
      draw($("pool-chart"), spec);
      fill(out, v.link === 0 ? `More than ${v.cushion} fail ${once(a)}` : `Linked: ${once(b)}. One by one: ${once(a)}`,
        v.link === 0 ? "With a link of zero the two stories are the same." : times > 1.05 ? `That is how often more than ${v.cushion} of the 100 loans fail. The average, ${F.plain(100 * fail, fail * 100 % 1 ? 1 : 0)} failures a year, is the same in both stories.` : "With a cushion this thin, the link hardly matters. It is the rare, very bad years that change.",
        null, el("p", "", `Bank rules set a link of ${F.plain(rule, 2)} for a loan with this chance of failing. US write-offs since 1985 point to about ${F.plain(L.measured, 2)}.`));
    },
    story(v, out) {
      const y = Lab.years(50, 100, 0.03, v["story-link"], v.story), worst = (l) => Math.max(...l), past = (l) => l.filter((k) => k > 15).length, sum = (l) => l.reduce((a, b) => a + b, 0) / l.length;
      draw($("story-chart"), story(y, 15));
      fill(out, `Worst year: ${worst(y.linked)} failures when linked, ${worst(y.alone)} one by one`, past(y.linked) ? `The cushion of 15 broke in ${past(y.linked)} of these 50 years.` : "The cushion of 15 held in all 50 years. That is how it looks most of the time, and why people relax.",
        [["Average year, one by one", sum(y.alone), "other", F.plain(sum(y.alone), 1)], ["Average year, linked", sum(y.linked), "model", F.plain(sum(y.linked), 1)]], el("p", "", "Everything here is made up by the computer, with a 3% chance of failing for each loan."));
    },
    fall(v, out) {
      const [, n, last] = C.falls.find(([s]) => s === v.size), bell = 1 / Lab.fall(C, v.size) / 252;
      draw($("fall-chart"), crash(v.size));
      fill(out, n === 1 ? "It happened once in a century" : `It happened on ${count(n)} days`, `The last time was ${F.day(`${last.slice(0, 4)}-${last.slice(4, 6)}-${last.slice(6)}`)}.`, null,
        el("p", "", bell < 1 ? `The bell curve expects ${count(C.days * Lab.fall(C, v.size))} such days in the same hundred years${n < C.days * Lab.fall(C, v.size) ? ", which is too many. Real markets have more quiet days as well as more wild ones." : "."}` : `The bell curve expects one in ${big(bell)} years${bell > 1.4e10 ? ". The universe is about 14 billion years old." : "."}`));
    },
    limit(v, out) {
      const values = C.limits[v.kind][v.share], total = values.reduce((a, b) => a + b, 0), days = C.traded.reduce((a, b) => a + b, 0), worst = Math.max(...values), red = values.filter((n) => n >= 10).length;
      draw($("limit-chart"), limit(v.kind, +v.share));
      fill(out, `It broke on ${F.plain(100 * total / days, 1)}% of days. It promised ${F.plain(100 * v.share)}%.`, { steady: "One risk for all time is too careful in calm years and blind in a crisis.", recent: "Following recent days helps in a crisis. But the bell curve still makes the limit too narrow.", shape: "Recent risk, with the shape of the days that really came. This is close to the promise." }[v.kind],
        [["Days past the limit", total, "fact", count(total)], ["Days promised", v.share * days, "other", count(v.share * days)]],
        el("p", "", `The worst year was ${C.first + values.indexOf(worst)}, with ${worst} breaks.${v.share === "0.01" ? ` US bank rules give a model their highest penalty at 10 breaks in 250 days. ${red ? `That happened in ${red} of these ${values.length} years.` : "That never happened here."}` : ""}`));
    },
    bayes(v, out) {
      const r = Lab.alarm(1e6, { rate: v.rate / 1000, caught: v.caught / 100, wrong: v.wrong / 100 });
      draw($("bayes-chart"), { ...alarm(r.share) });
      fill(out, r.hit + r.noise < 1 ? "The alarm never rings" : `${F.plain(100 * r.share)} of 100 alarms are real`, "Here is what happens to one million returns.",
        [["Fake, and stopped", r.hit, "fact", count(r.hit)], ["Honest, but stopped", r.noise, "model", count(r.noise)], ["Fake, and missed", r.missed, "other", count(r.missed)]],
        el("p", "", r.share < 0.5 ? "The alarm is wrong more often than it is right, because honest returns are so many." : "Most alarms are real now. See which slider did it: fewer false alarms do more than a better catch."));
    },
    worth(v, out) {
      const cost = v.cost * A.false, net = A.saved - cost, b = (x) => `$${F.plain(Math.abs(x) / 1e9, 1)} billion`;
      fill(out, net >= 0 ? `Worth it: ${b(net)} ahead` : `Not worth it: ${b(net)} behind`, `The filters stopped ${b(A.saved)} in false refunds, and held up about ${F.plain(A.false / 1e6, 2)} million honest people.`,
        [["Refunds not paid to thieves", A.saved, "fact", b(A.saved)], ["Cost to honest people", cost, "model", b(cost)]], el("p", "", `The two are equal at about ${F.money(A.saved / A.false, -2)} for each false alarm. This is an average: the weakest filter may still cost more than it saves.`));
    },
    draws(v, out) {
      const size = v.how === "size", g = size ? groups : whole, take = size ? Lab.shareOut(groups, v.read) : [v.read], list = Array.from({ length: 40 }, (_, i) => Lab.sample(g, take, Lab.dice(1000 * (i + 1) + v.read))), covered = list.filter((s) => s.low <= R.party).length, passed = list.filter((s) => s.precision <= 0.1).length;
      const mean = (f) => list.reduce((a, s) => a + f(s), 0) / list.length, use = mean((s) => s.use);
      draw($("draws-chart"), draws(list));
      fill(out, passed === 40 ? "All 40 samples are good enough" : passed ? `${passed} of 40 samples are good enough` : "None of the 40 samples is good enough", `Good enough means a margin of 10% or less. The margin here is ${F.plain(100 * mean((s) => s.precision))}% on average.`,
        [["True cost of staff parties", R.party, "fact", F.money(R.party)], ["The IRS would accept, on average", use, "model", F.money(use)]],
        el("p", "", `The low limit was below the truth in ${covered} of 40 samples. The method promises 95 of 100, so one or two misses are normal. They are red.`));
    },
    rule(v, out) {
      const p = v.margin / 100, use = Lab.allowed(v.estimate, p), low = v.estimate * (1 - p);
      fill(out, `${F.money(use)} may go on the tax return`, p <= 0.1 ? "The margin is 10% or less, so the estimate itself counts." : p < 0.15 ? "The margin is between 10% and 15%, so the number slides from the estimate down to the low limit." : "The margin is 15% or more, so only the low limit counts.",
        [["Your estimate", v.estimate, "other", F.money(v.estimate)], ["Low limit", low, "other", F.money(low)], ["Allowed", use, "model", F.money(use)]],
        el("p", "", `Moving this money from half deductible to fully deductible adds ${F.money(use / 2)} of deductions. At the 21% corporate rate that is ${F.money(use / 2 * 0.21)} less tax. A wider margin cost the company ${F.money((v.estimate - use) / 2 * 0.21)}.`));
    },
  };
  const SAY = { percent: (v) => `${F.plain(v)}%`, percent1: (v) => `${F.plain(v, 1)}%`, percent2: (v) => `${F.plain(v, 2)}%`, down: (v) => `\u2212${F.plain(v, 1)}%`, two: (v) => F.plain(v, 2), plain: (v) => F.plain(v), dollars: (v) => F.money(v), ofthousand: (v) => `${F.plain(v, 1)} in 1,000`, number: (v) => `No. ${v}` };

  for (const desk of document.querySelectorAll("[data-tool]")) {
    const inputs = [...desk.querySelectorAll("input, select")], start = inputs.map((i) => i.value), out = desk.querySelector(".answer");
    const show = () => {
      for (const i of inputs) if (i.type === "range") { const text = SAY[i.dataset.kind](+i.value); $(`${i.id}-says`).textContent = text; i.setAttribute("aria-valuetext", text); }
      TOOLS[desk.dataset.tool](Object.fromEntries(inputs.map((i) => [i.id, i.type === "range" ? +i.value : i.value])), out);
    };
    for (const i of inputs) i.addEventListener("input", show);
    desk.querySelector("button").addEventListener("click", () => { inputs.forEach((i, k) => { i.value = start[k]; }); show(); });
    show();
  }
})();
