// Every sentence and number on the page that depends on a result.
//
// Nothing here reads or changes the page, so the tests can check each sentence
// the way a visitor would read it. page() returns one text for each place on
// the page, named by the id of that place in index.html.
"use strict";

const Words = (() => {
  const MINUS = "\u2212";
  const group = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
  const sign = (n) => (n < 0 ? MINUS : "");

  // Every dollar: $7,500,000
  const dollars = (n) => `${sign(n)}$${group(Math.abs(n))}`;

  // Cents, rounded to the nearest dollar. Half a dollar rounds up.
  const fromCents = (cents) => dollars(Math.floor((cents + 50) / 100));

  // Millions, but only when one decimal is exact. Otherwise every dollar.
  function millions(n, word) {
    if (n === 0) return "$0";
    if (n % 100000 !== 0) return dollars(n);
    const tenths = Math.abs(n) / 100000;
    const decimal = tenths % 10 ? `.${tenths % 10}` : "";
    return `${sign(n)}$${group(Math.floor(tenths / 10))}${decimal}${word}`;
  }
  const long = (n) => millions(n, " million");
  const short = (n) => millions(n, "M");

  // A share in hundredths, with one decimal when it is not whole. It never
  // says 100 when something is missing, or 0 when something was paid.
  function hundredths(part, whole) {
    const tenths = Math.floor((part * 2000 + whole) / (2 * whole));
    if (part < whole && tenths >= 1000) return "over 99.9";
    if (part > 0 && tenths === 0) return "under 0.1";
    return group(Math.floor(tenths / 10)) + (tenths % 10 ? `.${tenths % 10}` : "");
  }
  const percent = (part, whole) => `${hundredths(part, whole)}%`;
  const cents = (part, whole) => {
    const text = hundredths(part, whole);
    return `${text} ${text === "1" ? "cent" : "cents"} on the dollar`;
  };

  // How each layer is named inside a sentence.
  const IT = { them: "it", get: "It gets" };
  const THEY = { them: "them", get: "They get" };
  const NAMED = [
    { name: "the secured loan", ...IT },
    { name: "the unsecured bonds", ...THEY },
    { name: "the subordinated debt", ...IT },
    { name: "the preferred stock", ...IT },
    { name: "the common stock", ...IT },
  ];

  // What happened, in one sentence, and then in two or three more.
  function outcome({ value, total, layers, stop, extra }) {
    const at = `At ${long(value)}, `;
    const common = layers[layers.length - 1];
    if (value === 0) {
      return [`${at}nobody is paid.`, "There is no money. Move the slider to the right to start paying the first layer."];
    }
    if (total === 0) {
      return [`${at}the common stock keeps everything.`, "Nobody else has a claim on the company."];
    }
    if (stop === null && extra === 0) {
      return [`${at}every layer gets its money back.`, "There is just enough for everyone, and nothing is left over."];
    }
    if (stop === null) {
      const last = common.size
        ? `Its owners put in ${long(common.size)} and get ${long(common.gets)}.`
        : `Its owners get ${long(common.gets)}.`;
      return [`${at}every layer is repaid and ${long(extra)} is left over.`, `The common stock keeps it. ${last}`];
    }

    const { name, them, get } = NAMED[stop];
    const { gets, size } = layers[stop];
    const ahead = layers.slice(0, stop).some((layer) => layer.size > 0);
    const behind = layers.slice(stop + 1).some((layer) => layer.size > 0);
    const repaid = ahead ? `Everyone ahead of ${them} is repaid in full.` : "";
    if (gets === 0) {
      const nothing = behind ? "Everyone else gets nothing." : `${get} nothing.`;
      return [`${at}the money runs out just before ${name}.`, [repaid, nothing].filter(Boolean).join(" ")];
    }
    // Common stock has no fixed claim. It gets the rest, even when the rest is small.
    if (stop === layers.length - 1) {
      const lead = ahead ? "everyone ahead of the common stock is repaid in full." : "the common stock keeps everything.";
      const rest = ahead ? "The common stock gets the rest. " : "";
      return [`${at}${lead}`, `${rest}Its owners put in ${long(size)} and get back ${long(gets)}.`];
    }
    const back = `${get} back ${cents(gets, size)}.`;
    const rest = behind ? `Everyone behind ${them} gets nothing.` : "";
    return [`${at}the money runs out in ${name}.`, [back, repaid, rest].filter(Boolean).join(" ")];
  }

  // What one layer gets: a share, and the amounts behind it.
  function share({ size, gets }) {
    if (size === 0 && gets === 0) return ["None", "Not used here"];
    if (size === 0) return [short(gets), "with nothing put in"];
    if (gets > size) return [percent(gets, size), `${short(gets)} for ${short(size)} put in`];
    return [percent(gets, size), `${short(gets)} of ${short(size)}`];
  }

  function interestAnswer({ interest, now, before }) {
    if (interest === 0) {
      return ["The company pays no interest, so there is nothing to deduct.", "To see the limit at work, give a layer of debt a size and an interest rate."];
    }
    const some = (amount) => (amount === 0 ? "none" : amount === interest ? "all" : long(amount));
    const headline = `The company pays ${long(interest)} in interest and can deduct ${some(now.deductible)} of it this year.`;

    const waiting = now.waits === interest ? "All of it" : `The other ${long(now.waits)}`;
    const tax = now.extraTaxCents > 0
      ? `That adds ${fromCents(now.extraTaxCents)} to this year's federal tax.`
      : "The company has no taxable income this year, so the limit adds no tax for now.";
    const today = now.waits > 0 ? `${waiting} carries forward to later years. ${tax}` : "The limit does not hold it back.";

    const then = before.deductible === now.deductible
      ? "The rule for 2022 to 2024 would have given the same answer."
      : `Under the rule for 2022 to 2024, it could have deducted ${before.deductible === 0 ? "none of it" : `only ${long(before.deductible)}`}.`;
    return [headline, `${today} ${then}`];
  }

  // Every changing text on the page.
  function page(paid, tax) {
    const texts = {};
    const [headline, detail] = outcome(paid);
    texts["headline"] = headline;
    texts["detail"] = detail;
    texts["put-in"] = long(paid.total);
    texts["bubble"] = short(paid.value);
    paid.layers.forEach((layer, i) => {
      [texts[`share-${i}`], texts[`amounts-${i}`]] = share(layer);
    });
    // The last row adds up what the layers got. It has to equal the value.
    texts["total-in"] = short(paid.total);
    [texts["total-share"], texts["total-amounts"]] = share({ size: paid.total, gets: paid.paid });

    [texts["tax-headline"], texts["tax-detail"]] = interestAnswer(tax);
    tax.byLender.forEach((amount, i) => {
      texts[`interest-${i}`] = dollars(amount);
    });
    for (const when of ["now", "before"]) {
      const column = tax[when];
      const none = tax.interest === 0;
      texts[`${when}-share`] = none ? "None" : percent(column.deductible, tax.interest);
      texts[`${when}-amounts`] = none ? "No interest" : `${short(column.deductible)} of ${short(tax.interest)}`;
      const lines = [
        dollars(tax.interest),
        dollars(tax.earnings),
        dollars(column.subtracted),
        dollars(column.ati),
        dollars(column.limit),
        dollars(column.deductible),
        dollars(column.waits),
        fromCents(column.extraTaxCents),
      ];
      lines.forEach((text, i) => {
        texts[`line-${i + 1}-${when}`] = text;
      });
    }
    return texts;
  }

  return { dollars, fromCents, long, short, percent, cents, outcome, share, interestAnswer, page };
})();
