"use strict";
/* The folded parts of the page. A link to something inside one opens it first, one button opens or
   closes them all, and printing opens them all and then puts them back. */
(() => {
  const folds = [...document.querySelectorAll("details.fold")], button = document.getElementById("open-all");
  const reveal = (hash) => {
    const place = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!place) return null;
    for (let d = place.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
    return place;
  };
  // This runs before the browser's own jump, so the place is already open when it gets there.
  addEventListener("click", (e) => { const a = e.target.closest('a[href^="#"]'); if (a) reveal(a.hash); }, true);
  addEventListener("hashchange", () => reveal(location.hash)?.scrollIntoView());
  reveal(location.hash);
  const label = () => { if (button) button.textContent = folds.every((d) => d.open) ? "Close every part" : "Open every part"; };
  button?.addEventListener("click", () => { const open = !folds.every((d) => d.open); for (const d of folds) d.open = open; label(); });
  for (const d of folds) d.addEventListener("toggle", label);
  let before = null;
  addEventListener("beforeprint", () => { before = folds.map((d) => d.open); for (const d of folds) d.open = true; });
  addEventListener("afterprint", () => { folds.forEach((d, i) => { d.open = before ? before[i] : d.open; }); before = null; });
  label();
})();
