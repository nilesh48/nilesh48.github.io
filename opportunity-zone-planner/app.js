// Shows what the Python engine returns. No tax or investment arithmetic happens here:
// this file only formats numbers, draws charts and handles the form.
import { drawGap, drawValues, drawSplit } from "./charts.js";
import { el, usd, usd2, signed } from "./dom.js";
import { setUpLookup } from "./lookup.js";

const $ = (id) => document.getElementById(id);
const form = $("form");

const CASES = {
  start: {},
  lowfee: { zone_fee: "0.5", zone_upfront_fee: "0" },
  early: { years: "4" },
  loss: { zone_growth: "-3" },
  rural: { fund_type: "rural" },
};

let spec, rules, last;
let engine = "loading"; // loading, ready, failed
let sent = 0;

function fail() {
  engine = "failed";
  $("status").textContent = "The calculator could not load. It needs a connection to cdn.jsdelivr.net.";
  setForm(spec.defaults);
  for (const control of form.elements) control.disabled = true;
  getJSON("data/default.json").then((d) => {
    show(d);
    stale("The calculator could not load, so only the starting example is shown.");
  });
}

// ---- Form --------------------------------------------------------------------

function fillSelect(id, options) {
  for (const [value, label] of Object.entries(options)) $(id).append(el("option", { value }, label));
}

function setForm(values) {
  for (const [name, value] of Object.entries(values)) {
    const control = $(name);
    if (control.type === "checkbox") control.checked = value === true;
    else control.value = String(value);
  }
  if ("gain" in values) $("gain").value = Number(values.gain).toLocaleString("en-US");
  showYears();
}

function readForm() {
  const raw = {};
  for (const name of Object.keys(spec.defaults)) {
    const control = $(name);
    raw[name] = control.type === "checkbox" ? control.checked
      : name === "state_follows" ? control.value === "true" : control.value;
  }
  return raw;
}

const changedFromDefault = () => Object.entries(readForm()).some(([name, value]) =>
  String(value).replaceAll(",", "") !== String(spec.defaults[name]));

function showYears() {
  $("years-out").textContent = `${$("years").value} years`;
}

let timer;
function calculate() {
  if (engine === "failed") return;
  if (engine === "loading") {
    stale("The calculator is still loading. These are the starting numbers.");
    return;
  }
  clearTimeout(timer);
  timer = setTimeout(() => {
    sent += 1;
    worker.postMessage({ type: "run", id: sent, raw: readForm() });
  }, 120);
}

form.addEventListener("input", (event) => {
  if (event.target.name === "years") showYears();
  if (event.target.name === "gain_type" && spec.top_rates[event.target.value]) {
    $("fed_gain_now").value = $("fed_gain_later").value = spec.top_rates[event.target.value];
  }
  markCase(null);
  calculate();
});
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("click", (event) => {
  const name = event.target.dataset?.case;
  if (!name) return;
  setForm({ ...spec.defaults, ...CASES[name] });
  markCase(name);
  calculate();
});

function markCase(name) {
  for (const button of form.querySelectorAll("[data-case]")) {
    button.setAttribute("aria-pressed", String(button.dataset.case === name));
  }
}
markCase("start");

// ---- Results -------------------------------------------------------------------

function stale(text) {
  $("stale").hidden = !text;
  $("stale").textContent = text || "";
}

const WHO = { zone: "Fund", ordinary: "Paying now", even: "About even" };

