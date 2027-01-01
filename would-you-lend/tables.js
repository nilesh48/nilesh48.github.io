"use strict";
/* Words and tables that depend on a result. Used twice: by tools/build.py for the finished pages, and by the pages
   when a slider moves. So a number can never read differently in the two places. */
const T = (() => {
  const M = Model;
  const text = (x, d = 1) => x === Infinity ? "no limit" : F.plain(x, d);
  const money = (x, d = 1) => F.money(Math.abs(x) < 0.05 && d === 1 ? 0 : x, d);
  const million = (x, d = Number.isInteger(x) ? 0 : 1) => `${money(x, d)} million`;
  const times = (x, d = 2) => x === Infinity ? "none" : x > 99 ? "over 99×" : `${F.plain(x, d)}×`;
  const percent = (x, d = 0) => x === Infinity ? "no limit" : `${F.plain(x, d)}%`;

  /* rows: [name, values[], {strong, soft, note}] */
  function table(caption, heads, rows, wide = false) {
    const cell = (tag, s, name = "", extra = "") => `<${tag}${extra}${name ? ` class="${name}"` : ""}>${s}</${tag}>`;
    const body = rows.map(([name, values, o = {}]) => `<tr${o.strong ? ' class="total"' : o.soft ? ' class="soft"' : ""}>` +
      cell("th", name + (o.note ? `<small>${o.note}</small>` : ""), "", ' scope="row"') + values.map((v) => cell("td", v && v.fail !== undefined ? `<b class="fail">${v.fail}</b>` : v, "n")).join("") + "</tr>").join("");
    return `<div class="scroll"><table${wide ? ' class="wide"' : ""}><caption>${caption}</caption><thead><tr>` +
      heads.map((h, i) => cell("th", h, i ? "n" : "", ' scope="col"')).join("") + `</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  /* From sales down to the money in the bank. columns: [[name, year], ...] */
  function cash(caption, columns, wide = false) {
    const v = (f) => columns.map(([, y]) => f(y)), less = (key) => v((y) => money(-y[key]));
    return table(caption, ["Millions of dollars", ...columns.map(([name]) => name)], [
      ["Sales", v((y) => money(y.sales))],
      ["Profit before interest, tax and wear (EBITDA)", v((y) => money(y.ebitda)), { strong: true }],
      ["Income tax paid", less("tax"), { note: "Without the limit on interest: " + v((y) => money(-y.taxFree)).join(" | ") }],
      ["Equipment bought (capital expenditure)", less("equipment")],
      ["Money put into, or freed from, inventory and unpaid bills (change in working capital)", less("stock")],
      ["Cash available for the lender (CFADS)", v((y) => money(y.available)), { strong: true }],
      ["Interest", less("interest")],
      ["Scheduled repayment", less("repay")],
      ["Cash after debt service", v((y) => y.left < -0.05 ? { fail: money(y.left) } : money(y.left)), { strong: true }],
      ["Extra repayment (cash sweep)", less("extra")],
      ["Cash in the bank at the end of the year", v((y) => y.cash < -0.05 ? { fail: money(y.cash) } : money(y.cash))],
      ["Loan left at the end of the year", v((y) => money(y.debt))],
    ], wide);
  }

  /* The five tests. Each has a name, the professional name, one plain sentence, the formula and the way it breaks. */
  const TESTS = [
    { key: "leverage", name: "Debt against profit", term: "total debt to EBITDA, or leverage", plain: "How many years of profit the loan equals.", formula: "Loan at the end of the year ÷ EBITDA of the year", high: true, write: times },
    { key: "coverage", name: "Profit against interest", term: "interest coverage", plain: "How many times profit could pay the interest.", formula: "EBITDA ÷ cash interest of the year", write: times },
    { key: "fccr", name: "Fixed bills", term: "fixed charge coverage ratio, FCCR", plain: "What is left of profit after tax and equipment, against what the loan needs.", formula: "(EBITDA − equipment − income tax paid) ÷ (interest + scheduled repayment)", write: times },
    { key: "dscr", name: "All cash", term: "debt service coverage ratio, DSCR", plain: "The same, but it also counts money freed from inventory and unpaid bills.", formula: "(EBITDA − equipment − income tax paid − change in working capital) ÷ (interest + scheduled repayment)", write: times },
    { key: "ltv", name: "Loan against value", term: "loan to value, LTV", plain: "How much of the company's value the loan uses up.", formula: "Loan at the end of the year ÷ (price multiple × EBITDA of the year)", high: true, write: (x) => percent(x) },
  ];
  const fails = (t, value, line) => t.high ? value > line + 1e-9 : value < line - 1e-9;
  const breaksAt = (t, line) => `Breaks ${t.high ? "above" : "below"} ${t.write(line[t.key], t.key === "ltv" ? 0 : 2)}`;
  /* columns as above. lines: where each test breaks. */
  function tests(caption, columns, line) {
    return table(caption, ["Test", ...columns.map(([name]) => name)], TESTS.map((t) => [
      t.name, columns.map(([, y]) => { const s = t.write(y[t.key]); return fails(t, y[t.key], line[t.key]) ? { fail: `${s} ✕` } : s; }),
      { note: `${t.term}. ${breaksAt(t, line)}` },
    ]));
  }

  const bank = (years) => table("Cash in the bank at the end of each year, in millions of dollars", years.map((y) => `Year ${y.year}`).reduce((a, h) => [...a, h], [""]),
    [["Cash", years.map((y) => y.cash < -0.05 ? { fail: money(y.cash) } : money(y.cash))]]);

  /* One sentence for the sliders: when a test breaks and when the cash is gone. */
  function verdict({ broken, empty }) {
    if (broken && empty) return empty < broken ? `The cash is gone in year ${empty}. The tests rang too late, in year ${broken}.` : empty === broken ? `A test breaks and the cash runs out in the same year, year ${empty}.` : `A test breaks in year ${broken}. The cash runs out in year ${empty}.`;
    if (broken) return `A test breaks in year ${broken}. The cash never runs out.`;
    return empty ? `The cash runs out in year ${empty}, and no test warned us.` : "No test breaks, and the cash never runs out.";
  }
  return { money, million, times, percent, text, table, cash, tests, TESTS, breaksAt, fails, bank, verdict };
})();
