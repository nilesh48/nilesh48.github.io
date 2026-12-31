// The radar page. All facts, tags, reasons and dates come from data/radar.json,
// which Python builds. This file only chooses what to show and draws it.

import { $, DAY, addDays, count, daysBetween, easternDate, el, howFar, load, markIcon, markPath, out, showDate, svg } from "./common.js";

const REACH = 180;                       // days shown on the radar in each direction
const RINGS = [[7, "1 week"], [30, "1 month"], [90, "3 months"], [180, "6 months"]];
const PAGE = 5;                          // changes and dates shown before "Show more"
const COMING = { comments: "Comments close", effective: "Takes effect", hearing: "Public hearing" };
const PAST = { comments: "Comments closed", effective: "Took effect", hearing: "Hearing was" };
const GOLDEN = 0.6180339887;             // spreads neighbouring marks around the circle

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let data, items, topicNames, groupNames, blips = [], playing = null, first = true;
const view = { group: "", asOf: null, period: "", topic: "", words: "", routine: false, shown: PAGE, allDates: false };

// ---------- time ----------
const today = () => view.asOf || easternDate(Date.now());
const instant = () => (view.asOf ? Date.parse(view.asOf + "T17:00:00Z") : Date.now());

// What could be known on a given day: the document was out and had not been replaced yet.
const inForce = (event, day) => event.known <= day && (event.until === null || event.until > day);
const upcoming = (day = today(), now = instant()) => data.events.filter((event) => inForce(event, day) && Date.parse(event.at) > now);

// ---------- who ----------
const has = (list, id) => list.some((tag) => tag.id === id);
const forMe = (item) => !view.group || has(item.groups, view.group);
// 75 documents have no official title. Their first words stand in for one.
const headline = (item) => item.title || clip(item.short, 110) || item.name;
const clip = (text, limit) => (text.length > limit ? text.slice(0, limit).replace(/\s+\S*$/, "") + "…" : text);

function published(day, days, filter = forMe) {
  const from = days === "all" ? data.start : addDays(day, -Number(days));
  return data.items.filter((item) => item.published <= day && item.published >= from && (view.routine || !item.routine) && filter(item))
    .sort((a, b) => b.published.localeCompare(a.published) || a.name.localeCompare(b.name));
}

// ---------- start ----------
function begin() {
  items = Object.fromEntries(data.items.map((item) => [item.id, item]));
  topicNames = Object.fromEntries(data.topics.map((topic) => [topic.id, topic.label]));
  groupNames = Object.fromEntries(data.groups.map((group) => [group.id, group.label]));

  const wanted = new URLSearchParams(location.search);
  if (groupNames[wanted.get("for")]) view.group = wanted.get("for");
  const day = wanted.get("on");
  if (/^\d{4}-\d{2}-\d{2}$/.test(day || "") && day >= firstDay() && day < easternDate(Date.now())) view.asOf = day;

  const choices = [["", "Everyone"], ...data.groups.map((group) => [group.id, group.label])];
  $("#chips").append(...choices.map(([id, label]) => el("button", { type: "button", class: "chip", "data-id": id, onclick: () => choose(id) }, label, el("span", { class: "dates" }))));
  $("#pick").append(...choices.map(([id, label]) => el("option", { value: id }, label)));
  $("#pick").addEventListener("change", (event) => choose(event.target.value));
  $("#topic").append(el("option", { value: "" }, "All topics"), ...data.topics.map((topic) => el("option", { value: topic.id }, topic.label)));

  $("#period").addEventListener("change", (event) => { view.period = event.target.value; view.shown = PAGE; showChanges(); });
  $("#topic").addEventListener("change", (event) => { view.topic = event.target.value; view.shown = PAGE; showChanges(); });
  $("#words").addEventListener("input", (event) => { view.words = event.target.value.trim().toLowerCase(); view.shown = PAGE; showChanges(); });
  $("#routine").addEventListener("change", (event) => { view.routine = event.target.checked; view.shown = PAGE; drawDisc(); showSoon(); showChanges(); });
  $("#filters").addEventListener("submit", (event) => event.preventDefault());

  const scrub = $("#scrub");
  scrub.max = daysBetween(firstDay(), easternDate(Date.now()));
  scrub.addEventListener("input", () => { stop(); goTo(addDays(firstDay(), Number(scrub.value))); });
  $("#replay").addEventListener("click", () => (playing ? stop(true) : replay()));

  const sheet = $("#sheet");
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });
  sheet.addEventListener("close", () => { if (location.hash) history.replaceState(null, "", location.pathname + location.search); });
  addEventListener("hashchange", openFromAddress);

  let width = 0;
  new ResizeObserver(([entry]) => {
    const now = Math.round(entry.contentRect.width);
    if (now && now !== width) { width = now; drawDisc(); }
  }).observe($("#disc"));

  setInterval(tick, 10000);
  showAll();
  openFromAddress();
}

