import { el, frame, load, fail, money, millions, pct, count, day, filingUrl, factUrl, finds, formerly, PARTS, CHARTABLE, partsFor, HOME_TAG } from "./common.js";
import { segments, legend, lines, table } from "./charts.js";

frame("companies.html");
const app = document.getElementById("app");
const PAGE = 50;

const US_NAMES = {
  paid_total: "Income tax paid, total", paid_federal: "US federal", paid_state: "US state and local",
  paid_foreign: "Foreign", expense: "Income tax expense", current_expense: "Current tax expense",
  current_federal: "Current: US federal", current_state: "Current: US state and local",
  current_foreign: "Current: foreign", deferred_expense: "Deferred tax expense",
  pretax: "Pre-tax income", pretax_domestic: "Pre-tax income: US", pretax_foreign: "Pre-tax income: foreign",
  etr_reported: "Effective tax rate, as stated", statutory_rate: "Statutory rate the tax is measured against",
  research: "Research and development expense", share_sales: "Cash from selling shares it held",
};
const HOME_NAMES = {
  ...US_NAMES, paid_federal: "Home country (national)", paid_state: "State or local, home country",
  paid_foreign: "Outside the home country", current_federal: "Current: home country (national)",
  current_state: "Current: state or local, home country", current_foreign: "Current: outside the home country",
  pretax_domestic: "Pre-tax income: home country", pretax_foreign: "Pre-tax income: outside the home country",
};
const namesFor = (y) => (y.home.status === "us" ? US_NAMES : HOME_NAMES);
const isRate = (k) => k === "etr_reported" || k === "statutory_rate";
// A reported figure that totals and charts can use, or null.
const use = (y, k) => (y.not_used.includes(k) ? null : y.reported[k] ?? null);
const calc = () => el("span", { class: "tag calc" }, "calculated");
const share = (e, key) => (e.total > 0 && e[key] !== null ? e[key] / e.total : null);

let index;
const state = { q: "", sector: "", split: "", sort: "total", down: true, shown: PAGE };

async function start() {
  try { index = await load("data/companies.json"); } catch (error) { fail(app, error); return; }
  addEventListener("hashchange", route);
  route();
}

function route() {
  const id = location.hash.slice(1);
  if (/^\d+$/.test(id)) showCompany(id); else showList();
}

// ---------------------------------------------------------------- list
function matches(e) {
  const q = state.q.trim().toLowerCase();
  if (q && !finds(e, q) && !e.industry.toLowerCase().includes(q)) return false;
  if (state.sector && e.sector !== state.sector) return false;
  const three = e.status === "ties" || e.status === "does_not_tie";
  if (state.split === "three" && !three) return false;
  if (state.split === "some" && (three || e.status === "no_split" || e.status === "nothing")) return false;
  if (state.split === "none" && e.status !== "no_split" && e.status !== "nothing") return false;
  if (state.split === "gap" && e.status !== "does_not_tie") return false;
  return true;
}

// In the list a figure of $100 million or more needs no decimal. The company's own page has every figure in full.
const short = (n) => (n !== null && Math.abs(n) >= 1e8 ? count(Math.round(n / 1e6)) : millions(n));

const COLUMNS = [
  { key: "name", label: "Company", get: (e) => e.name },
  { key: "end", label: "Year ended", get: (e) => e.end },
  { key: "total", label: "Tax paid ($M)", num: true, get: (e) => e.total },
  { key: "federal", label: "Federal", num: true, get: (e) => share(e, "federal") },
  { key: "state", label: "State", num: true, get: (e) => share(e, "state") },
  { key: "foreign", label: "Foreign", num: true, get: (e) => share(e, "foreign") },
  { key: "expense", label: "Tax expense ($M)", num: true, get: (e) => e.expense },
];

