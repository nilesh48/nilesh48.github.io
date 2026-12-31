import { el, frame, load, fail, fold, deeper, wakeFolds, money, pct, count, day, filingUrl, PARTS } from "./common.js";
import { segments, legend, lines, bars, table } from "./charts.js";

frame("index.html");
const app = document.getElementById("app");

// Wording follows the sign of the number, so an update can never leave a
// sentence saying "fell" beside a rise.
const moved = (x, d = 0) => (x === null ? "did not change" : `${x < 0 ? "fell" : "rose"} ${pct(Math.abs(x), d)}`);
const signed = (x) => `${x > 0 ? "+" : ""}${pct(x, 0)}`;
const cents = (x) => `${Math.round(x * 100)} cents`;
const LABEL = { federal: "US federal", state: "US state and local", foreign: "Foreign" };

async function start() {
  let f, index;
  try { [f, index] = await Promise.all([load("data/findings.json"), load("data/companies.json")]); }
  catch (error) { fail(app, error); return; }
  const name = (cik) => index.find((e) => e.cik === cik)?.name ?? "one company";
  app.replaceChildren(...[lead(f), second(f), where(f), deeper("Go deeper", "Other ways to measure the change, four more findings, and how far to trust them.",
    [otherWays(f), totals(f, name), charge(f, name), cash(f), quality(f), trust(f)]), closing(f)].filter(Boolean));
  wakeFolds();
}

// Before and after, one pair of bars per part. Gray is context, blue is the new year.
function pairs(c) {
  const top = Math.max(...Object.keys(LABEL).flatMap((k) => [c[k].before, c[k].after]));
  return el("div", {},
    legend([{ label: "Year before", cls: "k-rest" }, { label: "First covered year", cls: "k-paid" }]),
    el("div", { style: "display:grid;gap:1.3rem" }, Object.entries(LABEL).map(([k, label]) => {
      const p = c[k];
      const tip = [{ value: money(p.before), label: "year before", cls: "k-rest" },
        { value: money(p.after), label: "first covered year", cls: "k-paid" },
        { value: signed(p.change), label: `change, ${count(p.companies)} companies` }];
      return el("div", {},
        el("h3", {}, `${label} `, el("span", { class: "quiet", style: "font-weight:400" }, `${signed(p.change)}, ${count(p.companies)} companies`)),
        bars([{ name: "Year before", value: p.before, label: money(p.before), cls: "k-rest", tip },
          { name: "First covered year", value: p.after, label: money(p.after), tip }], { max: top }));
    })),
    table("Tax paid, first covered year against the year before",
      [{ label: "Part" }, { label: "Companies", num: true }, { label: "Year before", num: true }, { label: "First covered year", num: true }, { label: "Change", num: true }],
      [...Object.entries(LABEL).map(([k, label]) => [label, count(c[k].companies), money(c[k].before), money(c[k].after), signed(c[k].change)]),
        { total: true, cells: ["Total income tax paid", count(c.total.companies), money(c.total.before), money(c.total.after), signed(c.total.change)] }]));
}

// The same change measured several ways, so one large company cannot pass for all.
function measures(c, national) {
  const without = c.federal_without;
  const rows = [
    { name: "Typical (median) company", change: c.median_federal_change, note: `${count(c.median_companies)} companies that paid the year before` },
    { name: `All ${count(c.companies)} added together`, change: c.federal.change, note: `${money(c.federal.before)} to ${money(c.federal.after)}` },
    ...[["1", "the largest fall"], ["5", "the five largest falls"], ["10", "the ten largest falls"]].map(([n, text]) => (
      { name: `Total without ${text}`, change: without[n].change, note: `${money(without[n].before)} to ${money(without[n].after)}` })),
    national && { name: "National corporation income tax receipts", change: national.change, cls: "k-rest",
      note: `${money(national.before)} to ${money(national.after)}, calendar ${national.year - 1} to ${national.year}` },
  ].filter(Boolean);
  const oneWay = rows.every((r) => r.change <= 0) || rows.every((r) => r.change >= 0);
  return el("div", {},
    el("h2", { style: "font-size:1.05rem" }, "Change in federal income tax paid, measured in different ways"),
    // Bars share one zero line, so they are drawn only when all changes go the same way.
    oneWay ? el("div", { style: "margin-top:.9rem" }, bars(rows.map((r) => ({ name: r.name, value: Math.abs(r.change), label: signed(r.change), cls: r.cls,
      tip: [{ value: signed(r.change), label: r.note }] })))) : null,
    table("Change in federal income tax paid", [{ label: "Measure" }, { label: "Change", num: true }, { label: "From and to", num: true }],
      rows.map((r) => [r.name, pct(r.change), r.note]), { open: !oneWay }));
}

