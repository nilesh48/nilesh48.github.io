// Everything on the town page that is made of words: the panel people speak in, the small signs, the cards, the menus.
"use strict";

const Pages = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, act) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", act); return b; };
  const question = (t) => QUESTIONS.find((q) => q.id === t.from);
  const states = { calm: false, sound: false, voices: false };
  let hooks = {}, options = [], tags = new Map(), quiet = 0;

  const on = (name) => states[name];
  function flip(name, value) { states[name] = value; document.querySelectorAll(`[data-switch="${name}"]`).forEach((b) => b.setAttribute("aria-checked", String(value))); if (hooks[name]) hooks[name](value); }

  function setup(h) {
    hooks = h; flip("calm", h.calmNow);
    document.querySelectorAll("[data-switch]").forEach((b) => b.addEventListener("click", () => flip(b.dataset.switch, !states[b.dataset.switch])));
    $("prompt").addEventListener("click", h.act);
    const pause = $("pause"); pause.addEventListener("click", () => { const p = pause.getAttribute("aria-pressed") !== "true"; pause.setAttribute("aria-pressed", String(p)); pause.textContent = p ? "Go on" : "Pause"; h.pause(p); });
    const menu = $("people"); menu.addEventListener("toggle", (e) => { if (e.newState === "open") list(); }); stories();
  }

  // The list of all twelve, for anybody who would rather not search or walk by hand.
  function list() {
    const box = $("people-list"); box.replaceChildren();
    TOWN.parts.forEach((part, i) => { const ol = el("ol"); box.append(el("h3", "", part.name), ol); for (const { t, state } of hooks.people().filter((x) => x.t.part === i)) { const li = el("li"); li.append(el("b", "", t.name), el("span", "", ` ${t.role}`)); if (state === "waiting") li.append(button("walk", "Walk there", () => { $("people").hidePopover(); hooks.go(t); })); else li.append(el("i", "", state === "met" ? "met" : "comes later")); ol.append(li); } });
  }

  // ------------------------------------------------------------- the panel
  const panel = (show) => { $("panel").hidden = !show; $("stage").classList.toggle("talking", show); if (show) prompt(null); };
  const height = () => ($("panel").hidden ? 0 : $("panel").offsetHeight / $("stage").clientHeight);
  function fill(t, body, buttons, count) {
    const p = $("panel"); p.replaceChildren(); const head = el("p", "who"); head.append(el("b", "", t.name), el("span", "", t.role)); if (count) head.append(el("i", "", count)); p.append(head, ...body); options = buttons; const row = el("div", buttons.length > 1 ? "choices" : "row"); row.append(...buttons); if (buttons.length) p.append(row);
    if (buttons.length) buttons[0].focus({ preventScroll: true }); $("say").textContent = "";
  }
  const line = (t, text, next, count) => fill(t, [el("p", "speech", text)], [button("main", next.text, next.act)], count);
  function ask(t, list_, picked) {
    const buttons = list_.map((c, i) => { const b = button("choice", "", () => { if (options.length) { options = []; picked(c); } }); b.append(el("span", "n", String(i + 1)), document.createTextNode(c)); return b; });
    fill(t, [el("p", "speech", t.ask)], buttons, "");
  }
  function said(t, right, text) { fill(t, [el("p", "speech", text)], [], ""); $("panel").classList.toggle("right", right); $("panel").classList.toggle("wrong", !right); }
  function why(t, right, next) {
    $("panel").classList.remove("right", "wrong"); const q = question(t), out = [];
    out.push(el("p", right ? "verdict good" : "verdict bad", right ? `Right: ${low(t.right)}.` : `The answer is: ${low(t.right)}.`), el("p", "reason", t.why));
    const w = el("p", "worth"); w.append(el("b", "", t.worth.amount ? Tales.money(t.worth.amount) : t.worth.sum), document.createTextNode(" " + t.worth.text)); out.push(w); if (t.worth.amount) out.push(el("p", "sum", t.worth.sum));
    const s = el("p", "source", "Source: "); q.sources.forEach((x, i) => { const a = el("a", "", x.name); a.href = x.url; a.target = "_blank"; a.rel = "noopener"; if (i) s.append(", "); s.append(a); }); out.push(s);
    fill(t, out, [button("main", "Walk on", next)], ""); $("say").textContent = right ? "Right." : "Not quite.";
  }
  const low = (text) => (/^(Only|After|Interest|As|The|Nobody|All)\b/.test(text) ? text[0].toLowerCase() + text.slice(1) : text);
  const pick = (i) => { if (options.length > 1 && options[i]) options[i].click(); };

  // ------------------------------------------------------------- signs over the picture
  function hud(S, goal) { const part = TOWN.parts[S.part], all = TALES.filter((t) => t.part === S.part), met = all.filter((t) => t.id in S.first).length; $("part").textContent = `${part.name}: ${met} of ${all.length} met`; $("goal").textContent = goal ? `Find ${goal.name}, ${goal.find}` : ""; $("kept").textContent = Tales.money(Tales.result(S.first).kept); $("hud").hidden = false; }
  function follow(list_) {
    const box = $("tags"), w = box.clientWidth, h = box.clientHeight, used = new Set();
    for (const l of list_) {
      used.add(l.id); let e = tags.get(l.id); const pickable = l.id.startsWith("you") && document.getElementById("pick-" + l.id);
      if (pickable) { if (l.at) { pickable.style.left = `${Math.max(38, Math.min(w - 38, l.at[0]))}px`; } continue; }
      if (!e) { e = el("p", "tag"); e.append(el("span")); e.firstChild.append(el("b"), el("i")); box.append(e); tags.set(l.id, e); }
      let x, y, edge = ""; if (l.at && l.at[0] > 30 && l.at[0] < w - 30 && l.at[1] < h) { [x, y] = l.at; y = Math.max(96, y - 6); } else { const right = l.side > 0; x = right ? w - 14 : 14; y = h * 0.42; edge = right ? "right" : "left"; if (!l.goal) { e.hidden = true; continue; } } e.hidden = false;
      e.className = "tag" + (edge ? " " + edge : "") + (l.far < 3 ? " near" : ""); const [name, far] = e.firstChild.children; name.textContent = (edge === "left" ? "← " : "") + l.name + (edge === "right" ? " →" : ""); far.textContent = l.far >= 3 ? ` ${l.far} m` : ""; e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    for (const [id, e] of tags) if (!used.has(id)) { e.remove(); tags.delete(id); }
  }
  let shown = null; function prompt(text) { if (text === shown) return; shown = text; const b = $("prompt"); b.hidden = !text; if (text) { b.replaceChildren(document.createTextNode(text), el("kbd", "", "E")); } }
  function toast(name, text) { const t = $("toast"); t.replaceChildren(el("b", "", name + " "), document.createTextNode(text)); t.classList.add("shown"); clearTimeout(quiet); quiet = setTimeout(() => t.classList.remove("shown"), 2600 + text.length * 30); }
  const wipe = (v) => { $("wipe").style.opacity = v > 0 ? Math.min(1, v * 1.2) : 0; };
  const loading = (f) => { $("bar").style.transform = `scaleX(${f})`; };

  // ------------------------------------------------------------- start, new part, end
  function start({ looks, old, choose }) {
    $("loading").hidden = true; const row = $("who"); row.hidden = false; row.replaceChildren();
    const go = (i, again) => { $("start-panel").hidden = true; row.hidden = true; $("stage").classList.add("playing"); choose(i, again); };
    looks.forEach((l, i) => { const b = button("pick", l.label, () => go(i, false)); b.id = "pick-you" + i; b.setAttribute("aria-label", `Play as ${l.label}`); row.append(b); });
    if (old && old.first && Object.keys(old.first).length && old.part < 3) { const c = $("carry"); c.hidden = false; c.addEventListener("click", () => go(looks[old.you] ? old.you : 0, true)); }
  }
  let timers = []; const card = () => { timers.forEach(clearTimeout); timers = []; const c = $("card"); c.className = "card"; return c; };
  function part(p, next) { const c = card(); c.replaceChildren(el("h2", "", p.name), el("p", "", p.text)); c.hidden = false; c.classList.add("small-card"); timers.push(setTimeout(() => c.classList.add("leaving"), 3400), setTimeout(() => { c.hidden = true; }, 3900)); $("say").textContent = `${p.name}. ${p.text}`; if (next) next(); }
  function end(r, first, best) {
    panel(false); $("hud").hidden = true; const c = card(); c.classList.add("end-card"); const h = el("h2", "", `You kept ${Tales.money(r.kept)} in Maple Street`); h.tabIndex = -1;
    c.replaceChildren(h, el("p", "", `${r.right} of ${TALES.length} right the first time. ${Tales.word(r.right)}${best > r.kept ? ` Your best day: ${Tales.money(best)}.` : ""}`));
    const table = el("ol", "results"); for (const t of TALES) { const li = el("li", first[t.id] ? "yes" : "no"); li.append(el("b", "", t.name), el("span", "", `${t.ask} ${t.right}.`), el("i", "", first[t.id] ? (t.worth.amount ? Tales.money(t.worth.amount) : "Right") : "Missed")); table.append(li); }
    const row = el("div", "row"); row.append(button("main", "Play again", hooks.again)); const a = el("a", "main second", "Next: see the whole world"); a.href = "world.html"; row.append(a); c.append(row, table); c.hidden = false; h.focus({ preventScroll: true });
  }

  // The same twelve stories as plain text.
  function stories() {
    const box = $("all-stories"); if (!box || box.childElementCount) return;
    for (const t of TALES) { const d = el("details"), s = el("summary"); s.append(el("b", "", t.name), el("span", "", ` ${t.ask}`)); d.append(s, el("p", "", t.tale.map((l) => l.say).join(" ")), el("p", "", `Answer: ${t.right}. ${t.why}`), el("p", "", `${t.worth.sum}: ${t.worth.text}`.replace("= $", "= $")));
      const src = el("p", "source", "Source: "); question(t).sources.forEach((x, i) => { const a = el("a", "", x.name); a.href = x.url; a.target = "_blank"; a.rel = "noopener"; if (i) src.append(", "); src.append(a); }); d.append(src); box.append(d); }
  }
  return { height, setup, on, panel, line, ask, said, why, pick, hud, follow, prompt, toast, wipe, loading, start, part, end, stories };
})();