function showList() {
  document.title = "Companies - Tax Disclosure Explorer";
  const sectors = [...new Set(index.map((e) => e.sector))].sort();
  const results = el("div", { id: "results" });
  const pick = (name, label, options) => {
    const s = el("select", { onchange: (ev) => { state[name] = ev.target.value; state.shown = PAGE; draw(); } },
      options.map(([value, text]) => el("option", { value }, text)));
    s.value = state[name];
    return el("label", { class: "field" }, label, s);
  };
  const search = el("input", { type: "search", placeholder: "Name, ticker or industry", autocomplete: "off",
    oninput: (ev) => { state.q = ev.target.value; state.shown = PAGE; draw(); } });
  search.value = state.q;
  app.replaceChildren(
    el("h1", {}, "Companies"),
    el("p", { class: "lede" }, `Income tax paid by ${count(index.length)} large companies that file annual reports with the SEC, from the latest report each has filed under the new disclosure rule. Choose a company to see its history and data checks.`),
    el("div", { class: "panel" },
      el("div", { class: "filters" },
        el("label", { class: "field" }, "Search", search),
        pick("sector", "Sector", [["", "All sectors"], ...sectors.map((s) => [s, s])]),
        pick("split", "Federal, state, foreign split", [["", "Any"], ["three", "All three reported"],
          ["some", "Only some reported"], ["none", "None in this data"], ["gap", "Parts do not add up"]])),
      results));

  function draw() {
    const col = COLUMNS.find((c) => c.key === state.sort);
    const rows = index.filter(matches).sort((a, b) => {
      const x = col.get(a), y = col.get(b);
      if (x === null || y === null) return (x === null) - (y === null);  // blanks always last
      const order = typeof x === "string" ? x.localeCompare(y) : x - y;
      return state.down ? -order : order;
    });
    const head = el("tr", {}, COLUMNS.map((c) => el("th", { scope: "col", class: c.num ? "n" : c.key === "end" ? "end" : null,
      "aria-sort": c.key === state.sort ? (state.down ? "descending" : "ascending") : null },
    el("button", { type: "button", onclick: () => {
      if (state.sort === c.key) state.down = !state.down; else { state.sort = c.key; state.down = Boolean(c.num); }
      draw();
      results.querySelector(`[data-k="${c.key}"]`)?.focus();
    }, "data-k": c.key }, c.label, c.key === state.sort ? (state.down ? " \u2193" : " \u2191") : ""))));
    const body = rows.slice(0, state.shown).map((e) => el("tr", {},
      el("th", { scope: "row" }, el("a", { href: `#${e.cik}` }, e.name),
        e.tickers[0] ? el("span", { class: "quiet small" }, ` ${e.tickers[0]}`) : null,
        el("span", { class: "quiet small end-under", "aria-hidden": "true" }, `Year ended ${day(e.end)}`),
        state.q.trim() && formerly(e, state.q) ? el("span", { class: "quiet small" }, ` formerly ${formerly(e, state.q)}`) : null,
        HOME_TAG[e.home] ? [" ", el("span", { class: "tag calc" }, HOME_TAG[e.home])] : null,
        e.misscaled ? [" ", el("span", { class: "tag warn" }, "unit may be wrong")] : null,
        e.sign_doubt ? [" ", el("span", { class: "tag warn" }, "sign may be wrong")] : null,
        e.label_doubt ? [" ", el("span", { class: "tag warn" }, "label may be wrong")] : null,
        e.status === "does_not_tie" ? [" ", el("span", { class: "tag warn" }, "parts do not add up")] : null),
      el("td", { class: "n end" }, day(e.end)), el("td", { class: "n" }, short(e.total)),
      PARTS.map((p) => el("td", { class: "n" }, pct(share(e, p.key), 0))),
      el("td", { class: "n" }, short(e.expense))));
    results.replaceChildren(...[
      el("p", { class: "small quiet", role: "status" }, rows.length
        ? `${count(rows.length)} ${rows.length === 1 ? "company" : "companies"}. Federal, state and foreign are shares of the total paid; a dash means the figure is not in this data. \u201cFederal\u201d is US federal tax unless the company carries a home-country label.`
        : "No company matches. Clear the search or choose another filter."),
      rows.length ? el("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": "Company table" },
        el("table", {}, el("thead", {}, head), el("tbody", {}, body))) : null,
      rows.length > state.shown ? el("div", { class: "actions" }, el("button", { class: "btn ghost", type: "button",
        onclick: () => { state.shown += 100; draw(); } }, `Show more (${count(rows.length - state.shown)} left)`)) : null].filter(Boolean));
  }
  draw();
}

