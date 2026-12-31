// The tax rules. Plain arithmetic on dollars. Nothing here reads or changes the page.
//
// Every answer is "the tax this income adds": the tax for the year with the
// income, less the tax for the same year without it.
"use strict";

const Tax = (() => {
  const { FEDERAL, NIIT, STATES, NEW_YORK, NEW_YORK_CITY, NY_DEDUCTION, COUNTRIES, INDIA, UK } = Rates;

  // The kinds of investment income. All are yearly dollar amounts.
  //   interest    US interest, or a fund payout reported as US interest
  //   ordinary    other dividends taxed like wages
  //   shortDist   short-term gains paid out by a fund, taxed like wages
  //   reit        REIT dividends that get the 20% deduction of section 199A
  //   treasury    US Treasury interest, free of state tax: 31 U.S.C. 3124
  //   muniHome    tax-exempt interest from the investor's own state
  //   muniAway    tax-exempt interest from other states
  //   qualified   qualified dividends
  //   longDist    long-term gains paid out by a fund: 26 U.S.C. 852(b)(3)(B)
  //   shortGain, longGain    gains (or losses) from the investor's own sales
  //   shortCarry, longCarry  losses carried in from earlier years, as positive numbers
  //   pfic        { gain, years, rate }: the sale of a foreign fund
  const NOTHING = { interest: 0, ordinary: 0, shortDist: 0, reit: 0, treasury: 0, muniHome: 0, muniAway: 0, qualified: 0, longDist: 0, shortGain: 0, longGain: 0, shortCarry: 0, longCarry: 0, pfic: null };

  const over = (x) => Math.max(0, x);
  // Tax from a bracket table: [over, tax on that much, rate on the rest].
  function step(table, amount) {
    if (amount <= 0) return 0;
    let row = table[0];
    for (const next of table) if (amount > next[0]) row = next;
    return row[1] + ((amount - row[0]) * row[2]) / 100;
  }
  // Fills in the middle number for a table of [over, rate].
  function withTax(table) {
    let tax = 0;
    return table.map(([from, rate], i) => {
      if (i > 0) tax += ((from - table[i - 1][0]) * table[i - 1][1]) / 100;
      return [from, tax, rate];
    });
  }

  // Short-term and long-term results are netted against each other: 26 U.S.C. 1222.
  // A net loss lowers other income by at most $3,000 a year ($1,500 for married
  // people filing separately). The rest waits for later years: 1211(b) and 1212(b).
  function netGains(i, status) {
    let short = i.shortGain - i.shortCarry;
    let long = i.longGain + i.longDist - i.longCarry;
    if (short < 0 && long > 0) { const both = short + long; long = over(both); short = Math.min(0, both); }
    else if (long < 0 && short > 0) { const both = short + long; short = over(both); long = Math.min(0, both); }
    const loss = over(-(short + long));
    const lossUsed = Math.min(loss, status === "separate" ? 1500 : 3000);
    return { short: over(short), long: over(long), lossUsed, lossLeft: loss - lossUsed };
  }

  // Splits long-term gains and qualified dividends among the 0%, 15% and 20%
  // rates: 26 U.S.C. 1(h). They sit on top of the other taxable income.
  function split(gains, below, rules) {
    const at0 = Math.min(gains, over(rules.zero - below));
    const at15 = Math.min(gains - at0, over(rules.fifteen - Math.max(rules.zero, below)));
    return { at0, at15, at20: gains - at0 - at15 };
  }

  // The sale of a foreign mutual fund (a PFIC) with no election: 26 U.S.C. 1291.
  // The gain is spread evenly over the years it was held. This year's share is
  // ordinary income. Each earlier share is taxed at that year's top rate (37%),
  // plus interest from that year's due date to this year's, compounded daily (6622).
  function foreignFund(pfic) {
    if (!pfic || pfic.gain <= 0) return { now: 0, earlier: 0, tax: 0, interest: 0 };
    const share = pfic.gain / pfic.years;
    let interest = 0;
    for (let wait = 1; wait < pfic.years; wait += 1) interest += share * 0.37 * (Math.pow(1 + pfic.rate / 100 / 365, 365 * wait) - 1);
    const earlier = share * (pfic.years - 1);
    return { now: share, earlier, tax: earlier * 0.37, interest };
  }

  // One year of tax for a US citizen, green card holder or US resident.
  // who: { year, status, state, income, itemized, stateRate }
  function year(who, income = {}) {
    const i = { ...NOTHING, ...income };
    const rules = FEDERAL[who.year][who.status];
    const lost = i.pfic && i.pfic.gain < 0 ? i.pfic.gain : 0;
    const fund = foreignFund(i.pfic);
    i.longGain += lost;
    const gains = netGains(i, who.status);

    const likeWages = i.interest + i.ordinary + i.shortDist + i.reit + i.treasury + fund.now + gains.short - gains.lossUsed;
    const lowRate = i.qualified + gains.long;
    const agi = who.income + likeWages + lowRate;
    const itemizes = (who.itemized || 0) > rules.deduction;
    const deduction = itemizes ? who.itemized : rules.deduction;

    // 26 U.S.C. 199A(a) and (b)(1)(B): 20% of REIT dividends, but not more than
    // 20% of taxable income that is not already taxed at the lower rates.
    const before = over(agi - deduction);
    const reitDeduction = Math.min(0.2 * i.reit, 0.2 * over(before - lowRate));
    const taxable = before - reitDeduction;
    const low = Math.min(lowRate, taxable);
    const rest = taxable - low;
    const parts = split(low, rest, rules);
    const ordinaryTax = step(rules.brackets, rest);
    const gainTax = 0.15 * parts.at15 + 0.2 * parts.at20;
    const regular = Math.min(ordinaryTax + gainTax, step(rules.brackets, taxable));

    // How much of a loss is used up this year, and how much waits: 26 U.S.C.
    // 1212(b)(2). With little other income, less of it is used up.
    const lossUsedUp = Math.min(gains.lossUsed, over(agi - deduction - reitDeduction + gains.lossUsed));
    const lossWaits = gains.lossUsed + gains.lossLeft - lossUsedUp;

    // Alternative minimum tax: 26 U.S.C. 55, and Form 6251. The standard
    // deduction does not count. The exemption shrinks by 50 cents a dollar.
    let minimumIncome = over(agi - (itemizes ? deduction : 0) - reitDeduction);
    // Married people filing separately add an extra amount once their exemption
    // has shrunk to zero: the last sentence of 55(d)(2).
    if (who.status === "separate") minimumIncome += Math.min(rules.amt.exemption, 0.5 * over(minimumIncome - rules.amt.shrinks - 2 * rules.amt.exemption));
    const exemption = over(rules.amt.exemption - 0.5 * over(minimumIncome - rules.amt.shrinks));
    const base = over(minimumIncome - exemption);
    const flat = (x) => 0.26 * x + 0.02 * over(x - rules.amt.upper);
    const lowInBase = Math.min(lowRate, base);
    const minimumParts = split(lowInBase, rest, rules);
    const minimum = Math.min(flat(base), flat(base - lowInBase) + 0.15 * minimumParts.at15 + 0.2 * minimumParts.at20);
    const amt = over(minimum - regular);

    // Net investment income tax: 26 U.S.C. 1411. A foreign fund's whole gain
    // counts, in the income test too: Treas. Reg. 1.1411-10(e).
    const net = over(likeWages + lowRate + fund.earlier);
    const niit = (NIIT.rate / 100) * Math.min(net, over(agi + fund.earlier - NIIT.over[who.status]));

    // Federal income includes only this year's share of a foreign fund's gain:
    // 1291(a)(1)(B). Most states start from that number.
    const home = stateTax(who, { agi: agi + (STATES[who.state].wholeFundGain ? fund.earlier : 0), i, gains });
    const federal = regular + amt + fund.tax + fund.interest;
    return {
      agi, deduction, itemizes, reitDeduction, taxable, rest, low, parts, ordinaryTax, gainTax, regular,
      minimumIncome, exemption, minimum, amt, net, niit, gains, lossUsedUp, lossWaits, fund, likeWages, lowRate,
      state: home.state, city: home.city, stateTaxable: home.taxable, stateNotes: home,
      federal, total: federal + niit + home.state + home.city,
    };
  }

  // Some states have their own rules for losses. This is the difference between
  // the gains or losses the state counts and the ones in federal income.
  function ownLossRules(place, i, gains) {
    if (place.lossLimit === undefined) return 0;
    const federal = gains.short + gains.long - gains.lossUsed;
    if (place.noCarry) {
      const fundGains = place.fundGainsAreDividends ? i.longDist : 0;
      return fundGains + over(i.shortGain + i.longGain + i.longDist - fundGains) - federal;
    }
    const lowers = Math.min(gains.lossUsed + gains.lossLeft, place.lossLimit, i.interest + i.ordinary + i.reit + i.qualified + i.muniAway);
    return gains.short + gains.long - lowers - federal;
  }

  // Tax of one state, and of New York City. "agi" is federal income. States
  // cannot tax US Treasury interest, and tax interest on other states' bonds.
  function stateTax(who, { agi, i, gains }) {
    const none = { state: 0, city: 0, taxable: 0 };
    const place = STATES[who.state];
    if (who.state === "none") return none;
    if (place.longGains) {
      const { free, rate, over: line, more } = place.longGains;
      const taxable = over(i.longGain + i.longDist - i.longCarry - free);
      return { ...none, taxable, state: (Math.min(taxable, line) * rate + over(taxable - line) * more) / 100 };
    }
    const income = agi - i.treasury + i.muniAway + (place.taxesOwnBonds ? i.muniHome : 0) + ownLossRules(place, i, gains);
    if (who.state === "other") return { ...none, taxable: over(income), state: (over(income) * (who.stateRate || 0)) / 100 };
    if (place.flat) {
      const taxable = over(income - (place.deduction ? place.deduction[who.status] : 0));
      const short = place.shortGains ? Math.min(gains.short, taxable) : 0;
      let tax = ((taxable - short) * place.flat + short * (place.shortGains || 0)) / 100;
      if (place.surtax) tax += (over(taxable - place.surtax.over) * place.surtax.rate) / 100;
      return { ...none, taxable, state: tax };
    }
    if (who.state === "NY" || who.state === "NYC") {
      const taxable = over(income - NY_DEDUCTION[who.status]);
      const state = newYork(NEW_YORK[who.year][who.status], taxable, income);
      if (who.state === "NY") return { ...none, taxable, state };
      const city = NEW_YORK_CITY[who.status === "separate" ? "single" : who.status];
      const credit = (agi <= 500000 ? step(city.credit, taxable) : 0) + (agi <= 250000 ? city.fixed : 0);
      return { taxable, state, city: step(city.brackets, taxable) - credit };
    }
    const taxable = over(income - place.deduction[who.status]);
    let tax = step(who.state === "CA" ? withTax(place.brackets[who.status]) : place.brackets[who.status], taxable);
    if (place.surtax) tax += (over(taxable - place.surtax.over) * place.surtax.rate) / 100;
    return { ...none, taxable, state: tax };
  }

  // New York's rate table plus the "recapture" worksheets for income over $107,650.
  function newYork(table, taxable, agi) {
    const plain = step(table.brackets, taxable);
    if (agi <= 107650) return plain;
    if (agi > 25000000) return (taxable * 10.9) / 100;
    const share = (from) => Number((Math.min(50000, over(agi - from)) / 50000).toFixed(4));
    if (taxable <= table.first.upTo) {
      const whole = (taxable * table.first.rate) / 100;
      return plain + (whole - plain) * share(107650);
    }
    const row = table.rows.filter(([from]) => taxable > from).pop();
    return plain + row[1] + row[2] * share(row[0]);
  }

  // What a part of a fund's payout counts as where the investor lives, if that is
  // not what its name says: { kind: counts as }. mix: the parts, in percent.
  function throughFund(who, mix) {
    // The UK taxes what a company pays as a dividend, even if US tax rules call it
    // a return of the owner's money: ITTOIA 2005, section 402, HMRC manual SAIM5210.
    if (!who.us) return who.country === "GB" ? { capital: "interest" } : {};
    // The parts of the payout stand in for the parts of the fund.
    const test = STATES[who.state].fundTest;
    return !test || test.counts.reduce((sum, kind) => sum + (mix[kind] || 0), 0) >= test.least ? {} : test.otherwise;
  }

  const less = (a, b, keys) => Object.fromEntries(keys.map((k) => [k, a[k] - b[k]]));
  // What the income adds, by kind of tax.
  function added(who, income) {
    const with_ = year(who, income), without = year(who);
    return { ...less(with_, without, ["federal", "niit", "state", "city", "total"]), withheld: 0, home: 0, with: with_, without };
  }

  // What one more $1,000 of one kind of income costs on top of a year's income, in percent.
  const KEYS = ["federal", "niit", "state", "city", "withheld", "home", "total"];
  function next(who, fund, key, income = {}) {
    const more = { ...income, [key]: (income[key] || 0) + 1000 };
    const both = who.us ? [year(who, more), year(who, income)] : [abroad(who, fund, more, sales(more)), abroad(who, fund, income, sales(income))];
    return Object.fromEntries(KEYS.map((k) => [k, ((both[0][k] || 0) - (both[1][k] || 0)) / 10]));
  }
  // For people in India "short" is held for up to 24 months and "long" for more.
  // Elsewhere they are two separate sales.
  const sales = (i) => [{ gain: i.shortGain || 0, years: 1 }, { gain: i.longGain || 0, years: 3 }];

  // One year for a person who is not a US taxpayer: 26 U.S.C. 871.
  // who: { country, band, reporting, homeDividends, homeGains }
  // fund: { reit, uk, direct } says how the investment is treated. uk is "interest"
  // for a fund that is mostly bonds, "fund" for other funds, "share" for a company.
  // direct: interest is the person's own, not paid by a fund, and sales are separate.
  // sale: gains by how long each piece was held: [{ gain, years }].
  function abroad(who, fund, income = {}, sale = []) {
    const i = { ...NOTHING, ...income };
    const rate = COUNTRIES[who.country].dividends;
    // Not taxed by the US: US interest and fund payouts reported as such
    // (871(h), (i) and (k)(1)), short-term gains paid out by funds (871(k)(2)),
    // long-term gains paid out by funds, tax-exempt interest, and gains from
    // selling shares (871(a)(2)). A REIT's payout of real estate gains is
    // taxed like a dividend for a small holder of a listed REIT: 897(h)(1).
    const taxedHere = i.ordinary + i.qualified + i.reit + (fund.reit ? i.longDist : 0);
    const withheld = (taxedHere * rate) / 100;
    const payouts = i.interest + i.ordinary + i.shortDist + i.reit + i.treasury + i.muniHome + i.muniAway + i.qualified + i.longDist;
    const rates = homeRates(who, fund);
    const own = fund.direct ? i.interest + i.treasury + i.muniHome + i.muniAway : 0;
    const onPayouts = ((payouts - own) * rates.payouts) / 100;
    const onInterest = (own * rates.interest) / 100;
    // The home country gives credit for the US tax, up to its own tax on the same income.
    const credit = Math.min(withheld, (taxedHere * rates.payouts) / 100);
    const onSale = homeSales(rates, sale, fund.direct);
    const home = onPayouts + onInterest - credit + onSale;
    return { federal: 0, niit: 0, state: 0, city: 0, withheld, home, total: withheld + home, taxedHere, payouts, own, onPayouts, onInterest, credit, onSale, rates, rate };
  }

  // The home country's tax on sales, after losses.
  function homeSales(rates, sale, separate) {
    const sum = (list) => list.reduce((total, s) => total + s.gain, 0);
    // UK: a loss does not lower gains that are taxed as income (HMRC manual
    // IFM13550). Pieces of one holding, sold together, are one gain or loss.
    if (rates.gainsAreIncome && separate) sale = sale.filter((s) => s.gain > 0);
    const long = sum(sale.filter((s) => s.years >= rates.longAfterYears));
    const short = sum(sale.filter((s) => s.years < rates.longAfterYears));
    // India: a short-term loss lowers any gain. A long-term loss lowers only
    // long-term gains: Income-tax Act, 2025, section 108(2).
    return (over(short) * rates.shortGains + over(long + Math.min(0, short)) * rates.longGains) / 100;
  }

  function homeRates(who, fund) {
    if (who.country === "IN") {
      const band = INDIA.bands.find((b) => b.key === who.band) || INDIA.bands.find((b) => b.key === "30");
      const full = (rate, most) => rate * (1 + Math.min(band.surcharge, most) / 100) * (1 + INDIA.cess / 100);
      const own = full(band.rate, 100), { mostSurcharge } = INDIA;
      // Section 76: gains on a fund that is mostly debt are short-term, however long it was held.
      return { payouts: full(band.rate, mostSurcharge), interest: own, shortGains: own, longGains: full(INDIA.longGains, mostSurcharge), longAfterYears: fund.uk === "interest" ? Infinity : INDIA.longAfterYears };
    }
    if (who.country === "GB") {
      const band = UK.bands.find((b) => b.key === who.band) || UK.bands[1];
      // A fund without UK reporting status: the gain is taxed as income (HMRC helpsheet HS265).
      const gainsAreIncome = fund.uk !== "share" && !who.reporting;
      const gains = gainsAreIncome ? band.income : band.gains;
      return { payouts: fund.uk === "interest" ? band.income : band.dividends, interest: band.income, shortGains: gains, longGains: gains, longAfterYears: 0, gainsAreIncome };
    }
    // Singapore and the United Arab Emirates do not tax this income. For other
    // countries the visitor can type the rates. Otherwise only US tax is counted.
    return { payouts: who.homeDividends || 0, interest: who.homeDividends || 0, shortGains: who.homeGains || 0, longGains: who.homeGains || 0, longAfterYears: 0 };
  }
  // Does the answer include the home country's tax?
  const homeKnown = (who) => ["IN", "GB", "SG", "AE"].includes(who.country) || (who.homeDividends || 0) > 0 || (who.homeGains || 0) > 0;

  return { NOTHING, step, withTax, netGains, split, foreignFund, year, stateTax, newYork, throughFund, added, next, sales, abroad, homeRates, homeKnown };
})();