function show(d) {
  last = d;
  stale("");
  $("window").textContent = d.window ? d.window.text : "";
  for (const control of form.elements) control.removeAttribute?.("aria-invalid");
  $("answer-body").hidden = $("details-body").hidden = !d.ok;
  for (const part of document.querySelectorAll(".live")) part.hidden = !d.ok;
  $("problems").hidden = d.ok;
  $("problems").replaceChildren();
  if (!d.ok) return showProblems(d.problems);

  $("verdict").textContent = d.verdict.headline;
  $("verdict-detail").textContent = d.verdict.detail;
  $("verdict-note").textContent = d.verdict.note;
  $("when").textContent = d.when;
  $("mini").textContent = `Result: ${d.verdict.short}`;
  $("risk").textContent = d.risk;
  for (const [id, side] of [["zone", d.zone], ["ord", d.ordinary]]) {
    $(`${id}-keep`).textContent = usd(side.keep);
    $(`${id}-return`).textContent = side.annual_return === null
      ? "No yearly return: nothing is left" : `${side.annual_return}% a year after tax`;
  }
  const extra = Number(d.extra_cash.total);
  $("tile-note").textContent = "What is left after all tax" + (extra
    ? `, not counting the ${usd(extra)} of other money each choice used to pay tax along the way. `
    : ". ") + "Yearly returns count from the full gain before tax.";

  drawAll();
  showYearTable(d);
  showChanges(d);
  showGrid(d);
  showCash(d.cash_call);
  showTimeline(d);
  showFlags(d.flags);
  showSteps($("steps-zone"), d.steps.zone);
  showSteps($("steps-ord"), d.steps.ordinary);
  showChecks(d.checks);
  showBalances(d.balances);
}

function drawAll() {
  if (!last?.ok) return;
  drawGap($("gap-chart"), last.by_year, last.years);
  drawValues($("value-chart"), last.by_year, last.years);
  showSplit(last);
}
let width = 0;
new ResizeObserver(() => {
  const now = $("gap-chart").clientWidth + $("value-chart").clientWidth;
  if (now !== width) { width = now; drawAll(); }
}).observe(document.body);

function showProblems(problems) {
  $("verdict").textContent = "This case is not calculated";
  $("verdict-detail").textContent = problems.length > 1 ? "Fix these points to see a result."
    : "Fix this point to see a result.";
  $("mini").textContent = "Not calculated: see why";
  $("problems").replaceChildren(...problems.map((p) => {
    const field = p.field && $(p.field), folded = field?.closest("details");
    field?.setAttribute("aria-invalid", "true");
    if (folded) folded.open = true;  // never leave the box to fix out of sight
    return el("li", {}, p.message + " ", p.rule ? ruleLink(p.rule) : "");
  }));
}

const ruleLink = (id) => el("a", { href: `#${id}`, class: "rule" }, id);

function table(node, heads, rows) {
  node.replaceChildren(
    el("thead", {}, el("tr", {}, ...heads.map(([text, cls]) =>
      el("th", { scope: "col", class: cls || "" }, text)))),
    el("tbody", {}, ...rows));
}

function showSplit(d) {
  const s = d.split;
  const n = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v)]));
  const parts = [];
  parts.push(n.tax_rules >= 0
    ? `If the fund matched the ordinary investment in growth, income and fees, the zone tax rules alone would leave it ${usd(n.tax_rules)} ahead.`
    : `Even if the fund matched the ordinary investment in growth, income and fees, the tax rules would leave it ${usd(-n.tax_rules)} behind.`);
  if (n.fees < 0) parts.push(`Its fees take away ${usd(-n.fees)}.`);
  else if (n.fees > 0) parts.push(`Its lower fees add ${usd(n.fees)}.`);
  if (n.growth_and_income < 0) parts.push(`Its different growth, income and income tax take away ${usd(-n.growth_and_income)}.`);
  else if (n.growth_and_income > 0) parts.push(`Its different growth, income and income tax add ${usd(n.growth_and_income)}.`);
  $("split-text").textContent = parts.join(" ");
  drawSplit($("split-chart"), [
    ["Zone tax rules", s.tax_rules], ["Fund fees", s.fees],
    ["Growth, income and its tax", s.growth_and_income], ["Fund's lead", s.total, true]]);
}

function showYearTable(d) {
  table($("year-table"), [["Sold after"], ["Opportunity fund"], ["Pay the tax now"], ["Fund's lead"]],
    d.by_year.map((r) => el("tr", {}, el("th", { scope: "row" }, `${r.year} years`),
      el("td", {}, usd(r.zone)), el("td", {}, usd(r.ordinary)), el("td", {}, signed(r.gap)))));
}

