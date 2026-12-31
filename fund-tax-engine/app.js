"use strict";
/* Draws the page from the engine's JSON. No tax or money calculation happens in this file:
   every figure comes from the Python engine in engine/fundtax, which also runs in the browser
   (through Pyodide) when a control is moved. */

const PYODIDE = {
  url: "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/",
  hash: "sha384-90so5tCKvl0xs9agU29IMKlAVzhfzFX7QO//YxQkRhJG58bBZrFN+2ZTRB026X5X",
};
const PARTNERS = ["us_individual", "endowment", "foreign", "us_corp", "gp"];
const COLOR = { us_individual: "--p1", endowment: "--p2", foreign: "--p3", us_corp: "--p4", gp: "--p5" };
const SHORT = { us_individual: "Individual", endowment: "Endowment", foreign: "Foreign", us_corp: "US corp", gp: "GP" };
const $ = (id) => document.getElementById(id);
const state = { site: null, data: null, preset: "base", inputs: {}, year: null, partner: "gp", run: 0, load: 0 };

/* ---------- small helpers ---------- */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k !== null && k !== undefined));
  return el;
}
const usd = (v) => { const n = Number(v), t = "$" + Math.abs(n).toLocaleString("en-US"); return n < 0 ? `(${t})` : t; };
const percent = (v) => (Number(v) * 100).toLocaleString("en-US", { maximumFractionDigits: 3 }) + "%";
const cents = (t) => { const s = (Math.abs(t) / 10).toFixed(1) + "¢"; return t < 0 ? `(${s})` : s; };
const cell = (id) => state.data.cells[id];
const show = (c) => (c.u === "pct" ? percent(c.v) : usd(c.v));
const swatch = (p) => h("span", { class: "swatch", style: `background:var(${COLOR[p]})`, "aria-hidden": "true" });

/** A number the reader can open to see where it came from. */
function num(id, text) {
  const c = cell(id);
  if (!c) return document.createTextNode("");
  const label = text || show(c);
  return h("button", { type: "button", class: "num", "aria-label": `${label}. ${c.l}. Show how it was worked out.`, onclick: () => openTrace(id) }, label);
}
const row = (...cells) => h("tr", {}, cells);
const th = (t, scope = "col") => h("th", { scope }, t);
const td = (...k) => h("td", {}, ...k);

/* ---------- the trace panel ---------- */
const trail = [];
function openTrace(id) { trail.length = 0; pushTrace({ cell: id }); }
function openRule(id) { trail.length = 0; pushTrace({ rule: id }); }
function pushTrace(item) {
  trail.push(item);
  drawTrace();
  if (!$("trace").open) $("trace").showModal();
  $("trace-body").focus({ preventScroll: true });
}
function ruleBlock(id) {
  const r = state.site.rules[id];
  return h("div", { class: "law" },
    h("strong", {}, r.title), h("p", {}, r.says), r.use ? h("p", {}, "In this model: " + r.use) : null,
    r.sources.map((s) => h("div", {}, s.url ? h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.cite) : h("span", { class: "tag" }, s.cite))));
}
function drawTrace() {
  const body = $("trace-body"), now = trail[trail.length - 1];
  $("trace-back").hidden = trail.length < 2;
  $("trace").scrollTop = 0;
  if (now.rule) {
    body.replaceChildren(h("h3", { id: "trace-title" }, "Rule and source"), ruleBlock(now.rule));
    return;
  }
  const c = cell(now.cell);
  body.replaceChildren(
    h("h3", { id: "trace-title" }, c.l), h("p", { class: "big" }, show(c)),
    h("h4", {}, "How it was worked out"), h("p", {}, c.h || "Taken directly from the number below."),
    ...(c.x.length ? [h("h4", {}, "Built from"), h("ul", { class: "refs" }, c.x.map((x) => h("li", {},
      h("button", { type: "button", onclick: () => pushTrace({ cell: x }) }, h("span", {}, cell(x).l), h("span", {}, show(cell(x)))))))] : []),
    ...(c.r.length ? [h("h4", {}, "Rules and sources"), ...c.r.map(ruleBlock)] : []));
}
$("trace-close").addEventListener("click", () => $("trace").close());
$("trace-back").addEventListener("click", () => { trail.pop(); drawTrace(); $("trace-body").focus({ preventScroll: true }); });
$("trace").addEventListener("click", (e) => { if (e.target === $("trace")) $("trace").close(); });

