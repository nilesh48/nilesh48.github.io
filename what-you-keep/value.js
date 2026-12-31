// The page "What is future money worth today?": reads the boxes, asks Value for
// the answer, and shows it.
"use strict";

(() => {
  const { at, show, box, listen, picked, pick, voice, follow } = PageTools;
  const speak = voice("said");
  const amount = { min: 0, max: 10000000000, places: 2, unit: "$", blank: 0 };
  const boxes = {
    today: box("today", amount), payment: box("payment", amount), end: box("end", amount),
    years: box("years", { min: 0.05, max: 100, places: 4, unit: "" }),
    rate: box("rate", { min: 0, max: 100, places: 4, unit: "%" }),
  };
  const inflation = box("inflation", { min: 0, max: 100, places: 4, unit: "%" });
  const CHOICES = ["way", "often", "when", "kind"];
  // own: the visitor has changed a number, so the page keeps what they typed.
  let own = false, answer;

  function update(finished) {
    const state = { find: picked("find"), often: Number(picked("often")), way: picked("way"), when: picked("when"), kind: picked("kind"), inflation: inflation.value };
    for (const [name, field] of Object.entries(boxes)) state[name] = field.value;
    at("story").textContent = own ? "These are your own numbers." : Value.EXAMPLES[state.find].story;
    at("again").hidden = !own;
    if (!boxes.years.fits(Value.unfit(state), finished)) return;
    const view = Value.view(state);
    show(view);
    for (const id of ["step-table", "year-table"]) at(id).dataset.about = view.about;
    answer = view.result;
    speak(`${view.texts.headline} ${view.texts.detail}`);
  }
  function load(example) {
    for (const [name, field] of Object.entries(boxes)) field.set(Value.trim(example[name], 4));
    for (const name of CHOICES) pick(name, String(example[name]));
  }
  // Another question. An example changes with it. The visitor's own numbers
  // stay, and the answer they just had moves into its own box.
  function ask() {
    const box = Value.FIELD[answer.find];
    if (!own) load(Value.EXAMPLES[picked("find")]);
    else if (!answer.stopped) boxes[box].set(Value.trim(answer[box], box === "rate" || box === "years" ? 4 : 2));
    update();
  }

  for (const [name, field] of Object.entries(boxes)) listen(name, (finished) => { own = true; field.take(finished); update(finished); });
  listen("inflation", (finished) => { inflation.take(finished); update(finished); });
  for (const name of CHOICES) for (const input of document.querySelectorAll(`input[name="${name}"]`)) input.addEventListener("change", () => { own = true; update(); });
  for (const input of document.querySelectorAll('input[name="find"]')) input.addEventListener("change", ask);
  at("again").addEventListener("click", () => { own = false; ask(); at("headline").focus(); });
  at("try-fund").addEventListener("click", () => {
    own = true;
    pick("find", Value.FUND.find);
    load(Value.FUND);
    update();
    at("desk").scrollIntoView();
    at("headline").focus({ preventScroll: true });
  });
  at("asks").addEventListener("submit", (event) => event.preventDefault());
  follow("balance", (share) => Value.read(answer, share));

  for (const field of [...Object.values(boxes), inflation]) field.take();
  update();
})();
