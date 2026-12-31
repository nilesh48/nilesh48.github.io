// The trends page. Every number is counted by Python and read from data/radar.json.
import { $, easternDate, el, load, svg } from "./common.js";

const SERIES = [["proposed", "var(--comments)", "comments"], ["final", "var(--effective)", "effective"], ["guidance", "var(--changed)", "changed"]];
let trends;

const data = await load();
if (data) {
  trends = data.trends;
  $("#findings").append(el("ul", {}, trends.findings.map((line) => el("li", {}, line))));
  const latest = trends.quarters.at(-1), now = easternDate(Date.now());
  const current = `${now.slice(0, 4)}-Q${Math.ceil(Number(now.slice(5, 7)) / 3)}`;
  $("#partial").textContent = latest >= current ? `The last column, ${name(latest)}, is not complete yet.` : "";
  $("#legend").append(...SERIES.map(([id, color]) => el("span", {}, el("i", { style: `background:${color}` }), trends.labels[id])));
  volumeTable();
  heat();
  let width = 0;
  new ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width);
    if (next && next !== width) { width = next; draw(width); }
  }).observe($("#plot"));
}

function name(quarter) { return `${quarter.slice(5)} ${quarter.slice(0, 4)}`; }

function draw(width) {
  const height = 300, left = 34, bottom = 44, top = 22;
  const total = (index) => SERIES.reduce((sum, [id]) => sum + trends.volume[id][index], 0);
  const highest = Math.max(...trends.quarters.map((_, index) => total(index)));
  const step = highest > 40 ? 20 : 10, limit = Math.ceil(highest / step) * step;
  const y = (value) => height - bottom - (height - bottom - top) * value / limit;
  const band = (width - left) / trends.quarters.length, bar = Math.min(24, band * 0.55);
  const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "group", "aria-label": "Stacked columns of proposed rules, final rules and guidance per quarter. The table below has the same figures." });
  for (let value = 0; value <= limit; value += step) chart.append(
    svg("line", { x1: left, x2: width, y1: y(value), y2: y(value), stroke: value ? "var(--line)" : "var(--line-strong)" }),
    svg("text", { x: left - 8, y: y(value) + 4, "text-anchor": "end", "font-size": 12, fill: "var(--soft)" }, String(value)));
  trends.quarters.forEach((quarter, index) => {
    const middle = left + band * (index + 0.5), column = svg("g", { tabindex: "0", role: "img" });
    let base = 0;
    const present = SERIES.filter(([id]) => trends.volume[id][index]);
    present.forEach(([id, color], place) => {
      const value = trends.volume[id][index], isTop = place === present.length - 1;
      const low = y(base) - (place ? 2 : 0), high = y(base + value), r = isTop ? Math.min(4, (low - high) / 2) : 0;
      const x = middle - bar / 2;
      column.append(svg("path", { fill: color, d: `M${x} ${low}V${high + r}Q${x} ${high} ${x + r} ${high}H${x + bar - r}Q${x + bar} ${high} ${x + bar} ${high + r}V${low}Z` }));
      base += value;
    });
    column.append(
      svg("text", { x: middle, y: y(base) - 7, "text-anchor": "middle", "font-size": 12, "font-weight": 640, fill: "var(--ink)" }, String(base)),
      svg("text", { x: middle, y: height - bottom + 18, "text-anchor": "middle", "font-size": 12, fill: "var(--soft)" }, quarter.slice(5)),
      svg("rect", { x: middle - band / 2, y: top, width: band, height: height - top, fill: "transparent" }));
    if (index === 0 || quarter.endsWith("Q1")) column.append(svg("text", { x: middle, y: height - bottom + 35, "text-anchor": "middle", "font-size": 12, "font-weight": 640, fill: "var(--ink)" }, quarter.slice(0, 4)));
    const parts = [...SERIES].reverse().map(([id]) => `${trends.volume[id][index]} ${trends.labels[id].toLowerCase().replace("irs", "IRS")}`);
    column.setAttribute("aria-label", `${name(quarter)}: ${base} in total. ${parts.join(", ")}.`);
    const show = () => {
      const tip = $("#tip");
      tip.replaceChildren(el("b", {}, `${name(quarter)}: ${base}`), ...[...SERIES].reverse().map(([id, color]) =>
        el("span", { style: "display:flex;gap:.45rem;align-items:center" }, el("i", { style: `width:10px;height:10px;border-radius:2px;background:${color}` }), el("span", { class: "num" }, `${trends.volume[id][index]} ${trends.labels[id]}`))));
      tip.hidden = false;
      const frame = $("#volume").getBoundingClientRect(), plot = $("#plot").getBoundingClientRect();
      const wanted = plot.left - frame.left + middle + bar;
      tip.style.left = `${wanted + tip.offsetWidth > frame.width - 8 ? Math.max(4, wanted - bar * 2 - tip.offsetWidth) : wanted}px`;
      tip.style.top = `${plot.top - frame.top + 10}px`;
    };
    const hide = () => { $("#tip").hidden = true; };
    column.addEventListener("pointerenter", show);
    column.addEventListener("focus", show);
    column.addEventListener("pointerleave", hide);
    column.addEventListener("blur", hide);
    chart.append(column);
  });
  $("#plot").replaceChildren(chart);
}

function volumeTable() {
  const sum = (values) => values.reduce((a, b) => a + b, 0);
  const rows = Object.entries(trends.volume);
  const all = trends.quarters.map((_, index) => sum(rows.map(([, values]) => values[index])));
  $("#volume-table").append(
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Type"), trends.quarters.map((quarter) => el("th", { class: "n", scope: "col" }, name(quarter))), el("th", { class: "n", scope: "col" }, "Total"))),
    el("tbody", {}, rows.map(([id, values]) => el("tr", {}, el("th", { scope: "row", style: "font-weight:400" }, trends.labels[id]), values.map((value) => el("td", { class: "n" }, String(value))), el("td", { class: "n" }, String(sum(values)))))),
    el("tfoot", {}, el("tr", {}, el("th", { scope: "row" }, "All documents"), all.map((value) => el("td", { class: "n" }, String(value))), el("td", { class: "n" }, String(sum(all))))));
  $("#tie").textContent = sum(all) === data.tie_out.total
    ? `The table adds up to ${sum(all)}, the number of documents on the radar.`
    : `The table adds up to ${sum(all)}, but the radar holds ${data.tie_out.total}. Something is wrong.`;
}

function heat() {
  const highest = Math.max(...Object.values(trends.topics).flat());
  const total = (id) => trends.topics[id].reduce((a, b) => a + b, 0);
  const order = [...data.topics].sort((a, b) => total(b.id) - total(a.id));
  $("#heat").append(
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, el("span", { class: "visually-hidden" }, "Topic")), trends.quarters.map((quarter) => el("th", { scope: "col" }, name(quarter))), el("th", { scope: "col" }, "Total"))),
    el("tbody", {}, order.map((topic) => el("tr", {},
      el("th", { scope: "row" }, topic.label),
      trends.topics[topic.id].map((value) => {
        const strength = Math.round(12 + 88 * value / highest);
        return el("td", { style: value ? `background:color-mix(in oklab, var(--heat-1) ${strength}%, var(--surface))` : null }, value ? String(value) : el("span", { class: "soft" }, "0"));
      }),
      el("td", {}, String(total(topic.id)))))));
}