// ---------------------------------------------------------------- one company
const STATUS = {
  ties: "The three parts add up to the total.",
  does_not_tie: "The three parts do not add up to the total.",
  two_parts_tie: "The parts reported add up to the total, so nothing is left over.",
  partial: "The parts in this data do not cover the whole total. The remainder is calculated. It belongs to the parts marked \u201cnot in this data\u201d, or to countries or states that the report lists one by one.",
  no_split: "No federal, state or foreign split in this data. The report itself may still give one.",
  over: "The parts in this data come to more than the total. See the data checks below.",
  no_total: "Parts are reported, but there is no total in this data to check them against.",
  nothing: "No figure for income tax paid in this data.",
};

async function showCompany(cik) {
  app.replaceChildren(el("p", { class: "quiet" }, "Loading the company."));
  let c, missing = false;
  try { c = await load(`data/company/${cik}.json`); } catch { missing = true; }
  if (location.hash.slice(1) !== cik) return;  // the visitor has already moved on
  if (missing) {
    app.replaceChildren(el("h1", {}, "Company not found"),
      el("p", {}, "This company is not in the data set. It may be smaller than the size limit or in an industry the project leaves out."),
      el("div", { class: "actions" }, el("a", { class: "btn", href: "companies.html" }, "Back to all companies")));
    return;
  }
  document.title = `${c.name} - Tax Disclosure Explorer`;
  let year = c.years.at(-1);
  const detail = el("div");
  const choose = el("select", { onchange: (ev) => { year = c.years[Number(ev.target.value)]; draw(); } },
    c.years.map((y, i) => el("option", { value: String(i) }, `Year ended ${day(y.end)}`)).reverse());
  choose.value = String(c.years.length - 1);
  app.replaceChildren(
    el("p", { class: "small" }, el("a", { href: "#" }, "All companies")),
    el("h1", {}, c.name),
    el("p", { class: "quiet" }, [c.tickers.slice(0, 3).join(", "), c.industry, c.incorporated_in && `incorporated in ${c.incorporated_in}`].filter(Boolean).join(" \u00b7 ")),
    el("div", { class: "actions" }, el("label", { class: "field" }, "Fiscal year", choose)),
    detail, history(c));
  draw();
  scrollTo(0, 0);

  function draw() {
    const r = year.reported, k = year.calculated;
    detail.replaceChildren(
      el("section", { class: "panel" },
        el("h2", {}, "Income tax paid"),
        splitView(c, year),
      ),
      el("section", { class: "panel" },
        el("h2", {}, "Tax paid compared with tax expense"),
        el("p", { class: "quiet" }, "Expense is what the income statement records for the year. Tax paid is the cash that went out. They differ because of deferred tax, payments for other years and refunds."),
        el("dl", { class: "facts", style: "margin-top:1.1rem" },
          stat("Tax paid", money(use(year, "paid_total"))), stat("Tax expense", money(use(year, "expense"))),
          stat("Paid as a share of expense", pct(k.paid_to_expense, 0), "calculated"),
          stat("Effective tax rate", pct(r.etr_reported), "as stated by the company"),
          stat("Effective tax rate", pct(k.rate), "calculated: expense / pre-tax income"),
          stat("Tax paid / pre-tax income", pct(k.paid_to_pretax), "calculated"))),
      el("section", { class: "panel" },
        el("h2", {}, "Data checks"),
        year.flags.length
          ? el("ul", { class: "notes" }, year.flags.map((f) => (f.code.startsWith("label_")
            ? el("li", {}, "A label is wrong or doubtful. The note under \u201cIncome tax paid\u201d says more.")
            : el("li", {}, flagTitle(f.code, namesFor(year)), f.text, flagAmount(f)))))
          : el("p", {}, "These checks found nothing. They cannot see every figure filed under the wrong label, so compare the report before you rely on one.")),
      el("section", { class: "panel" },
        el("h2", {}, "Where each number comes from"),
        el("p", {}, `Annual report for ${day(year.start)} to ${day(year.end)}, filed ${day(year.filed)}${filedAs(c, year)}. `,
          el("a", { href: filingUrl(c.cik, year.accession) }, "Open the filing at the SEC"), "."),
        sourceTable(c, year)));
  }
}

// A company renamed later: its report still carries the name it had that day.
function filedAs(c, y) {
  const then = c.former_names.filter((n) => n.until >= y.filed).at(-1);
  return then ? ` under the name ${then.name}` : "";
}