function who(winner) {
  return el("span", { class: "who" }, el("span", { class: `dot ${winner}` }), WHO[winner]);
}

function showChanges(d) {
  table($("change-table"),
    [["One change"], ["Who is ahead"], ["Fund's lead", "r"], ["Difference from yours", "r"]],
    d.one_change.map((r, i) => el("tr", {},
      el("th", { scope: "row" }, r.label + " ", ...r.rules.map(ruleLink)),
      el("td", { "data-h": "Ahead" }, who(r.winner)),
      el("td", { class: "r", "data-h": "Fund's lead" }, signed(r.gap)),
      el("td", { class: "r", "data-h": "Difference from yours" }, i ? signed(r.change) : ""))));
}

function showGrid(d) {
  table($("grid-table"),
    [["Fund growth"], ...d.grid.years.map((y) => [`${y} years`])],
    d.grid.rows.map((row) => el("tr", {},
      el("th", { scope: "row" }, `${Number(row.growth)}%${row.entered ? " (yours)" : ""}`),
      ...row.cells.map((c) => el("td", {
        class: `w-${c.winner}${row.entered && c.years === d.years ? " here" : ""}`,
      }, signed(c.gap))))));
}

function showCash(c) {
  $("cash-text").textContent = c.text;
  const box = $("cash-bar");
  box.replaceChildren();
  if (!c.applies || Number(c.tax) === 0) return;
  const paid = Math.min(Number(c.received), Number(c.tax));
  const short = Number(c.shortfall);
  const part = (value, color) => value > 0
    ? el("span", { style: `flex:${value} 0 0;background:var(${color})` }) : "";
  box.append(el("div", { class: "meter" },
    el("div", { class: "meter-bar", "aria-hidden": "true" }, part(paid, "--zone"), part(short, "--line")),
    el("div", { class: "meter-key" },
      el("span", {}, el("span", { class: "swatch swatch-zone" }), `From fund payouts ${usd(paid)}`),
      el("span", {}, el("span", { class: "swatch", style: "background:var(--line)" }), `From other money ${usd(short)}`))));
}

function showTimeline(d) {
  table($("timeline"), [["Date"], ["Event"], ["Opportunity fund"], ["Pay the tax now"], ["Rule"]],
    d.timeline.map((r) => el("tr", {},
      el("th", { scope: "row", class: "date" }, r.date_text), el("td", {}, r.what),
      el("td", { "data-h": "Fund" }, r.zone), el("td", { "data-h": "Pay now" }, r.ordinary),
      el("td", {}, ...r.rules.map(ruleLink)))));
}

const TAGS = { ok: "Met", warn: "Watch", info: "Note", open: "Awaiting guidance" };

function showFlags(flags) {
  $("flags").replaceChildren(...flags.map((f) => el("li", {},
    el("span", { class: `tag ${f.level}` }, TAGS[f.level]),
    el("div", {}, el("b", {}, f.title), f.text + " ", ...f.rules.map(ruleLink)))));
}

function showSteps(node, steps) {
  node.replaceChildren(...steps.map((s, i) => el("li", { class: s.kind },
    el("span", { class: "n" }, String(i + 1)), el("span", {}, s.label),
    el("span", { class: "amt" }, usd2(s.amount)),
    s.how || s.rules.length
      ? el("span", { class: "how" }, s.how ? s.how + " " : "", ...s.rules.map(ruleLink)) : "")));
}

function showChecks(checks) {
  table($("checks"), [["Check"], ["Added up one way", "r"], ["And another", "r"], ["Difference", "r"], ["Ties"]],
    checks.map((c) => el("tr", {},
      el("th", { scope: "row" }, c.title, el("div", { class: "small" }, `${c.left_label} = ${c.right_label.toLowerCase()}`)),
      el("td", { class: "r", "data-h": "One way" }, usd2(c.left)),
      el("td", { class: "r", "data-h": "Another" }, usd2(c.right)),
      el("td", { class: "r", "data-h": "Difference" }, usd2(c.difference)),
      el("td", {}, c.ties ? "✓ Ties" : "✗ Does not tie"))));
}

