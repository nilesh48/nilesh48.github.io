"use strict";
// This file only shows numbers that Python worked out. It calculates none of the results.
const R = window.RESULTS;
const $ = (id) => document.getElementById(id);
const pct = (n) => (n > 0 && n < 0.05 ? "<0.1" : n.toFixed(1)) + "%";

function el(tag, attrs = {}, ...inside) {
  const svg = ["svg", "g", "line", "path", "circle", "text", "rect"].includes(tag);
  const node = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...inside);
  return node;
}

const version = (drop, same, least) => R.versions.find((v) => v.drop === drop && v.same === same && v.min === least);
const first = version(false, false, 2);
const corrected = version(true, true, 2);
const byWeight = (a, b) => b[1] - a[1];

// Roles are written out because the phone layout changes how rows are displayed.
const cell = (...inside) => el("td", { role: "cell" }, ...inside);

function name(company, count = "") {
  return el("th", { role: "rowheader", scope: "row" }, `Company ${company}`, " ", el("small", {}, count));
}

/* Where the money goes */
const TOP = 30; // percent at the right edge of the chart
const everBought = new Set(R.versions.flatMap((v) => Object.keys(v.weights)));
const order = [...everBought].sort((a, b) =>
  (first.weights[b] || 0) - (first.weights[a] || 0) || (corrected.weights[b] || 0) - (corrected.weights[a] || 0));
const rows = {};
for (const c of order) {
  const bar = el("i", { class: "bar", style: "width:0" });
  const why = el("span", { class: "why" });
  const track = el("div", { class: "track" }, bar, why);
  const old = first.weights[c] || 0;
  if (old) track.append(el("i", { class: "mark", style: `left:${old / TOP * 100}%` }));
  const now = cell();
  const row = el("tr", { role: "row" }, name(c, `${R.companies[c].years} years`), cell(track), cell(old ? pct(old) : "–"), now);
  rows[c] = { row, bar, why, now, old };
  $("weights").tBodies[0].append(row);
}

function showMoney() {
  const v = version($("drop").checked, $("same").checked, Number($("least").value));
  for (const c of order) {
    const { row, bar, why, now, old } = rows[c];
    const w = v.weights[c] || 0;
    row.hidden = !old && !w;
    bar.style.width = `${w / TOP * 100}%`;
    now.textContent = w ? pct(w) : "0%";
    const reason = w ? "" : v.left_out[c] ? `Left out: ${v.left_out[c]}` : "Not bought: below the cut-off";
    why.textContent = reason;
    // The note goes on whichever side of the 2021 mark has room.
    const at = old / TOP * 100;
    why.style.left = at < 50 ? `calc(${at}% + 12px)` : "auto";
    why.style.right = at < 50 ? "auto" : `calc(${100 - at}% + 10px)`;
  }
  const count = Object.keys(v.weights).length;
  const [top, share] = Object.entries(v.weights).sort(byWeight)[0];
  $("verdict").textContent = v === first
    ? `This is the 2021 model. It buys ${count} companies. The largest holding is Company ${top}, with ${pct(share)}.`
    : `${Math.round(v.moved)}% of the money moves. The model now buys ${count} companies. The largest holding is Company ${top}, with ${pct(share)}.`;
  $("old").setAttribute("aria-pressed", String(v === first));
  $("new").setAttribute("aria-pressed", String(v === corrected));
}
$("choices").addEventListener("change", showMoney);
$("choices").addEventListener("submit", (e) => e.preventDefault());
for (const [id, both] of [["old", false], ["new", true]]) $(id).addEventListener("click", () => {
  $("drop").checked = $("same").checked = both;
  $("least").value = "2";
  showMoney();
});
showMoney();

/* The same ten years, in a different mix */
const WIDE = 100;
const shown = R.shuffle.companies.filter((r) => r.corrected > 0);
const dots = {};
for (const r of shown) {
  const dot = el("i", { class: "dot", style: "left:0" });
  const now = cell();
  const low = r.low / WIDE * 100, high = r.high / WIDE * 100;
  $("ranges").tBodies[0].append(el("tr", { role: "row" }, name(r.company),
    cell(el("div", { class: "track" },
      el("i", { class: "band", style: `left:${low}%;width:${high - low}%` }),
      el("i", { class: "mark", style: `left:${r.corrected / WIDE * 100}%` }), dot)),
    cell(`${r.low.toFixed(0)}% to ${r.high.toFixed(0)}%`), now));
  dots[r.company] = { dot, now };
}
let turn = -1;
function showDraw() {
  turn = (turn + 1) % R.draws.length;
  const draw = R.draws[turn];
  for (const [c, { dot, now }] of Object.entries(dots)) {
    dot.style.left = `${(draw[c] || 0) / WIDE * 100}%`;
    now.textContent = draw[c] ? pct(draw[c]) : "0%";
  }
  const others = Object.entries(draw).filter(([c]) => !dots[c]);
  const rest = others.reduce((sum, [, w]) => sum + w, 0);
  $("drawn").textContent = `Draw ${turn + 1} of ${R.draws.length}. ` + (others.length
    ? `${rest < 0.5 ? "Less than 1" : rest.toFixed(0)}% of the money goes to ${others.length} other ${others.length === 1 ? "company" : "companies"} not listed here.`
    : "All the money goes to companies listed here.");
}
$("again").addEventListener("click", showDraw);
showDraw();

