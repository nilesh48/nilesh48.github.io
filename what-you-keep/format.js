// Reads what a visitor types and writes numbers the way the pages show them.
"use strict";

const Format = (() => {
  const MINUS = "\u2212";
  const sign = (text) => text.replace("-", MINUS);
  const group = (n, places) => n.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
  // -0.2 rounds to "-0". A visitor should never see that.
  const round = (n, places) => { const r = Number(n.toFixed(places)); return r === 0 ? 0 : r; };

  // $1,234 or, with places = 2, $1,234.50
  function money(n, places = 0) {
    const r = round(n, places);
    return (r < 0 ? MINUS : "") + "$" + group(Math.abs(r), places);
  }
  // 7.3%. Give the number in percent, not as a fraction.
  const percent = (n, places = 1) => sign(group(round(n, places), places)) + "%";
  const number = (n, places = 0) => sign(group(round(n, places), places));
  const times = (n, places = 2) => sign(group(round(n, places), places)) + "\u00d7";

  // Reads one box. Returns { ok: true, value } or { ok: false, message }.
  // It never moves a number into range: what it cannot use, it refuses.
  function read(text, { min = -Infinity, max = Infinity, places = 2, unit = "" } = {}) {
    const say = (n) => (unit === "$" ? money(n) : number(n) + (unit === "%" ? "%" : ""));
    const range = Number.isFinite(min) && Number.isFinite(max) ? `Enter a number from ${say(min)} to ${say(max)}.` : "Enter a number.";
    const typed = String(text).trim().replace(/[\u2212\u2013]/g, "-").replace(/^(-?)\$\s*/, "$1").replace(/\s*%$/, "").replace(/\s/g, "");
    if (!/^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d*)?$/.test(typed) || !/\d/.test(typed)) return { ok: false, message: range };
    const value = Number(typed.replace(/,/g, ""));
    if (!(value >= min && value <= max)) return { ok: false, message: range };
    const decimals = (typed.split(".")[1] || "").replace(/0+$/, "").length;
    if (decimals > places) return { ok: false, message: places === 0 ? "Use a whole number." : `Use at most ${places} decimal place${places === 1 ? "" : "s"}.` };
    return { ok: true, value: value + 0 };
  }

  return { money, percent, number, times, read };
})();
