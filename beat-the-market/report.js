"use strict";
/* The one picture of the fund review, and the print button. */
(() => {
  const f = Model.fund({ growth: Model.growthFor(0.15, 10), years: 10 });
  Page.draw(() => Pictures.cash(document.getElementById("chart"), { plain: Pictures.byYear(f), says: "Payments by year. Money goes in during years 1 to 5 and comes back in years 6 to 10. The last bar is the value still owned." }));
  document.getElementById("print").addEventListener("click", () => print());
})();
