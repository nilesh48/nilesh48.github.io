// Every sentence and label that depends on a result. No page code here, so the
// tests can read the same words a visitor sees.
"use strict";

const Words = (() => {
  const { money, percent } = Format;
  const rate = (fraction) => percent(fraction * 100, 1);
  const { STATES, COUNTRIES, INDIA, UK } = Rates;
  const small = (n) => Math.abs(n) < 0.5;

  const PARTS = {
    keep: "You keep",
    federal: "Federal income tax",
    niit: "Net investment income tax",
    state: "State tax",
    withheld: "US tax taken from payouts",
    home: "Tax at home",
    lost: "Growth lost by paying tax early",
  };
  const COLORS = { keep: "keep", federal: "federal", niit: "niit", state: "state", withheld: "federal", home: "abroad", lost: "lost" };
  // Taxes as the bars show them: state and city are one part.
  function kinds(taxes) {
    const name = (key) => (key === "state" && !small(taxes.city) ? "State and city tax" : PARTS[key]);
    const amounts = { ...taxes, state: taxes.state + taxes.city };
    return ["federal", "niit", "state", "withheld", "home"].filter((key) => !small(amounts[key])).map((key) => ({ key, name: name(key), color: COLORS[key], amount: amounts[key] }));
  }

  const country = (who) => (who.country === "ZZ" ? "your country" : (["NL", "PH", "AE", "GB"].includes(who.country) ? "the " : "") + COUNTRIES[who.country].name);
  const place = (who) => (who.us ? STATES[who.state].short : COUNTRIES[who.country].name);

  // The main answer, in one sentence.
  function headline({ before, after }) {
    const b = before.rate, a = after.rate;
    if (a === null) return "Tax and losses take everything.";
    const same = rate(b) === rate(a);
    if (b > 0.0005 && a > 0.0005) return same ? `Tax takes nothing. You keep all ${rate(b)} a year.` : `${rate(b)} a year becomes ${rate(a)} after tax.`;
    if (b > 0.0005) return `It returns ${rate(b)} a year before tax. After tax you ${a < -0.0005 ? `lose ${rate(-a)} a year` : "get nothing"}.`;
    if (same) return b < -0.0005 ? `You lose ${rate(-b)} a year, before and after tax.` : "It returns nothing, before or after tax.";
    return a > b ? `You lose ${rate(-b)} a year before tax. A tax deduction for the loss makes it ${rate(-a)}.` : `You lose ${rate(-b)} a year before tax, and ${rate(-a)} after it.`;
  }

  function detail(plan, { before, after }) {
    const years = `${plan.years} year${plan.years === 1 ? "" : "s"}`;
    if (plan.reinvest || plan.years === 1) return `${money(plan.amount)} becomes ${money(before.end)} in ${years}. After tax you have ${money(after.end)}.`;
    return `${money(plan.amount)} pays back ${money(before.received)} in ${years}, counting the payouts and the sale. After tax you get ${money(after.received)}.`;
  }

  // Where the growth went: one row for each part of it.
  function parts(plan, { before, after, lost }) {
    const growth = before.received - plan.amount;
    const rows = [{ key: "keep", name: PARTS.keep, color: "keep", amount: after.received - plan.amount }, ...kinds(after.totals)];
    if (!small(lost)) rows.push({ key: "lost", name: PARTS.lost, color: "lost", amount: lost });
    // A bar can only show parts that are all above zero.
    const drawn = growth > 0 && rows.every((r) => r.amount >= 0);
    return { growth, drawn, rows: rows.map((r) => ({ ...r, share: growth > 0 ? (r.amount / growth) * 100 : null })) };
  }

  // How the state treats the gain on a foreign fund.
  function fundInState(who) {
    const { short, wholeFundGain, longGains } = STATES[who.state];
    if (who.state === "none" || longGains) return "";
    if (wholeFundGain) return ` ${short} is assumed to tax the whole gain in the year you sell.`;
    const name = { NYC: "New York State and New York City start", other: "Most states start" }[who.state] || `${short} starts`;
    return ` ${name} from federal income, which counts only the last year's share of the gain.`;
  }

  // Notes that both pages use.
  const usOnly = (who) => (Tax.homeKnown(who) ? [] : [`This counts US tax only. ${cap(country(who))} may tax this income too. Type its rates to include them.`]);
  // Said when a state's newest numbers are older than the year asked for.
  function late(who, agi) {
    const old = STATES[who.state].late;
    return old && who.year >= old.from && agi >= (old.above || 0) ? [old.says] : [];
  }
  function abroadRules(who, fund) {
    const list = [];
    if (who.country === "GB" && fund.uk !== "share") list.push(who.reporting ? "This counts the fund as a UK reporting fund. Some US funds are on the UK's list, including large index ETFs. If a fund is not, the UK taxes the gain as income." : "Without UK reporting status, the UK taxes the gain as income, not as a capital gain. Some US funds have that status, including large index ETFs.");
    if (who.country === "IN" && fund.uk === "interest") list.push("India taxes gains on funds that are mostly debt at your own rate, however long you held them. This assumes the rule covers US funds too.");
    if (who.country === "IN" && who.band === "0") list.push("At this income a rebate removes India's tax at your own rate, so there is nothing to credit the US tax against. Long-term gains are still taxed.");
    return list;
  }

  // Things worth knowing about this result. Shown under the answer.
  function notes(plan, who, fund, { after }) {
    const list = [];
    const last = after.sale.all;
    if (who.us) {
      if (plan.foreign && after.sale.gain > 0) {
        const f = last.with.fund;
        list.push(`US law treats most foreign mutual funds as passive foreign investment companies (PFICs). Without a special election, the gain is spread over the years you held it. Each earlier year is taxed at 37%, the top rate, whatever your own rate is. That is ${money(f.tax)} here, plus ${money(f.interest)} of interest for paying late.`);
        list.push(`An election made in time can lower this tax.${fundInState(who)}`);
      }
      const amt = last.with.amt - last.without.amt;
      if (amt >= 0.5) list.push(`The sale is large enough to bring the alternative minimum tax. It adds ${money(amt)} in the last year.`);
      const unused = last.with.lossWaits;
      if (unused >= 0.5) list.push(`The sale also leaves ${money(unused)} of capital loss you can use in later years. That is not counted here.`);
      list.push(...late(who, last.with.agi));
    } else {
      list.push(...usOnly(who));
      if (who.country === "SG" || who.country === "AE") list.push(`${who.country === "SG" ? "Singapore does not normally tax a person on income from abroad, or on gains from shares held as a personal investment" : "The United Arab Emirates has no income tax on people"}. The US tax is the only one.`);
      if (who.country === "IN") list.push(`India taxes payouts from abroad at your own rate and gives credit for the US tax.${fund.uk === "interest" ? "" : " Gains get the lower long-term rate only on shares held for more than 24 months."}`);
      if (who.country === "GB" && plan.payout > 0 && plan.mix.capital) list.push("The UK taxes the whole payout as a dividend, even the part that US tax rules call your own money back.");
      list.push(...abroadRules(who, fund));
      if (Math.max(...after.rows.map((r) => r.end)) > 60000) list.push("US shares can bring US estate tax when the owner dies. A return is due above $60,000 of US assets. Some treaties change this.");
    }
    return list;
  }
  const cap = (text) => text[0].toUpperCase() + text.slice(1);

  // The second page: one year of investment income.
  function yearly(total, taxes) {
    const rows = [{ key: "keep", name: PARTS.keep, color: "keep", amount: total - taxes.total }, ...kinds(taxes)];
    const drawn = total > 0 && rows.every((r) => r.amount >= 0);
    return { drawn, rows: rows.map((r) => ({ ...r, share: total > 0 ? (r.amount / total) * 100 : null })) };
  }
  function yearSays(total, taxes) {
    const tax = taxes.total;
    if (total < 0) return tax < -0.5 ? `Your investments lose ${money(-total)}. The loss saves you ${money(-tax)} of tax.` : tax > 0.5 ? `Your investments lose ${money(-total)}, and you still owe ${money(tax)} of tax on part of the income.` : `Your investments lose ${money(-total)}. The loss does not change this year's tax.`;
    if (total === 0 && small(tax)) return "Type some investment income to see the tax on it.";
    if (tax < -0.5) return `Your investments earn ${money(total)} and lower your other tax by ${money(-tax)}.`;
    if (small(tax)) return `You keep all ${money(total)}. This income adds no tax.`;
    return `Your investments earn ${money(total)}. You keep ${money(total - tax)}.`;
  }
  function yearNotes(who, t, fund = {}, income = {}) {
    const list = [];
    if (who.us) {
      const { gains, parts, lossUsedUp: used, lossWaits: waits } = t.with, limit = Rates.NIIT.over[who.status];
      if (gains.lossUsed >= 0.5) {
        const later = `${money(waits)} waits for later years.`;
        list.push(`Your losses are larger than your gains. ${waits < 0.5 ? `The difference, ${money(used)}, lowers other income this year.`
          : used < 0.5 ? `You have no taxable income for them to lower this year, so all ${later}`
            : used < gains.lossUsed - 0.5 ? `Your taxable income is low, so only ${money(used)} is used up this year. ${later}`
              : `${money(used)} lowers other income this year, the most allowed. ${later}`}`);
      }
      if (parts.at0 >= 0.5) list.push(`${money(parts.at0)} of your qualified dividends and long-term gains is taxed at 0%.`);
      if (parts.at20 >= 0.5) list.push(`${money(parts.at20)} of your qualified dividends and long-term gains is taxed at 20%, the top rate.`);
      if (t.niit >= 0.5) list.push(`The 3.8% net investment income tax applies because your income is over ${money(limit)}. That limit does not rise with inflation.`);
      if (t.with.amt - t.without.amt >= 0.5) list.push(`This income brings the alternative minimum tax. It adds ${money(t.with.amt - t.without.amt)}.`);
      if (t.with.reitDeduction >= 0.5) list.push(`The 20% deduction for section 199A dividends saves tax on ${money(t.with.reitDeduction)}.`);
      return [...list, ...late(who, t.with.agi)];
    }
    list.push(...usOnly(who));
    if (t.credit >= 0.5) list.push(`${cap(country(who))} gives credit for ${money(t.credit)} of the US tax, so you do not pay twice on the same income.`);
    if (t.withheld - t.credit >= 0.5 && Tax.homeKnown(who) && t.rates.payouts > 0) list.push(`${money(t.withheld - t.credit)} of the US tax gets no credit, because it is more than the tax at home on the same income.`);
    const sales = [income.shortGain || 0, income.longGain || 0];
    if (sales.some((n) => n !== 0)) list.push(...abroadRules(who, fund));
    else if (who.band === "0") list.push(...abroadRules(who, { uk: "share" }));
    if (t.rates.gainsAreIncome && Math.min(...sales) < 0 && Math.max(...sales) > 0) list.push("The UK taxes these gains as income, so the loss on one sale does not lower the gain on the other.");
    return list;
  }
  // What makes the steps and bumps in the chart of rates.
  function steps(who) {
    const { brackets, amt } = Rates.FEDERAL[who.year][who.status], { state } = who;
    const list = [
      `Each step up in the federal part is a new bracket. The top one, 37%, starts at ${money(brackets[6][0])} of taxable income.`,
      "Qualified dividends and long-term gains sit on top of other income. One more dollar of interest can push a dollar of them from 0% to 15%, or from 15% to 20%. Both dollars then cost more, so the rate jumps for a while.",
      `The 3.8% net investment income tax starts at ${money(Rates.NIIT.over[who.status])} of income.`,
      `Above ${money(amt.shrinks)}, the alternative minimum tax exemption shrinks with each dollar. This can raise the rate on large long-term gains.`,
    ];
    if (state === "NY" || state === "NYC") {
      const from = [107650, ...Rates.NEW_YORK[who.year][who.status].rows.map((r) => r[0])].map((n) => money(n));
      list.push(`New York takes back the benefit of its lower brackets. It does this over $50,000 of income, starting at ${from.slice(0, -1).join(", ")} and ${from[from.length - 1]}. The next dollar costs more there.`);
    }
    if (state === "CA") list.push("California adds 1% above $1,000,000 of taxable income.");
    if (state === "MA") list.push(`Massachusetts adds 4% above ${money(Rates.STATES.MA.surtax.over)}.`);
    if (state === "WA") list.push(`Washington taxes long-term gains above ${money(Rates.STATES.WA.longGains.free)}, and no other income here.`);
    return list;
  }

  // How each kind of income is treated, for the table of rates.
  // as: the kinds that count as another kind here, from Tax.throughFund.
  function rule(key, who, fund, as = {}) {
    if (as[key] && who.us) {
      const { short, fundTest: test } = STATES[who.state], taxes = who.state === "NYC" ? "New York State and City tax" : `${short} taxes`;
      return `${key === "muniHome" ? "Not taxed by the US" : "Taxed like wages"}. ${taxes} it, as less than ${test.least}% of the fund is in ${test.of}`;
    }
    const us = {
      interest: "Taxed like wages", ordinary: "Taxed like wages", shortDist: "Taxed like wages",
      reit: "Taxed like wages, after a 20% deduction", treasury: "Taxed like wages, but not by states",
      qualified: "Taxed at 0%, 15% or 20%", longDist: "Taxed at 0%, 15% or 20%", longGain: "Taxed at 0%, 15% or 20%", shortGain: "Taxed like wages",
      muniHome: "Not taxed", muniAway: "Not taxed by the US. Most states tax it",
      capital: "Not taxed now. It lowers your cost, so the gain is larger later",
    };
    if (who.us && key === "muniHome" && who.state === "IL") return "Not taxed by the US. Illinois taxes it";
    if (who.us) return us[key];
    const treaty = COUNTRIES[who.country].dividends;
    const taxed = treaty === 30 ? "The US keeps 30%" : `The US keeps ${treaty}%, the treaty rate`;
    if (key === "capital") return as.capital ? "Not taxed by the US. The UK taxes it like a dividend" : us.capital;
    if (["ordinary", "qualified", "reit"].includes(key) || (key === "longDist" && fund.reit)) return taxed;
    return ["interest", "treasury", "shortDist"].includes(key) ? "Not taxed by the US, if the fund reports it as this" : "Not taxed by the US";
  }

  // The tax of one year as a work paper: [label, law, with, without].
  function lines(who, all) {
    if (!who.us) return abroadLines(who, all);
    const a = all.with, b = all.without;
    const row = (label, law, pick, options = {}) => ({ label, law, with: pick(a), without: pick(b), ...options });
    const list = [
      row("Your other income", "", () => who.income),
      row("Income taxed like wages", "§61", (t) => t.likeWages),
      row("Qualified dividends and long-term gains", "§1(h)", (t) => t.lowRate),
      row(a.itemizes ? "Your deductions" : "Standard deduction", "§63", (t) => -t.deduction),
      row("20% deduction for REIT dividends", "§199A", (t) => -t.reitDeduction, { quiet: true }),
      row("Taxable income", "", (t) => t.taxable, { sum: true }),
      row("Tax on income taxed like wages", "§1", (t) => t.regular - Math.min(t.gainTax, t.regular)),
      row("Tax at 0%, 15% and 20%", "§1(h)", (t) => Math.min(t.gainTax, t.regular)),
      row("Alternative minimum tax", "§55", (t) => t.amt, { quiet: true }),
      row("Foreign fund: earlier years at 37%", "§1291", (t) => t.fund.tax, { quiet: true }),
      row("Foreign fund: interest", "§1291(c)", (t) => t.fund.interest, { quiet: true }),
      row("Net investment income tax, 3.8%", "§1411", (t) => t.niit),
      row(`${who.state === "NYC" ? "New York State" : STATES[who.state].short} tax`, "", (t) => t.state, { quiet: who.state === "none" }),
      row("New York City tax", "", (t) => t.city, { quiet: true }),
      row("All taxes", "", (t) => t.total, { sum: true }),
    ];
    return list.filter((r) => !(r.quiet && small(r.with) && small(r.without)));
  }
  function abroadLines(who, t) {
    const list = [
      { label: "Payouts for the year", law: "", with: t.payouts },
      { label: `Payouts the US taxes, at ${t.rate}%`, law: "§871(a)", with: t.taxedHere },
      { label: "US tax taken from payouts", law: "§1441", with: t.withheld },
    ];
    if (Tax.homeKnown(who) && t.rates.payouts + t.rates.longGains > 0) {
      list.push({ label: `Tax in ${country(who)} on ${t.own ? "other payouts" : "payouts"}, at ${percent(t.rates.payouts, 2)}`, law: "", with: t.onPayouts });
      if (t.own) list.push({ label: `Tax in ${country(who)} on interest, at ${percent(t.rates.interest, 2)}`, law: "", with: t.onInterest });
      list.push({ label: "Credit for the US tax", law: "", with: -t.credit });
      list.push({ label: `Tax in ${country(who)} on the sale`, law: "", with: t.onSale });
    }
    list.push({ label: "All taxes", law: "", with: t.total, sum: true });
    return list;
  }

  function investor(who, fund = {}) {
    if (!who.us) {
      const says = [`Lives in ${country(who)}`, "not a US taxpayer"], lower = (text) => text[0].toLowerCase() + text.slice(1);
      if (who.country === "IN") says.push(`other income ${lower(INDIA.bands.find((x) => x.key === who.band).name)}`);
      if (who.country === "GB") says.push(lower(UK.bands.find((x) => x.key === who.band).name));
      if (who.country === "GB" && fund.uk !== "share") says.push(`fund ${who.reporting ? "with" : "without"} UK reporting status`);
      return says.join(", ");
    }
    const files = { single: "single", joint: "married, filing together", separate: "married, filing separately", head: "head of household" }[who.status];
    return `${cap(files)}, ${money(who.income)} of other income, ${place(who)}, ${who.year} rules`;
  }

  // One line about each choice on the first page.
  const ABOUT = {
    index: "Owns a slice of every large US company. Small payouts, mostly qualified dividends.",
    active: "The manager trades often. The fund must pay out its gains each year, so the tax comes early.",
    stock: "Shares of a single company that pays a small dividend.",
    bdc: "A listed lender to mid-sized private companies. It pays out almost all of its interest income.",
    reit: "A company that owns buildings and pays out most of its rent.",
    bond: "Loans to large companies. The payouts are interest.",
    treasury: "Loans to the US government. States cannot tax the interest.",
    muni: "Loans to states and cities. The US does not tax the interest.",
    foreign: "A fund set up outside the US. Harsh US rules, called the PFIC rules, apply to US taxpayers. This one pays nothing out: all growth is in its price.",
  };

  return { PARTS, COLORS, ABOUT, kinds, headline, detail, parts, notes, yearly, yearSays, yearNotes, steps, rule, lines, investor, place, country, rate };
})();
