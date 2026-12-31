// Searches the official 2027 zone list (IRS Notice 2026-67). The list loads when the
// lookup comes near the screen or receives focus.
import { el } from "./dom.js";
import { readList, tractAnswer } from "./tract.js";

const $ = (id) => document.getElementById(id);
let list;

function load() {
  list ??= fetch("data/zones.json").then((r) => r.json()).then(readList);
  return list;
}

export function setUpLookup() {
  $("tract").addEventListener("input", async () => {
    const data = await load();
    $("tract-result").textContent = tractAnswer($("tract").value, data);
  });

  $("z-state").addEventListener("focus", fillStates);
  new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) fillStates();
  }, { rootMargin: "600px" }).observe($("z-state"));
  $("z-state").addEventListener("change", async () => {
    const d = await load();
    const state = $("z-state").value;
    const box = $("z-county");
    box.replaceChildren(el("option", { value: "" }, state === "" ? "Choose a state first" : "Choose"));
    box.disabled = state === "";
    $("z-list").replaceChildren();
    d.counties.forEach((c, i) => {
      if (String(c[0]) === state && state !== "") box.append(el("option", { value: String(i) }, `${c[1]} (${c[3].split(" ").length})`));
    });
  });
  $("z-county").addEventListener("change", async () => {
    const d = await load();
    const c = d.counties[$("z-county").value];
    if (!c) { $("z-list").replaceChildren(); return; }
    const rows = c[3].split(" ");
    $("z-list").replaceChildren(
      el("p", {}, `${rows.length} tract${rows.length === 1 ? "" : "s"} in ${c[1]}, ${d.states[c[0]]}`),
      el("ul", {}, ...rows.map((t) => el("li", {}, `${c[2]}${t.slice(0, 6)}${t[6] === "R" ? " rural" : ""}`))));
  });
}

let filled = false;
async function fillStates() {
  if (filled) return;
  filled = true;
  const d = await load();
  d.states.forEach((name, i) => $("z-state").append(el("option", { value: String(i) }, name)));
}
