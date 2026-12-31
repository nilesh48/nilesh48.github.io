// The page "What is it worth for tax?": reads the boxes, asks Fmv for the answer,
// and shows it.
"use strict";

(() => {
  const { at, show, box, listen, picked, pick, voice } = PageTools;
  const speak = voice("said");
  const price = { min: 0.01, max: 1000000, places: 4, unit: "$" }, amount = { min: 0, max: 10000000000, places: 2, unit: "$" }, days = { min: 1, max: 30, places: 0, unit: "" };
  const RULES = {
    shares: { min: 0.001, max: 1000000000, places: 3, unit: "" },
    dayHigh: price, dayLow: price, beforeHigh: price, beforeLow: price, beforeDays: days, afterHigh: price, afterLow: price, afterDays: days, redemption: price,
    appraised: amount, basis: amount, later: amount,
  };
  const boxes = Object.fromEntries(Object.entries(RULES).map(([name, rules]) => [name, box(name, rules)]));
  const CHOICES = ["kind", "traded", "held", "year"];

  function update(finished) {
    const state = { split: at("split").checked };
    for (const [name, field] of Object.entries(boxes)) state[name] = field.value;
    for (const name of CHOICES) state[name] = picked(name);
    const wrong = Fmv.misfits(state), checked = ["shares", "dayLow", "beforeLow", "afterLow"];
    if (checked.filter((name) => !boxes[name].fits(wrong[name] || "", finished)).length) return;
    const view = Fmv.view(state);
    show(view);
    speak(`${view.texts.headline} ${view.texts["untaxed-name"]}: ${view.texts.untaxed}.`);
  }
  function pressed(name) {
    for (const key of Object.keys(Fmv.EXAMPLES)) at(`try-${key}`).setAttribute("aria-pressed", String(key === name));
    at("story").textContent = name ? Fmv.EXAMPLES[name].story : "These are your own numbers. Choose an example to start again.";
  }
  function edited(finished) {
    pressed(null);
    update(finished);
  }
  function load(name) {
    const example = Fmv.EXAMPLES[name];
    for (const [key, field] of Object.entries(boxes)) field.set(/High|Low|redemption/.test(key) ? example[key].toFixed(2) : Fmv.trim(example[key], 2));
    for (const key of CHOICES) pick(key, String(example[key]));
    at("split").checked = example.split;
    pressed(name);
    update();
  }

  for (const name of Object.keys(Fmv.EXAMPLES)) at(`try-${name}`).addEventListener("click", () => load(name));
  for (const [name, field] of Object.entries(boxes)) listen(name, (finished) => { field.take(finished); edited(finished); });
  for (const name of CHOICES) for (const input of document.querySelectorAll(`input[name="${name}"]`)) input.addEventListener("change", () => edited());
  at("split").addEventListener("change", () => edited());
  at("asks").addEventListener("submit", (event) => event.preventDefault());

  for (const field of Object.values(boxes)) field.take();
  update();
})();
