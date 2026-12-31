// Reads the zone list and answers a tract search. Nothing here touches the page, so the
// tests can run this file on its own.
export function readList(d) {
  const tracts = new Map();
  for (const [state, county, prefix, text] of d.counties) {
    for (const t of text.split(" ")) {
      tracts.set(prefix + t.slice(0, 6), { rural: t[6] === "R", county, state: d.states[state] });
    }
  }
  return { ...d, tracts };
}

// data.tracts maps 11 digits to {rural, county, state}. data.retired holds the former
// Connecticut county codes. The IRS list uses the state's newer planning-region codes, so
// a former code can never be found there and must not be answered with "not on the list".
export function tractAnswer(text, data) {
  const typed = text.replace(/[\s.-]/g, "");
  if (!typed) return "";
  if (!/^\d{11}$/.test(typed)) return "Enter 11 digits: state, county and tract.";
  const hit = data.tracts.get(typed);
  if (hit) return `On the list: ${hit.county}, ${hit.state}. ${hit.rural ? "Wholly rural." : "Not wholly rural."}`;
  if (!data.retired.includes(typed.slice(0, 5))) return "Not on the list of zones that start January 1, 2027.";
  let answer = "This number uses a former Connecticut county code. The IRS list uses the newer "
    + "planning-region codes, so it cannot be checked as typed. Look up the address again in the "
    + "Census Bureau geocoder with the vintage Current_Current, and enter the number it gives.";
  for (const [tract, found] of data.tracts) {
    if (found.state === "Connecticut" && tract.slice(5) === typed.slice(5)) {
      answer += ` The list has a Connecticut tract with the same last six digits: ${tract}, ${found.county}.`;
    }
  }
  return answer;
}
