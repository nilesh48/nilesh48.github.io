// Every rate, bracket and dollar limit the tax calculators use, with its source.
// All of them were read on December 31, 2026. Rates are in percent.
"use strict";

const Rates = (() => {
  // A bracket is [over this much, tax on that much, rate on the rest].
  // The middle number is the one the official table prints. A test adds up the
  // brackets below it and checks that they agree, so a typing mistake shows.

  // Federal. 2026: Rev. Proc. 2025-32, sections 4.01, 4.03, 4.10 and 4.14.
  //          2027: Rev. Proc. 2026-35, sections 3.01, 3.03, 3.11 and 3.15.
  // zero and fifteen: the top of the 0% and 15% rates on long-term gains.
  // amt: the alternative minimum tax exemption, where it starts to shrink (by
  // 50 cents a dollar since 2026), and where its 28% rate starts.
  const FEDERAL = {
    2026: {
      single: { brackets: [[0, 0, 10], [12400, 1240, 12], [50400, 5800, 22], [105700, 17966, 24], [201775, 41024, 32], [256225, 58448, 35], [640600, 192979.25, 37]], deduction: 16100, zero: 49450, fifteen: 545500, amt: { exemption: 90100, shrinks: 500000, upper: 244500 } },
      joint: { brackets: [[0, 0, 10], [24800, 2480, 12], [100800, 11600, 22], [211400, 35932, 24], [403550, 82048, 32], [512450, 116896, 35], [768700, 206583.5, 37]], deduction: 32200, zero: 98900, fifteen: 613700, amt: { exemption: 140200, shrinks: 1000000, upper: 244500 } },
      separate: { brackets: [[0, 0, 10], [12400, 1240, 12], [50400, 5800, 22], [105700, 17966, 24], [201775, 41024, 32], [256225, 58448, 35], [384350, 103291.75, 37]], deduction: 16100, zero: 49450, fifteen: 306850, amt: { exemption: 70100, shrinks: 500000, upper: 122250 } },
      head: { brackets: [[0, 0, 10], [17700, 1770, 12], [67450, 7740, 22], [105700, 16155, 24], [201750, 39207, 32], [256200, 56631, 35], [640600, 191171, 37]], deduction: 24150, zero: 66200, fifteen: 579600, amt: { exemption: 90100, shrinks: 500000, upper: 244500 } },
    },
    2027: {
      single: { brackets: [[0, 0, 10], [12800, 1280, 12], [52025, 5987, 22], [109125, 18549, 24], [208325, 42357, 32], [264550, 60349, 35], [661375, 199237.75, 37]], deduction: 16600, zero: 51050, fifteen: 563200, amt: { exemption: 93000, shrinks: 515950, upper: 252500 } },
      joint: { brackets: [[0, 0, 10], [25600, 2560, 12], [104050, 11974, 22], [218250, 37098, 24], [416650, 84714, 32], [529100, 120698, 35], [793650, 213290.5, 37]], deduction: 33200, zero: 102100, fifteen: 633600, amt: { exemption: 144700, shrinks: 1031900, upper: 252500 } },
      separate: { brackets: [[0, 0, 10], [12800, 1280, 12], [52025, 5987, 22], [109125, 18549, 24], [208325, 42357, 32], [264550, 60349, 35], [396825, 106645.25, 37]], deduction: 16600, zero: 51050, fifteen: 316800, amt: { exemption: 72350, shrinks: 515950, upper: 126250 } },
      head: { brackets: [[0, 0, 10], [18250, 1825, 12], [69650, 7993, 22], [109100, 16672, 24], [208300, 40480, 32], [264550, 58480, 35], [661350, 197360, 37]], deduction: 24925, zero: 68350, fifteen: 598400, amt: { exemption: 93000, shrinks: 515950, upper: 252500 } },
    },
  };
  // 26 U.S.C. 1411(b). These limits never move with inflation.
  const NIIT = { rate: 3.8, over: { single: 200000, joint: 250000, separate: 125000, head: 200000 } };

  // New York State. 2026: Form IT-2105 instructions, page 10 and worksheets 1 to 16.
  //                 2027: Tax Law 601(a) to (c), clause (viii), and 601(d-6).
  // Above $107,650 of income, New York takes back the benefit of its lower
  // brackets. first: up to this taxable income the whole amount is taxed at one
  // rate. rows: [taxable income over, taken back already, taken back over the next $50,000].
  const NEW_YORK = {
    2026: {
      single: { brackets: [[0, 0, 3.9], [8500, 332, 4.4], [11700, 473, 5.15], [13900, 586, 5.4], [80650, 4191, 5.9], [215400, 12141, 6.85], [1077550, 71198, 9.65], [5000000, 449714, 10.3], [25000000, 2509714, 10.9]], first: { upTo: 215400, rate: 5.9 }, rows: [[215400, 567, 2047], [1077550, 2614, 30172], [5000000, 32786, 32500]] },
      joint: { brackets: [[0, 0, 3.9], [17150, 669, 4.4], [23600, 953, 5.15], [27900, 1174, 5.4], [161550, 8391, 5.9], [323200, 17928, 6.85], [2155350, 143430, 9.65], [5000000, 417939, 10.3], [25000000, 2477939, 10.9]], first: { upTo: 161550, rate: 5.4 }, rows: [[161550, 333, 807], [323200, 1140, 3071], [2155350, 4211, 60350], [5000000, 64561, 32500]] },
      head: { brackets: [[0, 0, 3.9], [12800, 499, 4.4], [17650, 712, 5.15], [20900, 879, 5.4], [107650, 5564, 5.9], [269300, 15101, 6.85], [1616450, 107381, 9.65], [5000000, 433894, 10.3], [25000000, 2493894, 10.9]], first: { upTo: 269300, rate: 5.9 }, rows: [[269300, 787, 2559], [1616450, 3346, 45260], [5000000, 48606, 32500]] },
    },
    2027: {
      single: { brackets: [[0, 0, 3.8], [8500, 323, 4.3], [11700, 461, 5.05], [13900, 572, 5.3], [80650, 4110, 5.8], [215400, 11926, 6.85], [1077550, 70983, 9.65], [5000000, 449499, 10.3], [25000000, 2509499, 10.9]], first: { upTo: 215400, rate: 5.8 }, rows: [[215400, 568, 2261], [1077550, 2829, 30172], [5000000, 33001, 32500]] },
      joint: { brackets: [[0, 0, 3.8], [17150, 652, 4.3], [23600, 929, 5.05], [27900, 1146, 5.3], [161550, 8229, 5.8], [323200, 17605, 6.85], [2155350, 143107, 9.65], [5000000, 417616, 10.3], [25000000, 2477616, 10.9]], first: { upTo: 161550, rate: 5.3 }, rows: [[161550, 333, 808], [323200, 1141, 3393], [2155350, 4534, 60350], [5000000, 64884, 32500]] },
      head: { brackets: [[0, 0, 3.8], [12800, 486, 4.3], [17650, 695, 5.05], [20900, 859, 5.3], [107650, 5457, 5.8], [269300, 14833, 6.85], [1616450, 107113, 9.65], [5000000, 433626, 10.3], [25000000, 2493626, 10.9]], first: { upTo: 269300, rate: 5.8 }, rows: [[269300, 787, 2827], [1616450, 3614, 45260], [5000000, 48874, 32500]] },
    },
  };
  // New York City residents, 2026: the same instructions, pages 8 and 10.
  // credit: a cut in the city rate for income up to $500,000. fixed: a small
  // flat credit for income up to $250,000.
  const NEW_YORK_CITY = {
    single: { brackets: [[0, 0, 3.078], [12000, 369, 3.762], [25000, 858, 3.819], [50000, 1813, 3.876]], credit: [[0, 0, 0.171], [12000, 21, 0.228]], fixed: 63 },
    joint: { brackets: [[0, 0, 3.078], [21600, 665, 3.762], [45000, 1545, 3.819], [90000, 3264, 3.876]], credit: [[0, 0, 0.171], [21600, 37, 0.228]], fixed: 125 },
    head: { brackets: [[0, 0, 3.078], [14400, 443, 3.762], [30000, 1030, 3.819], [60000, 2176, 3.876]], credit: [[0, 0, 0.171], [14400, 25, 0.228]], fixed: 63 },
  };
  // California, 2026: the yearly brackets in the state's 2027 payroll schedules
  // (Method B, tables 3 and 5 to 7), which print the rates at 110%.
  const CALIFORNIA = {
    single: [[0, 1], [11456, 2], [27157, 4], [42861, 6], [59498, 8], [75197, 9.3], [384109, 10.3], [460927, 11.3], [768213, 12.3]],
    joint: [[0, 1], [22912, 2], [54314, 4], [85722, 6], [118996, 8], [150394, 9.3], [768218, 10.3], [921854, 11.3], [1536426, 12.3]],
    head: [[0, 1], [22927, 2], [54316, 4], [70018, 6], [86654, 8], [102356, 9.3], [522385, 10.3], [626864, 11.3], [1044771, 12.3]],
  };
  // New Jersey: 2026 Form NJ-1040 instructions, page 63. The same since 2020.
  const NEW_JERSEY = {
    single: [[0, 0, 1.4], [20000, 280, 1.75], [35000, 542.5, 3.5], [40000, 717.5, 5.525], [75000, 2651.25, 6.37], [500000, 29723.75, 8.97], [1000000, 74573.75, 10.75]],
    joint: [[0, 0, 1.4], [20000, 280, 1.75], [50000, 805, 2.45], [70000, 1295, 3.5], [80000, 1645, 5.525], [150000, 5512.5, 6.37], [500000, 27807.5, 8.97], [1000000, 72657.5, 10.75]],
  };
  const likeSingle = (t) => ({ ...t, separate: t.single });
  const NEW_YORK_TEST = { least: 50, counts: ["treasury"], of: "US government debt", otherwise: { treasury: "interest" } };
  // Where a state differs from the federal rules:
  //   deduction         taken off before the tax
  //   lossLimit         how much of a loss may lower interest and dividends (federal: $3,000 of any income)
  //   noCarry           losses from past years do not count
  //   fundGainsAreDividends   losses on sales cannot lower gains paid out by a fund
  //   taxesOwnBonds     the state taxes interest on its own bonds as well
  //   wholeFundGain     the whole gain on a foreign fund is taxed in the year of sale. An assumption
  //                     for states that do not start from federal income or do not use its fund rules
  //   fundTest          a fund passes on the state's exemption only if at least this much of it ("least",
  //                     in percent) is in the kinds it "counts". If not, the state taxes the "otherwise" kinds
  //   late              said when the newest numbers of the state are older than the year asked for,
  //                     to people whose income is "above" the amount where it matters
  const STATES = {
    none: { name: "Texas, Florida or another state with no income tax", short: "Texas or Florida" },
    // Standard deduction for 2026: the same payroll schedules.
    // The fund test: Revenue and Taxation Code 17145, as quoted in the state's appeal decision 91-SBE-005.
    CA: { name: "California", short: "California", brackets: likeSingle(CALIFORNIA), deduction: { single: 5900, separate: 5900, joint: 11800, head: 11800 }, surtax: { over: 1000000, rate: 1 }, wholeFundGain: true, fundTest: { least: 50, counts: ["muniHome", "treasury"], of: "exempt bonds", otherwise: { muniHome: "muniAway", treasury: "interest" } }, late: { from: 2027, says: "California has not published its 2027 brackets. This uses the 2026 ones." } },
    // Illinois Department of Revenue, Publication 101, page 5.
    IL: { name: "Illinois", short: "Illinois", flat: 4.95, taxesOwnBonds: true },
    // G.L. c. 62, sections 2(c), 3 and 4. The 4% surtax line is the 2026 one.
    MA: { name: "Massachusetts", short: "Massachusetts", flat: 5, shortGains: 8.5, deduction: { single: 4400, separate: 4400, joint: 8800, head: 6800 }, surtax: { over: 1107750, rate: 4 }, lossLimit: 2000, late: { from: 2027, above: 1000000, says: "The income at which Massachusetts adds 4% rises each year. This uses the 2026 amount." } },
    // 2026 Form NJ-1040 instructions, pages 6, 7 and 63. The fund test: bulletin GIT-5, page 3.
    NJ: { name: "New Jersey", short: "New Jersey", brackets: { ...likeSingle(NEW_JERSEY), head: NEW_JERSEY.joint }, deduction: { single: 1000, separate: 1000, joint: 2000, head: 1000 }, lossLimit: 0, noCarry: true, wholeFundGain: true, fundTest: { least: 80, counts: ["muniHome", "treasury"], of: "exempt bonds", otherwise: { muniHome: "muniAway" } } },
    // The fund test: Form IT-201 instructions, line 28.
    NY: { name: "New York, outside New York City", short: "New York State", fundTest: NEW_YORK_TEST },
    NYC: { name: "New York City", short: "New York City", fundTest: NEW_YORK_TEST },
    // Pennsylvania Department of Revenue, Personal Income Tax Guide, "Dividends" and "Net gains".
    PA: { name: "Pennsylvania", short: "Pennsylvania", flat: 3.07, lossLimit: 0, noCarry: true, fundGainsAreDividends: true, wholeFundGain: true },
    // RCW 82.87.040 and .060. Short-term losses do not count. The deduction is the 2025 one.
    WA: { name: "Washington", short: "Washington State", longGains: { free: 278000, rate: 7, over: 1000000, more: 9.9 }, late: { from: 2026, says: "Washington takes $278,000 off the gain first. That is the 2025 amount, the newest one it has published." } },
    other: { name: "Another state (type its rate)", short: "Your state" },
  };
  const NY_DEDUCTION = { single: 8000, separate: 8000, joint: 16050, head: 11200 };
  for (const year of Object.keys(NEW_YORK)) NEW_YORK[year] = likeSingle(NEW_YORK[year]);

  // The most the US keeps from a dividend paid to a person who lives there:
  // IRS Tax Treaty Table 1 (Rev. May 2023), "Paid by U.S. corporations, general".
  // Without a treaty: 30%, 26 U.S.C. 871(a)(1).
  const COUNTRIES = {
    AU: { name: "Australia", dividends: 15 },
    BR: { name: "Brazil", dividends: 30 },
    CA: { name: "Canada", dividends: 15 },
    CN: { name: "China", dividends: 10 },
    FR: { name: "France", dividends: 15 },
    DE: { name: "Germany", dividends: 15 },
    HK: { name: "Hong Kong", dividends: 30 },
    IN: { name: "India", dividends: 25 },
    IE: { name: "Ireland", dividends: 15 },
    IL: { name: "Israel", dividends: 25 },
    IT: { name: "Italy", dividends: 15 },
    JP: { name: "Japan", dividends: 10 },
    MX: { name: "Mexico", dividends: 10 },
    NL: { name: "Netherlands", dividends: 15 },
    NZ: { name: "New Zealand", dividends: 15 },
    PH: { name: "Philippines", dividends: 25 },
    SG: { name: "Singapore", dividends: 30 },
    KR: { name: "South Korea", dividends: 15 },
    ES: { name: "Spain", dividends: 15 },
    SE: { name: "Sweden", dividends: 15 },
    CH: { name: "Switzerland", dividends: 15 },
    TH: { name: "Thailand", dividends: 15 },
    AE: { name: "United Arab Emirates", dividends: 30 },
    GB: { name: "United Kingdom", dividends: 15 },
    ZZ: { name: "Another country with no US tax treaty", dividends: 30 },
  };

  // India, tax year 2026-27. Slabs: Income-tax Act, 2025, section 202. Long-term
  // gains: section 197. More than 24 months: section 2(101). Up to ₹12 lakh, a
  // rebate removes the tax at slab rates, but not the tax on long-term gains:
  // section 156(2) and (3). Surcharge and 4% cess: Finance Act, 2026, section 3(4),
  // table 10. On dividends and long-term gains the surcharge is at most 15%.
  const INDIA = {
    longGains: 12.5, cess: 4, longAfterYears: 2, mostSurcharge: 15,
    bands: [
      { key: "0", name: "Up to ₹12 lakh (0%, after a rebate)", rate: 0, surcharge: 0 },
      { key: "15", name: "₹12 lakh to ₹16 lakh (15%)", rate: 15, surcharge: 0 },
      { key: "20", name: "₹16 lakh to ₹20 lakh (20%)", rate: 20, surcharge: 0 },
      { key: "25", name: "₹20 lakh to ₹24 lakh (25%)", rate: 25, surcharge: 0 },
      { key: "30", name: "₹24 lakh to ₹50 lakh (30%)", rate: 30, surcharge: 0 },
      { key: "30a", name: "₹50 lakh to ₹1 crore (30%, surcharge 10%)", rate: 30, surcharge: 10 },
      { key: "30b", name: "₹1 crore to ₹2 crore (30%, surcharge 15%)", rate: 30, surcharge: 15 },
      { key: "30c", name: "More than ₹2 crore (30%, surcharge 25%)", rate: 30, surcharge: 25 },
    ],
  };
  // United Kingdom outside Scotland, tax year 2026-27: gov.uk pages on income tax rates, tax
  // on dividends and capital gains tax rates.
  const UK = {
    bands: [
      { key: "basic", name: "Basic rate (20%)", income: 20, dividends: 10.75, gains: 18 },
      { key: "higher", name: "Higher rate (40%)", income: 40, dividends: 35.75, gains: 24 },
      { key: "additional", name: "Additional rate (45%)", income: 45, dividends: 39.35, gains: 24 },
    ],
  };
  return { FEDERAL, NIIT, STATES, NEW_YORK, NEW_YORK_CITY, NY_DEDUCTION, COUNTRIES, INDIA, UK };
})();