/* How much history would be enough? */
const M = R.markets;
const SIZES = [["large", "Large differences", "--s3"], ["medium", "Medium", "--s2"], ["small", "Small", "--s1"]];
const whole = (share) => `${Math.round(share * 100)}%`;
$("numbers").append(
  el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Years"), ...SIZES.map(([, n]) => el("th", { scope: "col" }, n)))),
  el("tbody", {}, ...M.years.map((y, i) => el("tr", {}, el("th", { scope: "row" }, String(y)),
    ...SIZES.map(([k]) => el("td", {}, whole(M.better[k][i])))))));

function drawLines() {
  const box = $("lines"), W = box.clientWidth, H = W < 560 ? 270 : 320;
  const left = 44, right = W < 560 ? 74 : 142, top = 14, foot = 46;
  const x = (y) => left + (Math.log2(y / 5) / 5) * (W - left - right);
  const y = (s) => top + (1 - s) * (H - top - foot);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", tabindex: "0",
    "aria-label": "Line chart. The share of markets where the method wins rises with years of history. The numbers are in the table below. Use the arrow keys to read each point." });
  for (const s of [0, 0.25, 0.5, 0.75, 1]) {
    svg.append(el("line", { x1: left, x2: W - right, y1: y(s), y2: y(s), style: "stroke:var(--line)" }),
      el("text", { x: left - 8, y: y(s) + 5, "text-anchor": "end" }, whole(s)));
  }
  for (const v of M.years) svg.append(el("text", { x: x(v), y: H - foot + 22, "text-anchor": "middle" }, String(v)));
  svg.append(el("text", { x: (left + W - right) / 2, y: H - 4, "text-anchor": "middle" }, "Years of history (each step doubles)"));
  const hair = el("line", { y1: top, y2: H - foot, style: "stroke:var(--soft)", visibility: "hidden" });
  svg.append(hair);
  for (const [k, label, color] of SIZES) {
    const at = M.better[k];
    svg.append(el("path", { d: at.map((s, i) => `${i ? "L" : "M"}${x(M.years[i])} ${y(s)}`).join(""), style: `fill:none;stroke:var(${color});stroke-width:2.5;stroke-linejoin:round` }));
    at.forEach((s, i) => svg.append(el("circle", { cx: x(M.years[i]), cy: y(s), r: 4.5, style: `fill:var(${color});stroke:var(--ground);stroke-width:2` })));
    const nudge = k === "large" ? -6 : k === "medium" ? 14 : 5;
    svg.append(el("text", { class: "name", x: W - right + 10, y: y(at[at.length - 1]) + nudge }, W < 560 ? label.split(" ")[0] : label));
  }
  const tip = el("div", { class: "tip", hidden: "" });
  let at = -1;
  const show = (i) => {
    at = i;
    const px = x(M.years[i]);
    hair.setAttribute("x1", px); hair.setAttribute("x2", px); hair.setAttribute("visibility", "visible");
    tip.replaceChildren(el("div", {}, `${M.years[i]} years of history`),
      ...SIZES.map(([k, label]) => el("div", {}, el("b", {}, whole(M.better[k][i])), label)));
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = `${px + 14 + w > W ? px - 14 - w : px + 14}px`;
  };
  const hide = () => { tip.hidden = true; hair.setAttribute("visibility", "hidden"); };
  svg.addEventListener("pointermove", (e) => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    show(M.years.reduce((best, v, i) => (Math.abs(x(v) - px) < Math.abs(x(M.years[best]) - px) ? i : best), 0));
  });
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("focus", () => show(at < 0 ? 1 : at));
  svg.addEventListener("blur", hide);
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    show(Math.min(M.years.length - 1, Math.max(0, at + step)));
  });
  box.replaceChildren(svg, tip);
}
let width = 0;
new ResizeObserver(() => { if ($("lines").clientWidth !== width) { width = $("lines").clientWidth; drawLines(); } }).observe($("lines"));