function lead(f) {
  const c = f.comparison.year_1, five = c.federal_without["5"];
  return el("section", {},
    el("h1", { style: "max-width:28ch" }, `At ${count(c.median_companies)} large US companies, the typical federal income tax payment ${moved(c.median_federal_change)} in a year`),
    el("p", {}, "In plain words: how much income tax big US companies say they paid, to which governments, and whether it went up or down."),
    el("p", {}, `That is the middle company. Added together, the payments ${moved(c.federal.change)}${five.share_of_change > .5 ? ", mostly because of five very large companies" : ""}. `, el("a", { href: "#measures" }, "See it measured in other ways"), "."),
    el("div", { class: "actions" }, el("a", { class: "btn", href: "companies.html" }, "Look up a company"),
      el("a", { class: "btn ghost", href: "method.html" }, "How the numbers are made")),
    el("p", { class: "quiet small", style: "margin-top:1.4rem" }, "This shows what changed, not why. The companies chose to give the earlier year, so they are not a random sample. ", el("a", { href: "#trust" }, "How far to trust this")));
}

function otherWays(f) {
  const c = f.comparison.year_1, five = c.federal_without["5"], more = c.companies - c.median_companies;
  return fold("The same change, measured in other ways", "One large company can move a total, so here are the typical company, the total, and the total without the largest falls", [
    el("p", {}, `${count(c.companies)} companies gave the earlier year as well. ${count(c.median_companies)} of them paid federal tax in it, and the typical payment above is the middle one of those. The other ${count(more)} paid nothing or got a refund that year, so they have no percentage. They are in the totals.`),
    el("p", {}, `Added together, the payments of all ${count(c.companies)} ${moved(c.federal.change)}, from ${money(c.federal.before)} to ${money(c.federal.after)}. ${five.share_of_change === null ? "Without the five largest falls" : `The five largest falls equal ${pct(five.share_of_change, 0)} of that. Without them`}, the total ${moved(five.change)}.`),
    el("div", { class: "panel" }, measures(c, f.national))], "measures");
}

function trust(f) {
  const c = f.comparison.year_1, n = f.national;
  return fold("How far to trust this", "What this data can show, what it cannot, and the national figure beside it", [
    el("p", {}, `The year is each company\u2019s first under a new disclosure rule, ASU 2023-09. \u201cTypical\u201d is the middle one of the ${count(c.median_companies)} companies that paid federal tax the year before. ${count(c.companies - c.median_companies)} more paid nothing or got a refund that year, so they have no percentage.`),
    n ? el("p", {}, `For comparison, the US Treasury\u2019s corporation income tax receipts, net of refunds, ${moved(n.change)}, from ${money(n.before)} in calendar ${n.year - 1} to ${money(n.after)} in ${n.year}. That covers all corporations, not only the ones here.`) : null,
    el("ul", {},
      el("li", {}, `Federal payments went down at ${count(c.fell)} of the companies and up at ${count(c.rose)}.`),
      el("li", {}, "Companies did not have to split the earlier year, so this group chose itself. It is not a random sample."),
      el("li", {}, `The data shows what changed, not why. The July 2025 tax law may explain part of it: companies may deduct US research costs at once, may choose to deduct what was left of their 2022 to 2024 costs, and have full first-year depreciation again. Research costs alone explain less: ${count(c.no_research_expense.companies)} of the companies, with ${money(Math.abs(c.no_research_expense.amount))} of the ${money(Math.abs(c.federal.after - c.federal.before))} net change, have no research expense in this data, though some may give it another name.`),
      el("li", {}, "Payments and refunds for other years, and one-off gains, also move these figures."))], "trust");
}