// The earliest day whose radar would be complete: the history starts in January 2025.
function firstDay() { return addDays(data.start, REACH); }

function choose(id) {
  view.group = id;
  view.shown = PAGE;
  view.allDates = false;
  view.period = "";
  saveAddress();
  showAll();
}

function saveAddress() {
  const address = new URLSearchParams();
  if (view.group) address.set("for", view.group);
  if (view.asOf) address.set("on", view.asOf);
  history.replaceState(null, "", location.pathname + (address.size ? "?" + address : "") + location.hash);
}

function showAll() {
  for (const chip of document.querySelectorAll(".chip")) chip.setAttribute("aria-pressed", String(chip.dataset.id === view.group));
  $("#pick").value = view.group;
  drawDisc();
  showDates();
  showChanges();
}

function showDates() {
  showCounts();
  showNext();
  showSoon();
  showAsOf();
}

// How many dates are coming for each group, on its button and in the phone's list.
function showCounts() {
  const coming = upcoming();
  const dates = (id) => (id ? coming.filter((event) => has(items[event.item].groups, id)) : coming).length;
  for (const chip of document.querySelectorAll(".chip")) {
    const n = dates(chip.dataset.id);
    $(".dates", chip).replaceChildren(String(n), el("span", { class: "visually-hidden" }, n === 1 ? " date" : " dates"));
  }
  for (const option of $("#pick").options) option.textContent = `${option.value ? groupNames[option.value] : "Everyone"} (${count(dates(option.value), "date")})`;
}

// ---------- the next date ----------
let target = null;
const MEANING = {
  comments: "This is the last day to send the government your view of this document.",
  effective: "On this day the document takes legal effect.",
  hearing: "On this day the government listens to the public's views on a proposed rule.",
};
const called = (id) => groupNames[id].replace(/^(?!US\b)./, (letter) => letter.toLowerCase());

function showNext() {
  const everyone = upcoming(), mine = everyone.filter((event) => forMe(items[event.item]));
  const place = $("#next");
  target = mine[0] || null;
  if (!target) {
    const any = everyone[0];
    place.replaceChildren(
      el("h2", {}, view.group ? `No date is coming up for ${called(view.group)}` : "No future date is on record"),
      el("p", { class: "soft" }, view.group ? "That is normal. Below are the newest documents for this group." : "The documents published so far give no date after this day."),
      ...(any && view.group ? [el("p", { class: "small soft" }, `The next date for any group is ${showDate(any.date)}: `, el("button", { type: "button", class: "title-btn", onclick: () => open(any.item) }, headline(items[any.item])), ".")] : []));
    return;
  }
  const item = items[target.item];
  const same = mine.filter((event) => event.date === target.date).length - 1;
  place.replaceChildren(
    el("p", { class: "lead" }, `Next date for ${view.group ? called(view.group) : "everyone"}`),
    el("div", { class: "clock", id: "clock", role: "timer", "aria-live": "off" }),
    el("p", { class: "what" }, markIcon(target.type), `${COMING[target.type]} ${showDate(target.date, "full")}`),
    el("h2", {}, el("button", { type: "button", class: "title-btn", onclick: () => open(item.id) }, headline(item))),
    el("p", { class: "small soft" }, [item.name, data.kinds[item.kind].toLowerCase(), same > 0 ? `${count(same, "more date")} on the same day` : ""].filter(Boolean).join(" · ")),
    el("p", { class: "small" }, MEANING[target.type]));
  tick();
}

