"use strict";
/* How numbers are written, on the pages and in the finished text. */
const F = (() => {
  const round = (x, d = 0) => { const k = 10 ** d, r = Math.round(Math.abs(x) * k + 1e-7) / k; return x < 0 && r ? -r : r; };
  const plain = (x, d = 0) => { const r = round(x, d); return (r < 0 ? "\u2212" : "") + Math.abs(r).toLocaleString("en-US", { minimumFractionDigits: Math.max(d, 0), maximumFractionDigits: Math.max(d, 0) }); };
  const money = (x, d = 0) => { const r = round(x, d); return (r < 0 ? "\u2212$" : "$") + Math.abs(r).toLocaleString("en-US", { minimumFractionDigits: Math.max(d, 0), maximumFractionDigits: Math.max(d, 0) }); };
  const signed = (x, d = 0) => (round(x, d) > 0 ? "+" : "") + plain(x, d);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const month = (ym) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
  const day = (ymd) => `${MONTHS[+ymd.slice(5, 7) - 1]} ${+ymd.slice(8, 10)}, ${ymd.slice(0, 4)}`;
  const quarter = (ym) => `${["First", "Second", "Third", "Fourth"][(+ym.slice(5, 7) - 1) / 3]} quarter of ${ym.slice(0, 4)}`;
  return { round, plain, money, signed, month, day, quarter };
})();