/* ---------- the lead picture ---------- */
const ctx = document.createElement("canvas").getContext("2d");
const textWidth = (t, bold) => { ctx.font = `${bold ? 600 : 400} 13px "Helvetica Neue", Helvetica, Arial, sans-serif`; return ctx.measureText(t).width; };
function s(tag, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}
function drawDollar() {
  const d = state.data.dollar, box = $("dollar-chart");
  const table = $("dollar-table");
  if (!d) { box.replaceChildren(); table.replaceChildren(); $("dollar-key").replaceChildren(); $("partner-key").replaceChildren(); $("dollar-title").textContent = "Nothing is sold in this case."; $("dollar-take").textContent = ""; return; }
  const loss = d.gain_tenths < 0, n = d.year;
  $("dollar-title").textContent = `Each $1.00 from selling ${d.investment} in ${n}`;

  const full = Math.max(280, box.clientWidth), wide = full >= 760;
  const left = wide ? 205 : 0, W = full - left, barH = 30, gap = wide ? 62 : 74, top = wide ? 6 : 24;
  const y = (i) => top + i * (barH + gap);
  const svg = s("svg", { viewBox: `0 0 ${full} ${y(3) + barH + 4}`, role: "img",
    "aria-label": `Flow of one dollar of sale price through the waterfall to five partners, and the taxable gain each one reports. The table below has every value.` });
  const ribbons = s("g", {}), marks = s("g", {}), words = s("g", {});
  svg.append(ribbons, marks, words);

  const heads = [
    ["The sale", "one dollar of price"],
    ["The deal terms", "decide the order of payment"],
    ["Cash to each partner", "K-1 box 19"],
    [loss ? "Loss on each K-1" : "Taxable gain on each K-1", "box 9a"]];
  heads.forEach(([a, b], i) => {
    if (wide) {
      words.append(s("text", { x: 0, y: y(i) + 13, class: "head" }, a), s("text", { x: 0, y: y(i) + 29, class: "sub" }, b));
    } else {
      const t = s("text", { x: 0, y: y(i) - 8, class: "head", style: "paint-order:stroke;stroke:var(--surface);stroke-width:6px" }, a);
      t.append(s("tspan", { class: "sub", "font-weight": 400, dx: 6 }, b));
      words.append(t);
    }
  });

  const mark = (x, i, w, fill, label, tip, id, who) => {
    if (w <= 0) return;
    const r = s("rect", { x: left + x, y: y(i), width: Math.max(1, w - 2), height: barH, rx: Math.min(3, w / 3), fill, class: "mark" });
    hover(r, tip, who);
    if (id) r.addEventListener("click", () => openTrace(id));
    marks.append(r);
    const fit = label.find((t) => textWidth(t, true) + 14 <= w);
    if (fit) words.append(s("text", { x: left + x + 7, y: y(i) + 20, class: "in", "pointer-events": "none" }, fit));
  };
  const ribbon = (x1, x2, w1, w2, i, fill, who) => {
    if (w1 < 0.2 && w2 < 0.2) return;
    const a = y(i) + barH, b = y(i + 1), m = (a + b) / 2, X1 = left + x1, X2 = left + x2;
    const p = s("path", { class: "ribbon", fill, d: `M${X1},${a} C${X1},${m} ${X2},${m} ${X2},${b} L${X2 + w2},${b} C${X2 + w2},${m} ${X1 + w1},${m} ${X1 + w1},${a} Z` });
    p.dataset.who = who || "";
    ribbons.append(p);
  };
  const tip = document.querySelector(".tip") || document.body.appendChild(h("div", { class: "tip", hidden: true }));
  const hover = (el, text, who) => {
    el.addEventListener("pointermove", (e) => {
      tip.hidden = false; tip.textContent = text;
      tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + "px";
      tip.style.top = (e.clientY + 16) + "px";
      box.classList.toggle("focus", !!who);
      ribbons.querySelectorAll(".ribbon").forEach((r) => r.classList.toggle("on", r.dataset.who === who));
    });
    el.addEventListener("pointerleave", () => { tip.hidden = true; box.classList.remove("focus"); });
  };

  const paid = Number(d.paid), px = (v) => (Number(v) / paid) * W, tenth = W / 1000;
  mark(0, 0, W, "var(--t2)", [`$1.00 of the ${d.investment} sale price`, "$1.00 of sale price", "$1.00"], `${d.investment} sold for ${usd(cell(d.price).v)}`, d.price);

  // tiers, and where each partner's cash comes from
  const cashStart = {}, taken = {};
  let x = 0;
  PARTNERS.forEach((p, k) => { cashStart[p] = x; taken[p] = 0; x += d.tiers.reduce((t, r) => t + px(d.flows[r.key][k]), 0); });
  x = 0;
  const traceOf = { own: "own", capital: "capital", preferred: "preferred", catch_up: "catch_up_gp", split: "split_gp" };
  d.tiers.forEach((t, i) => {
    const w = d.flows[t.key].reduce((a, v) => a + px(v), 0);
    ribbon(x, x, Math.max(0, w - 2), Math.max(0, w - 2), 0, `var(--t${i + 1})`);
    mark(x, 1, w, `var(--t${i + 1})`, [`${t.label} ${cents(t.tenths)}`, `${t.label.split(" ")[0]} ${cents(t.tenths)}`, cents(t.tenths)], `${t.label}: ${cents(t.tenths)}`, `${n}.w.${traceOf[t.key]}`);
    let at = x;
    PARTNERS.forEach((p, k) => {
      const f = px(d.flows[t.key][k]);
      ribbon(at, cashStart[p] + taken[p], f, f, 1, `var(${COLOR[p]})`, p);
      at += f; taken[p] += f;
    });
    x += w;
  });

  $("dollar-key").replaceChildren(...d.tiers.map((t, i) => h("li", {}, h("span", { class: "swatch", style: `background:var(--t${i + 1})`, "aria-hidden": "true" }),
    `${i ? i + ". " : ""}${t.label} `, num(`${n}.w.${traceOf[t.key]}`, cents(t.tenths)))));

  // every partner by name, because a narrow bar has no room for one
  $("partner-key").replaceChildren(...d.partners.map((p) => h("li", {}, swatch(p.id), h("b", {}, p.name), h("span", {}, `${cents(p.cash)} in cash`), h("span", {}, `${cents(p.gain)} of ${loss ? "loss" : "gain"}`))));

  // cash to gain
  const total = Math.abs(d.gain_tenths), scale = total > 1000 ? 1000 / total : 1;
  let gx = 0;
  d.partners.forEach((p) => {
    const cash = taken[p.id], g = Math.abs(p.gain) * tenth * scale, color = `var(${COLOR[p.id]})`;
    mark(cashStart[p.id], 2, cash, color, [`${p.name} ${cents(p.cash)}`, `${SHORT[p.id]} ${cents(p.cash)}`, cents(p.cash)], `${p.name}: ${cents(p.cash)} of cash`, p.cash_cell, p.id);
    ribbon(cashStart[p.id], gx, Math.max(0, cash - 2), Math.max(0, g - 2), 2, color, p.id);
    mark(gx, 3, g, color, [`${p.name} ${cents(p.gain)}`, `${SHORT[p.id]} ${cents(p.gain)}`, cents(p.gain)], `${p.name}: ${cents(p.gain)} of ${loss ? "loss" : "gain"} in box 9a`, p.gain_cell, p.id);
    gx += g;
  });
  if (!loss && W - gx > 2) {
    const rest = 1000 - total;
    svg.append(s("rect", { x: left + gx + 1, y: y(3) + 1, width: W - gx - 2, height: barH - 2, rx: 3, fill: "none", stroke: "var(--ink-2)", "stroke-dasharray": "4 3" }));
    const label = [`${cents(rest)} is cost coming back, not income`, `${cents(rest)} is cost, not income`, `${cents(rest)} cost`, cents(rest)].find((t) => textWidth(t) + 16 <= W - gx);
    if (label) svg.append(s("text", { x: left + gx + 9, y: y(3) + 20, class: "sub" }, label));
  }
  box.replaceChildren(svg);

  table.replaceChildren(
    h("thead", {}, row(th("Partner"), th("Cash from each $1"), th(loss ? "Loss reported" : "Gain reported"), th(`All ${n} cash (box 19)`), th(`${loss ? "Loss" : "Gain"} on this sale (in box 9a)`))),
    h("tbody", {}, d.partners.map((p) => row(h("th", { scope: "row" }, swatch(p.id), p.name), td(cents(p.cash)), td(cents(p.gain)),
      td(cell(p.cash_cell) ? num(p.cash_cell) : usd(0)), td(p.gain_cell ? num(p.gain_cell) : usd(0)))),
    h("tr", { class: "total" }, h("th", { scope: "row" }, "Total"), td("$1.00"), td(cents(d.gain_tenths)), td(num(`${n}.dist.total`)), td(d.gain ? num(d.gain) : usd(0)))));

  const gp = d.partners[4], lead = loss ? `The sale lost ${cents(Math.abs(d.gain_tenths))} on each dollar of price, so every partner is allocated a share of that loss.`
    : total ? `Of each dollar, ${cents(total)} is taxable gain on property held ${d.held}. The rest is the fund's own cost coming back.` : "The sale price equals cost, so there is no gain to report.";
  const carryLeft = Number(cell(`${n}.target.gp_carry`).v);
  const carryPaid = Number(cell(`${n}.w.carry`).v), more = ` The general partner gets ${cents(gp.cash)} in cash but reports ${cents(gp.gain)} of gain`;
  const twist = loss || !total ? "" : gp.gain > gp.cash && carryPaid > 0
    ? `${more}. Its carried interest is all profit, while much of the limited partners' cash is their own capital coming back.${carryLeft > 0 ? " Part of the carried interest is also taxed before it is paid." : ""}`
    : gp.gain > gp.cash && carryLeft > 0 ? `${more}, because its carried interest is earned and taxed before any of it is paid.`
    : carryPaid === 0 ? " No cash reaches the carried interest, so the general partner is paid only on its own 2%."
    : ` The general partner gets ${cents(gp.cash)} in cash and reports ${cents(gp.gain)} of gain.`;
  $("dollar-take").textContent = lead + twist;
}