function stat(label, value, note) {
  return el("div", {}, el("dt", {}, label), el("dd", {}, value, note ? el("small", {}, note) : null));
}
function flagTitle(code, names) {
  const concept = code.replace(/^(refund|amended|changed|conflict|sign|label)_/, "");
  return concept !== code && names[concept] ? el("strong", {}, `${names[concept]}. `) : null;
}
function flagAmount(f) {
  if (f.amount === undefined) return null;
  const n = Number(f.amount), rate = isRate(f.code.replace(/^(amended|changed)_/, ""));
  if (f.code === "rate_differs") return ` Difference: ${pct(n).replace("%", "")} points.`;
  const label = ["does_not_tie", "over"].includes(f.code) ? "Difference"
    : f.code.startsWith("amended_") ? "First reported" : f.code.startsWith("changed_") ? "Later figure" : "Amount";
  return ` ${label}: ${rate ? pct(n) : money(n)}.`;
}

const mislabeled = (y) => y.flags.filter((f) => f.code.startsWith("label_"));

function splitView(c, y) {
  const r = y.reported, total = r.paid_total ?? null, left = y.calculated.left_over;
  const names = namesFor(y), parts = partsFor(y.home.status);
  const has = parts.filter((p) => r[`paid_${p.key}`] !== undefined);
  const nodes = [];
  if (y.home.status !== "us") {
    nodes.push(el("p", {}, el("strong", {}, y.home.status === "other" ? "\u201cFederal\u201d is probably not US federal tax here. " : "It is unclear whether \u201cfederal\u201d means US federal here. "),
      "In the accounting rule and in this data, \u201cfederal\u201d means the national tax of a company's home country. ", y.home.reason,
      " The figures are therefore shown under home-country labels and left out of the US totals on this site. This data does not say how much tax the company paid in the United States. Some companies use the label for US tax all the same, so check the report."));
  }
  if (y.misscaled) {
    nodes.push(el("p", {}, `The tagged total is ${money(total)}, which looks like a unit error, so it is not charted or used.`));
  } else if (has.length) {
    const values = Object.fromEntries(parts.map((p) => [p.key, r[`paid_${p.key}`] ?? null]));
    const doubt = has.some((p) => use(y, `paid_${p.key}`) === null) || (total !== null && use(y, "paid_total") === null);
    const negative = has.some((p) => values[p.key] < 0) || (total !== null && total <= 0);
    values.rest = y.split_status === "partial" ? left : 0;
    if (mislabeled(y).length) {
      nodes.push(...mislabeled(y).map((f) => el("p", {}, f.text)));
    } else if (doubt) {
      nodes.push(el("p", {}, "At least one figure may have the wrong sign, so the split is shown as a table only. See the data checks below."));
    } else if (negative || values.rest < 0) {
      nodes.push(el("p", {}, "At least one figure is a net refund, so the split is shown as a table instead of a bar."));
    } else if (!CHARTABLE.includes(y.split_status)) {
      nodes.push(el("p", {}, "The split is shown as a table instead of a bar, because its shares of the total cannot be worked out from this data."));
    } else {
      nodes.push(el("div", { style: "margin-top:1rem" }, segments(values, { tall: true, withRest: true, title: c.name, names: parts })),
        el("div", { style: "margin-top:.7rem" }, legend([...has.filter((p) => values[p.key] > 0),
          ...(values.rest > 0 ? [{ label: "Not split out in this data (calculated)", cls: "k-rest" }] : [])])));
    }
  }
  if (!y.misscaled && (has.length || total !== null)) {
    const before = y.previous, was = before?.reported ?? {};
    const cell = (v) => (v === undefined || v === null ? "not in this data" : millions(v));
    // A star marks a figure that is shown but not used.
    const star = (year, k, text) => text + (year?.not_used.includes(k) ? " *" : "");
    const row = (label, k) => [label, star(y, k, cell(r[k])), ...(before ? [star(before, k, cell(was[k]))] : [])];
    const gap = (status, amount, wanted) => (wanted.includes(status) && amount ? amount : null);
    const line = (label, wanted) => {
      if (mislabeled(y).length) return [];  // a remainder of doubtful figures would mean nothing
      const now = gap(y.split_status, left, wanted), then = before && gap(before.split_status, before.left_over, wanted);
      if (now === null && !then) return [];
      const blank = (v) => (v === null || v === undefined ? "\u2014" : millions(v));
      return [[el("span", {}, label, " ", calc()), blank(now), ...(before ? [blank(then)] : [])]];
    };
    nodes.push(table("Income tax paid", [{ label: "$ millions, net of refunds" }, { label: `Year ended ${day(y.end)}`, num: true },
      ...(before ? [{ label: `Year before, same report (${day(before.end)})`, num: true }] : [])], [
      ...parts.map((p) => row(names[`paid_${p.key}`], `paid_${p.key}`)),
      ...line("Not split out", ["partial"]),
      ...line("Unexplained difference", ["does_not_tie", "over"]),
      ...line("Rounding", ["ties", "two_parts_tie"]),
      { total: true, cells: row("Total, as reported", "paid_total") },
    ], { bare: true }));
    if ([y, before].some((year) => year?.not_used.some((k) => k.startsWith("paid_"))))
      nodes.push(el("p", { class: "small quiet" }, "* As it stands in the data file. The sign or the label is wrong or doubtful, so this site does not use the figure."));
  }
  if (!y.misscaled && !mislabeled(y).length) nodes.push(el("p", { class: "small" }, STATUS[y.split_status]));
  if (y.countries) nodes.push(el("h3", { style: "margin-top:1.4rem" }, "Tax paid by country"),
    table("Tax paid by country", [{ label: "Country or state" }, { label: "$ millions, net of refunds", num: true }],
      y.countries.map((r) => [r.jurisdiction, millions(r.amount)]), { bare: true }));
  return nodes;
}