// Whole days, as in the list below. In the last two days, hours and minutes in Washington, DC.
function tick() {
  const clock = $("#clock");
  if (!clock || !target) return;
  const left = Date.parse(target.at) - Date.now(), days = daysBetween(today(), target.date);
  if (!view.asOf && left <= 0) { showAll(); return; }
  const hour = Math.floor(left / 3600000), minute = Math.floor(left / 60000) % 60;
  const parts = view.asOf ? [[days, `${days === 1 ? "day" : "days"} after ${showDate(today(), "medium")}`]]
    : days > 2 ? [[days, "days from today"]]
    : [[hour, hour === 1 ? "hour" : "hours"], [minute, `${minute === 1 ? "minute" : "minutes"}, on Washington, DC time`]];
  clock.replaceChildren(...parts.map(([value, name]) => el("div", {}, el("b", {}, String(value)), el("span", {}, name))));
}

// ---------- coming up ----------
function showSoon() {
  const coming = upcoming(), mine = coming.filter((event) => forMe(items[event.item]));
  const line = (event) => {
    const item = items[event.item];
    return el("li", {},
      el("div", { class: "when" }, el("b", {}, showDate(event.date, "medium")), el("span", {}, howFar(daysBetween(today(), event.date)))),
      el("div", {},
        el("p", { class: "what" }, markIcon(event.type), `${COMING[event.type]} · ${item.name}`),
        el("button", { type: "button", class: "title-btn", onclick: () => open(item.id) }, headline(item))));
  };
  $("#soon").replaceChildren(...(mine.length ? (view.allDates ? mine : mine.slice(0, PAGE)).map(line) : []));
  $("#coming-head").hidden = !mine.length;
  $("#soon-more").replaceChildren(...(mine.length > PAGE ? [el("button", { type: "button", class: "btn", onclick: () => { view.allDates = !view.allDates; showSoon(); $("#soon-more button").focus(); } },
    view.allDates ? "Show fewer dates" : `Show all ${mine.length} dates`)] : []));
  // The rules match some documents to no group. Those can still concern the reader, so a line here always says that they exist.
  const loose = view.group ? coming.filter((event) => !items[event.item].groups.length) : [];
  $("#loose").replaceChildren(...(loose.length ? [el("details", { class: "others" }, el("summary", {}, `${count(loose.length, "more date")} matched to no group, which may concern you`), el("ul", { class: "soon" }, loose.map(line)))] : []));
  // With few dates to show there is room for the newest documents as well.
  const newest = mine.length <= 3 ? published(today(), 365).slice(0, mine.length ? 3 : 5) : [];
  $("#latest").replaceChildren(...(newest.length ? [el("h3", {}, "Latest published"), el("ul", { class: "soon" }, newest.map((item) => el("li", {},
    el("div", { class: "when" }, el("b", {}, showDate(item.published, "medium")), el("span", {}, howFar(-daysBetween(item.published, today())))),
    el("div", {}, el("p", { class: "what" }, markIcon("changed"), `${data.kinds[item.kind]} · ${item.name}`),
      el("button", { type: "button", class: "title-btn", onclick: () => open(item.id) }, headline(item))))))] : []));
  $("#soon-title").textContent = view.asOf ? `Coming up, as of ${showDate(view.asOf, "medium")}` : `Coming up: ${count(mine.length, "date")}`;
  const link = $("#calendar");
  link.hidden = Boolean(view.asOf) || !mine.length;
  link.href = `data/calendar/${view.group || "all"}.ics`;
}

// ---------- the radar ----------
let geometry = null;