function totals(f, name) {
  const c = f.comparison.year_1, big = c.largest_fall, sold = big.share_sales;
  const five = c.federal_without["5"].ciks.map(name);
  const year = (y) => `${money(y.amount)} in ${y.year}`;
  const unusual = sold && sold.years[1].amount > 2 * Math.max(sold.years[0].amount, sold.years[2].amount);
  return more("A few very large companies move the totals", "Federal, state and foreign payments, before and after", [
    el("p", {}, `The five largest falls in federal payments are at ${five.slice(0, -1).join(", ")} and ${five.at(-1)}. State payments of the whole group ${moved(c.state.change)} and foreign payments ${moved(c.foreign.change)}.`),
    el("p", {}, `${name(big.cik)} has the largest, ${money(Math.abs(big.amount))}. `,
      unusual ? [`The year it is measured against was not a usual one: its `,
        el("a", { href: filingUrl(big.cik, sold.accession) }, "annual report"),
        ` shows ${year(sold.years[1])} of cash from selling shares it held, against ${year(sold.years[0])} and ${year(sold.years[2])}. A company is taxed on a gain when it sells. This data does not say how much of the tax came from those sales.`]
        : null),
    el("p", { class: "small quiet" }, "Large moves like these are a feature of cash tax. They say nothing about whether a company paid the right amount.")],
  pairs(c));
}

function second(f) {
  const c = f.comparison.year_2;
  if (c.companies < 50) return el("p", { class: "quiet small", style: "margin-top:1.4rem" },  // too few to compare
    `Data as of ${day(f.as_of)}. ${c.companies ? "Only a few companies here had" : "No company here had"} reported a second year under the rule by then. Those reports are due from early 2027, and this page will then compare them.`);
  return el("section", {}, el("h2", {}, "The second year so far"),
    el("p", {}, `${count(c.companies)} companies have now filed a second covered year. Their federal payments ${moved(c.federal.change)}, state payments ${moved(c.state.change)} and foreign payments ${moved(c.foreign.change)}.`));
}

function finding(title, text, ...chart) {
  return el("section", { class: "finding" }, el("div", {}, el("h2", {}, title), text), el("div", { class: "panel" }, chart));
}
/** The same layout, folded under its title. */
function more(title, teaser, text, ...chart) {
  return fold(title, teaser, el("div", { class: "finding" }, el("div", {}, text), el("div", { class: "panel" }, chart)));
}

function where(f) {
  const a = f.where.all, s = f.where.fully_split;
  return finding(`Of each dollar of income tax these companies paid, about ${cents(a.federal_share)} went to the US federal government`, [
    el("p", {}, `${count(a.companies)} companies reported ${money(a.total)} of income tax paid in their first covered year, with a federal and a state figure.`),
    el("details", {}, el("summary", {}, "How this is counted"),
      el("p", {}, `The gray part is calculated, not reported: total less the parts given. It is mostly foreign tax. Many companies list countries one by one, and this data leaves those lines out.`),
      el("p", {}, `Companies whose \u201cfederal\u201d tax may be another country\u2019s are left out of US totals. `, el("a", { href: "method.html#home-country" }, "How that is decided"), "."),
      el("p", { class: "small quiet" }, `Check: at the ${count(s.companies)} companies whose parts cover the whole total, the federal share is ${pct(s.federal_share, 0)}.`))],
  legend([...PARTS, { label: "Not split out in this data (calculated)", cls: "k-rest" }]),
  segments(a, { tall: true, withRest: true, title: "Income tax paid" }),
  table("Where the tax went", [{ label: "Part" }, { label: "Amount", num: true }, { label: "Share", num: true }],
    [...PARTS.map((p) => [p.label, money(a[p.key]), pct(a[`${p.key}_share`])]),
      ["Not split out (calculated)", money(a.rest), pct(a.rest_share)],
      { total: true, cells: ["Total", money(a.total), "100.0%"] }]));
}

