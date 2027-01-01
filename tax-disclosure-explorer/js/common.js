// Shared helpers. All text from the data goes in through textContent, never innerHTML.

export const PARTS = [
  { key: "federal", label: "US federal", cls: "k-federal" },
  { key: "state", label: "US state and local", cls: "k-state" },
  { key: "foreign", label: "Foreign", cls: "k-foreign" },
];
// "Federal" in the data means the national tax of a company's home country. These
// labels are used where the evidence does not show that country to be the US.
const HOME_PARTS = [
  { key: "federal", label: "Home country (national)", cls: "k-federal" },
  { key: "state", label: "State or local, home country", cls: "k-state" },
  { key: "foreign", label: "Outside the home country", cls: "k-foreign" },
];
/** Labels for the three parts, by home status: "us", "other" or "unclear". */
export const partsFor = (home) => (home === "us" ? PARTS : HOME_PARTS);
export const HOME_TAG = { other: "home country is not the US", unclear: "home country unclear" };
export const REST = { key: "rest", label: "Not split out in this data (calculated)", cls: "k-rest" };

// ---- Parts that open on request ----
const FOLD_KEY = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").split("-").slice(0, 5).join("-");
/** A folded part: its title, one line on what is inside, and the content. */
export function fold(title, teaser, content, id = FOLD_KEY(title)) {
  return el("details", { class: "fold", id }, el("summary", {}, el("h2", {}, title), el("span", {}, teaser)), el("div", { class: "inside" }, content));
}
export function deeper(title, text, folds) {
  return el("section", { "aria-labelledby": "h-deeper" },
    el("div", { class: "deeper-head" }, el("div", {}, el("h2", { id: "h-deeper" }, title), el("p", { class: "quiet" }, text)),
      el("button", { type: "button", id: "open-all", class: "btn ghost" }, "Open every part")), folds);
}
/** The shared script looks for the parts when it starts, so it starts after they are drawn.
 *  It opens the part that the address points to; the page is then moved there. */
export const wakeFolds = () => document.head.append(el("script", { src: "js/folds.js",
  onload: () => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" }); } }));

/** Results of the add-up check in which each part's share of the total is known. */
export const CHARTABLE = ["ties", "two_parts_tie", "partial"];

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "style") node.style.cssText = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k in node && typeof v !== "string") node[k] = v;
    else node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const SVG = "http://www.w3.org/2000/svg";
export function svg(tag, props = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined) node.setAttribute(k, v);
  node.append(...children.flat().filter(Boolean));
  return node;
}

const cache = new Map();
export function load(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(path);
}

// ---- Numbers. Amounts are whole dollars; null means "not in this data". ----
const MINUS = "\u2212";
const sign = (n) => (n < 0 ? MINUS : "");
const digits = (n, d) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Short form: $5.4 billion, $895 million, $12 thousand. */
export function money(n, { short = false } = {}) {
  if (n === null || n === undefined) return "\u2014";
  const a = Math.abs(n);
  const [div, long, brief, d] =
    a >= 999.5e6 ? [1e9, " billion", "B", a >= 99.95e9 ? 0 : a >= 9.995e9 ? 1 : 2]
    : a >= 999.5e3 ? [1e6, " million", "M", a >= 9.95e6 ? 0 : 1]
    : a >= 1e3 ? [1e3, " thousand", "K", 0] : [1, "", "", 0];
  const text = digits(a / div, d);
  return `${sign(n)}$${short ? text.replace(/\.0+$/, "") : text}${short ? brief : long}`;
}
/** Table form: millions with one decimal. */
export function millions(n) {
  if (n === null || n === undefined) return "\u2014";
  return sign(n) + digits(Math.abs(n) / 1e6, 1);
}
export function pct(x, d = 1) {
  if (x === null || x === undefined) return "\u2014";
  return `${sign(x)}${digits(Math.abs(x) * 100, d)}%`;
}
/** Letters and digits only, so that "McDonald's" finds "Mcdonalds Corp". */
const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
/** The former name that matches a search, when the present name and tickers do not. */
export const formerly = (e, text) => (e.name && plain(e.name).includes(plain(text)) ? null
  : (e.also ?? []).find((n) => plain(n).includes(plain(text))) ?? null);
export function finds(e, text) {
  const q = plain(text);
  return plain(e.name).includes(q) || e.tickers.some((t) => plain(t).startsWith(q)) || formerly(e, text) !== null;
}
export const count = (n) => digits(n, 0);
export function day(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}
export const filingUrl = (cik, accession) =>
  `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replaceAll("-", "")}/${accession}-index.htm`;
export const factUrl = (cik, tag) =>
  `https://data.sec.gov/api/xbrl/companyconcept/CIK${String(cik).padStart(10, "0")}/us-gaap/${tag}.json`;

// ---- Page frame ----
const NAV = [["index.html", "Findings"], ["companies.html", "Companies"],
  ["compare.html", "Compare"], ["method.html", "Method"]];

export function frame(current) {
  const theme = el("button", { class: "theme", type: "button" });
  const isDark = () => {
    const set = document.documentElement.dataset.theme;
    return set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  };
  const label = () => { theme.textContent = isDark() ? "Light mode" : "Dark mode"; };
  theme.addEventListener("click", () => {
    document.documentElement.dataset.theme = isDark() ? "light" : "dark";
    try { localStorage.setItem("theme", document.documentElement.dataset.theme); } catch { /* private window */ }
    label();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", label);
  label();
  document.querySelector(".top").append(el("div", { class: "wrap" },
    el("a", { class: "brand", href: "index.html" }, "Tax Disclosure Explorer"),
    el("nav", { "aria-label": "Main" }, NAV.map(([href, text]) =>
      el("a", { href, "aria-current": href === current ? "page" : null }, text))),
    theme));
  document.querySelector("footer").append(el("div", { class: "wrap" },
    el("p", {}, "An educational model built from public SEC data. It is not investment, legal or tax advice, and it does not judge any company's tax position. ",
      "Figures are as the companies tagged them; check the source filing before relying on one."),
    el("p", {}, "A project by Nilesh K, who set the goal. Claude, an AI system, wrote the code, the text and the tests. Nilesh has not yet reviewed the tax judgments. ",
      el("a", { href: "method.html" }, "How the numbers are made")),
    el("nav", { class: "onward", "aria-label": "More projects" },
      el("a", { href: "../ai-tax-reviewer/" }, "Next project: K-1 Review Benchmark"), el("a", { href: "../" }, "All projects"))));
}

export function fail(where, error) {
  console.error(error);
  where.replaceChildren(el("p", {}, "This page could not load its data. Please reload the page."));
}
