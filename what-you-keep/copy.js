// Adds "Copy for Excel" under every work table that has a data-copy mark.
// Excel, Numbers and Google Sheets paste the rows as a table of real numbers.
// What the numbers assume and the disclaimer travel with them. The assumptions
// are in data-about, or in the element whose id is in data-copy.
"use strict";

const Copy = (() => {
  // A cell as a spreadsheet reads it: one line, with a plain minus sign.
  const words = (cell) => [...cell.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join(" ").replace(/\u2212/g, "-").replace(/\s+/g, " ");
  function text(table) {
    const rows = [...table.rows].map((row) => [...row.cells].map(words).join("\t"));
    const about = table.dataset.about || words(document.getElementById(table.dataset.copy));
    return [document.querySelector("h1").textContent.trim(), ...rows, about, words(document.querySelector("header .small"))].join("\n");
  }

  for (const table of document.querySelectorAll("table[data-copy]")) {
    const line = document.createElement("p"), button = document.createElement("button"), said = document.createElement("span");
    line.className = "copy";
    button.type = "button";
    button.className = "plain";
    button.textContent = "Copy for Excel";
    said.setAttribute("role", "status");
    button.addEventListener("click", async () => {
      said.textContent = "";
      try {
        await navigator.clipboard.writeText(text(table));
        said.textContent = "Copied. Paste it into a sheet.";
      } catch {
        said.textContent = "The browser did not allow it. Select the table and copy it by hand.";
      }
    });
    line.append(button, " ", said);
    (table.closest(".scroll") || table).after(line);
  }
  return { text };
})();
