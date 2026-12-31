// Shared by every page: small helpers, loading the data, and the "last updated" line.

export const DAY = 86400000;
export const $ = (selector, root = document) => root.querySelector(selector);

// Build an element. Text always goes in as text, never as HTML, because titles
// and summaries come from outside this site.
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function out(url, text) {
  return el("a", { href: url, target: "_blank", rel: "noopener" }, text, el("span", { class: "visually-hidden" }, " (opens in a new tab)"));
}

// Dates in the data are plain calendar dates such as 2027-01-19. They are
// printed in UTC so that no visitor sees them shifted by a day.
const formats = {};
export function showDate(iso, style = "long") {
  const options = {
    long: { month: "long", day: "numeric", year: "numeric" },
    full: { weekday: "long", month: "long", day: "numeric", year: "numeric" },
    short: { month: "short", day: "numeric" },
    medium: { month: "short", day: "numeric", year: "numeric" },
  }[style];
  formats[style] ||= new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  return formats[style].format(new Date(iso + "T00:00:00Z"));
}

const easternParts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const easternDate = (ms) => easternParts.format(new Date(ms));
export const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

export function howFar(days) {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export const count = (number, one, many = one + "s") => `${number} ${number === 1 ? one : many}`;

const showMoment = (iso) => new Intl.DateTimeFormat("en-US", {
  month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "America/New_York", timeZoneName: "short",
}).format(new Date(iso));

async function read(path) {
  const answer = await fetch(path, { cache: "no-cache" });
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return answer.json();
}

export async function load() {
  try {
    const [data, status] = await Promise.all([read("data/radar.json"), read("data/status.json")]);
    showFreshness(data, status);
    return data;
  } catch (error) {
    const place = $("#notice");
    place.hidden = false;
    place.replaceChildren(
      el("strong", {}, "The radar data did not load."),
      "Reload the page to try again. Until then, use the ",
      out("https://www.federalregister.gov/agencies/internal-revenue-service", "Federal Register"), " and the ",
      out("https://www.irs.gov/irb", "Internal Revenue Bulletin"), " directly.");
    $("#freshness").textContent = "Data not loaded";
    console.warn(error);
    return null;
  }
}

function showFreshness(data, status) {
  const age = (Date.now() - Date.parse(status.last_success)) / 3600000;
  $("#freshness").textContent = `Last updated ${showMoment(status.last_success)}`;
  const failing = Object.values(status.sources).filter((source) => source.error);
  if (status.ok && age <= data.stale_after_hours) return;
  const place = $("#notice");
  place.hidden = false;
  const lines = [el("strong", {}, "This radar is out of date.")];
  if (failing.length) {
    lines.push(`The latest attempt, ${showMoment(status.last_attempt)}, could not read the ${failing.map((source) => source.name).join(" and the ")}. `);
    for (const source of failing) lines.push(source.last_success ? `What you see from the ${source.name} is from ${showMoment(source.last_success)}. ` : `Nothing from the ${source.name} has been read yet. `);
  } else if (!status.ok) lines.push(`The latest attempt, ${showMoment(status.last_attempt)}, did not pass the checks, so the data from ${showMoment(status.last_success)} stayed in place. `);
  else lines.push(`The last complete update was ${showMoment(status.last_success)}. `);
  lines.push("Newer rules and changed deadlines may be missing. Check the official documents before relying on a date.");
  place.replaceChildren(...lines);
}

// The three marks. Shape and colour always go together, so neither is needed alone.
export function markPath(type, size) {
  const s = size;
  if (type === "comments" || type === "hearing") return `M0 ${-s * 1.15}L${s * 1.1} ${s * 0.8}H${-s * 1.1}Z`;
  if (type === "effective") return `M${-s * 0.9} ${-s * 0.9}H${s * 0.9}V${s * 0.9}H${-s * 0.9}Z`;
  return `M${-s} 0A${s} ${s} 0 1 0 ${s} 0A${s} ${s} 0 1 0 ${-s} 0Z`;
}

export function markIcon(type) {
  return svg("svg", { viewBox: "-8 -8 16 16", "aria-hidden": "true" }, svg("path", { d: markPath(type, 6), class: `c-${type}` }));
}