function drawDisc() {
  const size = Math.max(280, Math.round($("#disc").clientWidth || 560));
  const middle = size / 2, edge = middle - 4, core = Math.max(21, size * 0.045);
  const reach = (days) => core + 6 + (edge - core - 6) * Math.sqrt(Math.min(Math.max(days, 0), REACH) / REACH);
  geometry = { size, middle, reach };
  const narrow = size < 430;

  const disc = svg("svg", { class: "disc" + (first ? " first" : ""), viewBox: `0 0 ${size} ${size}`, role: "group", "aria-label": "Radar. The center is today. Distance from the center is time. Use the arrow keys to move between marks; the same information is in the lists on this page." });
  for (const [days] of [...RINGS].reverse()) disc.append(svg("circle", { class: "band" + (days <= 30 ? " inner" : ""), cx: middle, cy: middle, r: reach(days) }));
  disc.append(svg("line", { class: "axis", x1: middle, x2: middle, y1: middle - edge, y2: middle + edge }), svg("line", { class: "axis", x1: middle, x2: middle + edge, y1: middle, y2: middle }));

  const angle = -Math.PI / 5;
  const tail = `M${middle} ${middle}L${middle} ${middle - edge}A${edge} ${edge} 0 0 0 ${middle + edge * Math.sin(angle)} ${middle - edge * Math.cos(angle)}Z`;
  if (first && !calm.matches) disc.append(svg("path", { class: "sweep", d: tail, fill: "var(--line)" }));

  const marks = svg("g");
  blips = [];
  const radius = narrow ? 5 : 6;
  const documents = data.items.filter((item) => forMe(item) && (view.routine || !item.routine)).sort((a, b) => a.published.localeCompare(b.published) || a.id.localeCompare(b.id));
  documents.forEach((item, place) => {
    const turn = (97 + ((place * GOLDEN) % 1) * 166) * Math.PI / 180;
    blips.push(blip("changed", item, null, turn, radius));
  });
  for (const type of ["comments", "effective"]) {
    data.events.filter((event) => (type === "comments" ? event.type !== "effective" : event.type === "effective") && forMe(items[event.item])).forEach((event, place) => {
      const spread = (12 + ((place * GOLDEN) % 1) * 66) * Math.PI / 180;
      blips.push(blip(event.type, items[event.item], event, type === "comments" ? spread : -spread, radius + 1));
    });
  }
  marks.append(...blips.map((mark) => mark.node));
  disc.append(marks);
  for (const [days, label] of RINGS) if (!(narrow && days === 7)) disc.append(svg("text", { class: "ring-label", x: middle, y: middle + reach(days) + (days === REACH ? -7 : 4) }, label));
  disc.append(svg("circle", { class: "today-disc", cx: middle, cy: middle, r: core }), svg("text", { class: "today-label", x: middle, y: middle + 4 }, view.asOf ? showDate(view.asOf, "short") : "Today"));

  disc.addEventListener("keydown", walk);
  $("#disc").replaceChildren(disc);
  place(today(), instant());
  if (first) { first = false; setTimeout(() => disc.classList.remove("first"), 2400); }
}

function blip(type, item, event, turn, radius) {
  const label = event ? svg("text", { x: radius + 5, y: 4, "aria-hidden": "true" }) : null;
  const node = svg("g", { class: "blip", role: "button", tabindex: "-1" },
    svg("circle", { class: "hit", r: 12 }), svg("path", { class: `mark c-${type}`, d: markPath(type, radius) }), ...(label ? [label] : []));
  const mark = { node, type, item, event, turn, label, on: false };
  const degrees = (360 + 90 - turn * 180 / Math.PI) % 360;
  node.style.setProperty("--when", `${(degrees / 360 * 1.5).toFixed(2)}s`);
  node.addEventListener("pointerenter", () => showTip(mark));
  node.addEventListener("pointerleave", hideTip);
  node.addEventListener("focus", () => showTip(mark));
  node.addEventListener("blur", hideTip);
  node.addEventListener("click", () => open(item.id));
  return mark;
}

// Put every mark where it belongs on a given day. Used for one day and for the replay.
function place(day, now) {
  const { middle, reach } = geometry;
  const totals = { changed: 0, comments: 0, effective: 0 };
  for (const mark of blips) {
    const date = mark.event ? mark.event.date : mark.item.published;
    const days = mark.event ? (Date.parse(mark.event.at) - now) / DAY : (now - Date.parse(date + "T05:00:00Z")) / DAY;
    mark.on = days <= REACH && days > (mark.event ? 0 : -1) && (mark.event ? inForce(mark.event, day) : date <= day);
    mark.node.style.display = mark.on ? "" : "none";
    if (!mark.on) continue;
    totals[mark.type === "hearing" ? "comments" : mark.type] += 1;
    mark.x = middle + reach(days) * Math.cos(mark.turn);
    mark.y = middle - reach(days) * Math.sin(mark.turn);
    mark.node.setAttribute("transform", `translate(${mark.x.toFixed(1)} ${mark.y.toFixed(1)})`);
    if (playing) continue;
    const words = mark.event ? `${COMING[mark.type]} ${showDate(date)}` : `Published ${showDate(date)}`;
    mark.node.setAttribute("aria-label", `${words}: ${headline(mark.item)}, ${mark.item.name}`);
  }
  // Print the date beside a coming mark only where nothing else is in the way.
  const coming = blips.filter((mark) => mark.on && mark.label);
  const printed = [];
  for (const mark of coming) {
    const blocked = playing || mark.x > geometry.size - 64 ||
      coming.some((other) => other !== mark && other.x > mark.x - 2 && other.x < mark.x + 66 && Math.abs(other.y - mark.y) < 17) ||
      printed.some((other) => Math.abs(other.x - mark.x) < 66 && Math.abs(other.y - mark.y) < 15);
    mark.label.textContent = blocked ? "" : showDate(mark.event.date, "short");
    if (!blocked) printed.push(mark);
  }
  // The Tab key lands on the next coming date; the arrow keys then move through time.
  const shown = inTimeOrder();
  const start = shown.find((mark) => mark.event) || shown.at(-1);
  for (const mark of shown) mark.node.setAttribute("tabindex", mark === start ? "0" : "-1");
  showKeys(totals);
}

