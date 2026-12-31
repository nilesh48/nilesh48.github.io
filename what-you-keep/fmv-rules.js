// The rules, the sentences and the picture behind "What is it worth for tax?".
// Nothing here reads or changes the page. US federal rules only, for a giver who
// is a US citizen or resident. Every source was read on December 31, 2026.
"use strict";

const Fmv = (() => {
  const { money, number } = Format;

  // For one person who receives gifts, and for one giver or estate.
  const AMOUNTS = {
    2026: { exclusion: 19000, lifetime: 15000000 }, // Rev. Proc. 2025-32, sections 4.42(1) and 2.14
    2027: { exclusion: 20000, lifetime: 15480000 }, // Rev. Proc. 2026-35, sections 3.46(1) and 3.44
  };

  // Two ready examples. All names and prices are invented.
  const EXAMPLES = {
    gain: {
      story: "The example: 3,000 shares of Bramblewick, an invented BDC listed on an exchange. They cost $45,000 and are worth more now.",
      kind: "listed", shares: 3000, traded: "yes", dayHigh: 20.9, dayLow: 20.3, beforeHigh: 20.1, beforeLow: 19.7, beforeDays: 1, afterHigh: 20.9, afterLow: 20.5, afterDays: 1, redemption: 20.6, appraised: 61800,
      basis: 45000, held: "long", later: 70000, year: 2027, split: false,
    },
    loss: {
      story: "The example: 1,200 shares of an invented listed company. They cost $42,000 and are worth less now. Nobody traded them on that day.",
      kind: "listed", shares: 1200, traded: "no", dayHigh: 31.4, dayLow: 30.6, beforeHigh: 30.5, beforeLow: 29.5, beforeDays: 1, afterHigh: 33.2, afterLow: 32.8, afterDays: 2, redemption: 31, appraised: 37200,
      basis: 42000, held: "long", later: 40000, year: 2027, split: false,
    },
  };
  const START = EXAMPLES.gain;

  // ------------------------------------------------------- writing numbers

  // As many decimals as the number needs, and no more.
  const places = (n, most) => (String(Number(n.toFixed(most))).split(".")[1] || "").length;
  const trim = (n, most) => number(n, places(n, most));
  // Whole dollars, or cents when there are any.
  const sum = (n) => money(n, Math.abs(n - Math.round(n)) > 0.004 ? 2 : 0);
  const cents = (n) => money(n, 2);
  // A price has two decimals, and up to six when it needs them.
  const price = (n) => money(n, Math.max(2, places(n, 6)));
  const days = (n) => `${number(n)} trading ${n === 1 ? "day" : "days"}`;
  const round = (n) => Math.round(n * 100 + 1e-6) / 100;

  // -------------------------------------------------------------- the value

  // Numbers that are fine alone but not together. Returns a message for each box
  // that is wrong.
  function misfits(s) {
    const wrong = {};
    if (s.kind === "listed") for (const day of s.traded === "yes" ? ["day"] : ["before", "after"]) if (s[`${day}Low`] > s[`${day}High`]) wrong[`${day}Low`] = "The lowest price is above the highest.";
    if (s.kind !== "private" && value(s).total > 1e12) wrong.shares = "Together with the price, that is more than $1 trillion. This page stops there.";
    return wrong;
  }

  // Fair market value on the date, and each step to it.
  function value(s) {
    const mean = (day) => (s[`${day}High`] + s[`${day}Low`]) / 2, middle = (day) => `(${price(s[`${day}High`])} + ${price(s[`${day}Low`])}) ÷ 2`;
    const steps = [];
    let each;
    if (s.kind === "private") {
      steps.push(["Fair market value", "from the appraisal", cents(s.appraised)]);
      return { each: null, total: s.appraised, steps };
    }
    // Mutual fund: the redemption price. Treas. Reg. 25.2512-6(b)(1) and 20.2031-8(b)(1).
    if (s.kind === "fund") each = s.redemption;
    // Listed: the mean of the high and the low. Treas. Reg. 25.2512-2(b)(1) and 20.2031-2(b)(1).
    else if (s.traded === "yes") {
      each = mean("day");
      steps.push(["Mean of the high and the low", middle("day"), price(each)]);
    } else {
      // No sales that day: the means of the nearest trading days, weighted
      // inversely by the number of trading days. Same paragraphs.
      const before = mean("before"), after = mean("after"), all = s.beforeDays + s.afterDays;
      // Rounded to the six decimals shown, so that the next line can be checked.
      each = Math.round(((s.afterDays * before + s.beforeDays * after) / all) * 1e6) / 1e6;
      steps.push([`Mean, ${days(s.beforeDays)} before`, middle("before"), price(before)]);
      steps.push([`Mean, ${days(s.afterDays)} after`, middle("after"), price(after)]);
      steps.push(["Weighted average", `(${s.afterDays} × ${price(before)} + ${s.beforeDays} × ${price(after)}) ÷ ${all}`, price(each)]);
    }
    const total = round(s.shares * each);
    steps.push(["Fair market value", `${trim(s.shares, 4)} × ${price(each)}`, cents(total)]);
    return { each, total, steps };
  }

  // ----------------------------------------------------- what happens next

  function solve(s) {
    const { each, total: worth, steps } = value(s), { exclusion, lifetime } = AMOUNTS[s.year], { basis, later } = s;
    const long = s.held === "long", givers = s.split ? 2 : 1, untaxed = round(worth - basis);
    // A gift to one person, with no other gift to them that year. 26 USC 2503(b).
    // Husband and wife can count half each. 26 USC 2513.
    const over = round(Math.max(0, worth / givers - exclusion) * givers), due = over > lifetime * givers;
    const give = {
      // 26 USC 1015(a): the giver's basis. To measure a loss, the value on the
      // gift date if that is lower. Between the two, neither gain nor loss,
      // Treas. Reg. 1.1015-1(a)(2).
      basis, over, due, form: over > 0 || s.split,
      // Part of the gift tax is added to the basis, but only when the value is
      // above the basis. 26 USC 1015(d)(6).
      raised: due && worth > basis,
      later: round(later > basis ? later - basis : later < Math.min(basis, worth) ? later - Math.min(basis, worth) : 0),
    };
    // 26 USC 1014(a)(1): the value on the day of death.
    const leave = { basis: worth, later: round(later - worth) };
    // 26 USC 170(e)(1)(A): the value, less any gain that is not long-term.
    const donate = { deduction: long ? worth : Math.min(worth, basis), limit: long && worth > basis ? 30 : 50 };
    donate.appraisal = s.kind === "private" && donate.deduction > 5000;
    // 26 USC 1222: long-term means held for more than one year.
    const sell = { gain: untaxed };
    return { ...s, each, worth, steps, untaxed, long, exclusion, lifetime, give, leave, donate, sell };
  }

  // -------------------------------------------------------------- sentences

  const NAMES = { listed: "The shares are", fund: "The fund shares are", private: "It is" };
  function answer(r) {
    const how = r.kind === "private" ? "This is the value from the appraisal. No market sets a price."
      : r.kind === "fund" ? `${trim(r.shares, 4)} shares at ${price(r.each)}, the price at which the fund buys its shares back.`
        : r.traded === "yes" ? `${trim(r.shares, 4)} shares at ${price(r.each)}. That is the middle of the day's highest and lowest price, not the closing price.`
          : `${trim(r.shares, 4)} shares at ${price(r.each)}. Nobody traded that day, so this weighs the trading days before and after. The nearer day counts more.`;
    return [`${NAMES[r.kind]} worth ${sum(r.worth)} for tax.`, how];
  }
  // What to know about this way of finding the value, with a link where one helps.
  function note(r) {
    // 26 USC 170(f)(11)(C), 26 USC 6501(a) and (c)(9), Treas. Reg. 301.6501(c)-1(f).
    if (r.kind === "private") return ["Get a qualified appraisal. The law asks for one before you deduct a donation of more than $5,000. For a gift, Form 709 must show how the value was found. Then the IRS normally has 3 years to question it. Without that, there is no time limit. For a rough number first, use ", ["a", { href: "value.html" }, "Present value"], "."];
    if (r.kind === "fund") return ["On a weekend or a holiday, use the last price before it."];
    return [r.traded === "yes" ? "If nobody traded on that day, choose No. The rule then uses the days around it." : "Both days must be close to the date. The rule says “within a reasonable period”."];
  }

  // Each way out: what is taxed in the end, then four lines that can be compared.
  function paths(r) {
    const { give, leave, donate, sell, worth, basis, later, exclusion, lifetime } = r, loses = worth < basis;
    const gone = `The ${sum(-r.untaxed)} loss is gone. Nobody can use it.`;
    const sold = `, if sold later for ${sum(later)}`;
    const result = (n, who, when = "") => (n > 0 ? [sum(n), `gain, taxed to ${who}${when}`] : n < 0 ? [sum(-n), `loss, for ${who}${when}`] : ["$0", `no gain and no loss${when}`]);
    // Splitting covers every gift to others in that year, 26 USC 2513(a)(2). Who
    // files Form 709 then: its instructions, "When the Consenting Spouse Must Also File".
    const gift = give.due ? ["Gift tax is due", `The gift is over the lifetime amount of ${sum(lifetime)}${r.split ? " each" : ""}. This page does not work out that tax.`]
      : give.over > 0 ? [`Uses ${sum(give.over)}`, r.split
        ? `That is the part over two yearly exclusions of ${sum(exclusion)}. Both of you file Form 709, and you split all your gifts to others that year. This part comes off your lifetime amounts of ${sum(lifetime)} each, and no tax is due until they are used up.`
        : `That is the part over the ${sum(exclusion)} yearly exclusion for one person. Report the gift on Form 709. This part comes off your lifetime amount of ${sum(lifetime)}, and no tax is due until that is used up.`]
        : r.split ? ["Uses nothing", `Half each is within the ${sum(exclusion)} yearly exclusion for one person. The giver still files Form 709, and you split all your gifts to others that year.`]
          // The IRS can question a gift at any time until it is on Form 709, even
          // a gift within the exclusion. 26 USC 6501(c)(9), and Treas. Reg.
          // 301.6501(c)-1(f)(7), example 2.
          : ["Nothing to report", `It is within the ${sum(exclusion)} yearly exclusion for one person.${r.kind === "private" ? " If you file Form 709 anyway, the IRS normally has only 3 years to question the value." : ""}`];
    return [
      { name: "Give it away", taxed: give.raised ? ["Not shown", "this gift owes gift tax, which changes the basis"] : result(give.later, "the new owner", sold), size: give.raised ? null : give.later, lines: [
        ["Income tax now", "None", loses ? "A gift is not a sale, so you cannot use the loss." : "A gift is not a sale. The untaxed gain goes with it."],
        ["Next owner's basis", give.raised ? `${sum(basis)}, and more` : loses ? `${sum(basis)} or ${sum(worth)}` : sum(basis), give.raised ? "Your basis, plus part of the gift tax." : `${loses ? "Your basis to measure a gain. The lower value to measure a loss." : "Your basis goes with it, and so does the time you held it."}${give.due ? " The gift tax adds nothing." : ""}`],
        ["Gift tax", ...gift],
        ["Remember", "Your records", "The new owner needs what you paid, when you bought, and the value on the day of the gift."],
      ] },
      { name: "Leave it at death", taxed: result(leave.later, "your heirs", sold), size: leave.later, lines: [
        ["Income tax now", "None", r.untaxed === 0 ? "There is no gain or loss." : loses ? gone : `Nobody pays income tax on the ${sum(r.untaxed)} gain up to that day.`],
        ["Next owner's basis", sum(leave.basis), "The value on the day of death."],
        ["Estate tax", "Counts in your estate", `Your estate and your earlier large gifts are added up. Up to ${sum(lifetime)}, there is no US estate tax.`],
        ["Remember", "Always long-term", "It does not matter how long you or your heirs held it."],
      ] },
      { name: "Donate it to a public charity", taxed: ["$0", "no gain is taxed, and you may deduct the gift"], size: 0, lines: [
        ["Income tax now", `${sum(donate.deduction)} deduction`, loses ? `The value on that day. ${gone}` : r.long ? "The full value, because you held it for more than a year." : "The lower of value and basis, because you held it for a year or less."],
        ["Next owner's basis", "Does not matter", "The charity owns it now."],
        ["Gift tax", "None", "Gifts to charity normally owe none."],
        ["Remember", "Limits", `You must itemize, and you need the charity's written receipt. One year's deduction stops at ${donate.limit}% of your adjusted gross income (AGI), and the rest waits for up to 5 years. The first 0.5% of AGI does not count.${donate.appraisal ? " You need a qualified appraisal." : ""}`],
      ] },
      { name: "Sell it", taxed: result(sell.gain, "you", ", now"), size: sell.gain, lines: [
        ["Income tax now", sell.gain > 0 ? "On the gain" : sell.gain < 0 ? "Less, maybe" : "None", sell.gain > 0 ? (r.long ? "It is a long-term gain, with its own lower rates." : "It is a short-term gain, taxed at the same rates as salary.") : sell.gain < 0 ? "The loss first offsets other gains, then up to $3,000 of other income a year, or $1,500 if you are married and file separately." : "You sell for what you paid."],
        ["Next owner's basis", sum(worth), "What the buyer pays you."],
        ["Gift tax", "None", "A sale at full value is not a gift."],
        ["Remember", sell.gain < 0 ? "Wait 30 days" : "Your tax bill", sell.gain < 0 ? "Buying the same shares within 30 days, before or after, delays the loss. A purchase by your husband or wife counts too. If your IRA buys them, the loss is gone." : ["a", { href: "tax.html" }, "Tax this year"]],
      ] },
    ];
  }

  // The four ways as four columns whose lines stay level.
  function columns(r) {
    const all = paths(r), most = Math.max(1, ...all.map((p) => Math.abs(p.size)));
    return all.map((p) => ["article", { class: "path" },
      ["h3", {}, p.name],
      ["p", { class: "taxed" }, ["b", {}, p.taxed[0]], " ", ["span", {}, p.taxed[1]]],
      ["svg", { width: "100%", height: "10", "aria-hidden": "true" }, ...(p.size === null ? [] : [["rect", { width: `${Math.max(0.6, (100 * Math.abs(p.size)) / most).toFixed(1)}%`, height: "10", rx: "2", class: p.size > 0 ? "got" : "paid" }]])],
      ["dl", {}, ...p.lines.map(([name, fact, why]) => ["div", {}, ["dt", {}, name], ["dd", {}, ["b", {}, fact], ["span", {}, ...(typeof why === "string" ? [why] : [why, " works out the tax on a sale."])]]])],
    ]);
  }

  // ----------------------------------------------- the gift rule on a line

  const place = (share) => `${share.toFixed(2)}%`;
  const TOP = 34, THICK = 26, FIRST = TOP + THICK + 20, SECOND = FIRST + 18;
  // From left to right, every price a later sale could bring: a loss, then
  // neither, then a gain.
  function line(r) {
    const low = Math.min(r.worth, r.basis), high = r.basis, all = [low, high, r.later];
    const from = Math.max(0, Math.min(...all) - 0.35 * (Math.max(...all) - Math.min(...all) || Math.max(...all))), to = Math.max(...all) + 0.35 * (Math.max(...all) - Math.min(...all) || Math.max(...all) || 1);
    const x = (amount) => (100 * (amount - from)) / (to - from);
    const text = (at, y, words, side, kind = "") => ["text", { x: place(at), y: String(y), class: `${side}${kind}` }, words];
    const zone = (a, b, kind) => (x(b) - x(a) > 0.01 ? [["rect", { x: place(x(a)), y: String(TOP), width: place(x(b) - x(a)), height: String(THICK), class: kind }]] : []);
    const mark = (amount, name, y) => [["line", { x1: place(x(amount)), x2: place(x(amount)), y1: String(TOP), y2: String(y - 13), class: "axis" }], text(x(amount), y, `${sum(amount)} ${name}`, x(amount) < 50 ? "start" : "end", " ink")];
    // The two names have a row each, so they never run into each other.
    const right = x(high) < 50;
    const shapes = [...zone(from, low, "paid"), ...zone(low, high, "none"), ...zone(high, to, "got"), ...mark(high, "basis", low < high && !right ? SECOND : FIRST), ...(low < high ? mark(low, "value", right ? SECOND : FIRST) : [])];
    const at = x(r.later), n = r.give.later;
    shapes.push(["line", { x1: place(at), x2: place(at), y1: String(TOP - 10), y2: String(TOP + THICK), class: "mark" }]);
    shapes.push(text(at, TOP - 17, `Sold for ${sum(r.later)}: ${n > 0 ? `${sum(n)} gain` : n < 0 ? `${sum(-n)} loss` : "neither"}`, at < 30 ? "start" : at > 70 ? "end" : "middle", " strong"));
    return shapes;
  }
  function lineText(r) {
    const { worth, basis } = r;
    // 26 USC 1015(d)(6)
    if (r.give.raised) return `This gift is over the lifetime amount, so gift tax is due. Part of that tax is added to the ${sum(basis)} basis. This page does not work that out.`;
    if (worth >= basis) return `Here the value is not below your basis, so one number is enough. The new owner has a gain above ${sum(basis)} and a loss below it.`;
    return `Here a sale above ${sum(basis)} is a gain, and a sale below ${sum(worth)} is a loss. A sale between the two is neither.`;
  }
  const lineLabel = (r) => `Later sale prices on a line. ${r.worth < r.basis ? `Loss below ${sum(r.worth)}, neither from ${sum(r.worth)} to ${sum(r.basis)}, gain above ${sum(r.basis)}.` : `Loss below ${sum(r.basis)}, gain above it.`} A sale for ${sum(r.later)} is ${r.give.later > 0 ? `a gain of ${sum(r.give.later)}` : r.give.later < 0 ? `a loss of ${sum(-r.give.later)}` : "neither"}.`;

  // -------------------------------------------------------- the whole page

  const table = (steps) => steps.map(([what, how, result], k) => ["tr", k === steps.length - 1 ? { class: "sum" } : {}, ["th", { scope: "row" }, what], ["td", {}, how], ["td", { class: "n" }, result]]);

  function view(state) {
    const r = solve(state), [headline, detail] = answer(r), untaxed = r.untaxed;
    return {
      result: r,
      texts: {
        headline, detail, peek: `Worth ${sum(r.worth)} for tax`, worth: sum(r.worth), "basis-shown": sum(r.basis),
        "untaxed-name": untaxed >= 0 ? "Gain not taxed yet" : "Loss not used yet", untaxed: sum(Math.abs(untaxed)), "line-text": lineText(r),
      },
      parts: { note: note(r), "value-rows": table(r.steps), paths: columns(r), line: line(r) },
      hidden: {
        "ask-shares": r.kind === "private", "ask-traded": r.kind !== "listed", "ask-day": r.kind !== "listed" || r.traded !== "yes", "ask-near": r.kind !== "listed" || r.traded !== "no",
        "ask-redemption": r.kind !== "fund", "ask-appraised": r.kind !== "private", "none-key": r.worth >= r.basis, "line-box": r.give.raised,
      },
      labels: { line: lineLabel(r) },
    };
  }

  return { AMOUNTS, EXAMPLES, START, trim, misfits, value, solve, paths, view };
})();
