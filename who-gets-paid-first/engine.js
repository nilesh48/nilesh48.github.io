// The calculation behind "Who gets paid first?".
//
// Plain arithmetic on whole dollars. Nothing here reads or changes the page.
// The page and the tests both use this one file, so each rule is written once.
//
// Sources, all read on December 31, 2026:
//   Order of payment   11 U.S.C. 726(a), 510(a), 1129(b)(2)
//   Interest limit     26 U.S.C. 163(j), as changed by Public Law 119-21, section 70303
//   Tax rate           26 U.S.C. 11(b)
"use strict";

const Engine = (() => {
  // The five layers, in the order they are paid. "debt" marks the layers whose
  // yearly payment is interest. Payments on stock are dividends, which a
  // company cannot deduct, so they never enter the tax view.
  const LAYERS = [
    { key: "secured", name: "Secured loan", debt: true },
    { key: "unsecured", name: "Unsecured bonds", debt: true },
    { key: "subordinated", name: "Subordinated debt", debt: true },
    { key: "preferred", name: "Preferred stock", debt: false },
    { key: "common", name: "Common stock", debt: false },
  ];

  // The invented company the page opens with: Marrowby Clock Company.
  const START = {
    value: "130",
    sizes: ["80", "40", "20", "20", "40"],
    rates: ["8.5", "10", "13"],
    earnings: "25",
    depreciation: "9",
  };

  const MILLION = 1000000;
  const LIMIT_PERCENT = 30; // 26 U.S.C. 163(j)(1)(B)
  const TAX_PERCENT = 21; // 26 U.S.C. 11(b)

  // What each box accepts. "places" is how many decimals it takes, and "unit"
  // is what the last decimal is worth: $100,000, or one hundredth of a percent.
  // With these units, every interest amount and every limit is a whole dollar.
  const BOXES = {
    size: { min: 0, max: 1000, places: 1, unit: 100000 },
    earnings: { min: -1000, max: 1000, places: 1, unit: 100000 },
    depreciation: { min: 0, max: 1000, places: 1, unit: 100000 },
    rate: { min: 0, max: 30, places: 2, unit: 1 },
  };

  const add = (numbers) => numbers.reduce((sum, n) => sum + n, 0);

  // Reads one box. Returns { ok: true, amount } or { ok: false, message }.
  // It never rounds an answer into range: what it cannot use, it refuses.
  function read(kind, text) {
    const box = BOXES[kind];
    const percent = kind === "rate" ? "%" : "";
    const say = (n) => n.toLocaleString("en-US").replace("-", "\u2212") + percent;
    const range = `Enter a number from ${say(box.min)} to ${say(box.max)}.`;
    const typed = String(text).trim();
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(typed)) return { ok: false, message: range };
    const number = Number(typed);
    if (number < box.min || number > box.max) return { ok: false, message: range };
    const steps = number * 10 ** box.places;
    if (Math.abs(steps - Math.round(steps)) > 1e-9) {
      const most = box.places === 1 ? "one decimal place, like 45.5" : "two decimal places, like 7.25";
      return { ok: false, message: `Use at most ${most}.` };
    }
    return { ok: true, amount: Math.round(steps) * box.unit + 0 };
  }

  // Guards against a mistake in the code, not in the boxes: every amount must
  // be a whole dollar, so that nothing is rounded along the way.
  function mustBeWhole(name, amounts, lowest = 0) {
    for (const amount of amounts) {
      if (!Number.isSafeInteger(amount) || amount < lowest) {
        throw new RangeError(`${name} must be a whole number, not ${amount}.`);
      }
    }
  }

  // Who is paid. Each layer is paid in full before the next one gets anything.
  //   11 U.S.C. 725 and 726(a): in a liquidation, property with a lien on it is
  //   handled first. The rest is paid in order, and anything left goes back to
  //   the company.
  //   11 U.S.C. 510(a): an agreement to wait behind another lender is enforced.
  //   11 U.S.C. 1129(b)(2): if a layer has not agreed otherwise, nobody behind
  //   it keeps anything until it is paid in full.
  // Common stock is last. It has no fixed claim, so it gets whatever is left,
  // which can be more than its owners put in.
  //
  // "stop" is the layer where the money runs out: the first layer that is not
  // repaid in full. It is null when every layer gets its money back.
  function pay(value, sizes) {
    mustBeWhole("The value", [value]);
    mustBeWhole("Each size", sizes);
    if (sizes.length !== LAYERS.length) throw new RangeError("Give one size for each layer.");

    let left = value;
    let start = 0;
    let stop = null;
    const layers = sizes.map((size, i) => {
      const last = i === sizes.length - 1;
      const gets = last ? left : Math.min(left, size);
      const short = Math.max(0, size - gets);
      if (stop === null && short > 0) stop = i;
      const layer = { size, start, gets, short };
      left -= gets;
      start += size;
      return layer;
    });

    const total = add(sizes);
    const paid = add(layers.map((layer) => layer.gets));
    if (paid !== value) throw new Error("The payments do not add up to the value.");
    return { value, total, paid, layers, stop, extra: Math.max(0, value - total) };
  }

  // How much of a year's interest a company can deduct.
  //
  // 26 U.S.C. 163(j)(1): the deduction cannot be more than 30% of adjusted
  // taxable income, and that 30% is never below zero. (The law also adds
  // interest income and floor plan interest. This model has neither.)
  // 26 U.S.C. 163(j)(2): what is over the limit is treated as interest of the
  // next year.
  //
  // The two columns differ in one line. Adjusted taxable income is figured
  // without subtracting interest, and:
  //   "now"     tax years beginning after December 31, 2024. Depreciation and
  //             amortization are not subtracted either: 163(j)(8)(A)(v), as
  //             changed by Public Law 119-21, section 70303.
  //   "before"  tax years beginning in 2022, 2023 and 2024. They were subtracted.
  //
  // debts are in dollars, rates in hundredths of a percent, and "earnings" is
  // taxable income before interest, depreciation and amortization.
  function deduct({ debts, rates, earnings, depreciation }) {
    mustBeWhole("Each debt", debts);
    mustBeWhole("Each rate", rates);
    mustBeWhole("Depreciation", [depreciation]);
    mustBeWhole("Earnings", [earnings], -Infinity);
    if (debts.length !== rates.length) throw new RangeError("Give one rate for each debt.");

    const byLender = debts.map((debt, i) => (debt * rates[i]) / 10000);
    const interest = add(byLender);
    mustBeWhole("Interest", byLender);

    const beforeInterest = earnings - depreciation;
    const column = (subtracted) => {
      const ati = earnings - subtracted;
      const limit = Math.max(0, (ati * LIMIT_PERCENT) / 100);
      mustBeWhole("The limit", [limit]);
      const deductible = Math.min(interest, limit);
      const waits = interest - deductible;
      // The extra tax is the tax with the limit less the tax without it. A
      // loss counts as zero taxable income. One percent of a dollar is a cent,
      // so 21 times a whole-dollar amount is an exact number of cents.
      const withLimit = Math.max(0, beforeInterest - deductible);
      const withoutLimit = Math.max(0, beforeInterest - interest);
      const extraTaxCents = (withLimit - withoutLimit) * TAX_PERCENT;
      return { subtracted, ati, limit, deductible, waits, extraTaxCents };
    };
    return { byLender, interest, earnings, depreciation, now: column(0), before: column(depreciation) };
  }

  // The scale under the slider, in dollars: at least a quarter more than all
  // the layers together, so there is room to see the owners gain, and never
  // less than the value already chosen. Marks fall on round numbers.
  function scale(total, value) {
    const needed = Math.max((total * 5) / 4, value, 10 * MILLION);
    let mark = MILLION;
    const steps = [2, 2.5, 2]; // 1, 2, 5, 10, 20, 50, ...
    for (let i = 0; needed / mark > 5; i += 1) mark *= steps[i % 3];
    const max = Math.ceil(needed / mark) * mark;
    return { max, mark, step: max < 50 * MILLION ? MILLION / 10 : MILLION };
  }

  return { LAYERS, START, BOXES, MILLION, LIMIT_PERCENT, TAX_PERCENT, read, pay, deduct, scale };
})();