function inTimeOrder() {
  const when = (mark) => (mark.event ? mark.event.date : mark.item.published);
  return blips.filter((mark) => mark.on).sort((a, b) => Boolean(a.event) - Boolean(b.event) || when(a).localeCompare(when(b)));
}

function showKeys(totals) {
  const key = (where, type, name, detail) => el("div", { class: `key ${where}` }, el("b", {}, markIcon(type), name), el("span", { class: "soft num" }, detail));
  $("#keys").replaceChildren(
    key("tl", "changed", "Published", `${totals.changed} in the ${view.asOf ? "6 months before" : "last 6 months"}`),
    key("tr", "comments", "Comments and hearings", `${totals.comments} in the next 6 months`),
    key("br", "effective", "Takes effect", `${totals.effective} in the next 6 months`));
}

function walk(event) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  const mark = blips.find((candidate) => candidate.node === document.activeElement);
  if (!mark) return;
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(mark.item.id); return; }
  if (!step) return;
  event.preventDefault();
  const shown = inTimeOrder();
  const next = shown[(shown.indexOf(mark) + step + shown.length) % shown.length];
  mark.node.setAttribute("tabindex", "-1");
  next.node.setAttribute("tabindex", "0");
  next.node.focus();
}

function showTip(mark) {
  if (playing) return;
  const tip = $("#tip"), day = mark.event ? mark.event.date : mark.item.published;
  tip.replaceChildren(
    el("b", {}, headline(mark.item)),
    `${mark.event ? COMING[mark.type] : "Published"} ${showDate(day, "medium")}, ${howFar(daysBetween(today(), day))}`,
    el("span", { class: "soft", style: "display:block" }, `${mark.item.name} · ${data.kinds[mark.item.kind]}`));
  tip.hidden = false;
  const frame = $("#scope").getBoundingClientRect(), disc = $("#disc").getBoundingClientRect();
  const x = disc.left - frame.left + mark.x, y = disc.top - frame.top + mark.y;
  tip.style.left = `${Math.min(Math.max(0, x - tip.offsetWidth / 2), frame.width - tip.offsetWidth)}px`;
  tip.style.top = `${y - tip.offsetHeight - 16 < -40 ? y + 18 : y - tip.offsetHeight - 16}px`;
}
function hideTip() { $("#tip").hidden = true; }

// ---------- earlier days ----------
function goTo(day) {
  view.asOf = day >= easternDate(Date.now()) ? null : day;
  view.shown = PAGE;
  saveAddress();
  drawDisc();
  showDates();
  showChanges();
}

function showAsOf() {
  const line = $("#asof");
  $("#scrub").value = daysBetween(firstDay(), today());
  $("#scrub").setAttribute("aria-valuetext", showDate(today()));
  $("#replay").textContent = playing ? "Stop" : "Replay the last year";
  $("#reading").textContent = "The center is today, and distance from it is time. A mark's height has no meaning: marks are spread out so they do not overlap.";
  if (!view.asOf) line.replaceChildren("Drag the slider to see the radar as it stood on any day since ", showDate(firstDay()), ".");
  else line.replaceChildren(el("strong", {}, `This is the radar as it stood on ${showDate(view.asOf)}.`), " Later documents are hidden. ", el("button", { type: "button", class: "btn link", onclick: () => goTo(easternDate(Date.now())) }, "Back to today"));
}

