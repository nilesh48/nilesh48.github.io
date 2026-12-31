import { Match, liveChance, getJSON, live } from "./match.js";
const M = await getJSON("data/model.json");
const [LO] = M.chances, body = document.querySelector("#rows");
let all = 0, good = 0;
const f = (x) => `${(x * 100).toFixed(3)}%`;
function report(name, want, got, ok) {
  all++; good += ok;
  const r = body.insertRow(), th = document.createElement("th");
  th.scope = "row"; th.textContent = name; th.style.whiteSpace = "normal"; r.append(th);
  for (const v of [want, got, ok ? "✓ agrees" : "✗ DIFFERS"]) r.insertCell().textContent = v;
}
// 1. Random matches against the exact chance.
for (const [ps, pr, bestOf] of [[52, 52, 7], [52, 52, 5], [58, 54, 7], [60, 45, 5]]) {
  const N = 5000, exact = M.ladder[ps - LO][pr - LO][bestOf === 5 ? 1 : 3][0], t = (await live(ps))[pr];
  let won = 0, fewer = 0, points = 0;
  for (let i = 0; i < N; i++) {
    const m = new Match(M.rules, { serve: ps / 100, ret: pr / 100, bestOf });
    while (!m.over) m.next();
    won += m.youWon; points += m.points[0] + m.points[1];
    fewer += m.youWon ? m.points[0] < m.points[1] : m.points[1] < m.points[0];
  }
  const near = (x, e) => Math.abs(x / N - e) < 4.5 * Math.sqrt((e * (1 - e)) / N);
  report(`Best of ${bestOf}, ${ps}% on serve, ${pr}% on return: 5,000 matches won`, f(exact), f(won / N), near(won, exact));
  report(`The same matches: winner took fewer points`, f(t.twist[bestOf]), f(fewer / N), near(fewer, t.twist[bestOf]));
  report(`The same matches: average points in a match`, t.points[bestOf].toFixed(1), (points / N).toFixed(1), Math.abs(points / N - t.points[bestOf]) < 2);
  await new Promise((r) => setTimeout(r));
}
// The remaining checks go through every table file.
await Promise.all(Array.from({ length: M.chances[1] - LO + 1 }, (_, i) => live(LO + i)));
// 2. The live chance before the first point is the match chance, whoever serves.
let worst = 0;
for (let ps = M.chances[0]; ps <= M.chances[1]; ps++) {
  const file = await live(ps);
  for (let pr = M.chances[0]; pr <= M.chances[1]; pr++) for (const bestOf of [5, 7]) for (const first of [0, 1]) {
    const m = new Match(M.rules, { serve: 0.5, ret: 0.5, bestOf, first });
    worst = Math.max(worst, Math.abs(liveChance(m, file[pr], M.live_scale) - M.ladder[ps - LO][pr - LO][bestOf === 5 ? 1 : 3][0]));
  }
}
report("All 676 pairs of chances: live chance at 0-0 equals the match chance: largest difference", "under 0.002%", f(worst), worst < 2e-5);
// 3. Every live table is consistent: the chance now is the average of the chances after the next point.
worst = 0;
const G = (t, first, s) => (s === M.rules.won ? 1 : s === M.rules.lost ? 0 : t.g[first][s] / M.live_scale);
for (let ps = M.chances[0]; ps <= M.chances[1]; ps++) {
  const file = await live(ps);
  for (let pr = M.chances[0]; pr <= M.chances[1]; pr++) for (const first of [0, 1]) for (let s = 0; s < M.rules.ifYouWin.length; s++) {
    const p = (M.rules.server[first][s] === 0 ? ps : pr) / 100, t = file[pr];
    worst = Math.max(worst, Math.abs(G(t, first, s) - p * G(t, first, M.rules.ifYouWin[s]) - (1 - p) * G(t, first, M.rules.ifYouLose[s])));
  }
}
report("All 676 pairs: chance at each score equals the average of the next two scores: largest difference", "under 0.002%", f(worst), worst < 2e-5);
// 4. Endings add to 100%, and the winning ones to the game chance.
worst = 0;
for (let ps = M.chances[0]; ps <= M.chances[1]; ps++) {
  const file = await live(ps);
  for (let pr = M.chances[0]; pr <= M.chances[1]; pr++) {
    const s = file[pr].scores, sum = (a) => a.reduce((x, y) => x + y, 0);
    worst = Math.max(worst, Math.abs(sum(s) - 1), Math.abs(sum(s.slice(0, 11)) - M.ladder[ps - LO][pr - LO][0]));
  }
}
report("All 676 pairs: the 22 endings add up to 100%, largest difference", "under 0.002%", f(worst), worst < 2e-5);
// 5. Who serves. The order is written out from Law 2.13.3: turns of two for 20 points, then turns of one.
const LAW = "YYTTYYTTYYTTYYTTYYTTYTYTYT";
const served = (first, bestOf, wins) => {
  let i = 0, out = "";
  const m = new Match(M.rules, { serve: 0.5, ret: 0.5, bestOf, first, random: () => (wins(i++) ? 0 : 0.999) });
  while (!m.over && i < 26) { out += m.server === 0 ? "Y" : "T"; m.next(); }
  return out;
};
const level = served(0, 5, (i) => i % 2 === 0);          // points shared one each, up to 13-13
report("Serving order up to 13-13, you serving first (Y is you, T is them)", LAW, level, level === LAW);
const starts = [0, 11].map((k) => served(0, 5, () => true)[k]).join("");     // you win every point, so each game is 11 points
report("The first server changes with each game", "YT", starts, starts === "YT");
document.querySelector("#verdict").textContent = good === all ? `All ${all} checks agree.` : `${all - good} of ${all} checks differ. Please report this.`;