function charge(f, name) {
  const t = f.federal_trend, [before, now] = t.years.slice(-2);
  const low = t.years.slice(0, -1).filter((y) => y.rate <= now.rate + 0.025).map((y) => y.year);
  const top = t.income_without["1"], ten = t.income_without["10"], fell = t.federal_without["10"];
  return more(`Current federal tax expense was ${pct(now.rate, 0)} of US profit in fiscal ${now.year}, against ${pct(before.rate, 0)} the year before`,
    `A longer view, from ${t.years[0].year}, using tax expense instead of cash`, [
    el("p", {}, `This longer view uses tax expense, not cash, for the same ${count(t.companies)} companies every year. At the typical one of the ${count(t.median_federal_companies)} with such an expense the year before, it ${moved(t.median_federal_change)}. At the typical one of the ${count(t.median_income_companies)} with a US profit the year before, the profit ${moved(t.median_income_change)}.`),
    el("p", {}, `In total, the expense ${moved(t.federal_change)} and the income ${moved(t.income_change)}. ${top.share_of_change === null ? "" : `${name(top.ciks[0])} alone is ${pct(top.share_of_change, 0)} of the change in income. `}Without the ten largest rises, income ${moved(ten.change)}. Without the ten largest falls, the expense ${moved(fell.change)}.`),
    el("p", {}, `${low.length ? `The share was about this low in ${low.join(" and ")} too. ` : ""}Losses are included in the totals, and the tax includes US tax on some foreign income, so this is not an average tax rate.`)],
  el("h3", {}, "Current federal tax expense as a share of US pre-tax income"),
  el("div", { style: "margin-top:.8rem" }, lines(t.years.map((y) => y.year), [{ label: "of US pre-tax income", cls: "k-paid", stroke: "--paid", values: t.years.map((y) => y.rate) }],
    { format: (v) => pct(v, 0), full: (v) => pct(v), label: `Current federal tax expense as a share of US pre-tax income, ${t.years[0].year} to ${now.year}` })),
  table("Current federal tax expense and US pre-tax income", [{ label: "Fiscal year" }, { label: "Current federal expense", num: true }, { label: "US pre-tax income", num: true }, { label: "Share", num: true }],
    t.years.map((y) => [String(y.year), money(y.current_federal), money(y.pretax_domestic), pct(y.rate)])));
}