function replay() {
  const end = easternDate(Date.now());
  const start = addDays(end, -365) < firstDay() ? firstDay() : addDays(end, -365);
  const total = daysBetween(start, end);
  const began = performance.now();
  playing = { frame: 0 };
  hideTip();
  $("#next").style.height = `${$("#next").offsetHeight}px`;   // keeps the page still while names change
  document.body.classList.add("playing");
  drawDisc();
  $("#replay").textContent = "Stop";
  document.querySelector(".today-label").textContent = "";
  let last = "";
  const step = (time) => {
    if (!playing) return;
    let passed = Math.max(0, (time - began) / 1000 * 18);
    if (calm.matches) passed = Math.floor(passed / 14) * 14;   // calm version: a jump every two weeks
    if (passed >= total) { stop(false); goTo(end); return; }
    const day = addDays(start, Math.floor(passed));
    place(day, Date.parse(start + "T05:00:00Z") + passed * DAY);
    if (day !== last) {
      last = day;
      view.asOf = day;
      document.querySelector(".today-label").textContent = showDate(day, "short");
      $("#asof").replaceChildren(el("strong", { class: "num" }, showDate(day)), ". New documents appear at the center and drift outward; coming dates move in.");
      $("#scrub").value = daysBetween(firstDay(), day);
      showNext();
    }
    playing.frame = requestAnimationFrame(step);
  };
  playing.frame = requestAnimationFrame(step);
}

function stop(refresh = false) {
  if (!playing) return;
  cancelAnimationFrame(playing.frame);
  playing = null;
  document.body.classList.remove("playing");
  $("#next").style.height = "";
  if (refresh) goTo(view.asOf || easternDate(Date.now()));
}

// ---------- what changed ----------
function showTrust() {
  const box = $("#trust"), { groups: { items: tested, by_tag: tags }, fund_list: funds } = data.scores.fair;
  box.hidden = !view.group;
  if (!view.group) return;
  const found = view.group === "funds" ? funds : tags[view.group];
  const where = view.group === "funds" ? `all ${funds.documents} IRS documents of 2023` : `${tested} documents from 2023`;
  const result = found
    ? `In a test on ${where} they named this group ${count(found.right + found.extra, "time")}, ${found.right} of them correctly, and missed it ${count(found.missed, "time")}. An AI judged what was correct. `
    : `This group did not come up in the test on ${where}, so nobody knows how good this list is. `;
  box.replaceChildren(`Fixed rules choose this list, and they make mistakes. ${result}`, el("a", { href: "method.html#accuracy" }, "See the whole test"));
}

function showChanges() {
  const day = today();
  const enough = (days) => published(day, days).length >= 4;
  const period = view.period || ["30", "90", "180"].find(enough) || "365";
  $("#period").value = period;

  // "TD 10062" and "T.D. 10062" are the same document, so periods do not count.
  const bare = (text) => text.toLowerCase().replaceAll(".", ""), words = bare(view.words).split(/\s+/);
  const matches = (item) => (!view.topic || has(item.topics, view.topic)) &&
    (!view.words || words.every((word) => bare(`${item.title} ${item.name} ${item.id} ${item.citation} ${item.summary}`).includes(word)));
  const all = published(day, period);
  const found = all.filter(matches);
  $("#changes-title").textContent = view.group ? `What changed: ${groupNames[view.group]}` : "What changed";
  showTrust();
  $("#rows").replaceChildren(...found.slice(0, view.shown).map((item) => row(item, day)));

  const more = $("#more");
  more.replaceChildren();
  const span = $("#period").selectedOptions[0].textContent;
  const filtered = view.topic || view.words;
  $("#said").textContent = `${count(found.length, "document")} published in the ${span}`;
  if (!found.length) {
    more.append(el("p", { class: "empty" }, filtered ? `Nothing in the ${span} matches these filters. ` : `Nothing in the ${span} is tagged for this group. `,
      period !== "all" && el("button", { type: "button", class: "btn link", onclick: () => { view.period = "all"; showChanges(); } }, "Look in the whole history"),
      filtered && period !== "all" ? " or " : "",
      filtered && el("button", { type: "button", class: "btn link", onclick: () => { view.topic = view.words = ""; $("#topic").value = ""; $("#words").value = ""; showChanges(); } }, "clear the filters"), "."));
  } else {
    more.append(el("p", { class: "small soft" }, `Showing ${Math.min(view.shown, found.length)} of ${count(found.length, "document")} published in the ${span}.`));
    if (found.length > view.shown) more.append(el("button", { type: "button", class: "btn", onclick: () => { view.shown += 15; showChanges(); } }, "Show more"));
  }

  const others = $("#others");
  const loose = view.group ? published(day, period, (item) => !item.groups.length).filter(matches) : [];
  others.hidden = !loose.length;
  if (loose.length) {
    $("summary", others).textContent = `${count(loose.length, "more document")} in this period ${loose.length === 1 ? "names" : "name"} no particular group and could matter to anyone`;
    $("ul", others).replaceChildren(...loose.map((item) => row(item, day)));
  }
}