function sourceTable(c, y) {
  const names = namesFor(y);
  const rows = Object.keys(names).filter((k) => y.reported[k] !== undefined).map((k) => [
    names[k], isRate(k) ? pct(y.reported[k], 2) : millions(y.reported[k]),
    el("a", { href: factUrl(c.cik, y.tags[k]), class: "small", style: "overflow-wrap:anywhere" }, y.tags[k])]);
  return table("Source tags", [{ label: "Figure as reported" }, { label: "$ millions", num: true }, { label: "SEC data tag (links to the raw data)" }], rows, { summary: "Show each figure and its SEC data tag" });
}

function history(c) {
  const years = c.years;
  if (years.length < 2) return el("section", { class: "panel" }, el("h2", {}, "History"), el("p", {}, "Only one year is available, so there is no history to show yet."));
  const first = years[0].fy, last = years.at(-1).fy;
  const labels = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const by = new Map(years.map((y) => [y.fy, y]));
  const take = (k) => labels.map((fy) => { const y = by.get(fy); return y ? use(y, k) : null; });
  const series = [
    { label: "Tax paid", cls: "k-paid", stroke: "--paid", values: take("paid_total") },
    { label: "Tax expense", cls: "k-expense", stroke: "--expense", values: take("expense") },
  ].filter((s) => s.values.some((v) => v !== null));
  let starred = false;
  const cell = (y, k) => {
    if (y.reported[k] === undefined) return "\u2014";
    const star = y.not_used.includes(k); starred ||= star;
    return millions(y.reported[k]) + (star ? " *" : "");
  };
  const box = el("section", { class: "panel" }, el("h2", {}, "History"),
    el("p", { class: "quiet" }, "Each year uses that year's own annual report. A gap means the figure is not in this data."),
    el("div", { style: "margin-top:1rem" }, legend(series.map((s) => ({ ...s, line: true }))),
      lines(labels, series, { label: `${c.name}: tax paid and tax expense by fiscal year, ${first} to ${last}` })),
    table("Tax by fiscal year", [{ label: "Year ended" }, ...["Tax paid", ...(years.at(-1).home.status === "us" ? ["Federal", "State", "Foreign"] : ["Home country, national", "Home country, state", "Outside home country"]), "Tax expense", "Pre-tax income"].map((l) => ({ label: l, num: true })), { label: "Rate, as stated", num: true }],
      [...years].reverse().map((y) => [day(y.end), cell(y, "paid_total"), cell(y, "paid_federal"), cell(y, "paid_state"), cell(y, "paid_foreign"), cell(y, "expense"), cell(y, "pretax"), pct(y.reported.etr_reported)])),
    el("p", { class: "small quiet" }, "Amounts in the table are $ millions."));
  if (starred) box.append(el("p", { class: "small quiet" }, "* The unit, sign or label is wrong or doubtful in the data file, so the figure is left off the chart. Choose that year above to see why."));
  return box;
}

start();
