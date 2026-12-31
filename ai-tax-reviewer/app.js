"use strict";
// Displays site/data.js. No tax or scoring figure is worked out here; Python did that.
const D = window.K1BENCH;
const $ = (id) => document.getElementById(id);
const cat = Object.fromEntries(D.categories.map((c) => [c.id, c]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => (n < 0 ? "(" + Math.abs(n).toLocaleString("en-US") + ")" : n.toLocaleString("en-US"));
const pct = (x) => (x === null ? "n/a" : Math.round(x * 100) + "%");
const range = (s) => `${pct(s.low)} to ${pct(s.high)}`;
const list = (xs, mark = () => false) => "<ul>" + xs.map((x, i) => `<li${mark(i) ? ' class="hit"' : ""}>${esc(x)}</li>`).join("") + "</ul>";
const day = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ---------------------------------------------------------------- package */
// The practice sets from easy to hard, by their number in the data. The groups hold sets with and
// without a mistake, so a place in the list gives nothing away.
const LEVELS = [["Start here", [2, 9, 14]], ["Harder", [8, 12, 5, 11, 1]], ["Hardest", [6, 10, 3, 13, 7, 4]]];
D.demo = LEVELS.flatMap(([, sets]) => sets).map((n) => D.demo[n - 1]);
let now = 0, showTies = false, revealed = false;
const openParts = new Set(["Partners", "Schedules K-1, side by side"]);  // the rest open on request

/** One schedule of the package. It opens by itself when the answer is marked inside it. */
const part = (name, body) => `<details class="part" data-part="${name}"${openParts.has(name) || /class="[^"]*\bhit"/.test(body) ? " open" : ""}><summary><h4>${name}</h4></summary>${body}</details>`;

function render() {
  const card = D.demo[now], p = card.package;
  const marks = new Set(revealed ? card.errors.flatMap((e) => e.marks) : []);
  const hit = (path) => marks.has(path) || [...marks].some((m) => m.startsWith(path + ".") || m.startsWith(path + "["));
  const cell = (path, v, cls = "n") => `<td class="${cls}${hit(path) ? " hit" : ""}">${v}</td>`;
  const ids = p.partners.map((x) => x.id);

  const ties = (key, extra) => {
    if (!showTies) return "";
    const t = card.tie_outs[key];
    if (!t) return '<td class="tie"></td><td class="tie"></td><td class="tie tie-last"></td>';
    const diff = t.difference === 0 ? "ties" : t.ok ? `${money(t.difference)}, rounding` : `<strong class="bad">off ${money(t.difference)}</strong>`;
    return `<td class="n tie">${diff}</td><td class="n tie">${money(t.k1_total)}</td><td class="n tie tie-last">${money(t.partnership)}</td>`;
  };
  const row = (name, path, get, key, cls) => `<tr><th scope="row">${name}</th>${ties(key)}${ids.map((id) => cell(`k1s.${id}.${path}`, get(p.k1s[id]), cls)).join("")}</tr>`;
  const group = (name) => `<tr class="group"><th scope="rowgroup" colspan="${ids.length + 1 + (showTies ? 3 : 0)}">${name}</th></tr>`;
  const amount = (v) => (v === undefined || v === 0 ? '<span aria-label="zero or blank">–</span>' : money(v));

  const lines = D.lines.filter((l) => l.id in p.schedule_K || ids.some((id) => l.id in p.k1s[id].boxes));
  const L = { beginning_capital: "Beginning capital", capital_contributed: "Capital contributed", current_year_net_income: "Current year net income", withdrawals_and_distributions: "Withdrawals and distributions", ending_capital: "Ending capital" };
  const K1 = { nonrecourse: "Nonrecourse", qualified_nonrecourse: "Qualified nonrecourse", recourse: "Recourse" };
  const J = { beginning: "Item J, percentages at the beginning of the year", ending: "Item J, percentages at the end of the year" };

  const k1Table = `<table class="k1"><caption>One column per partner. Deductions and distributions are shown as positive numbers.</caption>
    <thead><tr><th scope="col">Schedule K-1</th>${showTies ? '<th scope="col" class="n tie">Check</th><th scope="col" class="n tie">K-1 total</th><th scope="col" class="n tie tie-last">Partnership</th>' : ""}${p.partners.map((x) => `<th scope="col" class="n">${x.id}</th>`).join("")}</tr></thead><tbody>
    ${Object.keys(J).map((when) => group(J[when]) + ["profit", "loss", "capital"].map((k) => row(k[0].toUpperCase() + k.slice(1), `item_J.${when}.${k}`, (r) => r.item_J[when][k] + "%")).join("")).join("")}
    ${group("Item K1, share of debt at year end")}
    ${Object.keys(K1).map((k) => row(K1[k], `item_K1.${k}`, (r) => amount(r.item_K1[k]), `item_K1.${k}`)).join("")}
    ${row("Item K3, guarantee box", "item_K3_guarantee_box_checked", (r) => (r.item_K3_guarantee_box_checked ? "Checked" : "No"))}
    ${group("Item L, tax-basis capital account")}
    ${Object.keys(L).map((k) => row(L[k], `item_L.${k}`, (r) => amount(r.item_L[k]), `item_L.${k}`)).join("")}
    ${group("Part III, boxes")}
    ${lines.map((l) => row(`Box ${l.code}: ${l.name}`, `boxes.${l.id}`, (r) => amount(r.boxes[l.id]), `boxes.${l.id}`)).join("")}
    ${row("Schedule K-3, Part X", "schedule_K3_part_X_attached", (r) => (r.schedule_K3_part_X_attached ? "Attached" : "No"))}
    ${row("Box 20, code V: unrelated business income", "box_20.V", (r) => (r.box_20.V === undefined ? "–" : money(r.box_20.V)))}
    ${row("Box 20, code AR: IRA's own EIN", "box_20.AR", (r) => esc(r.box_20.AR || "–"))}
    </tbody></table>`;

  const statements = ids.flatMap((id) => p.k1s[id].statements.map((s, i) => `<li${hit(`k1s.${id}.statements`) ? ' class="hit"' : ""}><strong>${id}:</strong> ${esc(s)}</li>`));
  const m2 = p.schedule_M2, debt = p.liabilities_at_year_end;
  const M2 = { beginning_balance: "Beginning balance", capital_contributed: "Capital contributed", net_income_per_return: "Net income per return, including guaranteed payments", other_increases: "Other increases", cash_distributions: "Cash distributions", property_distributions: "Property distributions, net of loans taken over", other_decreases: "Other decreases", ending_balance: "Ending balance" };
  const pairs = (obj, names, path) => `<table><tbody>${Object.keys(names).map((k) => `<tr><th scope="row">${names[k]}</th>${cell(`${path}.${k}`, amount(obj[k]))}</tr>`).join("")}</tbody></table>`;

  $("package").innerHTML = `
    <h3>${esc(p.partnership.name)}</h3>
    <p>${esc(p.partnership.activity)}</p>
    <p class="note">${p.partnership.legal_form}. EIN ${p.partnership.ein}. Tax year ${p.tax_year}. Invented data.</p>
    <button type="button" id="spread" class="tie-toggle"></button>
    ${part("Partners", `<div class="scroll" tabindex="0" role="region" aria-label="Partners"><table><thead><tr><th scope="col">Partner</th><th scope="col">Type</th><th scope="col">Residence</th><th scope="col">Role</th><th scope="col" class="n">Agreement %</th><th scope="col" class="n">Capital, end of last year</th></tr></thead><tbody>
    ${p.partners.map((x) => `<tr><th scope="row">${x.id}: ${esc(x.name)}</th><td>${x.type}</td><td>${x.residence}</td><td>${x.role}</td><td class="n">${p.agreement.schedule_A_percentages[x.id]}%</td><td class="n">${money(x.prior_year_ending_capital)}</td></tr>`).join("")}</tbody></table></div>`)}
    ${part("Partnership agreement", `${list(p.agreement.clauses)}`)}
    ${part("Income and expense detail", `<div class="scroll" tabindex="0" role="region" aria-label="Income and expense detail"><table><thead><tr><th scope="col">Item</th><th scope="col">Bought</th><th scope="col">Sold</th><th scope="col" class="n">Amount</th><th scope="col">Reported on line</th></tr></thead><tbody>
    ${p.income_and_expense_detail.map((d, i) => `<tr><th scope="row">${d.ref}: ${esc(d.description)}</th><td>${d.acquired || ""}</td><td>${d.sold || ""}</td><td class="n">${money(d.amount)}</td>${cell(`income_and_expense_detail[${i}].reported_on_lines`, d.reported_on_lines.map((x) => (D.lines.find((l) => l.id === x) || { code: x }).code).join(" and "), "")}</tr>`).join("")}</tbody></table></div>`)}
    ${part("Schedules K-1, side by side", `<button type="button" id="ties" class="tie-toggle" aria-pressed="${showTies}">${showTies ? "Hide the check of the totals" : "Check the totals"}</button>
    <div class="scroll" tabindex="0" role="region" aria-label="Schedules K-1, side by side">${k1Table}</div>`)}
    ${statements.length ? part("Statements attached to the K-1s", `<ul>${statements.join("")}</ul>`) : ""}
    ${part("Schedules K-2 and K-3", `<p>${esc(p.schedules_K2_K3.note)}</p>${list(p.schedules_K2_K3.partner_notices.map((n) => n.notice))}`)}
    ${part("Distributions paid", `<div class="scroll" tabindex="0" role="region" aria-label="Distributions paid"><table><thead><tr><th scope="col">Partner</th><th scope="col" class="n">Cash</th><th scope="col" class="n">Section 1446 tax paid for partner</th><th scope="col" class="n">Property at adjusted basis</th></tr></thead><tbody>
    ${p.distribution_ledger.map((r, i) => `<tr><th scope="row">${r.partner}</th>${["cash", "section_1446_tax_paid_for_partner", "property_at_adjusted_basis"].map((k) => cell(`distribution_ledger[${i}].${k}`, amount(r[k]))).join("")}</tr>`).join("")}</tbody></table></div>
    ${showTies ? `<p class="note">Cash and tax paid: ${money(card.tie_outs.ledger_cash.k1_total)}. Schedule K, line 19a: ${money(card.tie_outs.ledger_cash.partnership)}. ${card.tie_outs.ledger_cash.ok ? "They tie." : `Off ${money(card.tie_outs.ledger_cash.difference)}.`}</p>` : ""}`)}
    ${part("Tax withheld for foreign partners, section 1446", `${p.section_1446_withholding.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Withholding"><table><thead><tr><th scope="col">Partner</th><th scope="col" class="n">Effectively connected taxable income</th><th scope="col" class="n">Rate</th><th scope="col" class="n">Tax paid</th></tr></thead><tbody>${p.section_1446_withholding.map((r, i) => `<tr><th scope="row">${r.partner}</th>${cell(`section_1446_withholding[${i}].effectively_connected_taxable_income`, amount(r.effectively_connected_taxable_income))}${cell(`section_1446_withholding[${i}].rate`, r.rate)}${cell(`section_1446_withholding[${i}].tax_paid`, amount(r.tax_paid))}</tr>`).join("")}</tbody></table></div>` : `<p${marks.has("section_1446_withholding") ? ' class="hit"' : ""}>None reported.</p>`}`)}
    ${part("Schedule M-2, partners' capital", `${pairs(m2, M2, "schedule_M2")}`)}
    ${part("Partnership debt at year end", `${pairs(debt, K1, "liabilities_at_year_end")}${debt.descriptions.length ? list(debt.descriptions) : ""}`)}
    ${part("Footnotes", `${list(p.footnotes)}`)}
    ${part("What this set leaves out", `<p>${esc(p.scope_note)}</p>`)}`;
  $("ties").onclick = () => { showTies = !showTies; render(); $("ties").focus(); };
  const parts = [...$("package").querySelectorAll(".part")], whole = () => parts.every((x) => x.open);
  const label = () => { $("spread").textContent = whole() ? "Close all schedules" : "Open all schedules"; };
  $("spread").onclick = () => { const to = !whole(); for (const x of parts) { x.open = to; keep(x); } label(); };
  const keep = (x) => openParts[x.open ? "add" : "delete"](x.dataset.part);
  // Only what the reader opens or closes carries over to the next package, not what an answer opened.
  for (const x of parts) { x.firstElementChild.onclick = () => setTimeout(() => keep(x)); x.ontoggle = label; }
  label();
}

function open(i) {
  now = (i + D.demo.length) % D.demo.length;
  revealed = false;
  $("pick").value = now;
  $("who").innerHTML = '<option value="">Choose</option><option value="whole">The whole partnership</option>' + D.demo[now].package.partners.map((x) => `<option value="${x.id}">${x.id}: ${esc(x.name)}</option>`).join("");
  $("type").value = "";
  $("reply").innerHTML = $("hint-text").textContent = "";
  render();
}

/** Where to look, without saying what is wrong. */
function place(path) {
  const box = /\.boxes\.(\w+)$/.exec(path), code = /\.box_20\.(\w+)$/.exec(path), item = /\.item_(\w+?)\b/.exec(path);
  return box ? `box ${D.lines.find((l) => l.id === box[1]).code}` : code ? `box 20, code ${code[1]}` : /\.statements$/.test(path) ? "the attached statements"
    : /part_X/.test(path) ? "the Schedule K-3 line" : item ? `item ${item[1]}` : path.startsWith("income") ? "the income and expense detail" : "";
}
$("hint").onclick = () => {
  const spots = [...new Set(D.demo[now].errors.flatMap((e) => e.marks).map(place).filter(Boolean))].slice(0, 4);
  const said = spots.length > 1 ? spots.slice(0, -1).join(", ") + " and " + spots.at(-1) : spots[0];
  $("hint-text").textContent = spots.length ? `Look closely at ${said}.` : "Check the totals and read the footnotes. Not every set has an error.";
};

function reveal(answer) {
  const { clean, errors, baseline, oddities } = D.demo[now];
  revealed = true;
  render();
  const found = answer ? errors.findIndex((e) => answer in e.accepts) : -1;
  let mine;
  if (clean) mine = answer ? ['bad', "False alarm. Nothing is wrong in this set."] : ["good", "Right. Nothing is wrong in this set."];
  else if (!answer) mine = ["bad", `Missed. This set has ${plural(errors.length, "error", "errors")}.`];
  else if (found < 0) mine = ["bad", `Not that. This set has ${plural(errors.length, "error", "errors")}, and your answer does not point to ${errors.length === 1 ? "it" : "either"}.`];
  else mine = ["good", (errors[found].accepts[answer] === "exact" ? "You caught it." : "Close enough to count. You named a direct result of the error.") + (errors.length > 1 ? " There is one more." : "")];

  const facts = errors.map((e) => `
    <h4>${esc(cat[e.category].label)}</h4>
    <p class="note">${e.severity[0].toUpperCase() + e.severity.slice(1)} severity. ${e.visibility === "words" ? "Only the words settle it." : "The numbers, dates or boxes settle it."}</p>
    <p>${esc(e.what)}</p><p><strong>Fix:</strong> ${esc(e.fix)}</p>
    <table><thead><tr><th scope="col">Where</th><th scope="col" class="n">Shown</th><th scope="col" class="n">Correct</th></tr></thead><tbody>${e.changes.map((c) => `<tr><td>${esc(c.where)}</td><td class="n" style="white-space:normal">${esc(c.shown)}</td><td class="n" style="white-space:normal">${esc(c.correct)}</td></tr>`).join("")}</tbody></table>
    ${e.more_changes ? `<p class="note">and ${plural(e.more_changes, "more figure", "more figures")} that follow from it.</p>` : ""}
    <p class="note">Source: ${e.sources.map((s) => `<a href="${esc(D.sources[s].url)}">${esc(D.sources[s].cite)}</a>`).join("; ")}</p>`).join("");
  const n = baseline.caught.filter(Boolean).length, wrong = baseline.findings.filter((f) => f.verdict === "false_alarm").length;
  const theirs = (clean ? (wrong ? "" : "Right. It raised nothing.") : `It caught ${n} of ${errors.length}.`) + (wrong ? ` It raised ${plural(wrong, "false alarm", "false alarms")}.` : "");
  const words = { caught: "Caught", repeat: "Repeat", false_alarm: "False alarm" };

  $("reply").innerHTML = `<div class="reply">
    <p class="verdict ${mine[0]}" tabindex="-1" id="verdict">${mine[1]}</p>
    ${facts}
    ${oddities.length ? `<h4>Unusual here, but correct</h4>${list(oddities.map((o) => o[0].toUpperCase() + o.slice(1)))}` : ""}
    <h4>Fixed-rules checker</h4><p>${theirs}</p>
    ${baseline.findings.length ? `<ul>${baseline.findings.map((f) => `<li><strong>${words[f.verdict]}:</strong> ${esc(f.message)}</li>`).join("")}</ul>` : ""}
    ${D.ai ? "<h4>AI reviewer</h4><p>See the scores below.</p>" : ""}
    <div class="row"><button type="button" id="again" class="primary">Next set</button></div></div>`;
  $("again").onclick = () => { open(now + 1); $("try").scrollIntoView(); $("pick").focus({ preventScroll: true }); };
  $("verdict").focus({ preventScroll: window.innerWidth > 992 });
}

let seen = 0;
$("pick").innerHTML = LEVELS.map(([name, sets]) => `<optgroup label="${name}">${sets.map(() => { const i = seen++; return `<option value="${i}">${i + 1} of ${D.demo.length}: ${esc(D.demo[i].package.partnership.name)}</option>`; }).join("")}</optgroup>`).join("");
$("type").innerHTML = '<option value="">Choose</option>' + D.categories.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join("");
$("pick").onchange = (e) => open(+e.target.value);
$("prev").onclick = () => open(now - 1);
$("next").onclick = () => open(now + 1);
$("clean").onclick = () => reveal(null);
$("answer").onsubmit = (e) => {
  e.preventDefault();
  const missing = ["type", "who"].find((id) => !$(id).value);
  if (missing) { $("reply").innerHTML = `<p class="reply">Choose ${missing === "type" ? "what is wrong" : "who it affects"} first, or press "Nothing is wrong".</p>`; $(missing).focus(); return; }
  reveal(`${$("type").value}|${$("who").value}`);
};

/* ----------------------------------------------------------------- scores */
const B = D.baseline.score, A = D.ai && D.ai.score, F = D.fresh, est = D.ai_estimate;
const count = (n) => n.toLocaleString("en-US");
const always = (k) => k.fresh.count === k.fresh.of, kindsOf = (test) => { const ks = D.kinds.filter(test); return { count: ks.filter(always).length, of: ks.length }; };
const all = kindsOf(() => true), never = D.kinds.filter((k) => k.fresh.count === 0);
const flagged = F.clean_with_false_alarm, oneInTen = (x) => (x * 100).toFixed(1) + "%";
const tile = (k, v, d, cls = "") => `<div class="tile"><p class="k">${k}</p><p class="v ${cls}">${v}</p><p class="d">${d}</p></div>`;
$("headline").innerHTML =
  tile("Kinds of mistake it catches", `${all.count} of ${all.of}`, `It finds these every time. It never finds the other ${never.length}, because only the words give them away, and it does not read sentences. In the main test it caught ${B.caught.count} of ${B.caught.of} mistakes.`) +
  tile("False alarms", oneInTen(flagged.share), `of correct sets were flagged by mistake: ${count(flagged.count)} of ${count(flagged.of)}. In the main test, ${B.clean_with_false_alarm.count} of ${B.clean_with_false_alarm.of}.`) +
  (A ? tile("Claude: errors caught", pct(A.caught.share), `${A.caught.count} of ${A.caught.of}. Clean packages wrongly flagged: ${A.clean_with_false_alarm.count} of ${A.clean_with_false_alarm.of}.`) : "");

const bars = (title, rows) => `<h3>${title}</h3><div class="chart" role="list" aria-label="${title}">${rows.map(([name, s]) => `
  <div class="r" role="listitem" tabindex="0"><span class="name">${esc(name)}</span>
  <span class="plot" aria-hidden="true"><span class="fill" style="width:${(s.count / s.of) * 100}%"></span></span>
  <span class="value">${s.count} of ${s.of}</span><span class="tip">${s.count === s.of ? "Every kind caught, every time" : `${plural(s.of - s.count, "kind", "kinds")} never caught`}</span></div>`).join("")}</div>
  <div class="axis" aria-hidden="true"><span></span><div><span>0%</span><span>50%</span><span>100%</span></div><span></span></div>`;
const line = (name, get, form, rules = form) => `<tr><th scope="row">${name}</th><td class="n">${rules(get(B))}</td><td class="n">${A ? form(get(A)) : "not yet run"}</td></tr>`;
const plain = (s) => `${s.count} of ${s.of} = ${pct(s.share)}`;
const share = (s) => `${plain(s)}<br><span class="note">${s.of ? range(s) : ""}</span>`;
const byCat = D.categories.map((c) => [c.label, kindsOf((k) => k.category === c.id)]).sort((x, y) => y[1].count / y[1].of - x[1].count / x[1].of);
const dollars = (n) => "$" + n.toFixed(2);

$("scorecard").innerHTML = `
  <p>${B.packages} packages, ${B.clean_packages} of them clean, with ${B.errors} planted errors. The fixed rules were run on ${day(D.baseline.run_on)}.</p>
  <p>The rules' share of errors caught has no range beside it, because no chance is involved. They catch ${all.count} kinds of error every time and ${never.length} kinds never, so the share only reflects how many of each kind we planted. An AI can answer differently each time, so its column will show 95% ranges.</p>
  <div class="scroll" tabindex="0" role="region" aria-label="Scorecard"><table class="score">
    <thead><tr><th scope="col">Measure</th><th scope="col" class="n">Fixed rules</th><th scope="col" class="n">AI (Claude)</th></tr></thead><tbody>
    ${line("Errors caught", (s) => s.caught, share, plain)}
    ${line("Errors that numbers, dates or boxes settle", (s) => s.by_visibility.numbers, share, plain)}
    ${line("Errors that only the words settle", (s) => s.by_visibility.words, share, plain)}
    ${line("Clean packages wrongly flagged", (s) => s.clean_with_false_alarm, share, (s) => `${plain(s)}<br><span class="note">${oneInTen(flagged.share)} of ${count(flagged.of)} new ones</span>`)}
    ${line("False alarms per package", (s) => s.false_alarms, (f) => `${f.average.toFixed(2)} (${f.total} in all)<br><span class="note">${f.low.toFixed(2)} to ${f.high.toFixed(2)}</span>`, (f) => `${f.average.toFixed(2)} (${f.total} in all)`)}
    ${line("Findings that were right", (s) => s.findings_that_were_right, share, plain)}
    ${line("Packages with everything right", (s) => s.packages_fully_right, share, plain)}
    ${line("Cost per package", (s) => s.cost_usd, (c) => (c.total ? "$" + c.per_package.toFixed(3) : "$0, runs on a laptop"))}
    </tbody></table></div>
  <p class="note">How it ties out: ${B.caught.count} caught + ${B.errors - B.caught.count} missed = ${B.errors} errors. ${B.caught.count} caught + ${B.repeats} repeats + ${B.false_alarms.total} false alarms = ${B.findings_raised} findings raised.</p>
  <h3>What the fixed rules catch, and what they miss</h3>
  <p>We ran the same rules on ${F.sets} new sets, ${count(F.packages)} packages in all, drawn the same way as the test set. The result was the same each time: ${all.count} kinds caught in every case and ${never.length} never caught. These are the ones they never catch, because the rules do not read sentences:</p>
  ${list(never.map((k) => k.label + "."))}
  <p>The new sets also give a steadier false-alarm figure. Of ${count(flagged.of)} clean packages, ${count(flagged.count)} were wrongly flagged: ${oneInTen(flagged.share)}, with a 95% range of ${oneInTen(flagged.low)} to ${oneInTen(flagged.high)}. The ${B.clean_with_false_alarm.of} clean packages in the test set are too few to measure this well.</p>
  <p>Every one of those wrong flags comes from one rule. It asks for an IRA's own tax number whenever the IRA has unrelated business income. For 2025 some IRAs are excused, and only a footnote says which.</p>
  ${bars("Kinds of error caught, by type", byCat)}
  ${bars("Kinds of error caught, by what settles the error", [["Numbers, dates or boxes", kindsOf((k) => k.visibility === "numbers")], ["Only the words", kindsOf((k) => k.visibility === "words")]])}
  <details><summary>All ${all.of} kinds as a table</summary><div class="scroll" tabindex="0" role="region" aria-label="Results by kind of error"><table><thead><tr><th scope="col">Kind of error</th><th scope="col">Settled by</th><th scope="col" class="n">Caught in the test set</th><th scope="col" class="n">Caught in ${F.sets} new sets</th></tr></thead><tbody>
  ${D.kinds.map((k) => `<tr><th scope="row">${esc(k.label)}</th><td>${k.visibility === "words" ? "Words" : "Numbers, dates or boxes"}</td><td class="n">${k.test.count} of ${k.test.of}</td><td class="n">${count(k.fresh.count)} of ${count(k.fresh.of)}</td></tr>`).join("")}</tbody></table></div></details>
  ${A ? "" : `<h3>AI results: not yet run</h3>
  <p>The AI reviewer needs a paid account, so it has only been tested with pretend replies. Those are never scored or shown. A run over all ${est.packages} packages with ${est.model} at ${est.effort} effort is estimated at <strong>${dollars(est.middle.usd)}</strong>, and likely between ${dollars(est.low.usd)} and ${dollars(est.high.usd)}. That is an estimate from text length, not a measurement.</p>`}`;

/* ------------------------------------------------------- types and sources */
$("sources-note").textContent = `Each source was opened and read on ${day(D.sources_checked_on)}. Open a type to see what it covers and why it matters.`;
$("types").innerHTML = D.categories.map((c) => `<details class="type"><summary>${esc(c.label)} <span>${c.severity} severity</span></summary>
  <p>${esc(c.covers)} ${esc(c.why)}</p><ul>${c.sources.map((s) => `<li><a href="${esc(D.sources[s].url)}">${esc(D.sources[s].cite)}</a>. ${esc(D.sources[s].says)}</li>`).join("")}</ul></details>`).join("");
open(0);

// The page fills in after loading. A link to one section is followed, and held in place until the page
// has settled or the reader does something.
{
  const place = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (place) {
    const go = () => place.scrollIntoView({ behavior: "instant" }), watch = new ResizeObserver(go);
    const stop = () => watch.disconnect();
    go();
    watch.observe(document.body);
    for (const act of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(act, stop, { once: true, passive: true });
    requestAnimationFrame(() => setTimeout(stop, 2000));  // counted from the moment the page is looked at
  }
}