function eventsOf(item, day) {
  return data.events.filter((event) => event.item === item.id && event.known <= day);
}

function dateLine(event, day) {
  const replaced = event.until !== null && event.until <= day;
  // A hearing is over the day after it, because its hour is not in the data.
  const gone = event.type === "hearing" ? event.date < day : Date.parse(event.at) <= instant();
  const words = replaced ? `${COMING[event.type]} ${showDate(event.date)}: replaced on ${showDate(event.until)}`
    : `${(gone ? PAST : COMING)[event.type]} ${showDate(event.date)}${gone ? "" : `, ${howFar(daysBetween(day, event.date))}`}`;
  return [markIcon(event.type), words];
}

// A warning holds from the day its reason appeared until a later document took the reason away.
const warnings = (item, day) => item.flags.filter((flag) => flag.from <= day && (flag.until === null || flag.until > day));
const laterChanges = (item, day) => item.affected.filter((change) => change.from <= day);

function row(item, day) {
  const later = laterChanges(item, day);
  const mine = view.group && item.groups.find((tag) => tag.id === view.group);
  const parent = item.parent && items[item.parent];
  return el("li", {},
    el("div", { class: "day" }, el("b", {}, showDate(item.published, "short")), el("span", {}, item.published.slice(0, 4))),
    el("div", {},
      el("p", { class: "meta" }, [data.kinds[item.kind], item.title && item.name, ...item.topics.map((tag) => topicNames[tag.id])].filter(Boolean).join(" · ")),
      el("h3", {}, el("button", { type: "button", class: "title-btn", onclick: () => open(item.id) }, item.title || item.name)),
      parent && el("p", { class: "small soft" }, `Follows ${parent.name}, published ${showDate(parent.published)}`),
      item.short ? el("p", {}, item.short) : el("p", { class: "soft" }, "The official source gives no summary for this document."),
      eventsOf(item, day).map((event) => el("p", { class: "when-line" }, dateLine(event, day))),
      item.effective_quote && !data.events.some((event) => event.item === item.id && event.type === "effective") &&
        el("p", { class: "small soft" }, `On its effective date it says: “${clip(item.effective_quote, 190)}”`),
      later.length > 0 && el("p", { class: "small later" }, `Read it together with ${later.map((change) => change.name).join(" and ")}, which came later and changed how this applies.`),
      warnings(item, day).length > 0 && el("p", { class: "pro" }, "Read the full document. ", el("a", { href: "method.html#reader" }, "Why?")),
      mine && el("p", { class: "why" }, `Listed for this group because: ${lower(mine.why[0].text)}${mine.why.length > 1 ? `, and ${count(mine.why.length - 1, "more reason")}` : ""}.`)));
}

const lower = (text) => (/^(The|Same|A|An|Its|It|This)\b/.test(text) ? text[0].toLowerCase() + text.slice(1) : text);

// ---------- one document ----------
function openFromAddress() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (items[id]) open(id);
}

