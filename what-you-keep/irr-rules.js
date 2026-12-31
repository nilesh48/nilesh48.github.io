// The calculation, the sentences and the pictures behind "What was the return?".
//
// Nothing here reads or changes the page. view() takes what the visitor typed
// and returns every text, table and picture that depends on it.
//
// Sources, all read on December 31, 2026:
//   Present value and IRR   OMB Circular A-94, Appendix A and Appendix B
//   Years of 365 days       Microsoft Support, XIRR function
"use strict";

const Irr = (() => {
  const { money, percent, number, times } = Format;
  const AMOUNT = { min: 0, max: 10000000000, places: 2, unit: "$" };
  const MOST_ROWS = 200;
  const DAY = 86400000;
  const HIGHEST = 10000; // Finance.rates looks from -99.99% up to this, 1,000,000%

  // The four ready examples. Every name is invented. A row is a date, the money
  // in and the money out. "held" is what the investor still owns, and its date.
  const quarter = (date) => [date, 0, 500];
  const EXAMPLES = {
    bdc: {
      story: "A BDC (business development company) is a fund that lends to smaller companies. Many trade like any share. Tansyfield Lending is invented: 1,000 shares bought at $20.00, paid $0.50 a share each quarter, sold at $19.20. The payments alone are 10% a year. The lower price at the end takes some of that back.",
      rows: [["2024-01-16", 20000, 0], ...["2024-03-28", "2024-06-28", "2024-09-30", "2024-12-31", "2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"].map(quarter), ["2026-01-15", 0, 19200]],
      held: null,
    },
    fund: {
      story: "Orrisdale Credit Fund is invented. Like most private funds, it asks for the money in parts (capital calls) and pays it back in parts (distributions). The value today is the fund's own estimate of what is left.",
      rows: [["2022-03-15", 100000, 0], ["2022-11-01", 75000, 0], ["2023-06-15", 50000, 0], ["2023-12-15", 0, 18000], ["2024-06-28", 0, 32000], ["2024-12-16", 0, 45000], ["2025-06-30", 0, 60000], ["2025-12-15", 0, 40000]],
      held: { date: "2026-09-30", amount: 128000 },
    },
    single: {
      story: "Part of a small private company, bought once and sold once. It doubled in five years.",
      rows: [["2021-06-30", 500000, 0], ["2026-06-30", 0, 1000000]],
      held: null,
    },
    two: {
      story: "A gravel pit is bought, sells its gravel, and must then be cleaned up. The clean-up is money in again, after the money out.",
      rows: [["2021-01-01", 100000, 0], ["2022-01-01", 0, 240000], ["2023-01-01", 143000, 0]],
      held: null,
    },
  };
  const row = ([date, paid, received]) => ({ date, in: paid, out: received });
  const example = (name) => ({ story: EXAMPLES[name].story, rows: EXAMPLES[name].rows.map(row), held: EXAMPLES[name].held });
  const START = { ...example("bdc"), rate: 8, pick: 0, a: { back: 130000, years: 1 }, b: { back: 200000, years: 5 } };

  // ---------------------------------------------------------------- reading

  // A real day as "2026-12-31", or null. February 30 is not a day.
  function day(year, month, date) {
    const made = new Date(Date.UTC(year, month - 1, date));
    if (year < 1900 || year > 2199 || made.getUTCMonth() !== month - 1 || made.getUTCDate() !== date) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
  }
  // Takes 2026-12-31 or 12/31/2026.
  function readDate(text) {
    const typed = String(text).trim();
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed), us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(typed);
    if (iso) return day(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return us ? day(Number(us[3]), Number(us[1]), Number(us[2])) : null;
  }
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function inWords(date) {
    const [year, month, d] = date.split("-").map(Number);
    return `${MONTHS[month - 1]} ${d}, ${year}`;
  }

  // Rows pasted from a spreadsheet: a date, a tab or a comma, and an amount.
  // Money in is negative, as spreadsheets expect for IRR. (1,000) also means
  // -1,000. If one line cannot be read, nothing is taken.
  function readRows(text) {
    const lines = String(text).split(/\r?\n/).map((line, i) => ({ line: line.trim(), n: i + 1 })).filter(({ line }) => line !== "");
    const heading = lines.length > 1 && !/\d/.test(lines[0].line);
    if (heading) lines.shift();
    if (!lines.length) return { ok: false, message: "There is nothing to read yet. Put one payment on each line: a date, a comma, and an amount." };
    if (lines.length > MOST_ROWS) return { ok: false, message: `This page takes up to ${MOST_ROWS} rows. You pasted ${number(lines.length)}.` };
    const rows = [];
    let extra = false;
    for (const { line, n } of lines) {
      const cut = line.includes("\t") ? line.indexOf("\t") : line.indexOf(",");
      if (cut < 0) return { ok: false, message: `Line ${n} has no tab or comma between the date and the amount. Nothing was changed.` };
      const [first, ...cells] = line.includes("\t") ? line.split("\t") : [line.slice(0, cut), line.slice(cut + 1)];
      const date = readDate(first);
      if (!date) return { ok: false, message: `Line ${n}: "${first.trim()}" is not a date this page can read. Use 12/31/2026 or 2026-12-31. Nothing was changed.` };
      const cell = cells[0].trim().replace(/^"(.*)"$/, "$1").trim();
      const typed = cell.replace(/^\((.*)\)$/, "-$1");
      const got = Format.read(typed, { ...AMOUNT, min: -AMOUNT.max });
      if (!got.ok) return { ok: false, message: `Line ${n}: "${cell}" is not an amount this page can use. Write it like -20000 or 1,250.50. Nothing was changed.` };
      extra = extra || cells.slice(1).some((other) => other.trim() !== "");
      rows.push({ date, in: got.value < 0 ? -got.value : 0, out: got.value > 0 ? got.value : 0 });
    }
    const all = rows.every((r) => r.in === 0) ? " No amount is negative, so all of it was read as money out. Put a minus sign before money in." : "";
    return { ok: true, rows, message: `${rows.length} ${rows.length === 1 ? "row" : "rows"} read.${heading ? " The heading line was skipped." : ""}${extra ? " Only the date and the first amount on each line were used." : ""}${all}` };
  }

  // ------------------------------------------------------------ calculation

  // Every rate, as a fraction, at which the money in and the money out are worth
  // the same. Money that moved on one day is netted first, and a day that nets
  // to zero is dropped, because it cannot change the answer.
  function rates(entries) {
    const days = new Map();
    for (const e of entries) days.set(e.date, (days.get(e.date) || 0) + e.out - e.in);
    const flows = Finance.fromDates([...days].map(([date, amount]) => ({ date, amount })).filter((f) => Math.abs(f.amount) > 1e-9));
    if (flows.length < 2) return [];
    const found = Finance.rates(flows);
    return found.length ? found : touching(flows);
  }
  // Rarely, the net present value only touches zero and turns back, so its sign
  // never changes. Then the rate where it comes within half a cent of zero counts.
  function touching(flows) {
    const f = (x) => Math.abs(Finance.worth(Math.exp(x) - 1, flows));
    const low = Math.log(0.05), step = 0.01, found = [];
    for (let i = 1; i < 800; i += 1) {
      const x = low + i * step;
      if (!(f(x) <= f(x - step) && f(x) < f(x + step))) continue;
      let a = x - step, b = x + step;
      for (let k = 0; k < 100; k += 1) {
        const third = (b - a) / 3;
        if (f(a + third) < f(b - third)) b -= third; else a += third;
      }
      if (f((a + b) / 2) < 0.005) found.push(Math.exp((a + b) / 2) - 1);
    }
    return found;
  }

  // Everything the page needs to know about one list of payments.
  // rows: [{ date, in, out }]   held: { date, amount } or null   rate: percent
  function solve({ rows, held, rate }) {
    const entries = rows.filter((r) => r.in > 0 || r.out > 0).map((r) => ({ ...r, held: false }));
    if (held && held.amount > 0) entries.push({ date: held.date, in: 0, out: held.amount, held: true });
    entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const add = (list, key) => list.reduce((sum, e) => sum + e[key], 0);
    const paid = add(entries, "in"), received = add(entries.filter((e) => !e.held), "out"), value = held ? held.amount : 0;
    const result = { entries, rows, held, rate, paid, received, value, back: received + value, gain: received + value - paid, rates: [], loan: false };
    const last = entries.length - 1;
    result.days = last > 0 ? Math.round((Date.parse(entries[last].date) - Date.parse(entries[0].date)) / DAY) : 0;
    result.multiple = paid > 0 ? result.back / paid : null;
    if (paid === 0 && result.back === 0) result.kind = "empty";
    else if (paid === 0) result.kind = "nothing in";
    else if (result.back === 0) result.kind = held ? "lost" : "nothing out";
    else if (result.days === 0) result.kind = "one day";
    else {
      result.rates = rates(entries);
      result.kind = ["none", "one"][result.rates.length] || "many";
      const flows = flowsOf(entries), r = result.rates[0];
      // Money that only goes in and then only comes out always has one rate. If none
      // was found, it lies outside the range this page looks at.
      if (result.kind === "none" && ways(entries).length === 2) {
        result.kind = "beyond";
        result.above = (worth(entries, HIGHEST).net > 0) === (flows[0].amount < 0);
      }
      // When more yield makes the flows worth more, the investor borrowed.
      if (result.kind === "one") result.loan = flows.reduce((sum, f) => sum - f.at * f.amount / Math.pow(1 + r, f.at + 1), 0) > 0;
    }
    result.at = (fraction) => worth(entries, fraction);
    return result;
  }
  const flowsOf = (entries) => Finance.fromDates(entries.map((e) => ({ date: e.date, amount: e.out - e.in })));
  // Which way the money went, and how that changed: in, then out, then in again.
  function ways(entries) {
    const all = [];
    for (const f of flowsOf(entries)) {
      const way = f.amount < 0 ? "in" : "out";
      if (f.amount !== 0 && all[all.length - 1] !== way) all.push(way);
    }
    return all;
  }
  // What each side is worth on day one, at one yearly rate.
  function worth(entries, fraction) {
    const side = (key) => (entries.length ? Finance.worth(fraction, Finance.fromDates(entries.map((e) => ({ date: e.date, amount: e[key] })))) : 0);
    return { in: side("in"), out: side("out"), net: side("out") - side("in") };
  }

  // -------------------------------------------------------------- sentences

  // As many decimals as the number needs, and no more.
  const trim = (n, most) => number(n, Math.abs(n) < 1e15 ? (String(Number(n.toFixed(most))).split(".")[1] || "").length : 0);
  const yearly = (fraction) => percent(fraction * 100, Math.abs(fraction) >= 10 ? 0 : 1);
  const signed = (n) => (Math.abs(n) < 0.5 ? "$0" : money(n));
  function span(days) {
    if (days < 365) return `${days} ${days === 1 ? "day" : "days"}`;
    const years = trim(Math.round(days / 36.5) / 10, 1);
    return `${years} ${years === "1" ? "year" : "years"}`;
  }
  const list = (texts, word) => (texts.length < 2 ? texts.join("") : `${texts.slice(0, -1).join(", ")} ${word} ${texts[texts.length - 1]}`);

  const turns = (entries) => { const all = ways(entries); return all.length > 5 ? `${all.length - 1} times` : `more than once: first ${all.join(", then ")}`; };

  function answer(r) {
    const { kind, paid, received, value, gain } = r;
    const more = Math.abs(gain) < 0.005 ? "That is exactly what you put in." : `That is ${money(Math.abs(gain))} ${gain > 0 ? "more" : "less"} than you put in.`;
    const story = value > 0
      ? (received > 0 ? `You put in ${money(paid)}. You have received ${money(received)} and still own ${money(value)}. ${more}` : `You put in ${money(paid)}. It is worth ${money(value)} now. ${more}`)
      : `You put in ${money(paid)} and got back ${money(received)}${r.days ? ` over ${span(r.days)}` : ""}. ${more}`;
    if (kind === "empty") return ["Type at least one payment in and one payment out.", "Each row needs a date and an amount."];
    if (kind === "nothing in") return ["No money went in yet.", "A return compares what came back with what went in. Add a payment in."];
    if (kind === "nothing out") return ["Nothing has come back yet.", "Add money out, or type what the investment is worth today. Type 0 if it is worth nothing."];
    if (kind === "lost") return ["All of the money is lost.", `You put in ${money(paid)} and nothing came back. That is a yearly return of ${percent(-100, 0)}.`];
    if (kind === "one day") return ["All of the money moved on one day.", `${story} A yearly return needs at least two different dates.`];
    if (kind === "none") return ["No yearly rate fits these payments.", story];
    if (kind === "beyond") return [`The yearly rate is ${r.above ? "above 1,000,000%" : "below \u221299.99%"}.`, story];
    if (kind === "many") return [`${counted(r.rates.length)} yearly rates fit: ${list(r.rates.map(yearly), "and")}.`, story];
    const rate = r.rates[0];
    if (r.loan) return [`This works like a loan that costs ${yearly(rate)} a year.`, `The money came to you first and you paid later, so a lower rate is better. You received ${money(r.back)} and paid ${money(paid)}.`];
    if (Math.abs(gain) < 0.005) return ["You got your money back and earned nothing.", story];
    const [so, verb] = value > 0 ? ["So far you have ", rate > 0 ? "earned" : "lost"] : ["You ", rate > 0 ? "earned" : "lost"];
    return [`${so}${verb} ${yearly(Math.abs(rate))} a year.`, story];
  }

  const counted = (n) => ["Two", "Three", "Four", "Five"][n - 2] || number(n);

  // What to keep in mind about this answer, if anything.
  function caution(r) {
    if (r.kind === "many") {
      const two = r.rates.length === 2, odd = r.gain < 0 && r.rates.every((x) => x > 0) ? ` Here ${two ? "both rates are" : "every rate is"} above zero, even though more money went in than came out.` : "";
      return `Why ${counted(r.rates.length).toLowerCase()}? The money changed direction ${turns(r.entries)}. At ${two ? "both rates" : "each of these rates"} the two sides are equal, so ${two ? "neither" : "none of them"} is the one true return.${odd} Judge a deal like this by its net present value at a rate you choose, below.`;
    }
    if (r.kind === "none") return `The money changed direction ${turns(r.entries)}. That can leave no rate at which both sides are equal. Judge a deal like this by its net present value at a rate you choose, below.`;
    if (r.kind === "beyond") return "This page looks at rates from \u221299.99% to 1,000,000% a year. Here the multiple and the total gain say more than a yearly rate.";
    if (r.kind !== "one") return "";
    return [
      r.days < 365 ? "These dates cover less than a year. A yearly rate assumes the same pace for a full year, so the total gain says more here." : "",
      r.value > 0 ? "What you still own is an estimate until it is sold, so this return can still change." : "",
    ].filter(Boolean).join(" ");
  }

  function figures(r) {
    const rate = { one: () => yearly(r.rates[0]), many: () => (r.rates.length === 2 ? r.rates.map(yearly).join(" or ") : `${r.rates.length} answers`), lost: () => percent(-100, 0), beyond: () => (r.above ? "> 1,000,000%" : "< \u221299.99%") }[r.kind];
    return [rate ? rate() : "None", r.multiple === null ? "None" : times(r.multiple), signed(r.gain)];
  }
  // Funds report the multiple in two parts: what was paid out, and what is left.
  const parts = (r) => (r.value > 0 && r.paid > 0 ? `Paid out so far: ${times(r.received / r.paid)} (DPI). Still owned: ${times(r.value / r.paid)} (RVPI). Together: ${times(r.multiple)} (TVPI).` : "");

  function valueAt(r) {
    const { in: paid, out, net } = r.at(r.rate / 100), rate = `${trim(r.rate, 4)}%`;
    if (["empty", "nothing in", "nothing out", "lost"].includes(r.kind)) return "Once money has gone in and come out, this shows what both sides are worth on day one.";
    const start = `At ${rate} a year, the money out is worth ${money(out)} on day one. The money in is worth ${money(paid)}.`;
    if (Math.abs(net) < 0.5) return `${start} The two are the same, so the net present value (NPV) is $0. The investment earned ${rate}.`;
    // The invisible joiner keeps the minus sign and the number on one line.
    const above = net > 0;
    const so = r.kind === "one" && !r.loan ? `so the investment ${above ? "beat" : "did not reach"} ${rate}` : `so at ${rate} the money out is worth ${above ? "more" : "less"} than the money in`;
    return `${start} The difference, ${money(net).replace("\u2212", "\u2212\u2060")}, is the net present value (NPV). It is ${above ? "above" : "below"} zero, ${so}.`;
  }

  // --------------------------------------------------------------- the check

  // Each payment brought back to day one at the rate that was found. Money in has
  // a minus sign. A row with money both ways makes two lines.
  function check(r, pick) {
    const rate = r.rates[Math.min(pick, r.rates.length - 1)];
    if (rate === undefined) return { rate: null, lines: [], in: 0, out: 0 };
    const start = Date.parse(r.entries[0].date);
    const lines = r.entries.flatMap((e) => [-e.in, e.out].filter(Boolean).map((amount) => {
      const years = (Date.parse(e.date) - start) / DAY / 365, factor = Math.pow(1 + rate, years);
      return { date: e.date, held: e.held, amount, years, factor, worth: amount / factor };
    }));
    const side = (sign) => lines.reduce((sum, l) => sum + (Math.sign(l.amount) === sign ? l.worth : 0), 0);
    return { rate, lines, in: -side(-1), out: side(1) };
  }
  const cents = (n) => money(Math.abs(n) < 0.005 ? 0 : n, 2);
  function checkTable({ lines, in: paid, out }) {
    const cell = (text) => ["td", { class: "n" }, text];
    const total = (name, amount, sum) => ["tr", sum ? { class: "sum" } : {}, ["th", { scope: "row", class: "over" }, name], ["td", { class: "years" }], ["td", {}], ["td", {}], cell(cents(amount))];
    return [
      ...lines.map((l) => ["tr", {}, ["th", { scope: "row" }, inWords(l.date).replace(" ", "\u00a0"), ...(l.held ? [["span", { class: "small" }, "Still owned"]] : [])],
        ["td", { class: "n years" }, number(l.years, 3)], cell(cents(l.amount)), cell(number(l.factor, 6)), cell(cents(l.worth))]),
      total("All money out, on day one", out, true), total("All money in, on day one", -paid), total("Difference (net present value)", out - paid, true),
    ];
  }
  function checkText(r, c) {
    if (c.rate === null) return { none: "No rate fits, so there is nothing to check.", beyond: "The rate is outside the range this page looks at, so there is nothing to check." }[r.kind] || "There is no rate to check yet.";
    return `At ${percent(c.rate * 100, 4)} a year, all the money in is worth ${cents(c.in)} on day one, and all the money out is worth ${cents(c.out)}.${cents(c.in) === cents(c.out) ? " They are the same, so this is the yearly return." : ""}`;
  }
  // With several rates, the visitor picks the one to check.
  const choices = (r) => r.rates.map((x, i) => ["label", {}, ["input", { type: "radio", name: "pick", value: String(i), ...(i ? {} : { checked: "" }) }], ["span", {}, yearly(x)]]);

  // --------------------------------------------------------------- pictures

  const place = (share) => `${share.toFixed(2)}%`;
  const px = (n) => String(Math.round(n * 10) / 10);
  const text = (x, y, words, side = "middle", extra = {}) => ["text", { x, y: px(y), class: side, ...extra }, words];

  // The payments of each day together, and where each day goes on a line of time.
  function timeline(r) {
    const days = new Map();
    for (const e of r.entries) {
      const d = days.get(e.date) || { in: 0, out: 0, held: 0 };
      d.in += e.in; d[e.held ? "held" : "out"] += e.out;
      days.set(e.date, d);
    }
    const groups = [...days].map(([date, d]) => ({ date, ...d, at: Date.parse(date) }));
    const first = groups.length ? groups[0].at : 0, last = groups.length ? groups[groups.length - 1].at : 0;
    return { groups, last, x: (time) => (last === first ? 50 : 4 + (92 * (time - first)) / (last - first)) };
  }
  const dayWords = (g) => [g.in && `${money(g.in)} in`, g.out && `${money(g.out)} out`, g.held && `${money(g.held)} still owned`].filter(Boolean).join(", ");

  // Bars on that line: money in goes down, money out goes up.
  function flowPicture(r) {
    const { groups, last, x } = timeline(r);
    if (!groups.length) return [];
    const up = Math.max(...groups.map((g) => g.out + g.held)), down = Math.max(...groups.map((g) => g.in));
    const TOP = 24, ROOM = 156, scale = ROOM / (up + down || 1), axis = TOP + up * scale, foot = TOP + ROOM + 48;
    const wide = groups.length <= 14 ? 12 : groups.length <= 30 ? 7 : groups.length <= 70 ? 4 : 2;
    const bar = (at, y, high, kind) => ["rect", { x: place(at), y: px(y), width: String(wide), height: px(high), transform: `translate(${-wide / 2} 0)`, rx: "2", class: kind }];

    const shapes = [];
    // January 1 of each year, so the eye can see how long the money worked.
    const years = [];
    for (let y = Number(groups[0].date.slice(0, 4)) + 1; Date.UTC(y, 0, 1) <= last; y += 1) years.push(y);
    const named = years.filter((y) => x(Date.UTC(y, 0, 1)) > 27 && x(Date.UTC(y, 0, 1)) < 73), step = Math.ceil(named.length / 3) || 1;
    for (const y of years.length <= 40 ? years : []) shapes.push(["line", { x1: place(x(Date.UTC(y, 0, 1))), x2: place(x(Date.UTC(y, 0, 1))), y1: String(TOP), y2: String(foot - 18), class: "grid" }]);
    named.forEach((y, i) => { if (i % step === 0) shapes.push(text(place(x(Date.UTC(y, 0, 1))), foot, String(y))); });

    for (const g of groups) {
      const at = x(g.at), high = g.out ? Math.max(3, g.out * scale) : 0;
      if (g.in) shapes.push(bar(at, axis + 1, Math.max(3, g.in * scale), "paid"));
      if (g.out) shapes.push(bar(at, axis - high, high, "got"));
      if (g.held) shapes.push(bar(at, axis - high - g.held * scale - (high ? 2 : 0), Math.max(3, g.held * scale), "held"));
    }
    shapes.push(["line", { x1: "0", x2: "100%", y1: px(axis), y2: px(axis), class: "axis" }]);
    // Only the largest payment on each side carries its number. The table has the rest.
    const side = (at) => (at < 20 ? "start" : at > 80 ? "end" : "middle");
    const beside = (at) => ({ dx: side(at) === "start" ? String(-wide / 2) : side(at) === "end" ? String(wide / 2) : "0" });
    const top = groups.find((g) => g.out + g.held === up), low = groups.find((g) => g.in === down);
    if (up) shapes.push(text(place(x(top.at)), axis - up * scale - 7, `${money(up)} ${top.held && !top.out ? "still owned" : "out"}`, `${side(x(top.at))} strong`, beside(x(top.at))));
    if (down) shapes.push(text(place(x(low.at)), axis + down * scale + 17, `${money(down)} in`, `${side(x(low.at))} strong`, beside(x(low.at))));
    shapes.push(text("0", foot, inWords(groups[0].date), "start"));
    if (groups.length > 1) shapes.push(text("100%", foot, inWords(groups[groups.length - 1].date), "end"));
    return shapes;
  }
  function flowLabel(r) {
    if (!r.entries.length) return "No payments yet.";
    const count = (key) => r.entries.filter((e) => e[key] > 0 && !e.held).length;
    const say = (n, way) => `${n} ${n === 1 ? "payment" : "payments"} ${way}`;
    return `Money in and out over time, from ${inWords(r.entries[0].date)} to ${inWords(r.entries[r.entries.length - 1].date)}: ${say(count("in"), "in")}, ${say(count("out"), "out")}${r.value > 0 ? `, and ${money(r.value)} still owned` : ""}. The list of payments has each one.`;
  }

  // What the pointer reads: the nearest day.
  function readFlows(r, share) {
    const { groups, x } = timeline(r);
    if (!groups.length) return null;
    const near = groups.reduce((best, g) => (Math.abs(x(g.at) - 100 * share) < Math.abs(x(best.at) - 100 * share) ? g : best));
    return { at: x(near.at) / 100, title: inWords(near.date), text: dayWords(near) };
  }

  // The net present value at each yearly rate. The IRR is where the line crosses zero.
  const CURVED = ["one", "many", "none"];
  const HEIGHT = 230, OVER = 26, UNDER = 30;
  function curve(r) {
    const mine = r.rate / 100, marks = [0, mine, ...r.rates], low = Math.min(...marks), high = Math.max(...marks), wide = Math.max(high - low, 0.06);
    // The left edge stays above -100%, where the value has no limit.
    const from = Math.max(low - 0.12 * wide, (low - 1) / 2), to = high + 0.3 * wide, STEPS = 120;
    const points = Array.from({ length: STEPS + 1 }, (_, i) => { const rate = from + ((to - from) * i) / STEPS; return { rate, net: r.at(rate).net }; });
    // The scale fits the part from the lowest mark on. A steeper start runs off the top.
    const seen = points.filter((p) => p.rate >= low).map((p) => p.net).concat(marks.map((m) => r.at(m).net));
    let most = Math.max(0, ...seen), least = Math.min(0, ...seen);
    const least12 = 0.3 * Math.max(most, -least) || 1;
    most = Math.max(most, least12) * 1.06; least = Math.min(least, -least12) * 1.06;
    const x = (rate) => (100 * (rate - from)) / (to - from), y = (net) => OVER + ((most - net) / (most - least)) * (HEIGHT - OVER - UNDER);
    return { from, to, points, x, y, most, least, mine };
  }
  function curvePicture(r) {
    if (!CURVED.includes(r.kind)) return [];
    const c = curve(r), shapes = [], inside = HEIGHT - OVER - UNDER;
    // Round rates along the bottom.
    const size = (c.to - c.from) * 100, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find((s) => size / s <= 5.5) || 1000000;
    for (let t = Math.ceil((c.from * 100) / step) * step; t <= c.to * 100; t += step) {
      const at = c.x(t / 100);
      shapes.push(["line", { x1: place(at), x2: place(at), y1: String(OVER), y2: String(HEIGHT - UNDER), class: "grid" }]);
      if (at > 5 && at < 95) shapes.push(text(place(at), HEIGHT - 10, `${number(t)}%`));
    }
    shapes.push(["line", { x1: "0", x2: "100%", y1: px(c.y(0)), y2: px(c.y(0)), class: "axis" }]);
    // The line is drawn in its own stretched box, so it fits any screen.
    const d = c.points.map((p, i) => `${i ? "L" : "M"}${px(10 * c.x(p.rate))} ${px((1000 * (Math.min(c.y(p.net), 1e5) - OVER)) / inside)}`).join("");
    shapes.push(["svg", { x: "0", y: String(OVER), width: "100%", height: String(inside), viewBox: "0 0 1000 1000", preserveAspectRatio: "none", class: "clip" }, ["path", { d, class: "line", "vector-effect": "non-scaling-stroke" }]]);
    const at = c.x(c.mine), net = r.at(c.mine).net, side = at < 25 ? "start" : at > 75 ? "end" : "middle";
    shapes.push(["line", { x1: place(at), x2: place(at), y1: String(OVER - 6), y2: String(HEIGHT - UNDER), class: "mark" }]);
    shapes.push(text(place(at), 14, `At ${trim(r.rate, 4)}%: ${signed(net)}`, `${side} strong`));
    shapes.push(["circle", { cx: place(at), cy: px(c.y(net)), r: "4", class: "dot ink" }]);
    for (const rate of r.rates) {
      // The name goes where the line is not, on the side away from the visitor's rate,
      // unless that side is the edge of the picture.
      const nudge = 1e-4 * (1 + rate), rising = r.at(rate + nudge).net > r.at(rate - nudge).net, x = c.x(rate), right = x < 14 || (x < 86 && c.mine <= rate);
      shapes.push(["circle", { cx: place(c.x(rate)), cy: px(c.y(0)), r: "5.5", class: "dot" }]);
      shapes.push(text(place(c.x(rate)), c.y(0) + (rising === right ? 20 : -11), yearly(rate), `${right ? "start" : "end"} strong`, { dx: right ? "6" : "-6" }));
    }
    return shapes;
  }
  function curveLabel(r) {
    const start = `Net present value at each yearly rate. At ${trim(r.rate, 4)}% it is ${signed(r.at(r.rate / 100).net)}.`;
    return r.rates.length ? `${start} It is zero at ${list(r.rates.map(yearly), "and")}.` : `${start} It is not zero at any rate.`;
  }

  function readCurve(r, share) {
    if (!CURVED.includes(r.kind) || share < 0 || share > 1) return null;
    const { from, to } = curve(r), rate = from + (to - from) * share;
    return { at: share, title: `At ${percent(rate * 100, 1)} a year`, text: `NPV ${signed(r.at(rate).net)}` };
  }

  // ------------------------------------------- two deals, two ways to rank them

  const PUT = 100000;
  function race(a, b) {
    const deal = ({ back, years }) => ({ back, years, times: back / PUT, gain: back - PUT, rate: Math.pow(back / PUT, 1 / years) - 1 });
    const A = deal(a), B = deal(b), name = (d) => (d === A ? "Deal A" : "Deal B");
    const first = (key, show) => (show(A[key]) === show(B[key]) ? null : A[key] > B[key] ? A : B);
    const quick = first("rate", yearly), big = first("times", times);
    let head = "The two deals are the same on both measures.", words = "";
    if (quick && big && quick !== big) {
      head = `${name(quick)} wins on yearly return. ${name(big)} wins on the multiple.`;
      if (big.gain <= 0) words = `Both lose money. ${name(quick)} loses less a year. ${name(big)} loses less in total, because it ended sooner.`;
      else {
        const wait = trim(big.years - quick.years, 2), need = Math.pow(big.back / quick.back, 1 / (big.years - quick.years)) - 1, year = wait === "1" ? "year" : "years";
        words = `${name(big)}'s money worked for ${wait} more ${year}. Which is better depends on what you do next. To end with the same ${money(big.back)}, the ${money(quick.back)} from ${name(quick)} would have to earn ${yearly(need)} a year for ${wait === "1" ? "that" : `those ${wait}`} ${year}.`;
      }
    } else if (quick && big) [head, words] = [`${name(quick)} wins on both.`, "To see the two measures disagree, let the other deal pay back more, but later."];
    else if (quick) [head, words] = [`${name(quick)} wins on yearly return.`, "Both pay back the same multiple, and its money came back sooner."];
    else if (big) [head, words] = [`${name(big)} wins on the multiple.`, "Both earn the same yearly return, and its money worked longer."];
    return { A, B, quick: quick && name(quick), big: big && name(big), head, words };
  }
  function raceTexts({ A, B, head, words }) {
    const one = (d, id) => ({ [`${id}-rate`]: yearly(d.rate), [`${id}-times`]: times(d.times), [`${id}-gain`]: signed(d.gain) });
    return { ...one(A, "a"), ...one(B, "b"), "race-head": head, "race-words": words };
  }

  // -------------------------------------------------------- the whole page

  // One row of the table. The columns have headings, so each box carries its own
  // name for screen readers.
  const plain = (n) => (n ? trim(n, 2) : "");
  function rowShape(id, r) {
    const shared = { autocomplete: "off", "aria-describedby": `problem-${id}` };
    const amount = (side, value) => ["input", { type: "text", inputmode: "decimal", id: `${side}-${id}`, "aria-label": `Money ${side}, row ${id}`, value: plain(value), ...shared }];
    return ["li", { id: `row-${id}` },
      ["input", { type: "date", id: `date-${id}`, "aria-label": `Date, row ${id}`, value: r.date, min: "1900-01-01", max: "2199-12-31", ...shared }],
      amount("in", r.in), amount("out", r.out),
      ["button", { type: "button", id: `remove-${id}`, "aria-label": `Remove row ${id}` }, "\u00d7"],
      ["p", { class: "problem", id: `problem-${id}`, hidden: "" }]];
  }

  function view(state) {
    const r = solve(state), c = check(r, state.pick), [headline, detail] = answer(r), [rate, multiple, gain] = figures(r), note = caution(r), split = parts(r);
    return {
      result: r,
      texts: {
        headline, detail, note, split, irr: rate, multiple, gain,
        "irr-name": r.loan ? "Yearly cost (IRR)" : "Yearly return (IRR)",
        "curve-hint": `The line is the net present value at each yearly rate. ${r.kind === "none" ? "It never reaches zero, so there is no yearly return." : r.kind === "many" ? "It crosses zero more than once." : `It crosses zero at the yearly ${r.loan ? "cost" : "return"}.`}`,
        peek: r.kind === "one" ? `${rate} a year, ${multiple}, ${signed(Math.abs(r.gain))} ${r.gain < 0 ? "lost" : "gained"}` : headline,
        "worth-title": `What it is worth on day one, at ${trim(r.rate, 4)}% a year`, worth: valueAt(r),
        "check-text": checkText(r, c), ...raceTexts(race(state.a, state.b)),
      },
      parts: { flows: flowPicture(r), curve: curvePicture(r), "check-rows": checkTable(c), "check-choices": r.rates.length > 1 ? choices(r) : [] },
      hidden: { note: !note, split: !split, "held-key": !(r.value > 0), "curve-box": !curvePicture(r).length, "flows-box": !r.entries.length, "check-table": c.rate === null, "check-choices": r.rates.length < 2 },
      labels: { flows: flowLabel(r), curve: curveLabel(r) },
    };
  }

  return { EXAMPLES, START, AMOUNT, MOST_ROWS, example, readDate, readRows, inWords, plain, solve, check, race, rowShape, readFlows, readCurve, view };
})();
