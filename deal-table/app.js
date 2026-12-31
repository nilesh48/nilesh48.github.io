// Displays results. Every tax and deal number comes from the Python engine, either from
// data/opening.json (written by the engine) or live from the worker.
(async function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const data = await (await fetch("data/opening.json")).json();

  // --- Small helpers ---------------------------------------------------------------------------
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "style") Object.assign(node.style, value);
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }
  function shape(tag, props, ...children) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
    node.append(...children);
    return node;
  }
  const icon = (yes) => shape("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" },
    shape("path", { d: yes ? "M3 8.5l3.4 3.4L13 5" : "M4 4l8 8M12 4l-8 8" }));
  const link = ([text, url]) => el("a", { href: url, target: "_blank", rel: "noopener" }, text);
  const minus = "−";
  const millions = (v, places = 1) => (v < 0 ? minus : "") + "$" + Math.abs(v / 1e6).toFixed(places) + "M";
  const close = (v) => (Math.abs(v) < 950000 ? dollars(Math.round(v / 1e4) * 1e4) : millions(v));
  const cushion = (v) => (Math.abs(v) < 950000 ? close(Math.abs(v)) : millions(Math.abs(v), 2));
  const dollars = (v) => (v < -0.5 ? minus : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
  const percent = (v, places = 1) => (v < 0 ? minus : "") + (Math.abs(v) * 100).toFixed(places) + "%";
  const SHORT = { shares: "share purchase", election: "share purchase taxed as assets", assets: "asset purchase" };
  const NOTE = { shares: "Company keeps its old tax basis", election: "Section 338(h)(10) election", assets: "Buyer picks what it takes" };

  // --- State -----------------------------------------------------------------------------------
  const state = { case: data.cases[0], inputs: null, price: 0, structure: "shares", changed: false, full: null, board: null };
  let ready = false, failed = false, busy = false, waiting = false, sent = 0;

  // --- The engine in the browser ------------------------------------------------------------------
  const worker = new Worker("worker.js");
  worker.onmessage = ({ data: message }) => {
    if (message.type === "ready") { ready = true; engineState(); recalc(); return; }
    if (message.type === "failed") { failed = true; engineState(); renderDetail(); return; }
    busy = false;
    if (message.type === "result" && message.id === sent) accept(message.result);
    if (message.type === "error") showProblem("The calculator stopped on these inputs. Reset the company to continue.");
    if (waiting) { waiting = false; ask(); }
  };
  worker.onerror = () => { failed = true; engineState(); };
  worker.postMessage({ type: "start", files: data.engine_files });

  function engineState() {
    $("engine-state").textContent = ready ? "" : failed
      ? "(live calculator could not load; the three companies still work)" : "(loading the live calculator)";
    for (const field of $("form").elements) field.disabled = !ready;
    $("price-typed").readOnly = !ready;
  }
  function ask() {
    if (busy) { waiting = true; return; }
    busy = true;
    sent += 1;
    worker.postMessage({ type: "run", id: sent, inputs: state.inputs, price: String(state.price) });
  }
  function accept(result) {
    if (!result.ok) { showProblem(result.message, result.field); return; }
    showProblem(null);
    state.full = result;
    state.board = boardFrom(result);
    render();
  }

  // One shape for the board, whether it came from the grid or from a live result.
  function boardFrom(full) {
    const results = {};
    for (const s of full.structures) if (s.result) results[s.id] = s.result;
    return { price: full.price, results, moves: full.moves };
  }
  function fromGrid(price) {
    const step = data.grid_step, rows = state.case.grid;
    const index = Math.round((price - rows[0].price) / step);
    return rows[Math.min(Math.max(index, 0), rows.length - 1)];
  }
  function recalc() {
    if (ready) { ask(); return; }
    if (state.price === state.case.price) { accept(state.case.full); return; }
    state.board = fromGrid(state.price);
    state.price = state.board.price;
    render();
  }
  function setPrice(price) {
    const { low, high } = axis();
    price = Math.min(Math.max(price, low), high);
    if (price === state.price) return;
    state.price = price;
    recalc();
    if (ready) placePrice();
  }
  const axis = () => state.full.axis;

  // --- Choosing a company -----------------------------------------------------------------------
  function choose(entry, structure) {
    state.case = entry;
    state.inputs = { ...entry.inputs };
    state.price = entry.price;
    state.structure = structure || "shares";
    fillForm();
    accept(entry.full);
  }
  for (const entry of data.cases) {
    $("cases").append(el("label", {}, el("input", {
      type: "radio", name: "case", value: entry.id, checked: entry === data.cases[0],
      onchange: () => choose(entry),
    }), entry.name));
  }

  // --- The form ------------------------------------------------------------------------------------
  const toText = {
    money: (v) => String(+(Number(v) / 1e6).toFixed(6)), percent: (v) => String(+(Number(v) * 100).toFixed(6)),
    times: (v) => String(+v), whole: (v) => String(v),
  };
  const fromText = {
    money: (t) => String(Math.round(Number(t) * 1e6)), percent: (t) => String(+(Number(t) / 100).toFixed(8)),
    times: (t) => String(Number(t)), whole: (t) => String(Number(t)),
  };
  const fields = {};
  for (const group of data.form) {
    const box = el("fieldset", {}, el("legend", {}, group.title));
    for (const item of group.items) {
      const id = "in-" + item.key;
      let input;
      if (item.kind === "yes") input = el("input", { type: "checkbox", id });
      else if (item.kind === "entity") input = el("select", { id }, el("option", { value: "S" }, "S corp"), el("option", { value: "C" }, "C corp"));
      else input = el("input", { type: "text", inputmode: "decimal", id });
      const unit = { money: " ($M)", percent: " (%)" }[item.kind] || "";
      const helpId = item.help ? id + "-help" : null;
      if (helpId) input.setAttribute("aria-describedby", helpId);
      const row = el("div", { class: "field" }, el("label", { for: id }, item.label + unit), input,
        item.help ? el("small", { id: helpId }, item.help) : null);
      input.addEventListener("change", () => changeInput(item, input));
      fields[item.key] = { item, input, row };
      box.append(row);
    }
    $("form").append(box);
  }
  $("form").addEventListener("submit", (event) => event.preventDefault());
  function fillForm() {
    for (const { item, input, row } of Object.values(fields)) {
      row.classList.remove("wrong");
      const value = state.inputs[item.key];
      if (item.kind === "yes") input.checked = value;
      else input.value = item.kind === "entity" ? value : toText[item.kind](value);
    }
  }
  const typedInDollars = (value) => Math.abs(value) >= 1e5;      // $100 billion or more, so the amount was not in millions
  function changeInput(item, input) {
    let value;
    if (item.kind === "yes") value = input.checked;
    else if (item.kind === "entity") value = input.value;
    else {
      const text = input.value.replace(/[$,%\s]/g, "");
      if (text === "" || !Number.isFinite(Number(text))) { showProblem(item.label + " must be a number.", item.key); return; }
      if (item.kind === "money" && typedInDollars(Number(text))) { showProblem(item.label + ": type it in millions. 12 means $12 million.", item.key); return; }
      value = fromText[item.kind](text);
    }
    state.inputs[item.key] = value;
    ask();
  }
  $("reset").addEventListener("click", () => choose(state.case, state.structure));
  function showProblem(text, field) {
    $("problem").hidden = !text;
    $("problem").textContent = text ? text + " The numbers shown are from the last inputs that worked." : "";
    $("board").classList.toggle("paused", Boolean(text));
    $("reasons").classList.toggle("stale", Boolean(text));
    $("compare").classList.toggle("stale", Boolean(text));
    for (const f of Object.values(fields)) f.row.classList.toggle("wrong", Boolean(text) && f.item.key === field);
  }

  // --- Price controls --------------------------------------------------------------------------------
  $("price").addEventListener("input", (event) => setPrice(Number(event.target.value)));
  $("price-down").addEventListener("click", () => setPrice(Math.ceil(state.price / 5e5 - 1) * 5e5));
  $("price-up").addEventListener("click", () => setPrice(Math.floor(state.price / 5e5 + 1) * 5e5));
  $("price-typed").addEventListener("change", (event) => {
    const value = Number(event.target.value.replace(/[$,mM\s]/g, ""));
    if (!Number.isFinite(value) || value <= 0) { showProblem("Type a price above zero, in millions."); return; }
    if (typedInDollars(value)) { showProblem("Type the price in millions. 101 means $101 million."); return; }
    state.price = Math.round(value * 1e6);     // a typed price may sit outside the drawn stretch; the engine redraws it
    recalc();
  });
  // Dragging anywhere on the lanes moves the price.
  let drag = null;
  $("lanes").addEventListener("pointerdown", (event) => {
    const plot = event.target.closest(".plot");
    if (plot) drag = { x: event.clientX, moved: false, box: plot.getBoundingClientRect(), id: event.pointerId };
  });
  $("lanes").addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < 5) return;
    if (!drag.moved) { drag.moved = true; $("lanes").setPointerCapture(event.pointerId); }
    const { low, high } = axis();
    const share = (event.clientX - drag.box.left) / drag.box.width;
    setPrice(Math.round((low + share * (high - low)) / 1e5) * 1e5);
  });
  const endDrag = () => { setTimeout(() => { drag = null; }, 0); };
  $("lanes").addEventListener("pointerup", endDrag);
  $("lanes").addEventListener("pointercancel", endDrag);

  function placePrice() {
    const { low, high } = axis();
    const slider = $("price");
    slider.min = low; slider.max = high; slider.value = state.price;
    slider.setAttribute("aria-valuetext", millions(state.price));
    $("rail").style.setProperty("--pos", ((state.price - low) / (high - low)) * 100 + "%");
    if (document.activeElement !== $("price-typed")) $("price-typed").value = (state.price / 1e6).toFixed(1);
  }

  // --- Drawing the board --------------------------------------------------------------------------------
  function structureInfo(id) { return state.full.structures.find((s) => s.id === id); }

  function render() {
    if (structureInfo(state.structure).blocked) state.structure = "shares";
    renderBoard();
    renderDetail();
  }
  function renderBoard() {
    const full = state.full, now = state.board.results[state.structure];
    $("story").textContent = state.case.story;
    placePrice();
    $("seller-figure").textContent = millions(now.seller_net);
    $("seller-need").textContent = "after tax. They need " + millions(full.walk_away) + ".";
    $("seller-says").textContent = now.seller_accepts
      ? "That works for us." : "We are " + close(-now.seller_gap) + " short. No.";
    $("buyer-figure").textContent = now.buyer_return === null ? "n/a" : percent(now.buyer_return);
    $("buyer-need").textContent = "a year. It needs " + percent(full.required_return) + " and " + (now.buyer_accepts ? "clears" : "misses")
      + " it by " + cushion(now.buyer_npv) + " in today's money.";
    $("buyer-says").textContent = now.buyer_accepts ? "I can pay that." : "That is too much for me.";
    const verdict = $("verdict");
    const text = now.deal ? "Deal" : now.seller_accepts ? "Buyer walks away" : now.buyer_accepts ? "Owners walk away" : "Both walk away";
    if (verdict.dataset.text !== text) {
      verdict.dataset.text = text;
      verdict.classList.toggle("yes", now.deal);
      verdict.replaceChildren(icon(now.deal), text);
    }
    renderLanes();
    renderMoves();
  }

  function renderLanes() {
    const { low, high } = axis(), at = (v) => ((v - low) / (high - low)) * 100;
    const ticks = $("ticks");
    if (ticks.dataset.key !== low + "-" + high) {
      ticks.dataset.key = low + "-" + high;
      ticks.replaceChildren();
      const step = Math.ceil((high - low) / 100e6) * (high - low > 30e6 ? 10e6 : 5e6);   // about ten marks at any width
      for (let v = Math.ceil(low / step) * step; v <= high; v += step) ticks.append(el("span", { style: { left: at(v) + "%" } }, "$" + v / 1e6 + "M"));
    }
    const box = $("lanes");
    if (!box.children.length) for (const s of state.full.structures) box.append(buildLane(s));
    for (const s of state.full.structures) updateLane(s, at);
  }
  const lanes = {};
  function buildLane(s) {
    const radio = el("input", { type: "radio", name: "structure", value: s.id, onchange: () => { state.structure = s.id; render(); } });
    const parts = {
      radio, why: el("p", { class: "why", id: "why-" + s.id }),
      seller: el("div", { class: "bar s" }), buyer: el("div", { class: "bar b" }), zone: el("div", { class: "zone" }),
      sellerEnd: el("span", { class: "end s" }), buyerEnd: el("span", { class: "end b" }), mark: el("div", { class: "mark" }),
      title: el("b"), detail: el("span"),
    };
    parts.plot = el("div", { class: "plot" }, parts.zone, parts.seller, parts.buyer, parts.sellerEnd, parts.buyerEnd, el("div", { class: "line" }), parts.mark);
    parts.result = el("p", { class: "lane-result" }, parts.title, " ", parts.detail);
    parts.lane = el("div", { class: "lane" },
      el("label", { class: "lane-name" }, radio, el("span", {}, el("b", {}, s.name), el("small", {}, NOTE[s.id]))),
      parts.plot, parts.result, parts.why);
    parts.lane.addEventListener("click", (event) => {
      if (drag && drag.moved) return;
      if (!radio.disabled && !event.target.closest("label")) { state.structure = s.id; render(); }
    });
    lanes[s.id] = parts;
    return parts.lane;
  }
  function placeEnd(node, share, before) {
    // Labels sit in the empty space next to the bar's end, or over the bar when there is no room.
    const room = ((before ? share : 100 - share) / 100) * node.parentElement.clientWidth;
    const flip = room < node.offsetWidth + 6;
    const toLeft = before !== flip;
    node.style.left = toLeft ? "auto" : share + "%";
    node.style.right = toLeft ? 100 - share + "%" : "auto";
    node.style.margin = toLeft ? "0 3px 0 0" : "0 0 0 3px";
  }
  function updateLane(s, at) {
    const p = lanes[s.id], off = Boolean(s.blocked);
    p.lane.classList.toggle("off", off);
    p.lane.classList.toggle("selected", s.id === state.structure);
    p.radio.checked = s.id === state.structure;
    p.radio.disabled = off;
    p.plot.hidden = p.result.hidden = off;
    p.plot.style.display = p.result.style.display = off ? "none" : "";
    p.why.hidden = !off;
    if (off) { p.why.textContent = s.blocked.text; p.radio.setAttribute("aria-describedby", p.why.id); return; }
    p.radio.removeAttribute("aria-describedby");
    const clip = (v) => Math.min(Math.max(at(v), 0), 100);
    const { lowest, highest } = s.range, none = highest === null;      // none: no price suits the buyer
    p.seller.style.left = clip(lowest) + "%";
    p.buyer.hidden = none;
    if (!none) p.buyer.style.right = 100 - clip(highest) + "%";
    p.sellerEnd.textContent = at(lowest) > 100 ? "Owners need " + millions(lowest) + " →" : "from " + millions(lowest);
    p.buyerEnd.textContent = s.range.buyer_text;
    placeEnd(p.sellerEnd, clip(lowest), true);
    placeEnd(p.buyerEnd, none ? 0 : clip(highest), false);
    p.zone.hidden = !s.range.open;
    if (s.range.open) {
      p.zone.style.left = clip(lowest) + "%";
      p.zone.style.right = 100 - clip(highest) + "%";
    }
    const result = state.board.results[s.id];
    p.mark.className = "mark" + (result.deal ? " yes" : "");
    p.mark.replaceChildren(icon(result.deal));
    if (s.range.open) {
      p.title.textContent = result.deal ? "Deal at " + millions(state.price) : "Not at " + millions(state.price);
      p.detail.textContent = "Works from " + millions(lowest) + " to " + millions(highest);
    } else {
      p.title.textContent = "No price works";
      p.detail.textContent = s.range.gap_text;
    }
  }

  function renderMoves() {
    const box = $("moves"), list = state.board.moves[state.structure] || [];
    const now = state.board.results[state.structure];
    box.replaceChildren();
    if (now.deal) {
      const span = structureInfo(state.structure).range;
      box.append(el("p", {}, "Both sides agree. There is " + close(span.width) + " of room between the lowest and highest price that works."),
        el("ul", { class: "notes" }, ...now.notes.map((text) => el("li", {}, text))));
      return;
    }
    if (!list.length) {
      box.append(el("p", {}, "No structure closes this deal. One side has to change what it needs."));
      return;
    }
    box.append(el("p", {}, "What would close it:"));
    for (const move of list) {
      const price = move.price;
      const words = move.changes_structure
        ? "Switch to a" + (move.structure === "assets" ? "n " : " ") + SHORT[move.structure] + (move.changes_price ? " at " + millions(price) : ", same price")
        : (price < state.price ? "Lower" : "Raise") + " the price to " + millions(price);
      box.append(el("button", { type: "button", onclick: () => {
        state.structure = move.structure;
        if (move.changes_price) { state.price = price; recalc(); if (!ready) render(); } else render();
        lanes[state.structure].radio.focus({ preventScroll: true });
      } }, words));
    }
  }

  // --- The reasoning --------------------------------------------------------------------------------------
  function renderDetail() {
    const full = state.full, stale = full.price !== state.board.price;
    const info = structureInfo(state.structure), result = info.result;
    $("reasons").classList.toggle("stale", stale);
    $("reasons-lede").textContent = stale
      ? "These numbers are for " + millions(full.price) + (failed ? ". The live calculator could not load, so they cannot follow the price." : ". They will follow the price once the live calculator has loaded.")
      : info.name + " at " + dollars(full.price) + ". Open any line to see how it was worked out and the law behind it.";
    renderSteps($("seller-steps"), result.seller.steps);
    renderSteps($("buyer-steps"), result.buyer.steps);
    renderSplit(full);
    renderSaving(full);
    renderAllocation(result.buyer.allocation);
    renderYears(result.buyer.years);
    renderChecks(result.checks);
    renderCompare(full);
    renderExtra(full);
  }
  function renderSteps(box, steps) {
    const open = new Set([...box.querySelectorAll("details[open]")].map((d) => d.dataset.label));
    box.replaceChildren(...steps.map((s) => {
      const rule = data.rules[s.rule];
      return el("details", { class: "step" + (s.strong ? " strong" : ""), "data-label": s.label, open: open.has(s.label) },
        el("summary", {}, el("span", {}, s.label), el("span", { class: "amount" }, s.kind === "percent" ? percent(s.value, 2) : dollars(s.value))),
        el("div", { class: "why-box" }, el("p", {}, s.how),
          s.rule === "assumption" ? null : el("p", { class: "rule" }, rule.text + " ", ...sources(rule))));
    }));
  }
  function sources(rule) {
    return rule.sources.flatMap((s, n) => (n ? [", ", link(s)] : [link(s)])).concat(rule.sources.length ? ["."] : []);
  }

  const tip = $("tip");
  function tooltip(node, title, text) {
    const show = (event) => {
      tip.replaceChildren(el("b", {}, title), text);
      tip.hidden = false;
      const box = node.getBoundingClientRect(), size = tip.getBoundingClientRect();
      const x = event.clientX || box.left + box.width / 2, y = event.clientX ? event.clientY : box.top;
      tip.style.left = Math.min(Math.max(8, x - size.width / 2), innerWidth - size.width - 8) + "px";
      tip.style.top = Math.max(8, y - size.height - 12) + "px";
    };
    node.addEventListener("pointermove", show);
    node.addEventListener("focus", show);
    node.addEventListener("pointerleave", () => { tip.hidden = true; });
    node.addEventListener("blur", () => { tip.hidden = true; });
  }

  const PARTS = [["Debt repaid", "--debt"], ["Company's tax", "--company-tax"], ["Owners' tax", "--owner-tax"], ["Owners keep", "--seller"]];
  function renderSplit(full) {
    const box = $("split");
    box.replaceChildren(el("p", { class: "keys" }, ...PARTS.filter((part, n) => full.structures.some((s) => s.result && s.result.seller.split[n][1] > 0)).map(([name, color]) => el("span", {}, el("i", { class: "key", style: { background: `var(${color})` } }), name))));
    for (const s of full.structures) {
      if (!s.result) continue;
      const bar = el("div", { class: "stack" });
      s.result.seller.split.forEach(([name, value], n) => {
        if (value <= 0) return;
        const share = value / full.price;
        const part = el("i", { tabindex: 0, role: "img", "aria-label": `${s.name}. ${name}: ${dollars(value)}, ${percent(share)}`,
          style: { width: share * 100 + "%", background: `var(${PARTS[n][1]})`, flexShrink: 1 } });
        tooltip(part, dollars(value), `${name}, ${percent(share)} of the price`);
        bar.append(part);
      });
      box.append(el("div", { class: "stack-row" }, el("span", {}, s.name, el("b", {}, "Owners keep " + millions(s.result.seller_net))), bar));
    }
  }

  function renderSaving(full) {
    const series = full.structures.filter((s) => s.result && s.id !== "election")
      .map((s) => ({ name: s.id === "shares" ? "Buy the shares" : "Taxed as assets", color: s.id === "shares" ? "--shares" : "--assets", years: s.result.buyer.years }));
    const box = $("saving");
    const width = 480, height = 205, left = 44, bottom = 24, top = 10;
    const max = Math.max(...series.flatMap((s) => s.years.map((y) => y.saving)), 1);
    const unit = [1e5, 2e5, 5e5, 1e6, 2e6, 5e6].find((u) => max / u <= 4) || 1e7;
    const roof = Math.ceil(max / unit) * unit, y = (v) => top + (1 - v / roof) * (height - top - bottom);
    const svg = shape("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": "Tax saved each year for 15 years", width: "100%" });
    for (let v = 0; v <= roof; v += unit) {
      svg.append(shape("line", { x1: left, x2: width, y1: y(v), y2: y(v), stroke: "var(--hair)", "stroke-width": 1 }));
      svg.append(shape("text", { x: left - 6, y: y(v) + 4, "text-anchor": "end" }, v ? "$" + +(v / 1e6).toFixed(1) + "M" : "$0"));
    }
    const slot = (width - left) / 15, bar = Math.min(12, (slot - 6) / series.length);
    for (let n = 0; n < 15; n += 1) {
      const x0 = left + slot * n + (slot - bar * series.length - 2 * (series.length - 1)) / 2;
      const group = shape("g", { tabindex: 0, role: "img", "aria-label": `Year ${n + 1}. ` + series.map((s) => `${s.name}: ${dollars(s.years[n].saving)}`).join(". ") });
      group.append(shape("rect", { x: left + slot * n, y: top, width: slot, height: height - top - bottom, fill: "transparent" }));
      series.forEach((s, k) => {
        const value = Math.max(s.years[n].saving, 0), h = y(0) - y(value);
        if (h < 0.4) return;
        const x = x0 + k * (bar + 2), r = Math.min(4, h, bar / 2);
        group.append(shape("path", { d: `M${x} ${y(0)}V${y(value) + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z`, fill: `var(${s.color})` }));
      });
      tooltip(group, "Year " + (n + 1), series.map((s) => `${s.name}: ${dollars(s.years[n].saving)}`).join("; "));
      svg.append(group);
      if (n % 2 === 0) svg.append(shape("text", { x: left + slot * (n + 0.5), y: height - 7, "text-anchor": "middle" }, String(n + 1)));
    }
    box.replaceChildren(el("p", { class: "keys" }, ...series.map((s) => el("span", {}, el("i", { class: "key", style: { background: `var(${s.color})` } }), s.name))), svg);
  }

  function table(head, rows, numeric = () => true) {
    return el("table", {},
      el("thead", {}, el("tr", {}, ...head.map((h, n) => el("th", { scope: "col", class: n && numeric(n) ? "n" : null }, h)))),
      el("tbody", {}, ...rows.map((r) => el("tr", { class: r.length === 1 ? "head" : null }, ...r.map((c, n) => n === 0
        ? el("th", { scope: "row", colspan: r.length === 1 ? head.length : null }, c) : el("td", { class: numeric(n) ? "n" : null }, c))))));
  }
  function renderAllocation(list) {
    const box = $("allocation");
    if (!list) { box.replaceChildren(); return; }
    const total = (key) => list.reduce((sum, a) => sum + a[key], 0);
    box.replaceChildren(el("h3", {}, "How the price is split among the assets"),
      el("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": "Price split" }, table(["Asset", "Class", "Assigned", "Old tax basis", "Extra basis", "How it is deducted"],
        [...list.map((a) => [a.label, a.class, dollars(a.amount), dollars(a.old_basis), dollars(a.amount - a.old_basis), a.treatment]),
          ["Total", "", dollars(total("amount")), dollars(total("old_basis")), dollars(total("amount") - total("old_basis")), ""]],
        (n) => n >= 2 && n <= 4)));
  }
  function renderYears(years) {
    const row = (label, key) => [label, ...years.map((y) => dollars(y[key]))];
    $("years").replaceChildren(table(["Year", ...years.map((y) => String(y.year))], [
      row("EBITDA", "ebitda"), row("Equipment spending", "capex"), row("Added working capital", "working_capital"),
      row("Interest paid", "interest"), row("Interest deducted", "interest_allowed"), row("Interest carried forward", "interest_carried"),
      row("Deductions from the purchase", "purchase_deductions"), row("Loss limit", "loss_limit"),
      row("Acquired losses used", "acquired_losses_used"), row("New losses used", "new_losses_used"), row("New losses left", "new_losses_left"),
      row("Taxable income", "taxable_income"), row("Tax", "tax"), row("Tax without the purchase's deductions", "plain_tax"), row("Tax saved", "saving"),
      ["Cash to the buyer before sale", ...years.map((y) => (y.held ? dollars(y.cash) : "sold"))],
    ]));
  }
  function renderChecks(list) {
    const good = list.every((c) => c.ok);
    $("checks-title").textContent = good ? `All ${list.length} totals tie` : "A total does not tie";
    $("checks").replaceChildren(table(["Check", "One side", "Other side", ""], list.map((c) => [
      c.label, dollars(c.left), dollars(c.right), el("span", { class: "tick" + (c.ok ? "" : " no") }, icon(c.ok), c.ok ? "Ties" : "Off")])));
  }

  function renderCompare(full) {
    const cell = (s, make) => (s.result ? make(s.result, s) : s.blocked.kind === "law" ? "Not allowed" : "Not covered");
    const row = (label, make) => [label, ...full.structures.map((s) => cell(s, make))];
    const fixed = (label, a, b, c) => [label, ...full.structures.map((s, n) => (s.result ? [a, b, c][n] : "–"))];
    const verdict = (r) => el("span", { class: "tick" + (r.deal ? "" : " no") }, icon(r.deal), r.deal ? "Deal" : "No deal");
    const filled = table(["At " + millions(full.price), ...full.structures.map((s) => s.name)], [
      row("Result", verdict),
      row("Owners keep after tax", (r) => millions(r.seller_net)),
      row("Total tax on the sale", (r) => millions(r.tax_total)),
      row("Buyer earns each year", (r) => (r.buyer_return === null ? "n/a" : percent(r.buyer_return))),
      row("Buyer's cushion, before any deal fees", (r) => (r.buyer_accepts ? dollars(r.buyer_npv) : dollars(-r.buyer_npv) + " short")),
      row("Buyer's money back, as a multiple", (r) => (r.multiple === null ? "n/a" : r.multiple.toFixed(2) + "x")),
      row("Buyer's tax savings, today's value", (r) => millions(r.pv_savings)),
      row("Lowest price the owners accept", (r, s) => millions(s.range.lowest)),
      row("Highest price the buyer accepts", (r, s) => (s.range.highest === null ? "None" : millions(s.range.highest))),
      ["What changes in practice"],
      fixed("Buyer's tax basis in the assets", "Old basis carries over", "Reset to the price", "Reset to the price"),
      full.entity === "S" ? fixed("Carried-forward losses", ...Array(3).fill("None in an S corporation"))
        : fixed("Carried-forward losses", "Stay in the company, with a yearly limit", "–", "Stay with the owners' company"),
      fixed("Company's past liabilities", "Come with the company", "Come with the company", "Usually only those the buyer agrees to take"),
      fixed("Tax election", "None needed", "Form 8023 by October 15, 2027. Fails if the company's S status was invalid", "None needed"),
      fixed("Contracts and permits", "Usually stay in place", "Usually stay in place", "Often need consent or a new filing"),
    ], () => false);
    filled.id = "compare-table";
    $("compare-table").replaceWith(filled);
  }

  function extraAnswer(full, main) {
    const e = main.result.extra, price = millions(e.equal_price), most = main.range.highest;
    if (!e.worth_it) return `Not worth paying. At ${price} the owners are even, but the buyer is ${millions(-e.gain)} behind.`;
    if (e.buyer_accepts) return `Worth paying. At ${price} the owners are no worse off and the buyer is ${millions(e.gain)} ahead.`;
    return `Better for both than the share purchase, but at ${price} the buyer still misses its ${percent(full.required_return)} target. `
      + (most === null ? "No price works for it." : `It would pay at most ${millions(most)}.`);
  }
  function renderExtra(full) {
    const box = $("extra"), seen = [];
    const options = full.structures.filter((s) => s.result && s.result.extra);
    const main = options.find((s) => s.id === "election") || options[0];
    if (!main) { box.replaceChildren(el("p", { class: "lede" }, "No other structure is available for this company.")); return; }
    const e = main.result.extra, top = Math.max(Math.abs(e.extra), Math.abs(e.savings), 1);
    const meter = (value, color) => el("div", { class: "meter" }, el("i", { style: { width: `calc((100% - 6rem) * ${Math.max(value, 0) / top})`, background: `var(${color})` } }), el("b", {}, millions(value)));
    seen.push(el("div", { class: "trade" },
      el("p", {}, `Start from a share purchase at ${millions(full.price)} and switch to a${main.id === "assets" ? "n" : ""} ${SHORT[main.id]}${main.id === "election" ? ". An asset purchase gives the same federal tax result" : ""}.`),
      el("div", { class: "row" }, el("span", {}, "Extra price that keeps the owners even"), meter(e.extra, "--seller")),
      el("div", { class: "row" }, el("span", {}, "Extra tax savings for the buyer, today's value"), meter(e.savings, "--buyer")),
      el("p", { class: "answer" }, extraAnswer(full, main))));
    box.replaceChildren(...seen);
  }

  // --- Rules list and theme ---------------------------------------------------------------------------------
  for (const [key, rule] of Object.entries(data.rules)) {
    if (key === "assumption") continue;
    $("rules").append(el("div", { class: "rule-item" }, el("b", {}, rule.title), el("p", {}, rule.text), el("p", {}, ...sources(rule))));
  }
  const dark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
  const themeButton = () => { $("theme").textContent = dark() ? "Light mode" : "Dark mode"; $("theme").removeAttribute("aria-pressed"); };
  $("theme").addEventListener("click", () => {
    const next = dark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("deal-table-theme", next); } catch (e) { /* private mode */ }
    themeButton();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", themeButton);
  themeButton();
  engineState();
  choose(data.cases[0]);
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
})();