function open(id) {
  hideTip();
  const item = items[id], day = easternDate(Date.now());
  const events = eventsOf(item, day);
  const family = data.items.filter((other) => other.family === item.family).sort((a, b) => a.published.localeCompare(b.published));
  const sheet = $("#sheet");
  const later = laterChanges(item, day), marked = warnings(item, day);
  const canComment = item.comment_url && data.events.some((event) => event.item === id && event.type === "comments" && event.until === null && Date.parse(event.at) > Date.now());

  const parent = item.parent && items[item.parent];
  const reasons = (kind, names) => el("dl", { class: "why-list" }, item[kind].map((tag) => {
    // A follow-up takes the tags of its rule, so show the rule's own reasons too.
    const first = parent && parent[kind].find((other) => other.id === tag.id);
    return [el("dt", {}, names[tag.id]), ...[...tag.why, ...(first ? first.why : [])].map((why) => el("dd", {}, why.text, why.url && [". ", out(why.url, "Read the section")]))];
  }).flat());

  sheet.replaceChildren(el("div", { class: "sheet" },
    el("div", { class: "top" },
      el("div", {}, el("p", { class: "small soft" }, [data.kinds[item.kind], item.name].join(" · ")), el("h2", { id: "sheet-title" }, item.title || item.name)),
      el("button", { type: "button", class: "btn", onclick: () => sheet.close() }, "Close")),
    el("p", { class: "small soft" }, `Published ${showDate(item.published)} in the ${item.source}, ${item.citation}${item.pages ? `, ${count(item.pages, "page")}` : ""}`),

    el("section", {}, el("h3", {}, "Read the official document"),
      el("ul", { class: "docs" }, item.links.map((link) => el("li", {}, out(link.url, link.label), link.url.includes("govinfo.gov") && daysBetween(item.published, day) < 7 && el("span", { class: "small soft" }, " (posted there a few days after publication)"))), canComment && el("li", {}, out(item.comment_url, "Send a comment on regulations.gov")))),

    later.length > 0 && el("section", { class: "later" }, el("h3", {}, "What changed later"),
      el("ul", {}, later.map((change) => el("li", {},
        el("p", {}, el("button", { type: "button", class: "title-btn", onclick: () => open(change.by) }, change.name), `, ${showDate(change.from)}. ${change.text}`),
        el("blockquote", { class: "small soft" }, `“${change.quote}” `, out(change.source, "Read the official text"))))),
      el("p", { class: "small soft" }, "An AI checked these against the official texts. Nilesh has not reviewed them. Only a few documents carry such a note, so others may have changed too.")),

    marked.length > 0 && el("section", { class: "flagged" }, el("h3", {}, "Have a professional read this one"),
      el("ul", {}, marked.map((flag) => el("li", {}, flag.text)))),

    events.length > 0 && el("section", {}, el("h3", {}, "Dates"),
      el("ul", {}, events.map((event) => el("li", {}, el("p", { class: "when-line what" }, dateLine(event, day)), event.evidence && el("blockquote", { class: "small soft" }, `“${event.evidence}”`)))),
      events.some((event) => event.type === "effective") && el("p", { class: "small soft" }, "The effective date is when the document takes legal effect. The tax years it covers can be different; the document states them separately.")),
    item.source === "Federal Register" && item.dates_text && !events.some((event) => event.evidence === item.dates_text) &&
      el("section", {}, el("h3", {}, "What it says under DATES"), el("blockquote", { class: "small" }, `“${item.dates_text}”`), el("p", { class: "small soft" }, "Taken from the Federal Register's data service, which leaves out some lines. Look in the document for the applicability dates.")),
    !events.some((event) => event.type === "effective") && item.effective_quote && el("section", {}, el("h3", {}, "What it says about its effective date"), el("blockquote", {}, `“${item.effective_quote}”`)),

    el("section", {}, el("h3", {}, "Summary, in the official words"), item.summary ? el("p", {}, item.summary) : el("p", { class: "soft" }, "The official source gives no summary for this document.")),

    family.length > 1 && el("section", {}, el("h3", {}, "The story so far"),
      el("ol", { class: "line" }, family.map((other) => el("li", { "aria-current": other.id === id ? "true" : null },
        el("span", { class: "num soft" }, showDate(other.published, "medium")),
        el("span", {}, other.id === id ? `${data.kinds[other.kind]}, ${other.name} (this document)` : el("button", { type: "button", class: "title-btn", onclick: () => open(other.id) }, `${data.kinds[other.kind]}, ${other.name}`)))))),

    el("section", {}, el("h3", {}, "Why it is listed for these groups"), item.groups.length ? reasons("groups", groupNames) : el("p", { class: "soft" }, "The title and summary name no particular group, so it could matter to anyone.")),
    el("section", {}, el("h3", {}, "Why it is filed under these topics"), item.topics.length ? reasons("topics", topicNames) : el("p", { class: "soft" }, "The sorting rules found no topic. A person has to decide.")),
    item.routine && el("p", { class: "small soft" }, `Counted as a regular update: ${lower(item.routine)}`)));
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  history.replaceState(null, "", "#" + encodeURIComponent(id));
}

data = await load();
if (data) begin();