/* ---------- inputs ---------- */
const money = (v) => "$" + (v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 }) + " million";
const pc = (v) => (v * 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";
const CONTROLS = [
  { id: "software_price", label: "Software Co. sale price", min: 20e6, max: 200e6, step: 2e6, base: 112e6, text: money, note: "Cost $40 million. Bought 2022, sold 2026." },
  { id: "bakery_price", label: "Bakery Co. sale price", min: 5e6, max: 80e6, step: 1e6, base: 38e6, text: money, note: "Cost $25 million. Sold December 31, 2026." },
  { id: "bakery_year", label: "Bakery Co. bought on January 1 of", options: [[2023, "2023 (almost four years)"], [2024, "2024 (two days short of more than three years)"], [2025, "2025 (almost two years)"]], base: 2025, note: "Decides whether the gain passes the three-year test." },
  { id: "carwash_income", label: "Carwash LLC yearly income", min: 0, max: 4e6, step: 1e5, base: 15e5, text: money, note: "Business income passed through. 80% is paid in cash." },
  { id: "preferred_return", label: "Preferred return", min: 0, max: 0.12, step: 0.005, base: 0.08, text: pc, note: "Compounded each year." },
  { id: "carry", label: "Carried interest", min: 0, max: 0.3, step: 0.01, base: 0.2, text: pc, note: "The general partner's share of profit." },
  { id: "catch_up", label: "Catch-up to the general partner", options: [["1", "100%"], ["0.8", "80%"], ["0.5", "50%"], ["0", "None"]], base: "1", note: "How fast the general partner catches up in step 3." },
  { id: "management_fee", label: "Management fee", min: 0, max: 0.025, step: 0.0025, base: 0.02, text: pc, note: "Yearly, on limited partner commitments." },
  { id: "foreign_type", label: "The foreign investor is", options: [["corporation", "A foreign corporation"], ["individual", "A nonresident individual"]], base: "corporation", note: "Section 1446 tax is 21% or 37%." },
];
function buildControls() {
  $("controls").replaceChildren(...CONTROLS.map((c) => {
    const id = "c-" + c.id, note = id + "-n";
    if (c.options) return h("div", { class: "control" }, h("label", { for: id }, c.label),
      h("select", { id, "aria-describedby": note, onchange: (e) => change(c, e.target.value) }, c.options.map(([v, t]) => h("option", { value: v }, t))), h("small", { id: note }, c.note));
    const out = h("output", { for: id, id: id + "-o" });
    return h("div", { class: "control" }, h("label", { for: id }, c.label, out),
      h("input", { id, type: "range", min: c.min, max: c.max, step: c.step, "aria-describedby": note,
        oninput: (e) => { out.textContent = c.text(+e.target.value); e.target.setAttribute("aria-valuetext", c.text(+e.target.value)); change(c, e.target.value); } }),
      h("small", { id: note }, c.note));
  }));
  $("controls").addEventListener("submit", (e) => e.preventDefault());
}
function syncControls() {
  for (const c of CONTROLS) {
    const el = $("c-" + c.id), v = state.inputs[c.id] ?? c.base;
    el.value = v;
    if (c.text) { $("c-" + c.id + "-o").textContent = c.text(+v); el.setAttribute("aria-valuetext", c.text(+v)); }
  }
}
let timer = 0;
function change(control, value) {
  state.load++;  // a ready-made case still loading must not overwrite this change
  state.inputs[control.id] = value;
  state.preset = null;
  drawPresets();
  clearTimeout(timer);
  timer = setTimeout(calculate, 250);
}
/** Same mapping as scenario() in tools/build_site.py. */
function scenario(inputs) {
  const raw = structuredClone(state.site.defaults), [software, bakery, carwash] = raw.investments;
  for (const k of ["preferred_return", "carry", "catch_up", "management_fee"]) if (k in inputs) raw.terms[k] = String(inputs[k]);
  if ("software_price" in inputs) software.sale_price = Math.round(inputs.software_price);
  if ("bakery_price" in inputs) bakery.sale_price = Math.round(inputs.bakery_price);
  if ("bakery_year" in inputs) bakery.buy_year = Number(inputs.bakery_year);
  if ("carwash_income" in inputs) carwash.business_income = Math.round(inputs.carwash_income);
  if ("foreign_type" in inputs) raw.foreign_type = inputs.foreign_type;
  return raw;
}
function say(text, stop) { $("status").textContent = text; $("status").classList.toggle("stop", !!stop); }

/* ---------- the Python engine in the browser ---------- */
let engine = null, ready = false;
function startEngine() {
  engine ||= (async () => {
    await new Promise((done, fail) => {
      const tag = h("script", { src: PYODIDE.url + "pyodide.js", integrity: PYODIDE.hash, crossorigin: "anonymous", onload: done, onerror: () => fail(new Error("Pyodide did not load")) });
      document.head.append(tag);
    });
    const py = await globalThis.loadPyodide({ indexURL: PYODIDE.url });
    py.FS.mkdirTree("/engine/fundtax");
    await Promise.all(state.site.modules.map(async (name) => {
      const answer = await fetch("engine/fundtax/" + name);
      if (!answer.ok) throw new Error("Engine file missing: " + name);
      py.FS.writeFile("/engine/fundtax/" + name, await answer.text());
    }));
    const run = py.runPython("import sys\nsys.path.insert(0, '/engine')\nfrom fundtax.api import run_json\nrun_json");
    ready = true;
    return run;
  })().catch((err) => { engine = null; throw err; });
  return engine;
}
/** While the numbers on the page do not match the controls, say so beside every group of results. */
function outOfDate(yes) {
  document.querySelectorAll("[data-old]").forEach((el) => { el.textContent = yes ? "These numbers are from before your last change." : ""; });
}
async function calculate() {
  const turn = ++state.run;
  if (!ready) {
    say("Starting the Python engine in your browser. This happens once and downloads several megabytes.");
    outOfDate(true);
  }
  try {
    const run = await startEngine();
    if (turn !== state.run) return;
    const began = performance.now(), result = JSON.parse(run(JSON.stringify(scenario(state.inputs))));
    if (!result.ok) { say("The engine stopped. " + result.message + " The results on this page are from the last case that worked.", true); outOfDate(true); return; }
    use(result);
    say(`Calculated in your browser in ${Math.max(1, Math.round(performance.now() - began))} ms. ${result.tie_count.ok} of ${result.tie_count.all} tie-outs pass.`);
  } catch (err) {
    console.warn(err.message);
    if (turn === state.run) say("The live engine could not load, so the results on this page have not changed. Check the connection and move a control again. The ready-made cases still work.", true);
  }
}
async function loadPreset(id) {
  const p = state.site.presets.find((q) => q.id === id), turn = ++state.load;
  let data;
  try {
    const answer = await fetch(`data/case-${id}.json`);
    if (!answer.ok) throw new Error("Case file missing");
    data = await answer.json();
  } catch (err) {
    if (turn === state.load) say("That case could not be loaded. Check the connection and try again.", true);
    return;
  }
  if (turn !== state.load) return;  // the reader has since moved a control or picked another case
  clearTimeout(timer);
  state.run++;
  state.preset = id; state.inputs = { ...p.inputs };
  use(data); syncControls(); drawPresets(); say("");
}
function drawPresets() {
  const spot = [...$("presets").children].indexOf(document.activeElement);  // redrawing must not drop keyboard focus
  $("presets").replaceChildren(...state.site.presets.map((p) => h("button", { type: "button", "aria-pressed": String(p.id === state.preset),
    onclick: () => loadPreset(p.id) }, p.name)));
  if (spot >= 0) $("presets").children[spot].focus();
  $("preset-note").textContent = state.preset ? state.site.presets.find((p) => p.id === state.preset).note : "Your own case.";
}

/* ---------- results ---------- */
function use(data) {
  if ($("trace").open) $("trace").close();  // an open panel would still show the old numbers
  state.data = data;
  outOfDate(false);
  if (!data.years.includes(state.year)) state.year = data.years[data.years.length - 1];
  draw();
}
function draw() { drawDollar(); drawStats(); drawYears(); drawCash(); drawLifetime(); drawPartners(); drawForm(); drawTies(); }
function drawStats() {
  const n = state.data.years[state.data.years.length - 1];
  $("stats").replaceChildren(...[
    [`${n}.w.carry`, `carried interest paid in ${n}. This is the general partner's share of the profit, for running the fund.`],
    [`${n}.B7`, "of that profit was held three years or less, so it is taxed at the higher short-term rates."],
    [`${n}.k1.endowment.1`, "of business income reaches the endowment. An endowment usually pays no tax, but it does on this part."],
    [`${n}.t1446`, "is held back from the foreign investor and sent to the IRS, because its share of the business income is taxed in the US."],
  ].map(([id, text]) => h("div", { class: "stat" }, h("b", {}, cell(id) ? num(id) : "$0"), h("span", {}, text))));
}
function drawYears() {
  document.querySelectorAll("[data-years]").forEach((g) => g.replaceChildren(...state.data.years.map((n) =>
    h("button", { type: "button", "aria-pressed": String(n === state.year), onclick: (e) => {
      const spot = [...g.children].indexOf(e.currentTarget);
      state.year = n; drawYears(); drawCash(); drawForm(); drawTies(); g.children[spot].focus();
    } }, String(n)))));
}
function drawCash() {
  const n = state.year, blank = () => td("–");
  $("waterfall").replaceChildren(
    h("thead", {}, row(th(`Paid on December 31, ${n}`), th("Limited partners"), th("General partner"))),
    h("tbody", {}, state.data.waterfall[n].map((r) => row(h("th", { scope: "row" }, r.label), r.lp ? td(num(r.lp)) : blank(), r.gp ? td(num(r.gp)) : blank())),
      h("tr", { class: "total" }, h("th", { scope: "row" }, "Total"), td(num(`${n}.w.lp`)), td(num(`${n}.dist.gp`)))));
}
function drawLifetime() {
  const last = state.data.years[state.data.years.length - 1];
  $("lifetime").replaceChildren(
    h("thead", {}, row(th("Partner"), th("Paid in"), th("Cash received"), th("Capital still in the fund"), th("Net income on K-1s (item L)"))),
    h("tbody", {}, PARTNERS.map((p) => row(h("th", { scope: "row" }, swatch(p), state.data.names[p]), td(num(`life.in.${p}`)), td(num(`life.out.${p}`)), td(num(`${last}.L.${p}.end`)), td(num(`life.income.${p}`))))));
}
function drawPartners() {
  $("partners").replaceChildren(...PARTNERS.map((p) => h("button", { type: "button", "aria-pressed": String(p === state.partner), onclick: () => {
    state.partner = p; drawPartners(); drawForm(); $("partners").children[PARTNERS.indexOf(p)].focus();
  } }, swatch(p), state.data.names[p])));
}
const LEFT = [["1", "Ordinary business income (loss)"], ["2", "Net rental real estate income (loss)"], ["3", "Other net rental income (loss)"], ["4c", "Total guaranteed payments"],
  ["5", "Interest income"], ["6a", "Ordinary dividends"], ["6b", "Qualified dividends"], ["6c", "Dividend equivalents"], ["7", "Royalties"], ["8", "Net short-term capital gain (loss)"],
  ["9a", "Net long-term capital gain (loss)"], ["9b", "Collectibles (28%) gain (loss)"], ["9c", "Unrecaptured section 1250 gain"], ["10", "Net section 1231 gain (loss)"]];
const RIGHT = [["11", "Other income (loss)"], ["12", "Section 179 deduction"], ["13", "Other deductions", ["AE", "ZZ"]], ["14", "Self-employment earnings (loss)", ["A"]], ["15", "Credits"],
  ["17", "Alternative minimum tax items"], ["18", "Tax-exempt income and nondeductible expenses"], ["19", "Distributions", ["A", "F"]], ["20", "Other information", ["A", "V", "AM"]], ["21", "Foreign taxes paid or accrued"]];
function drawForm() {
  const n = state.year, p = state.partner, k = state.data.k1[n][p], who = state.data.partners[p];
  const boxOf = ([no, label, codes]) => {
    const values = (codes || [""]).map((c) => [c, k.boxes[no + c]]).filter(([, id]) => id);
    return h("div", { class: "box" + (values.length ? " filled" : "") }, h("div", { class: "lab" }, h("b", {}, no), h("span", {}, label)),
      h("div", {}, values.length ? values.map(([c, id]) => h("div", { class: "val" }, c ? h("i", {}, c) : null, id === "stmt" ? "STMT" : num(id))) : h("div", { class: "val" })));
  };
  const L = k.item_l, capital = cell(`${n}.J.${p}`);
  $("year-note").textContent = state.data.notes[n] || "";
  $("form").replaceChildren(
    h("div", { class: "form-head" }, h("div", {}, h("strong", {}, "Schedule K-1 (Form 1065)"), h("small", {}, "Educational layout. Not an IRS form.")), h("div", { class: "yr" }, String(n))),
    h("div", { class: "form-cols" },
      h("div", { class: "form-left" },
        h("div", { class: "part" }, "Part I  The partnership"),
        h("div", { class: "fld" }, h("b", {}, "B"), "Example Fund I, LP (fictional)"),
        h("div", { class: "part" }, "Part II  The partner"),
        h("div", { class: "fld" }, h("b", {}, "F"), state.data.names[p]), h("div", { class: "fld" }, h("b", {}, "G"), who.role), h("div", { class: "fld" }, h("b", {}, "H1"), who.home + " partner"),
        h("div", { class: "fld" }, h("b", {}, "I1"), who.type), h("div", { class: "fld" }, h("b", {}, "J"), "Ending share of capital: ", capital ? num(`${n}.J.${p}`) : "0%"),
        h("div", { class: "part" }, "L  Capital account analysis"),
        h("div", { class: "cap" }, h("span", {}, "Beginning capital account"), num(L.begin), h("span", {}, "Capital contributed"), num(L.contributed), h("span", {}, "Current-year net income (loss)"), num(L.income),
          h("span", {}, "Withdrawals and distributions"), num(L.distributed, `(${usd(cell(L.distributed).v)})`), h("span", { class: "end" }, "Ending capital account"), h("span", { class: "end" }, num(L.end)))),
      h("div", {}, h("div", { class: "part" }, "Part III  Partner's share of the year's items"), h("div", { class: "boxes" }, h("div", {}, LEFT.map(boxOf)), h("div", {}, RIGHT.map(boxOf))))),
    h("div", { class: "form-foot" }, "Boxes and codes follow the 2026 form for every year shown, with two exceptions: box 19 uses code F only from 2025, and box 13 uses code ZZ for individuals only from 2026. The real 2022 form used code W where this page shows AE, and code AH where it shows AM. Boxes with nothing in them are left out here."));
  const statements = k.statements.filter((x) => x.rows.length && x.rows.every((r) => r[2]));
  const open = new Set([...$("statements").children].filter((x) => x.open).map((x) => x.dataset.title));  // a statement the reader opened stays open
  $("statements").replaceChildren(...statements.map((x) => h("details", { class: "statement", "data-title": x.title, open: open.has(x.title) }, h("summary", {}, h("h3", {}, x.title)),
    h("table", {}, h("tbody", {}, x.rows.map(([line, text, id]) => row(h("td", { class: "ln" }, line), td(text), td(num(id)))))),
    x.note ? h("p", {}, x.note) : null,
    h("div", { class: "rule-links" }, x.rules.map((r) => h("button", { type: "button", onclick: () => openRule(r) }, state.site.rules[r].sources[0].cite))))));
}
function drawTies() {
  const { ok, all } = state.data.tie_count, n = state.year;
  $("tie-summary").replaceChildren(h("span", { class: ok === all ? "ok" : "no" }, ok === all ? "✓ " : "✗ "), `${ok} of ${all} checks pass across all ${state.data.years.length} years.`);
  $("tie-tease").textContent = `${ok} of ${all} checks pass. Every total is worked out two ways`;
  $("tie-table").replaceChildren(
    h("thead", {}, row(th(`Check for ${n}`), th("One side"), th("Other side"), th("Result"))),
    h("tbody", {}, state.data.ties[n].map((t) => h("tr", { class: cell(t.a).v === cell(t.b).v ? null : "near" }, h("td", { class: "words" }, h("strong", { style: "color:var(--ink)" }, t.title), h("br"), t.why), td(num(t.a)), td(num(t.b)),
      h("td", { class: t.ok ? "ok" : "no" }, t.ok ? "✓ Ties" : "✗ Off")))));
}

/* ---------- static lists ---------- */
function drawRefusals() {
  const pick = (k) => {
    const r = state.site.refusals[k];
    [...$("refuse-list").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === k)));
    $("refuse-answer").replaceChildren(h("h3", {}, "Stopped: not supported"), h("p", {}, r.message),
      r.rule ? h("div", { class: "rule-links" }, h("button", { type: "button", onclick: () => openRule(r.rule) }, state.site.rules[r.rule].sources[0].cite)) : "");
  };
  $("refuse-list").replaceChildren(...state.site.refusals.map((r, k) => h("button", { type: "button", "aria-pressed": "false", onclick: () => pick(k) }, r.title)));
  pick(0);
}
function drawRules() {
  $("checked").textContent = new Date(state.site.checked + "T12:00:00").toLocaleDateString("en-US", { dateStyle: "long" });
  const all = state.site.rule_order.map((id) => [id, state.site.rules[id]]);  // a JSON object would sort '243' before '704b'
  const list = (kind) => all.filter(([, r]) => r.kind === kind).map(([id, r]) => h("details", {}, h("summary", {}, r.title), h("div", {}, ruleBlock(id))));
  $("rules").replaceChildren(h("h4", {}, "Tax law and IRS instructions"), ...list("law"), h("h4", {}, "The fictional fund's own terms"), ...list("terms"));
}

/* ---------- start ---------- */
(async () => {
  try {
    const answer = await fetch("data/site.json");
    if (!answer.ok) throw new Error("Site data missing");
    state.site = await answer.json();
    buildControls(); drawRefusals(); drawRules();
    let width = innerWidth;
    addEventListener("resize", () => { if (state.data && innerWidth !== width) { width = innerWidth; drawDollar(); } });
    await loadPreset("base");
    if (!state.data && state.preset) throw new Error("Case file missing");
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
  } catch (err) {
    console.warn(err.message);
    say("The results could not be loaded. Refresh the page to try again.", true);
  }
})();