function cash(f) {
  // The first year is fixed: research costs had to be spread from 2022 on. Picking
  // the highest year instead would make the change look larger.
  const t = f.cash_trend, now = t.years.at(-1), first = t.years.find((y) => y.year === t.start);
  const ten = t.without_ten, whole = now.paid_to_expense - first.paid_to_expense;
  const few = Math.abs(ten[now.year] - ten[first.year]) < Math.abs(whole) / 2;
  return more(`Cash tax was ${pct(now.paid_to_expense, 0)} of tax expense in fiscal ${now.year}, against ${pct(first.paid_to_expense, 0)} in ${first.year}`,
    "What companies paid, beside the tax in their income statements", [
    el("p", {}, `This compares the income tax ${count(t.companies)} companies paid with the tax expense in their income statements. The comparison starts in ${first.year}, when US tax law began to make companies spread research deductions over several years, which brings payments forward.`),
    el("p", {}, `${few ? "Most of the change comes from a few companies. " : ""}Without the ten that moved it most, the figure went from ${pct(ten[first.year], 0)} to ${pct(ten[now.year], 0)}. At the typical company it went from ${pct(first.median_paid_to_expense, 0)} to ${pct(now.median_paid_to_expense, 0)}. The numbers fit the change in law but do not prove a link.`)],
  legend([{ label: "Income tax paid", cls: "k-paid", line: true }, { label: "Income tax expense", cls: "k-expense", line: true }]),
  lines(t.years.map((y) => y.year), [
    { label: "Income tax paid", cls: "k-paid", stroke: "--paid", values: t.years.map((y) => y.paid_total) },
    { label: "Income tax expense", cls: "k-expense", stroke: "--expense", values: t.years.map((y) => y.expense) }],
  { label: `Income tax paid and income tax expense, ${t.years[0].year} to ${now.year}` }),
  table("Income tax paid and expense", [{ label: "Fiscal year" }, { label: "Tax paid", num: true }, { label: "Tax expense", num: true }, { label: "Paid / expense", num: true }],
    t.years.map((y) => [String(y.year), money(y.paid_total), money(y.expense), pct(y.paid_to_expense, 0)])));
}

function quality(f) {
  const q = f.quality, l = f.lists.paid_federal;
  return more("The new figures mostly add up, but they are easy to miss", "How often the parts equal the total, and a gap in the SEC\u2019s ready-made lists", [
    el("p", {}, `Of ${count(q.three_parts_and_total)} companies that report all three parts and a total, the parts add up at ${count(q.status.ties)}, allowing only for rounding. At the other ${count(q.status.does_not_tie)} they do not. That can be a labeling slip in the data file, so check the report itself.`),
    el("p", {}, `The SEC publishes ready-made lists of each figure. For the federal split, its 2025 list holds ${count(l.also_in_list)} of the ${count(l.in_own_file)} companies here that report one. This project reads each company's own file instead.`),
    el("p", { class: "small" }, el("a", { href: "companies.html" }, "See the companies"), " and filter by \u201cParts do not add up\u201d.")],
  el("h3", {}, "Companies here with a federal figure for fiscal 2025"),
  el("div", { style: "margin-top:.9rem" }, bars([
    { name: "In their own SEC file", value: l.in_own_file, label: count(l.in_own_file) },
    { name: "Also in the SEC's ready-made list", value: l.also_in_list, label: count(l.also_in_list), cls: "k-rest" }])),
  table("Coverage of the SEC's ready-made lists, fiscal 2025", [{ label: "Figure" }, { label: "In own file", num: true }, { label: "Also in list", num: true }, { label: "Share", num: true }],
    [["paid_total", "Total"], ["paid_federal", "US federal"], ["paid_state", "US state and local"], ["paid_foreign", "Foreign"]]
      .map(([k, t]) => [t, count(f.lists[k].in_own_file), count(f.lists[k].also_in_list), pct(f.lists[k].share_listed, 0)])));
}

function closing(f) {
  const c = f.coverage, r = f.quality.reports;
  return el("section", {}, el("h2", {}, "What is behind this"),
    el("dl", { class: "facts", style: "margin-top:1.2rem" },
      [["Companies", count(c.companies), "public float of $700 million or more"],
        ["Company-years", count(c.company_years), "back to 2009 where it exists"],
        ["Report a federal figure", count(r.paid_federal), `${pct(r.paid_federal / c.companies, 0)} of companies`],
        ["Data as of", day(f.as_of), "from data.sec.gov"]].map(([t, v, n]) =>
        el("div", {}, el("dt", {}, t), el("dd", {}, v, el("small", {}, n))))),
    el("p", { style: "margin-top:1.4rem" }, "Investment managers, private equity firms, funds and partnerships are left out. So are most real estate trusts, but not all: some are listed under other industry codes and are still in. Every figure links to its SEC filing. ",
      el("a", { href: "data/covered-years.csv", download: true }, "Download the full table (CSV)"), "."));
}

start();
