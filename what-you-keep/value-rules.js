// The calculation, the sentences and the picture behind "What is future money
// worth today?". Nothing here reads or changes the page.
//
// One rule holds it all together, for n periods at a rate of i each:
//   end = today x growth + payment x stream
// growth is what 1 becomes, (1 + i)^n. stream is what 1 paid each period becomes.
// A payment counts as negative when it is paid to you.
//
// Sources, all read on December 31, 2026:
//   Present value, nominal and real rates   OMB Circular A-94, Appendix A
//   Stated rate = period rate x periods     12 CFR part 1026, Appendix J(b)(1)
//   Effective rate (annual yield)           12 CFR part 1030, Appendix A
"use strict";

const Value = (() => {
  const { money, percent, number } = Format;
  const WORD = { 1: "year", 4: "quarter", 12: "month" };
  // The box that each question fills in, so the page hides it.
  const FIELD = { today: "today", later: "end", payment: "payment", rate: "rate", years: "years" };
  // The highest yearly rate, the longest time and the largest amount that an
  // answer may have.
  const TOP_RATE = 10, TOP_YEARS = 200, TOP_AMOUNT = 1e12;

  // One example for each question. All amounts are invented.
  const plain = { today: 0, payment: 0, end: 0, years: 5, rate: 6, often: 12, way: "in", when: "end", kind: "stated", inflation: 3 };
  const EXAMPLES = {
    today: { ...plain, way: "out", payment: 400, end: 20000, rate: 9, story: "The example: a private loan pays you $400 a month for 5 years, then $20,000. What is that worth now, if you want 9% a year?" },
    later: { ...plain, today: 10000, payment: 400, story: "The example: you have $10,000 and add $400 a month for 5 years. The money grows 6% a year." },
    payment: { ...plain, today: 10000, end: 100000, years: 10, story: "The example: you have $10,000 and want $100,000 in 10 years. How much must you add each month, at 6% a year?" },
    rate: { ...plain, way: "out", often: 4, today: 95000, payment: 2000, end: 100000, story: "The example: you pay $95,000 for part of a fund. It pays you $2,000 a quarter for 5 years, then $100,000. What do you earn a year?" },
    years: { ...plain, today: 10000, payment: 500, end: 50000, story: "The example: you have $10,000 and add $500 a month at 6% a year. When do you have $50,000?" },
  };
  const START = { find: "today", ...EXAMPLES.today };
  // A fund's holding with no market price: payouts, then a sale.
  const FUND = { ...plain, find: "today", way: "out", often: 4, payment: 2000, end: 100000, rate: 10 };

  // ------------------------------------------------------- writing numbers

  // As many decimals as the number needs, and no more.
  const trim = (n, most) => number(n, Math.abs(n) < 1e15 ? (String(Number(n.toFixed(most))).split(".")[1] || "").length : 0);
  const rateText = (fraction, most = 4) => `${trim(fraction * 100, most)}%`;
  const cents = (n) => money(Math.abs(n) < 0.005 ? 0 : n, 2);
  // Whole dollars in sentences, with cents only for small amounts.
  const about = (n) => (Math.abs(n) < 1000 && Math.abs(n - Math.round(n)) > 0.004 ? money(n, 2) : money(Math.abs(n) < 0.5 ? 0 : n));
  const typed = (n) => money(n, Math.abs(n - Math.round(n)) > 0.004 ? 2 : 0);
  const count = (n, word, most = 2) => `${trim(n, most)} ${word}${Math.abs(n - 1) < 1e-9 ? "" : "s"}`;
  // 27 months as "2 years and 3 months".
  function span(periods, m) {
    const k = Math.round(periods), years = Math.floor(k / m), rest = k % m;
    return [years && count(years, "year"), rest && count(rest, WORD[m])].filter(Boolean).join(" and ") || `0 ${WORD[m]}s`;
  }

  // ------------------------------------------------------------ calculation

  // A yearly rate for one period, and back again.
  const perPeriod = (yearly, m, kind) => (kind === "stated" ? yearly / m : Math.pow(1 + yearly, 1 / m) - 1);
  const perYear = (i, m, kind) => (kind === "stated" ? i * m : Math.pow(1 + i, m) - 1);
  // What 1 paid each period is worth today.
  const annuity = (i, n, early) => (i === 0 ? n : ((1 - Math.pow(1 + i, -n)) / i) * (early ? 1 + i : 1));

  // The rate for one period at which both sides agree, or null. The gap only
  // rises as the rate rises, so there is at most one. Above zero it is measured
  // at today's value, and below zero at the end, so that nothing overflows.
  function findRate({ today, pay, end, n, early }, most) {
    const gap = (i) => (i >= 0 ? today + pay * annuity(i, n, early) - end * Math.pow(1 + i, -n) : Finance.future({ present: today, payment: pay, rate: i, periods: n, early }) - end);
    if (Math.abs(gap(0)) < 1e-9 * (Math.abs(today) + Math.abs(end) + 1)) return today > 0 || pay > 0 ? 0 : null;
    let low = -0.999999, high = most;
    if (gap(low) >= 0 || gap(high) <= 0) return null;
    for (let k = 0; k < 100; k += 1) {
      const middle = (low + high) / 2;
      if (gap(middle) < 0) low = middle; else high = middle;
    }
    return (low + high) / 2;
  }

  // How many periods it takes, or null when it never gets there. With interest,
  // the payments act like one amount, "lump", that earns exactly one payment a
  // period.
  function findPeriods({ today, pay, end, i, early }) {
    if (i === 0) return pay === 0 || (end - today) / pay < 0 ? null : (end - today) / pay;
    const lump = (pay * (early ? 1 + i : 1)) / i, n = Math.log((end + lump) / (today + lump)) / Math.log1p(i);
    return Number.isFinite(n) && n > -1e-9 ? Math.max(0, n) : null;
  }

  // Payments that are paid in full before the money runs out.
  function lasts({ today, pay, i, early }) {
    let left = today, paid = 0;
    while (paid < TOP_YEARS * 12) {
      left = early ? (left + pay) * (1 + i) : left * (1 + i) + pay;
      if (left < -1e-9) break;
      paid += 1;
    }
    return paid;
  }

  // Payments need whole periods: 5.3 years is not a whole number of months.
  function unfit({ find, years, often, payment }) {
    const n = years * often, step = often === 1 ? 1 : 4;
    if (find === "years" || (payment === 0 && find !== "payment") || Math.abs(n - Math.round(n)) < 0.001) return "";
    const near = [Math.floor(years * step) / step, Math.ceil(years * step) / step].filter((y) => y > 0).map((y) => trim(y, 2));
    return `${count(years, "year")} is ${count(n, WORD[often])}. Use whole ${WORD[often]}s, like ${near.join(" or ")} years.`;
  }

  // Everything the page needs to know. "stopped" is a heading, a sentence and a
  // short answer for questions that have no number.
  function solve(s) {
    const m = s.often, early = s.when === "start", sign = s.way === "in" ? 1 : -1, r = { ...s, m, early, sign, word: WORD[m], pay: sign * s.payment, stopped: null };
    r.i = perPeriod(s.rate / 100, m, s.kind);
    r.n = s.years * m;
    if (s.payment > 0 || s.find === "payment") r.n = Math.round(r.n);
    const at = `at ${rateText(s.rate / 100)} a year`;
    const alone = () => about(Finance.future({ present: s.today, payment: 0, rate: r.i, periods: r.n }));

    if (s.find === "today") {
      r.today = Finance.present({ future: s.end, payment: r.pay, rate: r.i, periods: r.n, early });
      if (r.today < -0.005) r.stopped = ["You need nothing today.", `The payments alone grow to ${about(r.pay * Finance.stream(r.i, r.n, early))} ${at}. You want ${about(s.end)}.`, "$0"];
    } else if (s.find === "later") {
      r.end = Finance.future({ present: s.today, payment: r.pay, rate: r.i, periods: r.n, early });
      const paid = r.end < -0.005 ? lasts(r) : 0;
      if (r.end < -0.005) r.stopped = ["The money runs out too soon.", `${about(s.today)} ${at} is enough for ${count(paid, "full payment")} of ${typed(s.payment)}, which is ${span(paid, m)}. You asked for ${span(r.n, m)}.`, "$0"];
    } else if (s.find === "payment") {
      r.payment = (sign * (s.end - s.today * Finance.growth(r.i, r.n))) / Finance.stream(r.i, r.n, early);
      r.pay = sign * r.payment;
      if (r.payment < 0.005) r.stopped = sign > 0
        ? ["No payment is needed.", `${about(s.today)} alone grows to ${alone()} ${at}. You want ${about(s.end)}.`, "$0"]
        : ["Nothing can be paid out.", `${about(s.today)} grows to ${alone()} ${at}, and you want ${about(s.end)} at the end.`, "$0"];
    } else if (s.find === "rate") {
      const [put, back] = totals(r);
      r.i = findRate(r, perPeriod(TOP_RATE, m, s.kind));
      if (r.i !== null) r.rate = perYear(r.i, m, s.kind) * 100;
      else if (put === 0) r.stopped = ["There is no rate to find.", "Nothing goes in yet. Type an amount today, or payments added by you."];
      else if (back === 0) r.stopped = ["There is no rate to find.", "Nothing comes back, so all of the money is lost."];
      else if (back > put) r.stopped = [`The yearly rate is above ${percent(TOP_RATE * 100, 0)}.`, `You put in ${about(put)} and get back ${about(back)}. This page looks no further.`, `> ${percent(TOP_RATE * 100, 0)}`];
      else r.stopped = ["Almost all of the money is lost.", `You put in ${about(put)} and get back ${about(back)}. That is close to a loss of 100% a year.`, percent(-100, 0)];
    } else {
      r.n = findPeriods(r);
      const rising = s.end > s.today;
      if (r.n === null || r.n > TOP_YEARS * m) r.stopped = [r.n === null ? "It never gets there." : `It takes more than ${TOP_YEARS} years.`,
        r.n !== null ? `At that pace, ${about(s.today)} takes too long to become ${about(s.end)}.`
          : r.pay === 0 ? (rising ? (s.today === 0 ? "There is no money to grow." : "At 0% a year, with no payments, the amount never changes.") : `${about(s.today)} is already more than ${about(s.end)}, and nothing is taken out.`)
            : sign > 0 ? `${about(s.today)} is already more than ${about(s.end)}, and it only grows.`
              : rising ? `Each payment takes out at least what the money earns, so ${about(s.today)} never grows to ${about(s.end)}.` : `The money earns at least what each payment takes out, so ${about(s.today)} never falls to ${about(s.end)}.`];
      else {
        // Payments come whole, so the goal is reached with the next full one.
        r.exact = r.n;
        if (r.pay !== 0) r.n = Math.ceil(r.n - 1e-9);
        r.years = r.n / m;
      }
    }
    if (r.stopped) return r;
    r.at = (k) => Finance.future({ present: r.today, payment: r.pay, rate: r.i, periods: k, early });
    [r.put, r.back] = totals(r);
    r.growth = r.back - r.put;
    if (Math.max(r.today, r.end, r.put, r.back) > TOP_AMOUNT) r.stopped = ["This goes above $1 trillion.", "The page stops there. Use a smaller amount, a lower rate or fewer years.", "> $1 trillion"];
    return r;
  }
  // A loss is told as an effective rate: in one year, nobody can lose more than
  // 100%. The stated rate, 12 times a month's loss, can go below that.
  const told = (r) => (r.rate < 0 ? "effective" : r.kind);
  const totals = (r) => [r.today + (r.pay > 0 ? r.pay * r.n : 0), r.end + (r.pay < 0 ? -r.pay * r.n : 0)];

  // -------------------------------------------------------------- sentences

  function answer(r) {
    const { find, sign, years, payment, today, end, word } = r, time = count(years, "year"), rate = `${rateText(r.rate / 100)} a year`;
    const pays = payment > 0, edge = r.early ? "start" : "end";
    const income = pays && sign < 0;
    if (find === "today") {
      const what = income ? `${typed(payment)} a ${word} for ${time}${end > 0 ? `, then ${typed(end)},` : ""} is ${about(r.back)} in all.` : `${typed(end)} comes only after ${time}.`;
      if (pays && sign > 0) return [`You need ${about(today)} today.`, `Then add ${typed(payment)} a ${word} for ${time}. At ${rate}, that makes ${typed(end)}.`];
      return [`It is worth ${about(today)} today.`, r.rate > 0 ? `${what} You must wait for that money, and money you have now can grow ${rate}. So it is worth less today.` : `${what} At 0% a year, waiting costs nothing.`];
    }
    if (find === "later") return income
      ? [`${about(end)} is left after ${time}.`, `You take out ${about(payment * r.n)} in all. What stays in keeps growing ${rate}.`]
      : [`It will be ${about(end)} in ${time}.`, `You put in ${about(r.put)} in all. Growth at ${rate} adds ${about(r.growth)}.`];
    if (find === "payment") return sign > 0
      ? [`Add ${about(payment)} at the ${edge} of each ${word}.`, `You put in ${about(r.put)} in all. Growth at ${rate} adds the other ${about(r.growth)}.`]
      : [`You can take out ${about(payment)} at the ${edge} of each ${word}.`, `That lasts ${time}${end > 0 ? ` and leaves ${typed(end)}` : ""}. You get back ${about(r.back)} in all.`];
    if (find === "rate") return [r.rate > 0 ? `You earn ${percent(r.rate, 2)} a year.` : r.rate < 0 ? `You lose ${percent(-100 * perYear(r.i, r.m, "effective"), 2)} a year.` : "You get your money back and earn nothing.",
      `You put in ${about(r.put)}${pays && sign > 0 ? " in all" : ""} and get back ${about(r.back)}${income ? " in all" : ""}.`];
    if (r.n < 1e-9) return ["You are already there.", `The amount today is ${typed(today)}, and that is the amount you want.`];
    const last = r.n, before = `After ${count(last - 1, word)}`, then = `after ${count(last, word)}`;
    return [`It takes ${pays ? span(last, r.m) : count(years, "year", 1)}.`, !pays ? `${typed(today)} grows into ${typed(end)} at ${rate}.`
      : end > today ? `${before} you have ${about(r.at(last - 1))}, and ${then} you have ${about(r.at(last))}.` : `${before} ${about(r.at(last - 1))} is left. The next payment takes it to ${typed(end)} or less.`];
  }

  // What one more or one less point of yearly rate would do.
  function nearby(r) {
    if (!["today", "later", "payment"].includes(r.find)) return "";
    const other = (points) => {
      const o = r.rate + points < 0 ? null : solve({ ...r, rate: r.rate + points });
      return o && !o.stopped ? `at ${rateText(o.rate / 100)} a year it is ${about(o[{ today: "today", later: "end", payment: "payment" }[r.find]])}` : "";
    };
    const both = [other(-1), other(1)].filter(Boolean).join(", and ");
    return both && `The rate matters: ${both}.`;
  }

  function figures(r) {
    const { find, sign } = r, income = r.pay < 0 || (r.pay === 0 && find === "today"), kind = told(r), other = kind === "stated" ? "effective" : "stated";
    const all = income ? ["You get back, in all", about(r.back)] : ["You put in, in all", about(r.put)], growth = r.growth < -0.004 ? ["Loss", about(-r.growth)] : ["Growth", about(r.growth)];
    if (find === "today") return [[r.pay > 0 ? "Needed today" : "Worth today", about(r.today)], all, growth];
    if (find === "later") return [[r.pay < 0 ? "Left at the end" : "Worth later", about(r.end)], all, growth];
    if (find === "payment") return [[`Each ${r.word}`, about(r.payment)], all, growth];
    const rate = (way) => percent(100 * perYear(r.i, r.m, way), 2);
    if (find === "rate") return r.m === 1 ? [["Yearly rate", rate(kind)], growth] : [[`Yearly rate, ${kind}`, rate(kind)], [`The same, ${other}`, rate(other)], growth];
    if (r.pay === 0) return [["Years", trim(r.years, 1)], ["Amount today", about(r.today)], growth];
    return [["Years", trim(r.years, 2)], [sign > 0 ? "Payments to make" : "Payments you get", number(r.n)], ...(sign > 0 ? [["You put in, in all", about(r.put)]] : [])];
  }

  // What prices do to the answer.
  function inflation(r) {
    const p = r.inflation / 100, effective = perYear(r.i, r.m, "effective"), real = (1 + effective) / (1 + p) - 1, prices = Math.pow(1 + p, r.years);
    const [what, amount] = r.end >= 0.005 ? [`the ${about(r.end)} at the end`, r.end] : [`the last ${typed(r.payment)} payment`, r.payment];
    const buys = `If prices rise ${rateText(p)} a year, ${what} will buy what ${about(amount / prices)} buys today.`;
    const own = `${effective < 0 ? "shrinks" : "grows"} ${rateText(Math.abs(effective), 2)} a year${r.kind === "stated" && r.m > 1 ? " (the effective rate)" : ""}`;
    return `${buys} The money ${own}. After inflation, that is a real rate of ${rateText(real, 2)} a year.`;
  }

  // ------------------------------------------------------------ step by step

  // The formula for this question, with small raised letters.
  function formula(r) {
    const one = "(1\u00a0+\u00a0i)", g = [one, power("n")], start = r.early ? ` × ${one}` : "", sign = r.pay > 0 || (r.find === "payment" && r.sign > 0) ? 1 : -1, none = r.payment === 0;
    if (r.find === "today") return ["today = end ÷ ", ...g, ...(none ? [] : [sign > 0 ? " − " : " + ", "payment × (1 − 1 ÷ ", ...g, ") ÷ i", start])];
    if (r.find === "later") return ["end = today × ", ...g, ...(none ? [] : [sign > 0 ? " + " : " − ", "payment × (", ...g, " − 1) ÷ i", start])];
    if (r.find === "payment") return ["payment = ", ...(sign > 0 ? ["(end − today × ", ...g, ")"] : ["(today × ", ...g, " − end)"]), " × i ÷ (", ...g, " − 1)", r.early ? ` ÷ ${one}` : ""];
    if (r.find === "rate") return none ? ["i = (end ÷ today)", power("1 ÷ n"), " − 1"] : ["today × ", ...g, sign > 0 ? " + " : " − ", "payment × (", ...g, " − 1) ÷ i", start, " = end"];
    return none ? [`n = ln(end ÷ today) ÷ ln${one}`] : ["n = ln((end ", sign > 0 ? "+" : "−", " L) ÷ (today ", sign > 0 ? "+" : "−", ` L)) ÷ ln${one},  where L = payment ÷ i`, start];
  }

  // All the numbers behind a table, in one line. It goes along when the table is copied.
  function inputs(r) {
    const { today, payment, end, n, m, word, early, pay, rate, years, kind } = r;
    const paid = pay === 0 ? "No payments." : `Payments: ${cents(payment)} ${pay > 0 ? "added by you" : "paid to you"} at the ${early ? "start" : "end"} of each ${word}, ${trim(n, 0)} in all.`;
    // With whole payments, the last one can pass the goal.
    const goal = r.find === "years" && pay !== 0 ? `Goal: ${cents(end)}. Amount after ${count(years, "year")}: ${cents(r.at(n))}.` : `Amount at the end: ${cents(end)}, after ${count(years, "year")}.`;
    return `Amount today: ${cents(today)}. ${paid} ${goal} Yearly rate: ${rateText(rate / 100)}${m > 1 ? `, ${kind}, counted every ${word}` : ""}.`;
  }

  // Every step with the visitor's own numbers: what it is, the math, the result.
  function steps(r) {
    const { m, i, n, word, find, today, end, payment, early, pay } = r, rows = [], kind = find === "rate" ? told(r) : r.kind;
    const add = (what, sum, result) => rows.push([what, sum, result]);
    const one = rateText(i, 6), grows = `(1 ${i < 0 ? "−" : "+"} ${rateText(Math.abs(i), 6)})`, g = Finance.growth(i, n), s = Finance.stream(i, n, early), a = annuity(i, n, early), start = early && i !== 0 ? ` × ${trim(1 + i, 8)}` : "";
    const G = trim(g, 6), join = pay > 0 ? "+" : "−", yearly = r.rate / 100, whole = trim(n, 4);
    if (find !== "rate") add(`Rate for one ${word}`, m === 1 ? "the yearly rate itself" : kind === "stated" ? `${rateText(yearly)} ÷ ${m}` : `${trim(1 + yearly, 6)}^(1 ÷ ${m}) − 1`, one);
    if (find !== "years") add(`Number of ${word}s`, m === 1 ? "as typed" : `${trim(r.years, 4)} × ${m}`, whole);
    if (find === "rate") add(`Rate for one ${word}`, payment === 0 ? `(${typed(end)} ÷ ${typed(today)})^(1 ÷ ${whole}) − 1` : "found by trying rates until the lines below agree", one);
    if (find !== "years") add("What $1 grows to", `${grows}^${whole}`, G);
    // What the payments become by the end, and what they are worth today.
    const later = i === 0 ? `${typed(payment)} × ${whole}` : `${typed(payment)} × (${G} − 1) ÷ ${one}${start}`;
    const now = i === 0 ? `${typed(payment)} × ${whole}` : `${typed(payment)} × (1 − 1 ÷ ${G}) ÷ ${one}${start}`;
    if (find === "today") {
      if (end > 0 || payment === 0) add("The end amount, today", `${typed(end)} ÷ ${G}`, cents(end / g));
      if (payment > 0) add("All payments, today", now, cents(payment * a));
      if (payment > 0 && end > 0) add(pay > 0 ? "Needed today" : "Worth today", `${cents(end / g)} ${pay > 0 ? "−" : "+"} ${cents(payment * a)}`, cents(today));
    } else if (find === "later" || find === "rate") {
      if (today > 0 || payment === 0) add("The amount today, at the end", `${typed(today)} × ${G}`, cents(today * g));
      if (payment > 0) add("All payments, at the end", later, cents(payment * s));
      if (payment > 0 && today > 0) add(find === "rate" ? "Together, the amount at the end" : r.pay < 0 ? "Left at the end" : "Worth later", `${cents(today * g)} ${join} ${cents(payment * s)}`, cents(end));
      if (find === "rate") add(m === 1 ? "Yearly rate" : `Yearly rate, ${kind}`, m === 1 ? "the rate for one year" : kind === "stated" ? `${one} × ${m}` : `${grows}^${m} − 1`, percent(100 * perYear(i, m, kind), 4));
    } else if (find === "payment") {
      const up = pay > 0, need = Math.abs(end - today * g);
      add("The amount today, at the end", `${typed(today)} × ${G}`, cents(today * g));
      add(up ? "What the payments must make" : "What can be paid out, at the end", up ? `${typed(end)} − ${cents(today * g)}` : `${cents(today * g)} − ${typed(end)}`, cents(need));
      add(`What $1 a ${word} grows to`, i === 0 ? whole : `(${G} − 1) ÷ ${one}${start}`, trim(s, 6));
      add("Each payment", `${cents(need)} ÷ ${trim(s, 6)}`, cents(payment));
    } else {
      const lump = (payment * (early ? 1 + i : 1)) / i, ratio = payment === 0 ? end / today : (end + Math.sign(pay) * lump) / (today + Math.sign(pay) * lump);
      if (i === 0) add(`Number of ${word}s`, `(${typed(Math.max(end, today))} − ${typed(Math.min(end, today))}) ÷ ${typed(payment)}`, trim(r.exact, 2));
      else {
        if (payment > 0) add("L, the amount that earns one payment", `${typed(payment)} ÷ ${one}${start}`, typed(lump));
        const over = (amount) => `${typed(amount)} ${join} ${typed(lump)}`;
        add("How many times it must grow", payment === 0 ? `${typed(end)} ÷ ${typed(today)}` : `(${over(end)}) ÷ (${over(today)})`, trim(ratio, 6));
        add(`Number of ${word}s`, `ln(${trim(ratio, 6)}) ÷ ln(${trim(1 + i, 8)})`, trim(r.exact, 2));
      }
      if (payment > 0) add(`Whole ${word}s`, "rounded up", whole);
      if (m > 1) add("Years", `${payment > 0 ? whole : trim(r.exact, 2)} ÷ ${m}`, trim(r.years, 2));
    }
    return rows;
  }
  // Writes a^b with a raised b. Screen readers hear "to the power of".
  // A short pair of brackets, like (1 + 0.75%), never breaks over two lines.
  const raised = (sum) => sum.replace(/\(1 [+−÷] [\d.,%]+\)/g, (pair) => pair.replace(/ /g, "\u00a0")).split(/(\^(?:\([^)]*\)|[\d.,]+))/).filter(Boolean).map((part) => (part[0] === "^" ? power(part.slice(1).replace(/^\((.*)\)$/, "$1")) : part));
  const power = (text) => ["sup", {}, ["span", { class: "sr" }, " to the power of "], text];
  const stepTable = (rows) => rows.map(([what, sum, result], k) => ["tr", k === rows.length - 1 ? { class: "sum" } : {}, ["th", { scope: "row" }, what], ["td", {}, ...raised(sum)], ["td", { class: "n" }, result]]);

  // One row a year: what was there, what it earned, what was paid, what is left.
  // Growth is taken from the rounded amounts, so every row and the last line add
  // up exactly as they are shown.
  function yearRows(r) {
    const rows = [], total = Math.ceil(r.n / r.m - 1e-9), cent = (n) => Math.round(n * 100) / 100;
    for (let y = 1; y <= total; y += 1) {
      const from = (y - 1) * r.m, to = Math.min(y * r.m, r.n), start = cent(r.at(from)), end = cent(r.at(to)), paid = cent(r.pay * (to - from));
      rows.push({ name: to < y * r.m - 1e-9 ? trim(to / r.m, 2) : String(y), start, growth: cent(end - start - paid), paid, end });
    }
    return rows;
  }
  function yearTable(r) {
    const rows = yearRows(r), cell = (n) => ["td", { class: "n" }, cents(n)], sum = (key) => rows.reduce((all, row) => all + row[key], 0);
    return [...rows.map((row) => ["tr", {}, ["th", { scope: "row" }, row.name], cell(row.start), cell(row.growth), cell(row.paid), cell(row.end)]),
      ["tr", { class: "sum" }, ["th", { scope: "row" }, "All"], cell(r.today), cell(sum("growth")), cell(sum("paid")), cell(rows.length ? rows[rows.length - 1].end : r.today)]];
  }

  // ---------------------------------------------------------------- picture

  const place = (share) => `${share.toFixed(2)}%`;
  const px = (n) => String(Math.round(n * 10) / 10);
  const TOP = 26, ROOM = 172, HEIGHT = TOP + ROOM + 30;

  // The amount over time, and under it what was put in.
  function picture(r) {
    if (r.stopped || r.n <= 0) return [];
    const total = r.n, dots = r.pay === 0 ? 120 : Math.min(120, total);
    const ks = Array.from({ length: dots + 1 }, (_, j) => (r.pay === 0 ? (total * j) / dots : Math.round((total * j) / dots)));
    const last = r.at(total), put = r.today + r.pay * total, saves = r.pay > 0;
    const most = Math.max(r.today, last, saves ? put : 0) || 1, y = (amount) => TOP + ROOM * (1 - Math.max(0, amount) / most);
    const line = (value) => ks.map((k, j) => `${j ? "L" : "M"}${px((1000 * k) / total)} ${px((1000 * (y(value(k)) - TOP)) / ROOM)}`).join("");
    const text = (x, at, words, side) => ["text", { x, y: px(at), class: side }, words];
    const shapes = [], years = total / r.m, whole = count(years, "year"), step = [1, 2, 5, 10, 20, 25, 50].find((s) => years / s <= 5) || 100;
    const balance = line(r.at), stretched = (...inside) => ["svg", { x: "0", y: String(TOP), width: "100%", height: String(ROOM), viewBox: "0 0 1000 1000", preserveAspectRatio: "none" }, ...inside];
    shapes.push(stretched(["path", { d: `${balance}L1000 1000L0 1000Z`, class: "area" }]));
    for (let t = step; t < years - 1e-9; t += step) {
      const at = (100 * t) / years;
      shapes.push(["line", { x1: place(at), x2: place(at), y1: String(TOP), y2: String(TOP + ROOM), class: "grid" }]);
      // Leave room for the last label, even on a phone.
      if (at > 14 && at < 97 - 2.05 * whole.length) shapes.push(text(place(at), HEIGHT - 8, String(t), "middle"));
    }
    const path = (d, kind) => ["path", { d, class: kind, "vector-effect": "non-scaling-stroke" }];
    shapes.push(stretched(...(saves ? [path(line((k) => r.today + r.pay * k), "line other")] : []), path(balance, "line")));
    shapes.push(["line", { x1: "0", x2: "100%", y1: String(TOP + ROOM), y2: String(TOP + ROOM), class: "axis" }]);
    // The names stay on the side the line does not cross, if there is room.
    const rises = last > r.today, room = (amount) => TOP + ROOM - y(amount) > 26;
    const name = (x, amount, words, above, side) => { if (above || room(amount)) shapes.push(text(x, y(amount) + (above ? -9 : 20), words, `${side} strong`)); };
    name("0", r.today, `${about(r.today)} today`, !rises, "start");
    name("100%", last, about(last), rises, "end");
    // The gray line climbs to the right, so its name hangs lower where it is steep.
    const low = y(put) + 20 + 0.3 * (y(r.today) - y(put));
    if (saves && low < TOP + ROOM - 6) shapes.push(text("100%", low, `${about(put)} put in`, "end ink"));
    shapes.push(text("0", HEIGHT - 8, "Today", "start"), text("100%", HEIGHT - 8, whole, "end"));
    return shapes;
  }
  const pictureName = (r) => (r.pay >= 0 ? `How the amount ${r.at(r.n) < r.today - 0.004 ? "falls" : "grows"}` : `${r.at(r.n) > r.today ? "The amount" : "What is left"}, while the payments are made`);
  function pictureLabel(r) {
    if (r.stopped) return "No picture: the question has no answer.";
    return `The amount over time: ${about(r.today)} today and ${about(r.at(r.n))} after ${r.pay === 0 ? count(r.years, "year", 1) : span(r.n, r.m)}${r.pay > 0 ? `, of which ${about(r.put)} was put in` : ""}. The table Year by year has every year.`;
  }
  // What the pointer reads: the nearest period.
  function read(r, share) {
    if (r.stopped || !r.n || share < 0 || share > 1) return null;
    const k = r.pay === 0 ? r.n * share : Math.round(r.n * share);
    return { at: k / r.n, title: r.pay === 0 ? `After ${count(Math.round((10 * k) / r.m) / 10, "year", 1)}` : k ? `After ${span(k, r.m)}` : "Today", text: `${about(r.at(k))}${r.pay > 0 ? `, ${about(r.today + r.pay * k)} put in` : ""}` };
  }

  // ------------------------------------------ yearly rates and fair value

  // The same yearly rate, read in the two ways.
  function ways(r) {
    const { m, word } = r, yearly = r.rate / 100, year = rateText(yearly);
    const stated = yearly / m, effective = Math.pow(1 + yearly, 1 / m) - 1;
    const row = (name, a, b) => ["tr", {}, ["th", { scope: "row" }, name], ["td", { class: "n" }, ...[a].flat()], ["td", { class: "n" }, ...[b].flat()]];
    return [
      row(`Rate for one ${word}`, [rateText(stated), ["span", { class: "small" }, `${year} ÷ ${m}`]], [rateText(effective), ["span", { class: "small" }, ...raised(`${trim(1 + yearly, 4)}^(1 ÷ ${m}) − 1`)]]),
      row("$100 after one year", cents(100 * Math.pow(1 + stated, m)), cents(100 * (1 + yearly))),
      row("The same rate, said the other way", `${rateText(Math.pow(1 + stated, m) - 1, 2)} effective`, `${rateText(effective * m, 2)} stated`),
      row("Where you see it", "APR (loans)", "APY (savings)"),
    ];
  }
  const waysText = (r) => `The table takes ${rateText(r.rate / 100)} a year, counted ${{ 1: "once a year, so both ways give the same", 4: "every quarter", 12: "every month" }[r.m]}.`;

  // The same payouts at three rates.
  function fundRows() {
    return [8, 10, 12].map((rate) => {
      const r = solve({ ...FUND, rate }), sale = r.end / Finance.growth(r.i, r.n);
      return ["tr", rate === FUND.rate ? { class: "you" } : {}, ["th", { scope: "row" }, `${rate}%`], ...[r.today - sale, sale, r.today].map((n) => ["td", { class: "n" }, money(n)])];
    });
  }

  // -------------------------------------------------------- the whole page

  function view(state) {
    const r = solve(state), [headline, detail] = r.stopped || answer(r), on = !r.stopped;
    const shown = on ? figures(r) : [["Answer", r.stopped[2] || "None"]];
    // The table of the two meanings keeps its last rate when there is none, or
    // when the stated rate is so low that it cannot be read as an effective one.
    const known = r.i !== null && r.rate > -100;
    const note = on ? nearby(r) : "", rows = on ? steps(r) : [];
    const texts = { headline, detail, note, peek: headline, "picture-name": on ? pictureName(r) : "", "inflation-words": on ? inflation(r) : "", "steps-hint": `i is the rate for one ${r.word}, and n is the number of ${r.word}s.` };
    [0, 1, 2].forEach((k) => { const [name, value] = shown[k] || ["", ""]; Object.assign(texts, { [`name-${k}`]: name, [`figure-${k}`]: value }); });
    if (known) texts["ways-text"] = waysText(r);
    return {
      result: r, texts,
      parts: { balance: picture(r), "step-rows": stepTable(rows), formula: on ? formula(r) : [], "year-rows": on && r.n > 0 ? yearTable(r) : [], ...(known ? { "way-rows": ways(r) } : {}), "fund-rows": fundRows() },
      hidden: {
        note: !note, "figure-box-1": !shown[1], "figure-box-2": !shown[2], "picture-box": !on || r.n <= 0, "real-box": !on, "steps-box": !on, "years-box": !on || r.n <= 0, "put-key": !(r.pay > 0),
        ...Object.fromEntries(Object.values(FIELD).map((name) => [`field-${name}`, FIELD[state.find] === name])),
      },
      labels: { balance: pictureLabel(r) },
      about: on ? inputs(r) : "",
    };
  }

  return { EXAMPLES, START, FUND, FIELD, trim, solve, unfit, steps, yearRows, read, view };
})();
