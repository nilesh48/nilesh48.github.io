// The questions about the investor. Both tax pages use them.
"use strict";

const Investor = (() => {
  const at = (id) => document.getElementById(id);
  const picked = (name) => document.querySelector(`input[name="${name}"]:checked`).value;

  // Reads a box, shows what is wrong with it, and returns the last good number.
  const good = new Map();
  function box(id, rules) {
    const input = at(id), problem = at(`problem-${id}`);
    const got = Format.read(input.value, rules);
    if (got.ok) good.set(id, got.value);
    input.setAttribute("aria-invalid", String(!got.ok));
    problem.textContent = got.ok ? "" : got.message;
    problem.hidden = got.ok;
    return { ok: got.ok, value: good.get(id) };
  }
  const list = (select, options) => { for (const [value, name] of options) select.add(new Option(name, value)); };

  function fill() {
    list(at("state"), Object.entries(Rates.STATES).map(([k, s]) => [k, s.name]));
    list(at("country"), Object.entries(Rates.COUNTRIES).map(([k, c]) => [k, c.name]));
    list(at("band-IN"), Rates.INDIA.bands.map((b) => [b.key, b.name]));
    list(at("band-GB"), Rates.UK.bands.map((b) => [b.key, b.name]));
  }
  function reset() {
    document.querySelector('input[name="who"][value="us"]').checked = true;
    document.querySelector('input[name="year"][value="2027"]').checked = true;
    at("status").value = "single"; at("income").value = "200,000"; at("state").value = "NYC"; at("stateRate").value = "5";
    at("country").value = "IN"; at("band-IN").value = "30"; at("band-GB").value = "higher"; at("reporting").checked = true;
    at("homeDividends").value = "0"; at("homeGains").value = "0";
  }

  // Shows only the questions and lines that matter for this investor. data-who is
  // "us", "abroad", a country, or "elsewhere" for abroad but not in India.
  function show(fund) {
    const us = picked("who") === "us", country = at("country").value;
    const matters = us ? ["us"] : ["abroad", country, country === "IN" ? "" : "elsewhere"];
    for (const part of document.querySelectorAll("[data-who]")) part.hidden = !matters.includes(part.dataset.who);
    at("field-stateRate").hidden = !us || at("state").value !== "other";
    at("field-band-IN").hidden = us || country !== "IN";
    at("field-band-GB").hidden = us || country !== "GB";
    at("field-reporting").hidden = us || country !== "GB" || fund.uk === "share";
    at("field-home").hidden = us || ["IN", "GB", "SG", "AE"].includes(country);
    return us;
  }

  // fund: what is bought, because UK reporting status matters only for funds.
  function read(fund) {
    if (show(fund)) {
      const income = box("income", { min: 0, max: 100000000, unit: "$" });
      const stateRate = at("state").value === "other" ? box("stateRate", { min: 0, max: 20, unit: "%", places: 3 }) : { ok: true, value: 0 };
      return { ok: income.ok && stateRate.ok, who: { us: true, year: Number(picked("year")), status: at("status").value, state: at("state").value, income: income.value, stateRate: stateRate.value } };
    }
    const country = at("country").value;
    const who = { us: false, country, homeDividends: 0, homeGains: 0 };
    if (country === "IN") who.band = at("band-IN").value;
    else if (country === "GB") Object.assign(who, { band: at("band-GB").value, reporting: at("reporting").checked });
    else if (!["SG", "AE"].includes(country)) {
      const d = box("homeDividends", { min: 0, max: 60, unit: "%", places: 3 }), g = box("homeGains", { min: 0, max: 60, unit: "%", places: 3 });
      who.homeDividends = d.value; who.homeGains = g.value;
      return { ok: d.ok && g.ok, who };
    }
    return { ok: true, who };
  }
  const START = { us: true, year: 2027, status: "single", state: "NYC", income: 200000, stateRate: 0 };
  return { box, picked, fill, reset, show, read, START };
})();
