// The sentences on the page that quote a calculated number. Each one is built
// from the numbers Python worked out, and touches nothing on the page, so
// tests/test_browser_code.py can run it at every slider setting.

export const pct = (x, d = 1) => {
  const v = x * 100;
  if (v > 0 && v < 0.05) return "<0.1%";
  if (v < 100 && v > 99.95) return ">99.9%";
  return `${v.toFixed(d)}%`;
};
/** A share of runs: whole percent, with one decimal near 0% and 100% so a rare result never reads as "0%". */
export const share = (x) => pct(x, x < 0.1 || x > 0.9 ? 1 : 0);
export const times = (x) => (x >= 100 ? Math.round(x).toLocaleString("en-US") : x >= 10 ? x.toFixed(0) : x >= 0.1 || x === 0 ? x.toFixed(1) : x.toFixed(2));
export const capital = (x) => (x < 0.005 ? "under 0.01" : x >= 100 ? Math.round(x).toLocaleString("en-US") : x.toFixed(2));
export const n0 = (x) => x.toLocaleString("en-US");
/** "an 11%" or "a 13%": the numbers that start with a vowel sound need "an". */
const aChance = (x) => `${/^(8|11%|18%)/.test(pct(x, 0)) ? "an" : "a"} ${pct(x, 0)}`;
const timesIn100 = (x) => { const n = Math.round(x * 100); return n < 1 ? "fewer than 1 time in 100" : `${n} time${n === 1 ? "" : "s"} in 100`; };

// ---------- table tennis ----------
export const climbSay = (even, r) => (even ? "With no edge, every contest is a coin flip, and one player in 128 takes the title."
  : r.times >= 1.05 ? `In a 128-player knockout you are ${times(r.times)} times as likely to win as a player with no edge. You still ${r.title < 0.5 ? "go home without the title" : "lose"} ${timesIn100(1 - r.title)}.`
    : r.match === 0.5 ? "Your serve and return cancel out exactly, so there is no edge left."
      : r.match > 0.5 ? "Your serve and return almost cancel out, so there is hardly any edge left."
        : `Now you are the weaker player. You still win ${share(r.match)} of matches.`);
export const streakSay = (p, six, eight) => `Someone who wins ${p}% of points still has ${aChance(six)} chance of losing six in a row at least once in 100 points, and ${aChance(eight)} chance of losing eight in a row.`;
export const thousandSay = (better, lost) => `${better ? "The better player lost" : "You lost"} ${n0(lost)} of 1,000 matches. A thousand matches still leave a random wobble of up to about three percentage points either way. Press again and watch it move.`;
export const spotSay = ({ right, who, n, chance, found, played }) => `${right ? "Found it." : `It was ${who}.`} With ${n0(n)} results each, choosing the best record finds the skilled player ${share(chance)} of the time. A blind guess is right 17% of the time. You: ${found} of ${played}.`;

// ---------- the skill test. Passing it is evidence, and never proof ----------
export const testHead = (p) => `points before a ${p}% player passes the skill test 8 times in 10`;
export const testSay = (matches, at500) => `That is about ${matches} full best-of-seven matches against the same opponent. After 500 points, this player passes ${share(at500)} of the time. Passing is evidence, not proof: up to 5 in 100 players with no skill pass too.`;

// ---------- decisions. "Middle result" always means the median ----------
export function sizeSay(q, f, z, best) {
  const mid = z.path.at(-1)[1], start = `Start with 1 and risk ${f}% each time: the middle result is ${capital(mid)}`;
  if (q === 50) return `With no edge there is no good size. ${start}.`;
  if (mid >= 1.02) return `${start}. ${f > best ? "A smaller size would give a better middle result, with less danger." : f === best ? "This is the size with the fastest long-run growth, and it is still a rough ride." : "The edge has room to work."}`;
  if (mid > 0.95) return `${start}, about where it began. The edge is real, but at this size ${share(z.below)} of runs finish below the start.`;
  return `You are right ${q}% of the time, and more than half of all runs still lose. ${start}. ${share(1 - z.below)} of runs finish ahead.`;
}
export const averageSay = (z) => `The average here is ${capital(z.average)}. It is higher than the middle result because a run can gain without limit but can only lose what it has. ${share(z.beats)} of runs beat the average.`;
export const pairSay = (f, z) => `At ${f}% a time, one right and one wrong decision turn 1 into ${z.pair}. Double the size and the edge earns twice as much on average, but this shortfall becomes four times as big. That is how a size can be too large for a real edge.`;
export const ruinSay = (q, n) => (q === 50 ? "With no edge, losing everything is certain in the end, however thin the slices."
  : `The edge is the same ${q}% whichever way you cut. ${n <= 15 ? "Thick slices give bad luck a short road to zero." : "Thin slices give the edge time to work."}`);
export function costSay(q, wins, eaten, sameAs) {
  if (!wins) return eaten ? `With no edge, costs alone leave you ${eaten} wins behind.` : "No edge and no costs: the average run ends where it began.";
  const left = wins - eaten;
  if (left > 0) return `Costs take ${eaten} of them. Your ${q}% now plays like ${sameAs}%.`;
  if (left === 0) return `Costs take every one. On average, a real ${q}% edge is now worth nothing.`;
  return `Costs take all of them and ${-left} more. You are right ${q}% of the time and lose money on average.`;
}
export const groupSay = (g) => (g.group === 1 ? "Here every decision is separate, like a point in table tennis. Move the slider to tie them together."
  : `It still looks like 500 decisions. But if they move in groups of ${g.group}, only ${g.separate} are really separate, and ${g.together}% of capital is at risk at once.`);
export const runSay = (q, g, right) => `This run: ${right} right and ${500 - right} wrong. Run it again: a swing of about ${Math.round(g.swing)} either way is normal, and ${q === 50 ? "there is no edge to find." : `the whole edge is worth ${5 * (q - 50)} more right decisions than a coin flip.`}`;
