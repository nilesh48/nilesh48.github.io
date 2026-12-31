// What the IRR, present value and fair market value pages share: boxes that keep
// their last good number, and one place that puts a result on the page.
"use strict";

const PageTools = (() => {
  const at = (id) => document.getElementById(id);
  const DRAWN = new Set(["svg", "g", "path", "rect", "line", "circle", "text", "title"]);

  // Builds elements from a plain list: [name, attributes, ...what goes inside].
  // The rules files return such lists, so the tests can read a table or a picture
  // without a browser. Texts always go in as text, never as markup.
  function build(item) {
    if (typeof item === "string") return document.createTextNode(item);
    const [name, attributes, ...inside] = item;
    const node = DRAWN.has(name) ? document.createElementNS("http://www.w3.org/2000/svg", name) : document.createElement(name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    node.append(...inside.map(build));
    return node;
  }

  // Puts a result on the page: texts, tables and pictures, what is hidden, and
  // the words a screen reader hears for a picture. Only what changed is touched.
  const shown = {};
  function show({ texts = {}, parts = {}, hidden = {}, labels = {} }) {
    for (const [id, text] of Object.entries(texts)) if (at(id).textContent !== text) at(id).textContent = text;
    for (const [id, list] of Object.entries(parts)) {
      const now = JSON.stringify(list);
      if (shown[id] === now) continue;
      at(id).replaceChildren(...list.map(build));
      shown[id] = now;
    }
    for (const [id, gone] of Object.entries(hidden)) if (at(id).hidden !== gone) at(id).hidden = gone;
    for (const [id, text] of Object.entries(labels)) at(id).setAttribute("aria-label", text);
  }

  // Shows or clears the message under a box.
  function complain(input, problem, message) {
    if (problem.textContent !== message) problem.textContent = message;
    problem.hidden = message === "";
    input.setAttribute("aria-invalid", String(message !== ""));
  }

  // The range for a message. Format.read writes limits as whole numbers, and a
  // limit like 0.05 needs its decimals.
  function range({ min, max, unit }) {
    const say = (n) => `${unit === "$" ? "$" : ""}${n % 1 ? n : Format.number(n)}${unit === "%" ? "%" : ""}`;
    return `Enter a number from ${say(min)} to ${say(max)}.`;
  }

  // Empty, or like 20,5 on the way to 20,500: too early to say that it is wrong.
  const half = (text) => text === "" || /,\d{0,2}$/.test(text);

  // One box for a number. What it cannot use, it refuses: it says why, and the
  // page goes on with the number before it. "blank" is what an empty box means,
  // for a box that may stay empty.
  function box(id, rules) {
    const input = at(id), problem = at(`problem-${id}`);
    let used = { text: "", value: rules.blank }, misfit = false;
    function take(finished = true) {
      const text = input.value.trim();
      const got = text === "" && "blank" in rules ? { ok: true, value: rules.blank } : Format.read(text, rules);
      if (got.ok) used = { text, value: got.value };
      const speak = !got.ok && (finished || !half(text)), why = speak && got.message.startsWith("Enter") ? range(rules) : got.message;
      complain(input, problem, speak ? `${why} The page is still using ${used.text || "an empty box"}.` : "");
      return got.ok;
    }
    return {
      take,
      set: (text) => { input.value = text; take(); },
      // For a number that is fine alone but does not fit the others. The page then
      // keeps its last answer. Returns true when everything fits.
      fits(message, finished = true) {
        if (message && finished) complain(input, problem, `${message} The page is still showing the answer before this change.`);
        else if (!message && misfit) take();
        misfit = message !== "";
        return !misfit;
      },
      get value() { return used.value; },
    };
  }

  // Listens to a box: every keystroke, and once more when the visitor leaves it.
  function listen(id, changed) {
    at(id).addEventListener("input", () => changed(false));
    at(id).addEventListener("change", () => changed(true));
  }

  const picked = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
  const pick = (name, value) => { document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true; };

  // Screen readers hear a new result once, half a second after the last change.
  function voice(id) {
    let said = null, pause;
    return (text) => {
      if (said === null) said = text;
      clearTimeout(pause);
      pause = setTimeout(() => {
        if (text !== said) at(id).textContent = text;
        said = text;
      }, 500);
    };
  }

  // A readout that follows the pointer over a picture. read() gets the place from
  // 0 to 1 and returns { at, title, text } or null. The same numbers are in a
  // table or a box on the page, so nothing depends on a pointer.
  function follow(id, read) {
    const picture = at(id);
    let line;
    const hide = () => { if (line) line.hidden = true; };
    function move(event) {
      const edge = picture.getBoundingClientRect(), got = read((event.clientX - edge.left) / edge.width);
      if (!got) return hide();
      if (!line) picture.after(line = build(["div", { class: "pointer", "aria-hidden": "true" }]));
      line.replaceChildren(build(["span", { class: got.at > 0.6 ? "reading before" : "reading" }, ["b", {}, got.title], ` ${got.text}`]));
      line.style.setProperty("left", `${100 * got.at}%`);
      line.hidden = false;
    }
    for (const kind of ["pointermove", "pointerdown"]) picture.addEventListener(kind, move);
    for (const kind of ["pointerleave", "pointercancel"]) picture.addEventListener(kind, hide);
  }

  return { at, build, show, complain, half, box, listen, picked, pick, voice, follow };
})();
