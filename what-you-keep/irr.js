// The page "What was the return?": reads the rows and the boxes, asks Irr for the
// answer, and shows it.
"use strict";

(() => {
  const { at, build, show, box, half, listen, complain, picked, pick, voice, follow } = PageTools;
  const speak = voice("said");
  const rate = box("rate", { min: 0, max: 1000, places: 4, unit: "%" });
  const owned = box("held", { ...Irr.AMOUNT, blank: null });
  const deals = Object.fromEntries(["a", "b"].map((deal) => [deal, {
    back: box(`${deal}-back`, { min: 1, max: 100000000, places: 0, unit: "$" }),
    years: box(`${deal}-years`, { min: 0.1, max: 100, places: 2, unit: "" }),
  }]));
  const PARTS = ["date", "in", "out"], EMPTY = { date: "", in: 0, out: 0 };
  let rows = [], made = 0, ownedDate = null, chosen = 0, answer;

  // ------------------------------------------------------------------- rows

  // Reads one box of a row. What it cannot use, it refuses, and the row keeps
  // the entry before it.
  function read(row, part, finished) {
    const text = at(`${part}-${row.id}`).value.trim();
    row.wrong[part] = "";
    if (part === "date") {
      const date = Irr.readDate(text);
      if (date || (text === "" && finished)) row.date = date;
      else if (finished) row.wrong.date = `Use a date from 1900 to 2199. ${row.date ? `The page is still using ${Irr.inWords(row.date)}.` : "This row is not counted yet."}`;
    } else {
      const got = text === "" ? { ok: true, value: 0 } : Format.read(text, Irr.AMOUNT);
      if (got.ok) Object.assign(row, { [part]: got.value, [`${part}Text`]: text });
      else if (finished || !half(text)) row.wrong[part] = `Money ${part}: ${got.message} The page is still using ${row[`${part}Text`] || "an empty box"}.`;
    }
    const wrong = { ...row.wrong };
    if (!row.date && (row.in || row.out)) wrong.date ||= "Choose a date. This row is not counted yet.";
    const message = wrong.date || wrong.in || wrong.out || "", problem = at(`problem-${row.id}`);
    problem.textContent = message;
    problem.hidden = message === "";
    for (const p of PARTS) at(`${p}-${row.id}`).setAttribute("aria-invalid", String(Boolean(wrong[p])));
  }

  // Takes over a row that is on the page.
  function adopt(id) {
    const row = { id, date: null, in: 0, out: 0, wrong: {} };
    for (const part of PARTS) {
      read(row, part, true);
      listen(`${part}-${id}`, (finished) => { read(row, part, finished); edited(); });
    }
    at(`remove-${id}`).addEventListener("click", () => remove(row));
    made = Math.max(made, id);
    rows.push(row);
    return row;
  }
  function add(entry) {
    made += 1;
    at("rows").append(build(Irr.rowShape(made, entry)));
    return adopt(made);
  }
  function remove(row) {
    const place = rows.indexOf(row);
    rows.splice(place, 1);
    at(`row-${row.id}`).remove();
    if (!rows.length) add(EMPTY);
    edited();
    at(`remove-${rows[Math.min(place, rows.length - 1)].id}`).focus();
  }
  function replace(entries) {
    rows = [];
    at("rows").replaceChildren();
    entries.forEach(add);
  }
  // Screen readers hear the place of each row, which changes when one is removed.
  function number() {
    rows.forEach(({ id }, i) => {
      PARTS.forEach((part, k) => at(`${part}-${id}`).setAttribute("aria-label", `${["Date", "Money in", "Money out"][k]}, row ${i + 1}`));
      at(`remove-${id}`).setAttribute("aria-label", `Remove row ${i + 1}`);
    });
    at("add").disabled = rows.length >= Irr.MOST_ROWS;
  }

  // --------------------------------------------------- what is still owned

  // The value must be dated on or after the last payment. If it is not, the page
  // says so and keeps its last answer.
  function readOwned(finished) {
    const text = at("held-date").value, date = Irr.readDate(text);
    if (date || (text === "" && finished)) ownedDate = date;
    const last = rows.filter((r) => r.date && (r.in || r.out)).map((r) => r.date).sort().pop();
    let message = "", usable = true;
    if (owned.value > 0 && !ownedDate) message = finished ? "Choose the date of this value. It is not counted yet." : "";
    else if (owned.value > 0 && last && ownedDate < last) {
      usable = false;
      message = `Use a date on or after your last payment, ${Irr.inWords(last)}. The page is still showing the answer before this change.`;
    }
    complain(at("held-date"), at("problem-held-date"), message);
    return usable;
  }

  // ------------------------------------------------------------------ answer

  function update(finished = true) {
    number();
    if (!readOwned(finished)) return;
    const held = owned.value === null || (owned.value > 0 && !ownedDate) ? null : { amount: owned.value, date: ownedDate };
    const deal = ({ back, years }) => ({ back: back.value, years: years.value });
    const view = Irr.view({ rows: rows.filter((r) => r.date), held, rate: rate.value, pick: chosen, a: deal(deals.a), b: deal(deals.b) });
    show(view);
    if (view.parts["check-choices"].length) pick("pick", String(chosen));
    answer = view.result;
    speak(`${view.texts.headline} Multiple ${view.texts.multiple}. Total gain ${view.texts.gain}.`);
  }
  // The visitor changed an example, so it is no longer that example.
  function edited(finished) {
    pressed(null);
    chosen = 0;
    update(finished);
  }
  function pressed(name) {
    for (const key of Object.keys(Irr.EXAMPLES)) at(`try-${key}`).setAttribute("aria-pressed", String(key === name));
    at("story").textContent = name ? Irr.EXAMPLES[name].story : "These are your own numbers. Choose an example to start again.";
  }
  function own(held) {
    owned.set(held ? Irr.plain(held.amount) : "");
    at("held-date").value = held ? held.date : "";
    ownedDate = held ? held.date : null;
  }

  // -------------------------------------------------- examples and pasting

  function load(name) {
    const { rows: entries, held } = Irr.example(name);
    replace(entries);
    own(held);
    pressed(name);
    chosen = 0;
    update();
  }
  function paste(text) {
    const got = Irr.readRows(text), cleared = got.ok && owned.value !== null;
    at("paste").setAttribute("aria-invalid", String(!got.ok));
    at("pasted").className = got.ok ? "hint" : "problem";
    at("pasted").textContent = `${got.message}${cleared ? " The value you still own was cleared." : ""}`;
    if (!got.ok) return;
    replace(got.rows);
    own(null);
    edited();
  }

  // ------------------------------------------------------------------ wiring

  for (const name of Object.keys(Irr.EXAMPLES)) at(`try-${name}`).addEventListener("click", () => load(name));
  at("add").addEventListener("click", () => {
    const row = add(EMPTY);
    number();
    at(`date-${row.id}`).focus();
  });
  at("clear").addEventListener("click", () => {
    replace([EMPTY, EMPTY]);
    own(null);
    edited();
    at(`date-${rows[0].id}`).focus();
  });
  at("use-rows").addEventListener("click", () => paste(at("paste").value));
  // Several lines pasted into the table itself are read the same way.
  at("rows").addEventListener("paste", (event) => {
    const text = event.clipboardData.getData("text");
    if (!/\S[\t\n]\s*\S/.test(text)) return;
    event.preventDefault();
    at("paste-box").open = true;
    at("paste").value = text;
    paste(text);
  });
  listen("held", (finished) => { owned.take(finished); edited(finished); });
  listen("held-date", edited);
  listen("rate", (finished) => { rate.take(finished); update(finished); });
  for (const [name, deal] of Object.entries(deals)) for (const part of ["back", "years"]) listen(`${name}-${part}`, (finished) => { deal[part].take(finished); update(finished); });
  at("check-choices").addEventListener("change", () => { chosen = Number(picked("pick")); update(); });
  at("asks").addEventListener("submit", (event) => event.preventDefault());
  follow("curve", (share) => Irr.readCurve(answer, share));
  follow("flows", (share) => Irr.readFlows(answer, share));

  for (const field of [rate, owned, ...Object.values(deals).flatMap(Object.values)]) field.take();
  for (let id = 1; at(`row-${id}`); id += 1) adopt(id);
  update();
})();
