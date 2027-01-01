// Everything on the world page that is made of words: the column on the left, the years, the signs on the globe, the facts of a country.
"use strict";

const Paper = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, act) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", act); return b; };
  const states = { calm: false, sound: false, voices: false }, tags = new Map();
  let hooks = {}, choices = [], quiet = 0;

  const on = (name) => states[name];
  function flip(name, value) { states[name] = value; document.querySelectorAll(`[data-switch="${name}"]`).forEach((b) => b.setAttribute("aria-checked", String(value))); if (hooks[name]) hooks[name](value); }

  const land = (code) => LANDS.find((l) => l.c === code), name = (o) => (/^[A-Z]{3}$/.test(o) ? land(o).n : o);
  const round = (v) => { const a = Math.abs(v), s = a >= 100 ? Math.round(a).toLocaleString("en-US") : a.toFixed(1); return (v < 0 && Number(s.replace(/,/g, "")) !== 0 ? "−" : "") + s; };
  const change = (v) => (v > 0 && round(v) !== "0.0" ? "+" : "") + round(v) + "%";
  const money = (v) => { const a = Math.abs(v), t = a >= 1e12 ? `${(a / 1e12).toFixed(1)} trillion` : a >= 1e9 ? `${a >= 1e10 ? Math.round(a / 1e9) : (a / 1e9).toFixed(1)} billion` : `${Math.round(a / 1e6)} million`; return `${v < 0 ? "−" : ""}$${t}`; };
  const links = (list) => { const p = el("p", "source", "Sources: "); list.forEach(([text, url], i) => { const a = el("a", "", text); a.href = url; a.target = "_blank"; a.rel = "noopener"; if (i) p.append(", "); p.append(a); }); return p; };

  // ------------------------------------------------------------- the column
  function fill(parts, buttons, { first = true, cls = "" } = {}) {
    const p = $("panel"); p.hidden = false; p.className = "column " + cls; p.replaceChildren(...parts); choices = [];
    if (buttons.length) { const row = el("div", "row"); row.append(...buttons); p.append(row); if (first) buttons[0].focus({ preventScroll: true }); } p.scrollTop = 0;
  }
  const who = (n, count) => { const h = el("p", "who"); h.append(el("b", "", n.who.name), el("span", "", n.who.role)); if (count) h.append(el("i", "", count)); return h; };
  const headline = (n) => { const h = el("h2", "headline", n.title); h.prepend(el("span", "year", n.year)); return h; };

  const news = (n, next) => fill([headline(n), ...n.news.map((t) => el("p", "speech", t))], [button("main", `Listen to ${n.who.name}`, next)]);
  const say = (n, i, next) => fill([who(n), el("p", "speech", n.say[i])], [button("main", i < n.say.length - 1 ? "Go on" : "Ask me", next)]);
  function ask(n, picked) {
    const list = el("div", "choices"), made = n.options.map((o, i) => { const b = button("choice", "", () => { if (choices.length) { choices = []; picked(o); } }); b.append(el("span", "n", String(i + 1)), document.createTextNode(name(o))); return b; }); list.append(...made);
    const lands = /^[A-Z]{3}$/.test(n.options[0]); fill([who(n), el("p", "speech", n.ask), list, ...(lands ? [el("p", "small hint", "You can also pick it on the globe.")] : [])], []); choices = made; made[0].focus({ preventScroll: true });
  }
  const pick = (i) => { if (choices[i]) choices[i].click(); };
  const answer = (n, right, next) => { fill([el("p", right ? "verdict good" : "verdict bad", right ? `Right: ${name(n.right)}.` : `The answer is: ${name(n.right)}.`), el("p", "speech", n.why), ...(n.id === "magnets" ? [] : [el("p", "small hint", "Click any country to see its figures.")])], [button("main", "Why does this happen?", next)]); $("say").textContent = right ? "Right." : "Not quite."; };
  function theory(n, next, last) {
    fill([el("h2", "idea", n.theory.name), el("p", "speech", n.theory.text), el("h3", "", "Where it stops being true"), el("p", "", n.theory.limit), el("h3", "", "What happened next"), el("p", "", n.after), links(n.sources)],
      last ? [button("main", "See how you did", hooks.end)] : [button("main", `Next: ${next.year}, ${next.title[0].toLowerCase() + next.title.slice(1)}`, () => hooks.open(next.id)), button("main second", "Try your own shock", hooks.lab)]);
  }
  function end(first) {
    const right = NEWS.filter((n) => first[n.id]).length, h = el("h2", "headline", `${right} of 7 right`), list = el("ol", "results"); h.tabIndex = -1;
    for (const n of NEWS) { const li = el("li", first[n.id] ? "yes" : "no"); li.append(el("b", "", n.year), el("span", "", n.theory.name), el("i", "", first[n.id] ? "Right" : "Missed")); list.append(li); }
    const town = el("a", "plain-link", "Or walk through Maple Street, the tax town"); town.href = "town.html";
    fill([h, el("p", "speech", WORLD_WORD(right)), list], [button("main", "Try your own shock", hooks.lab), button("main second", "Play again", hooks.again)], { first: false }); $("panel").append(town); h.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------- your own shock
  function lab(sliders, set, { move, preset, shut }) {
    const parts = [el("h2", "headline", "Your turn"), el("p", "", "Move a price and watch the map. Blue countries gain, orange ones lose.")], ready = el("div", "presets");
    for (const p of PRESETS) ready.append(button("small-button", p.name, () => preset(p))); parts.push(ready);
    const grid = el("div", "sliders"); parts.push(grid); for (const s of sliders) {
      const row = el("div", "slider"), label = el("label", "", s.name), out = el("output"), input = el("input"); input.type = "range"; Object.assign(input, { min: s.min, max: s.max, step: s.step, value: set[s.id], id: "move-" + s.id }); label.htmlFor = out.htmlFor = input.id;
      const show = () => { const v = Number(input.value); out.textContent = v ? (v > 0 ? "+" : "−") + Math.abs(v) + s.unit : "no change"; input.setAttribute("aria-valuetext", out.textContent); }; input.addEventListener("input", () => { set[s.id] = Number(input.value); show(); move(); }); show(); row.append(label, out, input); grid.append(row);
    }
    const gate = button("gate", "The Strait of Hormuz is closed", () => { set.shut = !set.shut; gate.setAttribute("aria-checked", String(set.shut)); shut(); }); gate.setAttribute("role", "switch"); gate.setAttribute("aria-checked", String(Boolean(set.shut))); parts.push(gate);
    const box = el("div", "rank"); box.id = "rank"; box.setAttribute("aria-live", "polite"); parts.push(box, el("p", "small", "A first guess, before anybody reacts: what a country sells minus what it buys, times the change. How it is computed is explained below the globe."));
    fill(parts, [], { cls: "lab" });
  }
  function rank(best, worst, go) {
    const box = $("rank"); if (!box) return; box.replaceChildren(); if (!best.length && !worst.length) { box.append(el("p", "speech", "Nothing has changed yet.")); return; }
    for (const [title, list] of [["Gain the most", best], ["Lose the most", worst]]) { if (!list.length) continue; const d = el("div"), ol = el("ol"); d.append(el("h3", "", title), ol); for (const [l, v] of list) { const li = el("li"), b = button("", "", () => go(l)); b.append(el("span", "", l.n), el("b", "", change(v))); li.append(b); ol.append(li); } box.append(d); }
  }

  // ------------------------------------------------------------- the years on top, the key of the map, the facts of one country
  function years(first, now) {
    const box = $("years"); box.replaceChildren(); for (const n of NEWS) { const li = el("li"), b = button(n.id in first ? (first[n.id] ? "yes" : "no") : "", "", () => hooks.open(n.id)); b.append(el("b", "", n.year), el("span", "", n.short)); if (n.id in first) b.append(el("span", "unseen", first[n.id] ? "right" : "missed")); if (now === n.id) b.setAttribute("aria-current", "step"); li.append(b); box.append(li); }
    const li = el("li"), b = button("own", "", hooks.lab); b.append(el("b", "", "Your turn"), el("span", "", "Move a price")); if (now === "lab") b.setAttribute("aria-current", "step"); li.append(b); box.append(li); const cur = box.querySelector("[aria-current]"); if (cur && box.scrollWidth > box.clientWidth) box.scrollLeft = cur.parentElement.offsetLeft - 60;
  }
  function key(map) {
    const k = $("key"); k.hidden = !map; if (!map) return; const { title, unit, full, amount, shut, gaps } = map, bar = el("span", "scale"); bar.style.background = `linear-gradient(90deg, ${amount ? [Globe.TONE.low, Globe.TONE.high] : [Globe.TONE.loss, Globe.TONE.calm, Globe.TONE.gain]})`;
    const ends = el("span", "ends"); if (amount) ends.append(el("i", "", "0"), el("i", "", `${full} or more`)); else ends.append(el("i", "", `−${full} or less`), el("i", "", "0"), el("i", "", `+${full} or more`));
    k.replaceChildren(el("b", "", title), el("span", "unit", unit), bar, ends); for (const [show, color, text] of [[shut, Globe.TONE.shut, "cannot ship"], [gaps, Globe.TONE.none, "no figures"]]) if (show) { const s = el("span", text === "no figures" ? "patch gap" : "patch"), c = el("i"); c.style.background = color; s.append(c, document.createTextNode(text)); k.append(s); }
  }
  const ROWS = [["gdp", "GDP", (v) => money(v)], ["head", "GDP per person", (v) => "$" + Math.round(v).toLocaleString("en-US")], ["people", "People", (v) => (v >= 1e9 ? (v / 1e9).toFixed(2) + " billion" : v >= 1e6 ? (v / 1e6).toFixed(v < 1e7 ? 1 : 0) + " million" : Math.round(v).toLocaleString("en-US"))], ["growth", "Growth", (v) => change(v)], ["prices", "Rise in prices", (v) => change(v)], ["jobless", "Without work", (v) => round(v) + "%"],
    ["fuel", "Fuel, sold minus bought", (v) => change(v), 1], ["food", "Food, sold minus bought", (v) => change(v), 1], ["metal", "Metals, sold minus bought", (v) => change(v), 1], ["sent", "Money sent home", (v) => round(v) + "%", 1], ["guests", "Foreign guests", (v) => round(v) + "%", 1], ["debt", "Foreign debt, of a year's income", (v) => round(v) + "%", 1]];
  function facts(l, value, title) {
    const box = $("facts"); box.replaceChildren(); box.hidden = !l; if (!l) return; const h = el("h2", "", l.n); h.tabIndex = -1; box.append(h); if (value !== undefined && title) { const p = el("p", "now"); p.append(el("b", "", value), document.createTextNode(" " + title)); box.append(p); }
    const t = el("table"), body = el("tbody"); for (const [k, text, show, of] of ROWS) if (l[k]) { if (of && !body.querySelector(".group")) { const g = el("tr", "group"), h = el("th", "", "In percent of GDP"); h.colSpan = 3; h.scope = "colgroup"; g.append(h); body.append(g); } const tr = el("tr"), th = el("th", "", text); th.scope = "row"; tr.append(th, el("td", "", show(l[k][0])), el("td", "when", String(l[k][1]))); body.append(tr); } t.append(body); box.append(body.childElementCount ? t : el("p", "", "The World Bank has no figures for this place."));
    const src = el("p", "source", "Source: "), a = el("a", "", "World Bank"); a.href = WORLD_BANK; a.target = "_blank"; a.rel = "noopener"; src.append(a); box.append(src, button("main", "Close", () => { facts(null); hooks.closed(); })); h.focus({ preventScroll: true });
  }

  // Signs that stay on their country while the globe turns.
  function signs(list) { // the important ones first: a sign that finds no free place is left out
    const box = $("tags"), used = new Set(), stage = box.getBoundingClientRect(), taken = ["years", "tools", "key"].map((id) => $(id).getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - stage.left, r.top - stage.top, r.right - stage.left, r.bottom - stage.top]); list = list.map((s, i) => ({ s, i })).sort((a, b) => (/option|big/.test(b.s.cls || "") ? 1 : 0) - (/option|big/.test(a.s.cls || "") ? 1 : 0) || a.i - b.i).map((q) => q.s);
    for (const s of list) {
      used.add(s.id); let e = tags.get(s.id); if (!e) { e = el("p", "tag"); e.append(el("span")); e.firstChild.append(el("b"), el("i")); box.append(e); tags.set(s.id, e); } const cls = "tag " + (s.cls || ""), word = s.name + (s.value ? " " + s.value : "");
      if (e.dataset.word !== cls + word) { e.dataset.word = cls + word; e.hidden = false; e.className = cls; const [n, v] = e.firstChild.children; n.textContent = s.name; v.textContent = s.value ? " " + s.value : ""; e.size = [e.firstChild.offsetWidth, e.firstChild.offsetHeight]; }
      let at = null; if (s.at) { const [w, h] = e.size, x = Math.max(w / 2 + 4, Math.min(box.clientWidth - w / 2 - 4, s.at[0])); for (const y of [s.at[1], s.at[1] + h + 10, s.at[1] - h - 4]) { const r = [x - w / 2 - 3, y - h - 2, x + w / 2 + 3, y + 2]; if (!taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) { at = [x, y]; taken.push(r); break; } } }
      e.hidden = !at; if (at) e.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1])}px)`;
    }
    for (const [id, e] of tags) if (!used.has(id)) { e.remove(); tags.delete(id); }
  }
  function toast(text) { const t = $("toast"); t.textContent = text; t.classList.add("shown"); clearTimeout(quiet); quiet = setTimeout(() => t.classList.remove("shown"), 2200); }
  const loading = (f) => { $("bar").style.transform = `scaleX(${f})`; if (f >= 1) { $("loading").hidden = true; $("start").hidden = false; } };

  function setup(h, calmNow, old) {
    hooks = h; flip("calm", calmNow); document.querySelectorAll("[data-switch]").forEach((b) => b.addEventListener("click", () => flip(b.dataset.switch, !states[b.dataset.switch])));
    const pause = $("pause"); pause.addEventListener("click", () => { const p = pause.getAttribute("aria-pressed") !== "true"; pause.setAttribute("aria-pressed", String(p)); pause.textContent = p ? "Go on" : "Pause"; h.pause(p); });
    $("start").textContent = old ? "Carry on" : "Start with the news of 2026"; $("start").addEventListener("click", h.start); $("start-lab").addEventListener("click", h.lab);
    const s = $("find"); LANDS.slice().sort((a, b) => a.n.localeCompare(b.n)).forEach((l) => { const o = el("option", "", l.n); o.value = l.c; s.append(o); }); s.addEventListener("change", () => { if (s.value) h.look(land(s.value)); s.value = ""; }); stories();
  }
  // The same seven events as plain text, for everybody who would rather read.
  function stories() {
    const box = $("all-stories"); if (!box || box.childElementCount) return;
    for (const n of NEWS) { const d = el("details"), s = el("summary"); s.append(el("b", "", n.year), el("span", "", " " + n.title)); d.append(s, el("p", "", n.news.join(" ")), el("p", "", `${n.who.name}, who ${n.who.role}: “${n.say.join(" ")}”`), el("p", "", `${n.ask} ${name(n.right)}. ${n.why}`), el("p", "", `${n.theory.name}. ${n.theory.text} ${n.theory.limit}`), el("p", "", n.after), links(n.sources)); box.append(d); }
  }
  // The map as a table: every country with its value.
  function table(title, rows) { const box = $("as-table"); if (!box) return; $("as-table-title").textContent = title; const body = el("tbody"); for (const [l, v] of rows) { const tr = el("tr"), th = el("th", "", l.n); th.scope = "row"; tr.append(th, el("td", "", v)); body.append(tr); } box.replaceChildren(body); }

  return { setup, on, fill, news, say, ask, pick, answer, theory, end, lab, rank, years, key, facts, signs, toast, loading, stories, table, change, round, money, name, land };
})();

// Ready-made shocks for "your turn". Each one repeats the real changes of a year: dear oil behind a closed strait, dear food and dear dollars, no guests, cheap metals.
const PRESETS = [
  { name: "Like 2026", set: { oil: 40, shut: true } }, { name: "Like 2022", set: { food: 14, rate: 5.25 } }, { name: "Like 2020", set: { guests: -74 } }, { name: "Like 2015", set: { metal: -20 } }, { name: "All calm", set: {} },
];
