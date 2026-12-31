// Small helpers. Text always goes in as text, never as HTML.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) if (value !== "") node.setAttribute(name, value);
  node.append(...children.filter((c) => c !== ""));
  return node;
}

export function svg(tag, attrs = {}, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const minus = (n, text) => (n < 0 ? "\u2212" : "") + "$" + text;

export const usd = (value) => minus(Math.round(Number(value)), whole.format(Math.abs(Number(value))));
export const usd2 = (value) => minus(Number(value), exact.format(Math.abs(Number(value))));
export const signed = (value) => (Math.round(Number(value)) > 0 ? "+" : "") + usd(value);

export function compact(value) {
  const n = Math.abs(value);
  const trim = (x) => String(Number(x.toFixed(2)));
  const text = n >= 1e9 ? trim(n / 1e9) + "B" : n >= 1e6 ? trim(n / 1e6) + "M"
    : n >= 1e4 ? trim(n / 1e3) + "K" : whole.format(n);
  return (value < 0 ? "\u2212" : "") + "$" + text;
}
