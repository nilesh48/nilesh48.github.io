// Connects the page to the calculation. The rules are in engine.js and the
// sentences are in words.js. This file reads the slider and the boxes, asks for
// the answer, and puts it in place.
"use strict";

(() => {
  const { LAYERS, START, MILLION } = Engine;
  const $ = (id) => document.getElementById(id);
  const slider = $("value");
  const stack = $("stack");

  // Every box: its id, the kind of number it takes, and its starting text.
  const boxes = [
    ...START.sizes.map((start, i) => ({ id: `size-${i}`, kind: "size", start })),
    ...START.rates.map((start, i) => ({ id: `rate-${i}`, kind: "rate", start })),
    { id: "earnings", kind: "earnings", start: START.earnings },
    { id: "depreciation", kind: "depreciation", start: START.depreciation },
  ];

  // The last usable number from each box. A number that cannot be used never
  // reaches the calculation: the page says so and keeps the one before it.
  const used = {};
  for (const box of boxes) used[box.id] = { text: box.start, amount: Engine.read(box.kind, box.start).amount };

  function take(box, finished) {
    const input = $(box.id);
    const answer = Engine.read(box.kind, input.value);
    if (answer.ok) used[box.id] = { text: input.value.trim(), amount: answer.amount };
    // An empty box may be halfway through a change, so say nothing yet.
    const show = !answer.ok && (finished || input.value !== "");
    const problem = $(`problem-${box.id}`);
    problem.textContent = show ? `${answer.message} The page is still using ${used[box.id].text}.` : "";
    problem.hidden = !show;
    input.setAttribute("aria-invalid", String(show));
  }

  const amounts = (kind) => boxes.filter((box) => box.kind === kind).map((box) => used[box.id].amount);
  const value = () => Math.round(Number(slider.value) * 10) * (MILLION / 10);
  const place = (element, numbers) => {
    for (const [name, number] of Object.entries(numbers)) element.style.setProperty(`--${name}`, String(number));
  };

  // Sets the scale under the slider so that every layer fits, then the slider.
  function fit(wanted) {
    const total = amounts("size").reduce((sum, size) => sum + size, 0);
    const { max, mark, step } = Engine.scale(total, wanted);
    slider.max = String(max / MILLION);
    slider.step = String(step / MILLION);
    slider.value = String(wanted / MILLION);
    place(stack, { max: max / MILLION });
    const marks = [];
    for (let at = 0; at <= max; at += mark) {
      const label = document.createElement("span");
      label.textContent = Words.short(at);
      place(label, { at: at / MILLION });
      marks.push(label);
    }
    $("marks").replaceChildren(...marks);
  }

  // A screen reader hears a new result once, half a second after the last
  // change, and only the part that is new.
  let said = null;
  let pause;
  function say(texts) {
    const parts = [`${texts["headline"]} ${texts["detail"]}`, `${texts["tax-headline"]} ${texts["tax-detail"]}`];
    if (said === null) said = parts;
    clearTimeout(pause);
    pause = setTimeout(() => {
      $("said").textContent = parts.filter((part, i) => part !== said[i]).join(" ");
      said = parts;
    }, 500);
  }

  function show() {
    const sizes = amounts("size");
    const paid = Engine.pay(value(), sizes);
    const tax = Engine.deduct({
      debts: sizes.filter((_, i) => LAYERS[i].debt),
      rates: amounts("rate"),
      earnings: amounts("earnings")[0],
      depreciation: amounts("depreciation")[0],
    });

    const texts = Words.page(paid, tax);
    for (const [id, text] of Object.entries(texts)) {
      if ($(id).textContent !== text) $(id).textContent = text;
    }
    say(texts);
    slider.setAttribute("aria-valuetext", Words.long(paid.value));
    place(stack, { value: paid.value / MILLION });

    // The last layer that gets something, and the one where the line ends.
    const reached = Math.max(-1, ...paid.layers.map((layer, i) => (layer.gets > 0 ? i : -1)));
    const end = paid.stop ?? reached;
    paid.layers.forEach((layer, i) => {
      const row = $(`layer-${i}`);
      place(row, { start: layer.start / MILLION, size: layer.size / MILLION, gets: layer.gets / MILLION });
      row.classList.toggle("passed", i < end);
      row.classList.toggle("last", i === end);
      row.classList.toggle("stop", i === paid.stop);
      row.classList.toggle("flows", i < reached);
      row.classList.toggle("gains", layer.size > 0 && layer.gets > layer.size);
    });

    for (const when of ["now", "before"]) {
      const share = tax.interest ? (tax[when].deductible / tax.interest) * 100 : 0;
      place($(`meter-${when}`), { share: Math.round(share * 100) / 100 });
      const bar = $(`meter-${when}`).querySelector(".bar");
      bar.classList.toggle("full", share === 100);
      bar.classList.toggle("empty", share === 0);
    }
  }

  slider.addEventListener("input", show);
  // Once the slider is let go, the scale may be wider than a small company needs.
  slider.addEventListener("change", () => {
    fit(value());
    show();
  });
  for (const box of boxes) {
    const changed = (finished) => {
      take(box, finished);
      if (box.kind === "size") fit(value());
      show();
    };
    $(box.id).addEventListener("input", () => changed(false));
    $(box.id).addEventListener("change", () => changed(true));
  }
  $("reset").addEventListener("click", () => {
    for (const box of boxes) {
      $(box.id).value = box.start;
      take(box, true);
    }
    fit(Number(START.value) * MILLION);
    show();
  });

  // A browser may bring back what was typed before, so read the page first.
  for (const box of boxes) take(box, true);
  fit(value());
  show();
})();