function showBalances(rows) {
  table($("balances"),
    [["Year-end"], ["Date"], ["Fund value"], ["Reinvested fund income"], ["Ordinary investment"], ["Other money then added to ordinary"]],
    rows.map((r) => el("tr", {}, el("th", { scope: "row" }, String(r.year)),
      el("td", {}, r.date), el("td", {}, usd2(r.fund)), el("td", {}, usd2(r.side)),
      el("td", {}, usd2(r.ordinary)), el("td", {}, Number(r.added) ? usd2(r.added) : ""))));
}

// ---- Sources and fund tests --------------------------------------------------------

function showRules() {
  const groups = [["law", "Statute"], ["reg", "Regulations"], ["notice", "IRS notices"],
    ["choice", "Choices made for this model"]];
  for (const [kind, title] of groups) {
    $("rules").append(el("h3", {}, title), el("dl", {},
      ...rules.rules.filter((r) => r.kind === kind).map((r) =>
        el("div", { class: "r-row", id: r.id }, el("dt", {}, r.id),
          el("dd", {}, el("b", {}, r.title + ". "), r.text + " ",
            r.url ? el("a", { class: "cite", href: r.url }, r.cite) : "")))));
  }
  const f = rules.fund;
  const line = (text, ...ids) => el("li", {}, text + " ", ...ids.map(ruleLink));
  $("fund-list").append(
    line(`Hold at least 90% of its assets in zone property, on average over two test dates a year. A fund at 86% mid-year and 95% at year-end averages ${f.average} and passes.`, "R-90"),
    line(`Pay a penalty for each month it fails. A $10,000,000 fund holding $8,000,000 of zone property is $1,000,000 short. At a 6% underpayment rate, one month costs ${f.penalty}. The rate here is only an example.`, "R-PENALTY"),
    line(`Improve used buildings within 30 months. A building with $1,000,000 of adjusted basis needs more than ${f.improve_standard} of work, or more than ${f.improve_rural} in a wholly rural zone.`, "R-IMPROVE", "R-IMPROVE50"),
    line("To give investors the 30% step-up, hold 90% of its assets in wholly rural zones.", "R-STEP30"));
}

// ---- Start -----------------------------------------------------------------

const getJSON = async (path) => (await fetch(path)).json();
[spec, last, rules] = await Promise.all(
  ["data/form.json", "data/default.json", "data/rules.json"].map(getJSON));

fillSelect("gain_type", spec.gain_types);
const refused = el("optgroup", { label: "Not supported" });
for (const [value, label] of Object.entries(spec.refused_gain_types)) {
  refused.append(el("option", { value }, label));
}
$("gain_type").append(refused);
fillSelect("route", spec.routes);
fillSelect("fund_type", spec.fund_types);
setForm(spec.defaults);
showRules();
setUpLookup();
show(last);
// On small screens a bar at the bottom repeats the verdict while it is out of view.
new IntersectionObserver(([entry]) => { $("mini").hidden = entry.isIntersecting; })
  .observe($("verdict"));
if (location.hash.length > 1) dispatchEvent(new Event("hashchange"));  // folds.js opens the part and goes there

const worker = new Worker("worker.js");
worker.onmessage = ({ data }) => {
  if (data.type === "ready") {
    engine = "ready";
    $("status").textContent = "Results update as you type.";
    if (changedFromDefault()) calculate();
  } else if (data.type === "failed") {
    fail();
  } else if (data.id === sent) {
    if (data.type === "error") { console.error(data.message); fail(); } else show(data.result);
  }
};
worker.onerror = fail;
worker.postMessage({ type: "start", files: spec.engine_files });
