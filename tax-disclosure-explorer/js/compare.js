import { el, frame, load, fail, money, millions, pct, count, day, finds, formerly, PARTS, CHARTABLE, partsFor } from "./common.js";
import { segments, legend, lines, table } from "./charts.js";

frame("compare.html");
const app = document.getElementById("app");
const MAX = 4;
let index, findings, chosen = [];

async function start() {
  try { [index, findings] = await Promise.all([load("data/companies.json"), load("data/findings.json")]); } catch (error) { fail(app, error); return; }
  const asked = location.hash.slice(1).split(",").map(Number).filter((n) => index.some((e) => e.cik === n));
  // Default: the largest taxpayers that report all three parts.
  chosen = (asked.length ? asked : index.filter((e) => e.status === "ties" && e.home === "us").slice(0, 3).map((e) => e.cik)).slice(0, MAX);
  build();
}

function build() {
  const picked = el("ul", { class: "chips", "aria-label": "Companies being compared" });
  const options = el("ul", { class: "options", hidden: true });
  const message = el("p", { class: "small quiet", role: "status" });
  const output = el("div");
  const input = el("input", { type: "search", placeholder: "Type a name or ticker", autocomplete: "off", oninput: suggest });

  function suggest() {
    const q = input.value.trim();
    const found = q ? index.filter((e) => !chosen.includes(e.cik) && finds(e, q)).slice(0, 8) : [];
    options.hidden = !found.length;
    options.replaceChildren(...found.map((e) => el("li", {}, el("button", { type: "button", onclick: () => {
      chosen.push(e.cik); input.value = ""; suggest(); update(); input.focus();
    } }, e.name, e.tickers[0] ? el("span", { class: "quiet" }, `  ${e.tickers[0]}`) : null,
    formerly(e, q) ? el("span", { class: "quiet" }, `  formerly ${formerly(e, q)}`) : null))));
    message.textContent = q && !found.length ? "No other company matches that name." : "";
  }

  async function update() {
    history.replaceState(null, "", `#${chosen.join(",")}`);
    input.disabled = chosen.length >= MAX;
    input.placeholder = input.disabled ? "Four is the most; remove one first" : "Type a name or ticker";
    picked.replaceChildren(...chosen.map((cik) => {
      const name = index.find((e) => e.cik === cik).name;
      return el("li", {}, el("button", { type: "button", "aria-label": `Remove ${name}`, onclick: () => {
        chosen = chosen.filter((c) => c !== cik); update(); (picked.querySelector("button") ?? input).focus();
      } }, name, el("span", { "aria-hidden": "true" }, "  \u00d7")));
    }));
    if (!chosen.length) { output.replaceChildren(el("p", {}, "Add a company above to start.")); return; }
    try { draw(output, await Promise.all(chosen.map((c) => load(`data/company/${c}.json`)))); } catch (error) { fail(output, error); }
  }

  app.replaceChildren(
    el("h1", {}, "Compare"),
    el("p", { class: "lede" }, "Put up to four companies side by side, or see how the split differs by sector."),
    el("section", { class: "panel" }, el("label", { class: "field" }, "Add a company", input), options, message, picked),
    output, sectors());
  update();
}

const latest = (c) => c.years.at(-1);
const reported = (y, k) => (y.not_used.includes(k) ? null : y.reported[k] ?? null);

