import { el, frame, load, fail, fold, deeper, wakeFolds, count, pct, day } from "./common.js";
import { table } from "./charts.js";

frame("method.html");
const app = document.getElementById("app");
const a = (href, text) => el("a", { href }, text);
const FASB = "https://storage.fasb.org/ASU%202023-09.pdf";
const LII = "https://www.law.cornell.edu/uscode/text/26/";

const STATUS = [
  ["ties", "All three parts, and they add up to the total"],
  ["two_parts_tie", "One or two parts, and they add up to the total"],
  ["partial", "One or two parts, with an amount left over"],
  ["does_not_tie", "All three parts, and they do not add up"],
  ["over", "One or two parts that come to more than the total"],
  ["no_total", "Parts, but no total"],
  ["no_split", "A total, but no parts"],
  ["nothing", "No figure for tax paid"],
];

async function start() {
  let f;
  try { f = await load("data/findings.json"); } catch (error) { fail(app, error); return; }
  const s = f.selection, q = f.quality, w = f.where, home = f.home_countries, labels = f.labels;
  const names = (all) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);
  const section = (title, teaser, ...nodes) => fold(title, teaser, nodes, title.startsWith("Whose federal") ? "home-country" : undefined);
  const list = (items) => items.map((c) => (c.ticker ? `${c.name} (${c.ticker})` : c.name)).join("; ");
  app.replaceChildren(
    el("h1", {}, "How the numbers are made"),
    el("p", { class: "lede" }, "Every figure is one a company put in the data file that goes with its annual report. Nothing is estimated, and a missing figure stays missing. Anything worked out here is marked \u201ccalculated\u201d."),

    deeper("Ten short parts", "Open the ones you want.", [
    section("The rule behind the new figures", "ASU 2023-09: what companies must now show, and from when",
      el("p", {}, "An accounting update from the Financial Accounting Standards Board, ", a(FASB, "ASU 2023-09"), ", applies to public companies for annual periods beginning after December 15, 2024. It asks for:"),
      el("ul", {},
        el("li", {}, "income taxes paid, net of refunds, split into federal, state and foreign (ASC 740-10-50-22);"),
        el("li", {}, "income taxes paid to any single jurisdiction that is 5% or more of the total (740-10-50-23);"),
        el("li", {}, "pre-tax income split between home country and foreign, and tax expense split into federal, state and foreign (50-10A and 50-10B).")),
      el("p", {}, "It applies going forward. Companies may restate earlier years but do not have to (740-10-65-9(d)). Amounts that are immaterial need not be split out (paragraph BC67), so a missing part is not proof that a company left something out.")),

    section("Whose federal tax is it?", "Why \u201cfederal\u201d is not always US tax, and how the home country is decided",
      el("p", {}, "In the accounting rule, \u201cfederal (national)\u201d means the country where the reporting company has its home, not always the United States (740-10-50-12). A Swiss company\u2019s \u201cfederal\u201d figure can be Swiss tax. The data does not name the country, so this site looks for evidence:"),
      el("ul", {},
        el("li", {}, "Each report compares its tax with a national statutory rate. If that is the US rate, 21% since 2018, the home country is treated as the US, even for a company incorporated abroad."),
        el("li", {}, "If it is another rate, the home country is treated as not the US. If the SEC also lists the company as incorporated in a US state, the evidence conflicts and the answer is \u201cunclear\u201d."),
        el("li", {}, "If the report tags no rate, a US state of incorporation decides, then the rate in the company\u2019s nearest other report. With neither, it is \u201cunclear\u201d.")),
      el("p", {}, `In the first covered year the answer is the US for ${count(home.companies.us)} companies, not the US for ${count(home.companies.other)} and unclear for ${count(home.companies.unclear)}. The last two groups are shown with \u201chome country\u201d labels and left out of every US total. Some of them may use the label for US tax after all. Their reports would settle it; this data cannot.`)),

    section("Which companies are in", "The size line, and who is left out by rule",
      el("p", {}, `Companies are chosen by rule, not picked. The one exception is the row for companies left out by the author. The starting point is ${count(s.candidates)} filers. Most state a public float (the market value of shares held by outsiders) of $700 million or more, the size line for a \u201clarge accelerated filer\u201d in `, a("https://www.law.cornell.edu/cfr/text/17/240.12b-2", "SEC Rule 12b-2"), `. The rest are listed companies that the SEC classes as large accelerated filers but whose float is missing or unusable in the lists. ${count(s.included)} remain after these are left out:`),
      table("Companies left out, by reason", [{ label: "Reason left out" }, { label: "Companies", num: true }],
        [...Object.entries(s.excluded).map(([k, n]) => [k, count(n)]), { total: true, cells: ["Included", count(s.included)] }], { bare: true }),
      el("p", {}, "The float is checked against total assets and the year before. One that is about 1,000 times too large was tagged in the wrong unit; it is corrected for this test only. The date beside a float is not relied on, because some companies leave an old one there."),
      s.no_size_figure.length ? el("p", {}, `Large listed companies left out because their float is missing or unusable: ${list(s.no_size_figure)}.`) : null,
      s.no_tax_figures.length ? el("p", {}, `Large listed companies left out because the SEC\u2019s data file lacks US dollar tax figures for the covered year: ${list(s.no_tax_figures)}. Some report in another currency or together with a parent.`) : null,
      el("p", {}, "Industry groups 62 and 67 cover investment managers, private equity firms, brokers, funds and most real estate trusts. They are left out as whole groups to avoid any conflict of interest with the author's work. Partnerships are left out because their income is generally taxed to their owners (", a(`${LII}701`, "IRC section 701"), ")."),
      el("p", {}, "Some real estate trusts are still in, because the SEC lists them under other codes, such as hotels or real estate operators. No field in this data marks them reliably. They pay little income tax, since they may deduct the dividends they pay (", a(`${LII}857`, "IRC section 857(b)(2)"), "), so they hardly move the totals.")),

    section("Which figure is used", "One report per year, and what happens when figures disagree",
      el("ul", {},
        el("li", {}, "Each year's figures come from that year's own annual report (Form 10-K), so they describe the same business on the same date. If the report was amended, the amended figure is used and noted."),
        el("li", {}, "Year-on-year comparisons take both years from the same report. If the report gives no earlier split, the earlier year's own report is used."),
        el("li", {}, "Only full fiscal years count. A year ending in January to May is grouped with the calendar year before."),
        el("li", {}, "\u201cFirst covered year\u201d means a company's first fiscal year that began after December 15, 2024. ", `Those years ended between ${day(f.coverage.earliest_year_end)} and ${day(f.coverage.latest_year_end)}; ${count(f.coverage.calendar_2025)} of ${count(f.coverage.companies)} ended on December 31, 2025.`))),

    section("Data checks", "Do the parts add up? Which labels look wrong?",
      el("p", {}, "The parts are added up and compared with the total. The only allowance is for rounding: half a unit for each figure, in the unit it was rounded to. This is how the first covered year came out:"),
      table("Do the parts add up?", [{ label: "What the company gives" }, { label: "Companies", num: true }],
        [...STATUS.map(([k, t]) => [t, count(q.status[k] ?? 0)]), { total: true, cells: ["All companies", count(q.companies)] }], { bare: true }),
      el("ul", {},
        el("li", {}, `Wrong unit. ${count(q.misscaled)} totals look as if they were tagged in the wrong unit, for example $42 billion at a company with a $5 million tax benefit. They are shown with a warning and left out of every total.`),
        el("li", {}, `Wrong sign. Reports print payments in brackets, and a bracket is sometimes tagged as a minus. A figure is doubted when a later report flips it, when current plus deferred tax disagrees, or when tax paid is negative beside a similar positive current tax expense. ${count(q.sign_doubts)} companies have such a figure in the first covered year. It is shown but left out of totals and charts.`),
        el("li", {}, `Wrong label. An amount can be right and carry the wrong name, and the parts may still add up. A figure is doubted when federal and state look swapped beside tax expense, or when a state figure seems to hold federal tax as well. Some of these reports were then opened and read. The data file is wrong for ${names(labels.wrong)}; their pages say what the report gives. It is right for ${names(labels.right)}. `,
          labels.not_read.length ? `Doubted but not compared with a report: ${names(labels.not_read)}. ` : null, "Wrong or doubtful figures are shown but left out of totals and charts. Others may remain."),
        el("li", {}, "Refunds. A negative figure means refunds were larger than payments. It is labeled, not corrected."),
        el("li", {}, "Effective tax rate. The stated rate is compared with tax expense divided by pre-tax income, and a gap of more than one point is labeled."),
        el("li", {}, "Later changes. If a later report gives a different figure for the same year, both are noted.")),
      el("p", {}, "A label describes the data file. It is not a finding about the company. The report itself is the authority.")),

    section("How firm is the federal share?", "The same share, worked out for five different groups",
      el("p", {}, "The federal share was worked out for several groups, to see whether the answer depends on who is counted."),
      table("Federal share of income tax paid", [{ label: "Group" }, { label: "Companies", num: true }, { label: "Federal share", num: true }], [
        ["Total, federal and state all reported (used on the front page)", count(w.all.companies), pct(w.all.federal_share)],
        ["Total and federal reported", count(w.federal_reported.companies), pct(w.federal_reported.federal_share)],
        ["Parts account for the whole total", count(w.fully_split.companies), pct(w.fully_split.federal_share)],
        ["First group without its ten largest taxpayers", count(w.without_ten_largest.companies), pct(w.without_ten_largest.federal_share)],
        ["Middle (median) company of the first group", count(w.all.companies), pct(w.median_federal_share)]], { bare: true })),

    section("Is the amount left over really foreign tax?", "A test on the companies that show both",
      el("p", {}, `Mostly, on this evidence. ${count(w.rest_against_foreign.companies)} companies report a federal and a state figure, no foreign figure, and an amount left over. Their left-over amounts come to ${pct(w.rest_against_foreign.ratio, 0)} of the current foreign tax expense in the same reports (median company ${pct(w.rest_against_foreign.median_ratio, 0)}). Cash and expense never match exactly. The site still calls the amount \u201cnot split out\u201d, because the data does not name it.`)),

    section("What this cannot show", "Tax by country, why a figure moved, and other limits",
      el("ul", {},
        el("li", {}, "Tax by country. Companies give it, but the SEC's data service leaves those lines out. The filings have them, on a part of the SEC website that asks automated tools for contact details, so they are not collected here. The code has a marked place to add them."),
        el("li", {}, "Figures labeled with a company's own tag, such as cash from selling tax credits (", a(`${LII}6418`, "IRC section 6418"), "). These can explain a gap."),
        el("li", {}, "Why a figure changed. Cash tax moves with refunds, audits, one-off gains, tax credits and payments for other years. Companies that chose to pay the 2017 tax on past foreign earnings in eight yearly installments also had the last and largest one, 25%, due in 2025 if they use the calendar year (", a(`${LII}965`, "IRC section 965(h)"), ")."),
        el("li", {}, `Every overlap between companies. A listed subsidiary can also be inside its listed parent\u2019s figures. ${count(f.subsidiaries.length)} such pairs are known here, and totals that hold both leave the subsidiary out: ${f.subsidiaries.map((x) => `${x.name} (inside ${x.parent})`).join("; ")}. Others may remain.`)),
      el("p", {}, "The July 2025 law changes mentioned on the front page are the deduction for US research costs (", a(`${LII}174A`, "IRC section 174A"), ", for tax years beginning after 2024), the choice to deduct what was left of the 2022 to 2024 costs (Public Law 119-21, section 70302(f)(2)), and full first-year depreciation for property acquired after January 19, 2025 (", a("https://www.irs.gov/pub/irs-drop/n-26-11.pdf", "IRS Notice 2026-11"), ").")),

    section("What moves a total", "Why the typical company comes first",
      el("p", {}, "A handful of companies can carry a total. So the front page gives the typical (median) company first, and then the total with and without the companies that moved it most. The cash comparison starts in 2022, a year fixed by the law and not by the result."),
      f.national ? el("p", {}, `The national figure is net corporation income tax receipts in the US Treasury\u2019s Monthly Treasury Statement, table 4, added up for each calendar year. It covers all corporations and counts tax when the Treasury records it, so it is a yardstick, not the same measure.`) : null),

    section("Sources and checking", "The SEC, the US Treasury and how the results were checked",
      el("p", {}, "All company data comes from ", a("https://www.sec.gov/search-filings/edgar-application-programming-interfaces", "the SEC's public data service"), " at data.sec.gov, read at half the SEC's published speed limit. National tax receipts come from ", a("https://fiscaldata.treasury.gov/datasets/monthly-treasury-statement/", "the Treasury\u2019s Fiscal Data service"), ". A separate script, which shares no code with the main one, asks a different SEC address for seventeen companies. From the tagged facts it then works out again which figures are doubtful, each home country and the front-page findings. All of its comparisons agreed on the last run."),
      el("p", {}, "Nilesh K set the goal. Claude, an AI system by Anthropic, wrote the code, the text and the tests. Nilesh has not yet reviewed the tax judgments."),
      el("p", {}, el("a", { href: "data/covered-years.csv", download: true }, "Download the full table (CSV)"), " to check or reuse any figure."))]));
  wakeFolds();
}
start();
