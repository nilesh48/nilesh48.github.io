// Small helpers for writing results into the two tax pages.
"use strict";

const Page = (() => {
  const { money, percent } = Format;
  const at = (id) => document.getElementById(id);
  const node = (name, text, className) => { const n = document.createElement(name); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n; };
  const row = (cells, className) => { const tr = node("tr", undefined, className); tr.append(...cells); return tr; };
  const cell = (text) => node("td", text, "n");
  // names: [text, true if the column holds numbers]
  const head = (names) => { const thead = node("thead"), tr = node("tr"); for (const [name, right] of names) { const th = node("th", name, right ? "n" : ""); th.scope = "col"; tr.append(th); } thead.append(tr); return thead; };
  const label = (text, small) => { const th = node("th", text); th.scope = "row"; if (small) th.append(node("span", small, "small")); return th; };
  const body = (rows) => { const tbody = node("tbody"); tbody.append(...rows); return tbody; };

  // The bar and the list under it: where each dollar goes.
  function parts(bar, list, { drawn, rows }) {
    bar.hidden = !drawn;
    bar.replaceChildren(...rows.map((r) => { const i = node("i", undefined, `c-${r.color}`); if (drawn) i.style.setProperty("flex-basis", `calc(${r.share}% - 2px)`); return i; }));
    list.replaceChildren(...rows.map((r) => {
      const li = node("li", undefined, `c-${r.color}`);
      li.append(node("span", r.name), node("b", money(r.amount)), node("span", r.share === null ? "" : percent(r.share, 0), "share"));
      return li;
    }));
  }

  // One row of a comparison: a name, a bar made of parts from 0 to 1, and a number.
  function barRow(name, parts, text, small, you) {
    const bar = node("div", undefined, "bar"), drawn = node("td"), number = cell(text);
    for (const [color, size] of parts) { const i = node("i", undefined, `c-${color}`); i.style.setProperty("width", `${Math.max(0, size) * 100}%`); bar.append(i); }
    bar.setAttribute("aria-hidden", "true");
    drawn.append(bar);
    if (small) number.append(node("span", ` ${small}`, "small"));
    return row([label(name), drawn, number], you ? "you" : "");
  }

  // Two tax returns side by side, or one column for people abroad.
  function paper(table, who, lines) {
    const rows = lines.map((l) => {
      const name = label(l.label);
      if (l.law) name.append(node("span", l.law, "law"));
      return row(who.us ? [name, cell(money(l.without)), cell(money(l.with)), cell(money(l.with - l.without))] : [name, cell(money(l.with))], l.sum ? "sum" : "");
    });
    table.replaceChildren(head(who.us ? [["Line"], ["Without it", 1], ["With it", 1], ["Difference", 1]] : [["Line"], ["Amount", 1]]), body(rows));
  }
  function notes(list, texts) {
    list.hidden = texts.length === 0;
    list.replaceChildren(...texts.map((text) => node("li", text)));
  }
  return { at, node, row, cell, head, label, body, parts, barRow, paper, notes };
})();