function draw(output, companies) {
  const link = (c) => el("a", { href: `companies.html#${c.cik}` }, c.name);
  const row = (label, fn) => [label, ...companies.map((c) => fn(latest(c)))];
  // One set of labels has to fit every company in the table.
  const elsewhere = companies.filter((c) => latest(c).home.status !== "us");
  const parts = !elsewhere.length ? PARTS : elsewhere.length === companies.length ? partsFor("other") : [
    { ...PARTS[0], label: "US federal, or home country (national)" },
    { ...PARTS[1], label: "US state and local, or state or local in the home country" },
    { ...PARTS[2], label: "Foreign, or outside the home country" }];
  output.replaceChildren(
    el("section", { class: "panel" }, el("h2", {}, "Latest covered year"),
      el("div", { style: "margin-top:1rem" }, legend([...parts, { label: "Not split out in this data (calculated)", cls: "k-rest" }])),
      elsewhere.length ? el("p", {}, `${elsewhere.map((c) => c.name).join(", ")}: the evidence does not show that \u201cfederal\u201d means US federal tax. In this data it means the national tax of a company's home country. The company page says more.`) : null,
      el("ul", { class: "bars", style: elsewhere.length ? "margin-top:1rem" : null }, companies.map((c) => {
        const y = latest(c), total = reported(y, "paid_total");
        const v = Object.fromEntries(PARTS.map((p) => [p.key, reported(y, `paid_${p.key}`)]));
        v.rest = y.split_status === "partial" ? y.calculated.left_over : 0;
        const drawable = !y.not_used.some((k) => k.startsWith("paid_")) && CHARTABLE.includes(y.split_status) && total > 0
          && PARTS.every((p) => v[p.key] === null || v[p.key] >= 0) && v.rest >= 0;
        return el("li", {}, el("span", { class: "name" }, c.name), drawable
          ? segments(v, { tall: true, withRest: true, title: c.name, names: partsFor(y.home.status) })
          : el("span", { class: "small quiet" }, y.calculated.parts_sum === null ? "No split in this data" : "Not drawn: it has a refund, a doubtful figure, or parts that do not fit the total"));
      })),
      table("Side by side", [{ label: "$ millions unless shown" }, ...companies.map((c) => ({ label: c.name, num: true }))], [
        row("Year ended", (y) => day(y.end)),
        row("Tax paid, total", (y) => millions(reported(y, "paid_total"))),
        ...parts.map((p) => row(p.label, (y) => millions(reported(y, `paid_${p.key}`)))),
        row("Tax expense", (y) => millions(reported(y, "expense"))),
        row("Pre-tax income", (y) => millions(reported(y, "pretax"))),
        row("Effective tax rate, as stated", (y) => pct(reported(y, "etr_reported"))),
        row("Tax paid / pre-tax income (calculated)", (y) => pct(y.calculated.paid_to_pretax)),
        row("Tax paid / tax expense (calculated)", (y) => pct(y.calculated.paid_to_expense, 0)),
        row("Do the parts add up?", (y) => (y.flags.some((f) => f.code.startsWith("label_")) ? "Label in doubt" : { ties: "Yes", two_parts_tie: "Yes", does_not_tie: "No", over: "No", partial: "Not fully split", no_total: "No total" }[y.split_status] ?? "No split")),
      ], { bare: true }),
      el("p", { class: "small" }, "Details: ", companies.flatMap((c, i) => [i ? ", " : "", link(c)]))),
    el("section", { class: "panel" }, el("h2", {}, "Tax paid as a share of pre-tax income"),
      el("p", { class: "quiet" }, "Calculated, for years with a pre-tax profit. One year can swing widely because of refunds and payments for other years. All charts share one scale. A year that ends in January to May is shown as the year before."),
      el("div", { style: "display:grid;gap:1.4rem;margin-top:1.2rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr))" }, small(companies)),
      table("Tax paid as a share of pre-tax income", [{ label: "Fiscal year" }, ...companies.map((c) => ({ label: c.name, num: true }))],
        span(companies).reverse().map((fy) => [String(fy), ...companies.map((c) => pct(rate(c, fy)))]))));
}

const YEARS = 10;
const rate = (c, fy) => c.years.find((y) => y.fy === fy)?.calculated.paid_to_pretax ?? null;
function span(companies) {
  const last = Math.max(...companies.map((c) => latest(c).fy));
  return Array.from({ length: YEARS }, (_, i) => last - YEARS + 1 + i);
}
function small(companies) {
  const years = span(companies);
  const all = companies.flatMap((c) => years.map((fy) => rate(c, fy))).filter((v) => v !== null);
  const cap = Math.min(1, Math.max(0.3, ...all));  // one odd year must not flatten the rest
  return companies.map((c) => {
    const values = years.map((fy) => { const v = rate(c, fy); return v !== null && v >= -0.2 && v <= 1 ? v : null; });
    const hidden = years.some((fy, i) => rate(c, fy) !== null && values[i] === null);
    return el("div", {}, el("h3", {}, c.name),
      values.some((v) => v !== null) ? lines(years, [{ label: "of pre-tax income", cls: "k-paid", stroke: "--paid", values }],
        { format: (v) => pct(v, 0), full: (v) => pct(v), height: 300, ceiling: cap, label: `${c.name}: tax paid as a share of pre-tax income` })
        : el("p", { class: "small" }, "No year with both figures."),
      hidden ? el("p", { class: "small quiet" }, "A year above 100% or below \u221220% is left off the chart; see the table.") : null);
  });
}

function sectors() {
  const rows = findings.sectors.map((r) => ({ ...r, name: r.sector }));
  return el("section", { class: "panel" }, el("h2", {}, "Split by sector"),
    el("p", { class: "quiet" }, "Sums over companies whose home country is shown to be the US and that report a total and at least the federal and state parts. Sectors with fewer than ten such companies are left out."),
    el("div", { style: "margin-top:1rem" }, legend([...PARTS, { label: "Not split out in this data (calculated)", cls: "k-rest" }])),
    el("ul", { class: "bars" }, rows.map((r) => el("li", {}, el("span", { class: "name" }, r.name), segments(r, { tall: true, withRest: true, title: r.name })))),
    table("Split by sector", [{ label: "Sector" }, { label: "Companies", num: true }, { label: "Total paid ($M)", num: true }, { label: "Federal", num: true }, { label: "State", num: true }, { label: "Foreign", num: true }, { label: "Not split out", num: true }],
      rows.map((r) => [r.name, `${count(r.companies)} of ${count(r.all_companies)}`, millions(r.total), ...["federal", "state", "foreign", "rest"].map((k) => pct(r[`${k}_share`]))])));
}

start();
