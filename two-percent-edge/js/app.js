import { Arena } from "./arena.js";
import { Chart, linear, log, yAxis, xAxis, line, band, reference, column, table, el } from "./charts.js";
import { paint } from "./numerals.js";
import { Match, liveChance, getJSON, live, decisions } from "./match.js";
import * as words from "./words.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const M = await getJSON("data/model.json");
const [LO] = M.chances;

// ---------- words and numbers ----------
const { pct, share, capital, n0 } = words;
const set = (k, v) => $$(`[data-v="${k}"]`).forEach((e) => { if (e.textContent !== v) e.textContent = v; });
const num = (k, v) => $$(`[data-num-v="${k}"]`).forEach((e) => paint(e, v));
$$("[data-num]").forEach((e) => paint(e, e.dataset.num, 12));

const S = { ps: 52, pr: 52, len: 7, first: 0, q: 52, f: 2, c: 2, g: 0, slices: 1 };
const ladder = (ps = S.ps, pr = S.pr) => {
  const r = M.ladder[ps - LO][pr - LO];
  const five = S.len === 5;
  return { game: r[0], match: r[five ? 1 : 3][0], title: r[five ? 1 : 3][6], times: r[five ? 2 : 4], match7: r[3][0] };
};
const middle = () => (S.ps + S.pr) / 2;
const visible = (node, fn) => new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); fn(); } }, { rootMargin: "200px" }).observe(node);

// ---------- theme ----------
const themeButton = $("[data-theme-button]");
const isDark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
const recolor = [];
const themed = () => { const t = isDark() ? "Light mode" : "Dark mode"; $(".long", themeButton).textContent = t; themeButton.setAttribute("aria-label", t); recolor.forEach((f) => f()); };
themeButton.addEventListener("click", () => {
  const t = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("theme", t); } catch { /* private window */ }
  themed();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", themed);

// ---------- the match ----------
const arena = new Arena($("#arena"), { reduced: calm.matches });
calm.addEventListener("change", () => { arena.reduced = calm.matches; arena.kick(); });
recolor.push(() => arena.colors());
const say = $("#say");
const bPoint = $("#b-point"), bGame = $("#b-game"), bMatch = $("#b-match"), bNew = $("#b-new");
let match, tables, track, run = 0, busy = false;

const liveChart = new Chart($("#c-live"), (p, o) => {
  const pts = o.track || [[0, 0.5]];
  const n = Math.max(40, pts.length * 1.08);
  const x = linear(0, n, p.x0, p.x1), y = linear(0, 1, p.y0, p.y1);
  yAxis(p, y, [0, 0.5, 1], (v) => `${v * 100}%`);
  const step = n > 120 ? 40 : 20;
  const ticks = []; for (let t = 0; t <= n; t += step) ticks.push(t);
  xAxis(p, x, ticks, (v) => v, "Points played");
  const q = pts.map((v, i) => [x(i), y(v[0])]);
  for (const g of o.breaks || []) el("line", { x1: x(g), x2: x(g), y1: p.y1, y2: p.y0, class: "grid" }, p.svg);
  if (q.length > 1) line(p, q, "you");
  const e = q.at(-1);
  el("circle", { cx: e[0], cy: e[1], r: 5, class: "dot you" }, p.svg);
  pts.forEach((v, i) => p.stops.push({ x: q[i][0], dots: [{ y: q[i][1], c: "you" }],
    title: i ? `After ${i} point${i > 1 ? "s" : ""}` : "Before the match", rows: [["Games", v[1]], ["This game", v[2]], ["Your chance", pct(v[0])]] }));
}, { height: 170, margin: { t: 12, b: 38 }, label: "Line chart of your chance of winning the match after each point" });

const names = ["You", "Your opponent"];
function board(flip) {
  const s = match.score, g = match.games;
  [0, 1].forEach((i) => {
    const f = $(`[data-flip="${i}"]`), v = String(s[i]);
    if (f.textContent !== v) {
      f.textContent = v;
      if (flip && !calm.matches) { f.classList.remove("turn"); void f.offsetWidth; f.classList.add("turn"); }
    }
    $(`[data-games="${i}"]`).textContent = g[i];
    $(`[data-serve="${i}"]`).classList.toggle("on", !match.over && match.server === i);
  });
}
function record() {
  track.push([liveChance(match, tables, M.live_scale), `${match.games[0]}-${match.games[1]}`, `${match.score[0]}-${match.score[1]}`]);
}
const drawLive = () => {
  liveChart.update({ track, breaks: track.breaks });
  set("live-now", pct(track.at(-1)[0]));
};
async function fresh(message) {
  const id = ++run;
  arena.skip(); arena.clear();
  const t = (await live(S.ps))[S.pr];
  if (id !== run) return;
  tables = t; busy = false;
  match = new Match(M.rules, { serve: S.ps / 100, ret: S.pr / 100, bestOf: S.len });
  track = [[liveChance(match, tables, M.live_scale), "0-0", "0-0"]]; track.breaks = [];
  board(); drawLive(); buttons();
  bPoint.textContent = "Serve the first point";
  say.textContent = message || `Best of ${S.len === 7 ? "seven" : "five"} games. First to 11, two clear points needed.`;
}
function buttons() {
  const done = match.over;
  bPoint.hidden = bGame.hidden = bMatch.hidden = done;
  bNew.hidden = !done;
  bPoint.classList.toggle("go", !done); bNew.classList.toggle("go", done);
}
function step() {
  const r = match.next();
  record();
  if (r.gameEnd) track.breaks.push(track.length - 1);
  return r;
}
function ending() {
  const [a, b] = match.points, total = a + b, won = match.youWon;
  const t = `${won ? "You win" : "You lose"} ${match.games.join("-")}. You took ${a} of ${total} points, or ${((a / total) * 100).toFixed(1)}%.`;
  const mine = won ? a : b, theirs = won ? b : a;
  if (mine < theirs) return `${t} The winner won fewer points! That happens in ${pct(tables.twist[S.len])} of matches like this.`;
  if (mine === theirs) return `${t} Exactly half each, and somebody still had to lose.`;
  return `${t} The chance of winning this match was ${pct(track[0][0])} before it began.`;
}
async function onePoint() {
  if (busy) { arena.skip(); return; }
  busy = true;
  const id = run, server = match.server;
  const r = step();
  bPoint.textContent = "Next point";
  await arena.play({ server: server === 0 ? -1 : 1, youWin: r.youWin, rate: 0.95, strokes: 4 });
  if (id !== run) return;
  board(true); drawLive();
  say.textContent = match.over ? ending()
    : r.gameEnd ? `${names[r.youWin ? 0 : 1]} won the game ${Math.max(...match.score)}-${Math.min(...match.score)}. Games: ${match.games.join("-")}.`
      : `${names[r.youWin ? 0 : 1]} won the point. ${match.score.join("-")}.`;
  buttons();
  busy = false;
}
async function rush(whole) {
  if (busy) arena.skip();
  await null;
  busy = true;
  const id = run, start = match.games[0] + match.games[1];
  [bPoint, bGame, bMatch].forEach((b) => (b.disabled = true));
  say.textContent = whole ? "Playing the rest of the match." : "Playing the rest of the game.";
  const finished = () => match.over || (!whole && match.games[0] + match.games[1] > start);
  if (calm.matches) while (!finished()) { const s = match.server; const r = step(); arena.streak({ server: s ? 1 : -1, youWin: r.youWin }); }
  else {
    const gap = whole ? 62 : 150;
    let next = performance.now();
    while (!finished() && id === run) {
      if (document.hidden) { while (!finished()) step(); break; }
      const now = await new Promise(requestAnimationFrame);
      if (now < next) continue;
      next = Math.max(next, now - 400);
      while (now >= next && !finished()) {            // on a slow screen, several points share a frame
        const s = match.server, r = step();
        arena.streak({ server: s ? 1 : -1, youWin: r.youWin });
        next = r.gameEnd && whole ? now + 260 : next + gap;
      }
      board(); drawLive();
    }
  }
  [bPoint, bGame, bMatch].forEach((b) => (b.disabled = false));
  if (id !== run) return;
  board(); drawLive(); buttons(); busy = false;
  say.textContent = match.over ? ending()
    : `Game over, ${match.score.join("-")}. Games: ${match.games.join("-")}.`;
  bPoint.textContent = "Next point";
  (match.over ? bNew : bPoint).focus({ preventScroll: true });
}
bPoint.onclick = onePoint;
bGame.onclick = () => rush(false);
bMatch.onclick = () => rush(true);
bNew.onclick = () => { fresh(); bPoint.focus({ preventScroll: true }); };

// ---------- chapter 1 ----------
const climb = new Chart($("#c-climb"), (p) => {
  const [a, b] = M.chances, x = linear(a, b, p.x0, p.x1), y = linear(0, 1, p.y0, p.y1);
  yAxis(p, y, [0, 0.25, 0.5, 0.75, 1], (v) => `${v * 100}%`);
  xAxis(p, x, [40, 45, 50, 55, 60, 65], (v) => `${v}%`, "Your chance of winning each point");
  el("line", { x1: x(50), x2: x(50), y1: p.y1, y2: p.y0, class: "grid" }, p.svg);
  const rows = [];
  for (let v = a; v <= b; v++) rows.push([v, ladder(v, v)]);
  [["game", "r1"], ["match", "r2"], ["title", "r3"]].forEach(([k, c]) => line(p, rows.map(([v, r]) => [x(v), y(r[k])]), c));
  const now = ladder(), at = x(middle());
  el("line", { x1: at, x2: at, y1: p.y1, y2: p.y0, class: "cross" }, p.svg);
  ["game", "match", "title"].forEach((k) => el("circle", { cx: at, cy: y(now[k]), r: 5.5, class: "dot you" }, p.svg));
  rows.forEach(([v, r]) => p.stops.push({ x: x(v), title: `${v}% of points`,
    dots: [{ y: y(r.game), c: "r1" }, { y: y(r.match), c: "r2" }, { y: y(r.title), c: "r3" }],
    rows: [["Game", pct(r.game), "r1"], ["Match", pct(r.match), "r2"], ["Knockout", pct(r.title), "r3"]] }));
  table($("#c-climb").parentElement, "Same chance on serve and on return", ["Points", "Game", "Match", "128-player knockout"],
    rows.map(([v, r]) => [`${v}%`, pct(r.game), pct(r.match), pct(r.title)]));
}, { label: "Line chart. As the chance of winning a point rises from 40% to 65%, the chances for a game, a match and a knockout rise more and more steeply.", margin: { t: 18 } });

const scores = new Chart($("#c-scores"), (p, o) => {
  if (!o.data) return;
  const keys = M.score_keys, max = Math.max(...o.data), top = Math.ceil(max * 20) / 20 || 0.05;
  const y = linear(0, top, p.y0, p.y1), w = (p.x1 - p.x0) / keys.length;
  const ticks = []; for (let t = 0; t <= top + 1e-9; t += top > 0.3 ? 0.1 : 0.05) ticks.push(t);
  yAxis(p, y, ticks, (v) => `${Math.round(v * 100)}%`);
  const nice = (k) => (k === "deuce-win" ? "Win after 10-10" : k === "deuce-loss" ? "Lose after 10-10" : k);
  keys.forEach((k, i) => {
    const cx = p.x0 + w * (i + 0.5), won = i < 11;
    column(p, cx - Math.min(24, w - 2) / 2, y(o.data[i]), Math.min(24, w - 2), won ? "you" : "them");
    if ([0, 5, 16, 21].includes(i)) el("text", { x: cx, y: p.y0 + 18, class: "tick mid" }, p.svg, k);
    if (i === 10) el("text", { x: cx + w / 2, y: p.y0 + 18, class: "tick mid" }, p.svg, "10-10");
    p.stops.push({ x: cx, y: y(o.data[i]), band: w, title: nice(k), rows: [["Chance", pct(o.data[i], 2), won ? "you" : "them"]] });
  });
  table($("#c-scores").parentElement, "Chance of each way a game can end", ["Final score", "Chance"], [...keys.map((k, i) => [nice(k), pct(o.data[i], 2)]), ["Total", pct(o.data.reduce((s, v) => s + v, 0), 2)]]);
}, { height: 250, margin: { b: 28, t: 16 }, label: "Column chart of the chance of each final score in a game" });

new Chart($("#c-real"), (p) => {
  const R = M.real.players, x = linear(38, 58, p.x0, p.x1), y = linear(0, 10, p.y0, p.y1);
  yAxis(p, y, [0, 2, 4, 6, 8, 10], (v) => v, "Matches won out of 10");
  xAxis(p, x, [40, 45, 50, 55], (v) => `${v}%`, "Estimated share of points won");
  el("line", { x1: x(50), x2: x(50), y1: p.y1, y2: p.y0, class: "grid" }, p.svg);
  for (const r of R) {
    el("circle", { cx: x(r.share), cy: y(r.won), r: 6, class: "dot r2" }, p.svg);
    p.stops.push({ x: x(r.share), y: y(r.won), r: 6, title: `Player ${r.name}: won ${r.won}, lost ${r.lost}`,
      rows: [["Share of points", `${r.share.toFixed(1)}%`], ["On serve", `${r.serve.toFixed(1)}%`], ["On return", `${r.return.toFixed(1)}%`], ["Games", `${r.games_won}-${r.games_lost}`]] });
  }
  const best = R.find((r) => r.won === 10), last = R.find((r) => r.won === 0);
  el("text", { x: x(best.share) - 12, y: y(10) + 5, class: "lab end halo-text" }, p.svg, `Won all 10: ${best.share.toFixed(1)}%`);
  el("text", { x: x(last.share) + 12, y: y(0) - 8, class: "lab halo-text" }, p.svg, `Lost all 10: ${last.share.toFixed(1)}%`);
  table($("#c-real").parentElement, "Estimates by Ley, Dominicy and Bruneel (2017), tables 3.5 and 3.6", ["Player", "Share", "Serve", "Return", "Matches", "Games"],
    R.map((r) => [r.name, `${r.share.toFixed(1)}%`, `${r.serve.toFixed(1)}%`, `${r.return.toFixed(1)}%`, `${r.won}-${r.lost}`, `${r.games_won}-${r.games_lost}`]));
}, { height: 330, margin: { t: 30, r: 20 }, label: "Dot chart of 11 real club players. Share of points runs from 40% to 57%. Matches won runs from 0 to 10." });
set("real-game", pct(M.real.top_model_game));

async function chapterOne() {
  const r = ladder(), even = S.ps === 50 && S.pr === 50;
  set("ps", `${S.ps}%`); set("pr", `${S.pr}%`); set("len", S.len === 7 ? "best-of-seven" : "best-of-five");
  num("points", `${middle() % 1 ? middle().toFixed(1) : middle()}%`); num("game", pct(r.game)); num("match", pct(r.match)); num("title", pct(r.title));
  set("climb-say", words.climbSay(even, r));
  climb.render();
  const id = `${S.ps}/${S.pr}`;
  const t = (await live(S.ps))[S.pr];
  if (id !== `${S.ps}/${S.pr}`) return;
  scores.update({ data: t.scores });
  const total = t.scores.reduce((a, b) => a + b, 0), wins = t.scores.slice(0, 11).reduce((a, b) => a + b, 0);
  set("scores-tie", `All 22 endings add up to ${(total * 100).toFixed(2)}%. The winning ones add up to ${pct(wins, 2)}, the same as the game chance above.`);
  set("deuce", pct(t.g[0][120] / M.live_scale, 2));
  toss(t);
  set("twist-say", `In ${pct(t.twist[S.len])} of matches like this one, the winner of the match wins fewer points than the loser. It matters which points you win, not only how many.`);
  $("[data-v=exact-share]").textContent = pct(r.match, 2);
}
function toss(t) {
  num("toss", pct(t.g[S.first][M.rules.start] / M.live_scale, 2));
  set("toss-say", `Your chance of winning the game with ${S.first ? "your opponent" : "you"} serving first. Switch, and it does not move by even one decimal. The first 20 points hold ten serves each, and after 10-10 the serves come in pairs. Serving first is worth nothing.`);
}

// ---------- chapter 2 ----------
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function canvas(c) {
  const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(r.width * d) || c.height !== Math.round(r.height * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
  const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, r.width, r.height);
  return [x, r.width, r.height];
}
const dots = { data: [], shown: 0 };
function drawDots() {
  const c = $("#dots"), [x, w, h] = canvas(c), N = 1000;
  let cols = Math.ceil(Math.sqrt((N * w) / h)); while (Math.ceil(N / cols) * (w / cols) > h) cols++;
  const s = w / cols, r = s * 0.37, [you, them, rule] = [css("--you"), css("--them"), css("--rule")];
  for (let i = 0; i < N; i++) {
    const cx = (i % cols) * s + s / 2, cy = Math.floor(i / cols) * s + s / 2;
    x.beginPath(); x.arc(cx, cy, i < dots.shown ? r : r * 0.4, 0, 7);
    x.fillStyle = i < dots.shown ? (dots.data[i] ? you : them) : rule; x.fill();
  }
}
recolor.push(drawDots);
new ResizeObserver(drawDots).observe($("#dots"));
$("#b-thousand").onclick = async () => {
  const b = $("#b-thousand"), len = S.len;
  b.disabled = true;
  dots.data = Array.from({ length: 1000 }, () => {
    const m = new Match(M.rules, { serve: S.ps / 100, ret: S.pr / 100, bestOf: len });
    while (!m.over) m.next();
    return m.youWon;
  });
  const start = performance.now();
  dots.shown = calm.matches ? 1000 : 0;
  const label = (n) => pct(dots.data.slice(0, n).filter(Boolean).length / n, 1);
  while (dots.shown < 1000) {
    const now = await new Promise(requestAnimationFrame);
    dots.shown = Math.min(1000, Math.max(1, Math.round(1000 * (Math.max(0, now - start) / 2200) ** 1.6)));
    drawDots(); set("sim-share", label(dots.shown));
  }
  drawDots(); set("sim-share", label(1000));
  const upset = dots.data.filter((v) => !v).length, better = middle() > 50;
  set("sim-say", words.thousandSay(better, upset));
  b.disabled = false; b.textContent = "Play another 1,000";
};

const luckP = () => Math.min(60, Math.max(50, Math.round(middle())));
const streak = new Chart($("#c-streak"), (p) => {
  const L = M.luck, d = L.streak[luckP()], y = linear(0, 1, p.y0, p.y1), w = (p.x1 - p.x0) / d.length;
  yAxis(p, y, [0, 0.25, 0.5, 0.75, 1], (v) => `${v * 100}%`);
  d.forEach((v, i) => {
    const cx = p.x0 + w * (i + 0.5), bw = Math.min(24, w - 2);
    column(p, cx - bw / 2, y(v), bw, L.streak_k[i] === 6 ? "r3" : "r1");
    el("text", { x: cx, y: p.y0 + 18, class: "tick mid" }, p.svg, L.streak_k[i]);
    if (L.streak_k[i] === 6) el("text", { x: cx, y: y(v) - 8, class: "lab mid" }, p.svg, pct(v, 0));
    p.stops.push({ x: cx, y: y(v), band: w, title: `${L.streak_k[i]} or more losses in a row`, rows: [["Chance in 100 points", pct(v)]] });
  });
  el("text", { x: (p.x0 + p.x1) / 2, y: p.height - 4, class: "axis mid" }, p.svg, "Losses in a row, or more");
  table($("#c-streak").parentElement, `Chance of at least one such streak in 100 points at ${luckP()}%`, ["Losses in a row", "Chance"], d.map((v, i) => [L.streak_k[i], pct(v)]));
}, { height: 280, label: "Column chart of the chance of losing streaks of different lengths within 100 points" });
function chapterTwo() {
  const p = luckP(), at = (k) => M.luck.streak[p][k - 3];
  set("luck-p", `${p}%`);
  set("streak-say", words.streakSay(p, at(6), at(8)));
  streak.render();
}

// ---------- chapter 3 ----------
const spot = { n: 1, p: 52, played: 0, found: 0 };
function deal() {
  const L = M.luck, n = L.spot_n[spot.n];
  spot.who = Math.floor(Math.random() * 6); spot.done = false;
  spot.sets = Array.from({ length: 6 }, (_, k) => {
    let lead = 0, wins = 0; const path = [0];
    for (let i = 0; i < n; i++) { const w = Math.random() < (k === spot.who ? spot.p / 100 : 0.5); lead += w ? 1 : -1; wins += w; path.push(lead); }
    return { path, wins };
  });
  const reach = Math.max(4, ...spot.sets.flatMap((s) => s.path.map(Math.abs)));
  $("#records").replaceChildren(...spot.sets.map((s, k) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "record";
    const name = "ABCDEF"[k];
    const W = 280, H = 84, x = (i) => (i / n) * W, y = (v) => H / 2 - (v / reach) * (H / 2 - 4);
    const stepBy = Math.max(1, Math.floor(n / 280)), pts = s.path.map((v, i) => [x(i), y(v)]).filter((_, i) => i % stepBy === 0 || i === n);
    b.innerHTML = `<span class="record-head"><b>${name}</b><span>${n0(s.wins)} wins of ${n0(n)}</span></span>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="grid" vector-effect="non-scaling-stroke"/><path class="line soft" vector-effect="non-scaling-stroke" d="${pts.map(([a, c], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${c.toFixed(1)}`).join("")}"/></svg><span class="verdict">&nbsp;</span>`;
    b.onclick = () => choose(k);
    return b;
  }));
  $("#spot-say").textContent = "Each line goes up for a win and down for a loss. Pick one.";
}
function choose(k) {
  if (spot.done) return;
  spot.done = true; spot.played++;
  const right = k === spot.who; spot.found += right;
  const cards = $$(".record");
  cards.forEach((c, i) => {
    c.disabled = true;
    c.classList.toggle("skilled", i === spot.who); c.classList.toggle("chosen", i === k);
    $(".line", c).classList.replace("soft", i === spot.who ? "you" : "soft");
    $(".verdict", c).textContent = i === spot.who ? `The skilled one (${spot.p}%)${right ? ", and your pick" : ""}` : i === k ? "Your pick: a coin flip" : "Coin flips";
  });
  const n = M.luck.spot_n[spot.n], chance = M.luck.spot[spot.p][spot.n];
  $("#spot-say").textContent = words.spotSay({ right, who: "ABCDEF"[spot.who], n, chance, found: spot.found, played: spot.played });
}
$("#b-again").onclick = deal;
$$("[name=spotn]").forEach((r) => (r.onchange = () => { spot.n = +r.value; spot.played = spot.found = 0; deal(); }));
$$("[name=spotp]").forEach((r) => (r.onchange = () => { spot.p = +r.value; spot.played = spot.found = 0; deal(); chapterThree(); }));

const power = new Chart($("#c-power"), (p) => {
  const L = M.luck, ns = L.power_n, x = log(ns[0], ns.at(-1), p.x0, p.x1), y = linear(0, 1, p.y0, p.y1);
  yAxis(p, y, [0, 0.25, 0.5, 0.75, 1], (v) => `${v * 100}%`);
  xAxis(p, x, p.small ? [100, 1000, 10000] : [50, 100, 400, 1000, 4000, 10000], n0, "Points on record (each step right multiplies)");
  reference(p, y(0.8), "80%", "start");
  const d = L.power[spot.p];
  line(p, ns.map((n, i) => [x(n), y(d[i])]), "r3");
  const need = L.prove[spot.p];
  el("circle", { cx: x(need), cy: y(0.8), r: 6, class: "dot r3" }, p.svg);
  el("text", { x: x(need) - 12, y: y(0.8) - 12, class: "lab end halo-text" }, p.svg, `${n0(need)} points`);
  ns.forEach((n, i) => p.stops.push({ x: x(n), title: `${n0(n)} points`, dots: [{ y: y(d[i]), c: "r3" }], rows: [["Chance of passing", pct(d[i], 0), "r3"]] }));
  table($("#c-power").parentElement, `Chance that a ${spot.p}% player passes the test`, ["Points", "Chance"], ns.map((n, i) => [n0(n), pct(d[i])]));
}, { height: 300, margin: { t: 20 }, label: "Line chart of the chance of passing the skill test as the number of points grows" });
function chapterThree() {
  const L = M.luck, n = L.prove[spot.p], m = L.prove_matches[spot.p];
  set("spotp", `${spot.p}%`);
  num("prove", n0(n));
  set("prove-head", words.testHead(spot.p));
  set("prove-say", words.testSay(m, L.pass_500[spot.p]));
  power.render();
}

// Three sliders move through a list, so the number they hold is not the number they mean.
const spoken = (id, text) => $(id).setAttribute("aria-valuetext", text);

// ---------- chapters 4 to 6 ----------
let D;
const hump = new Chart($("#c-hump"), (p) => {
  if (!D) return;
  const mid = D.sizes.map((s) => s.path.at(-1)[1]), x = linear(0, 25, p.x0, p.x1);
  const top = Math.max(1.5, ...mid) * 1.08, y = linear(0, top, p.y0, p.y1);
  const s = top > 8 ? 4 : top > 4 ? 2 : top > 2 ? 1 : 0.5, ticks = []; for (let t = 0; t <= top; t += s) ticks.push(t);
  yAxis(p, y, ticks, (v) => v);
  xAxis(p, x, [0, 5, 10, 15, 20, 25], (v) => `${v}%`, "Share of capital at risk each time");
  reference(p, y(1), "1 = the start");
  line(p, [[x(0), y(1)], ...mid.map((v, i) => [x(i + 1), y(v)])], "r2");
  el("circle", { cx: x(S.f), cy: y(mid[S.f - 1]), r: 6.5, class: "dot you" }, p.svg);
  mid.forEach((v, i) => p.stops.push({ x: x(i + 1), title: `${i + 1}% at risk`, dots: [{ y: y(v), c: "r2" }], rows: [["Middle result", capital(v), "r2"], ["Below the start", share(D.sizes[i].below)], ["Ever at half", share(D.sizes[i].half)]] }));
  table($("#c-hump").parentElement, `After 500 decisions at ${S.q}%, starting from 1`, ["Size", "Middle result", "Average result", "Below the start", "Ever at half"],
    D.sizes.map((z, i) => [`${i + 1}%`, capital(mid[i]), capital(z.average), pct(z.below), pct(z.half)]));
}, { height: 290, margin: { t: 18 }, label: "Line chart. The middle result rises with size, peaks, then falls below the start." });
const fan = new Chart($("#c-fan"), (p) => {
  if (!D) return;
  const z = D.sizes[S.f - 1], floor = 0.01, x = linear(0, 500, p.x0, p.x1), y = log(floor, 100, p.y0, p.y1), c = (v) => y(Math.min(100, Math.max(floor, v)));
  yAxis(p, y, [0.01, 0.1, 1, 10, 100], (v) => v, "Each grid line is ten times the one below");
  xAxis(p, x, [0, 100, 200, 300, 400, 500], (v) => v, "Decisions made");
  reference(p, y(1), "");
  band(p, z.path.map((q, i) => [x(D.steps[i]), c(q[2])]), z.path.map((q, i) => [x(D.steps[i]), c(q[0])]), "you");
  line(p, z.path.map((q, i) => [x(D.steps[i]), c(q[1])]), "you");
  z.path.forEach((q, i) => p.stops.push({ x: x(D.steps[i]), title: `After ${D.steps[i]} decisions`, dots: [{ y: c(q[1]), c: "you" }],
    rows: [["One in ten is above", capital(q[2])], ["Middle result", capital(q[1]), "you"], ["One in ten is below", capital(q[0])]] }));
  table($("#c-fan").parentElement, `Capital at ${S.f}% at risk, starting from 1`, ["Decisions", "One in ten below", "Middle", "One in ten above"], z.path.map((q, i) => [D.steps[i], capital(q[0]), capital(q[1]), capital(q[2])]));
}, { height: 300, margin: { t: 32 }, label: "Line chart of the middle result with a band around it, over 500 decisions" });

function sizeWords() {
  const z = D.sizes[S.f - 1], mid = z.path.at(-1)[1], best = D.best_size;
  set("q", `${S.q}%`); set("f", `${S.f}%`);
  set("median", capital(mid)); set("below", share(z.below)); set("half", share(z.half)); set("average", capital(z.average));
  set("best", `${best}%`);
  set("size-say", words.sizeSay(S.q, S.f, z, best)); set("average-say", words.averageSay(z)); set("pair-say", words.pairSay(S.f, z));
  hump.render(); fan.render();
}
const SL = M.slices;
function sliceWords() {
  const n = SL[S.slices], r = D.ruin[n];
  set("slices", String(n)); spoken("#s-slices", `${n} slices`); num("ruin", pct(r));
  $("#slices").replaceChildren(...Array.from({ length: n }, () => document.createElement("i")));
  set("ruin-say", words.ruinSay(S.q, n));
}
function costWords() {
  const c = D.costs[S.c], net0 = c.wins - c.losses, eaten = S.c * 5, left = net0 - eaten;
  set("c", `${c.cost}%`); spoken("#s-cost", `${c.cost}%`);
  set("cost-lede", net0 ? `Out of 1,000 decisions at ${S.q}%, ${c.losses} wins cancel ${c.losses} losses. The whole profit is the ${net0} that are left.` : "At 50%, wins and losses cancel completely. There is no profit for costs to take.");
  set("balls-cap", net0 ? `The ${net0} wins that make the profit, worth $100 each` : "No edge, so nothing but costs");
  const balls = [];
  for (let i = 0; i < Math.max(net0, eaten); i++) { const b = document.createElement("i"); b.className = i >= net0 ? "owed" : i >= net0 - eaten ? "gone" : ""; balls.push(b); }
  const host = $("#balls"); host.replaceChildren(...balls);
  host.setAttribute("aria-label", left >= 0 ? `${left} of ${net0} balls left after costs` : `All ${net0} balls gone, and ${-left} more owed`);
  set("cost-say", words.costSay(S.q, net0, eaten, c.same_as));
  const rows = [[`${c.wins} wins at $100.00`, `$${c.gains}`], [`${c.losses} losses at $100.00`, `−$${c.lost}`], ["Before costs", `$${c.before_costs}`, "sum"], [`1,000 costs at $${c.cost_each}`, `−$${c.costs}`], ["Net result", c.net_value < 0 ? `−$${c.net.replace("-", "")}` : `$${c.net}`, "sum"]];
  $("#ledger").replaceChildren(...rows.map(([a, b, k]) => { const tr = document.createElement("tr"); if (k) tr.className = k; tr.insertCell().textContent = a; tr.insertCell().textContent = b; return tr; }));
  set("ledger-tie", c.ties ? "Wins − losses − costs = net result" : "This ledger does not tie out");
}
const blocks = { data: null };
function drawBlocks() {
  if (!D) return;
  const g = D.groups[S.g].group, [x, w, h] = canvas($("#blocks")), N = 500;
  const [you, them, rule] = [css("--you"), css("--them"), css("--rule")];
  // each group is a small tile of dots, with a gap around it
  const gc = { 1: 1, 2: 2, 5: 5, 10: 5, 20: 5, 25: 5, 50: 10 }[g], gr = Math.ceil(g / gc), G = N / g;
  let s = 30, cols;
  for (; s > 2; s -= 0.25) { cols = Math.floor((w + (g > 1 ? 0.9 : 0) * s) / ((gc + (g > 1 ? 0.9 : 0)) * s)); if (cols && Math.ceil(G / cols) * (gr + (g > 1 ? 0.9 : 0)) * s <= h) break; }
  const gap = g > 1 ? 0.9 : 0;
  for (let i = 0; i < N; i++) {
    const t = Math.floor(i / g), k = i % g;
    const cx = ((t % cols) * (gc + gap) + (k % gc) + 0.5) * s, cy = (Math.floor(t / cols) * (gr + gap) + Math.floor(k / gc) + 0.5) * s;
    x.beginPath(); x.arc(cx, cy, s * 0.38, 0, 7);
    x.fillStyle = blocks.data ? (blocks.data[t] ? you : them) : rule; x.fill();
  }
}
recolor.push(drawBlocks);
new ResizeObserver(drawBlocks).observe($("#blocks"));
function groupWords(result) {
  const g = D.groups[S.g];
  set("grp", String(g.group)); spoken("#s-group", String(g.group)); set("separate", n0(g.separate)); set("together", `${g.together}%`);
  set("g-below", share(g.below)); set("g-half", share(g.half));
  set("group-say", result || words.groupSay(g));
  drawBlocks();
}
$("#b-run").onclick = () => {
  const g = D.groups[S.g];
  blocks.data = Array.from({ length: g.separate }, () => Math.random() < S.q / 100);
  const right = blocks.data.filter(Boolean).length * g.group;
  groupWords(words.runSay(S.q, g, right));
};

async function decide() {
  const q = S.q, d = await decisions(q);
  if (q !== S.q) return;
  D = d; blocks.data = null;
  sizeWords(); sliceWords(); costWords(); groupWords();
}

// payoff table
{
  const T = M.payoffs, t = $("#heat");
  t.createCaption().textContent = "Across: what a right decision gains, for each $1 a wrong one loses. Down: how often you are right.";
  const head = t.createTHead().insertRow();
  head.append(document.createElement("td"));
  T.payoffs.forEach((p) => { const th = document.createElement("th"); th.scope = "col"; th.textContent = `$${p.includes(".") ? (+p).toFixed(2) : p}`; head.append(th); });
  const body = t.createTBody();
  T.rates.forEach((r, i) => {
    const row = body.insertRow(), th = document.createElement("th"); th.scope = "row"; th.textContent = `${r}%`; row.append(th);
    T.payoffs.forEach((p, j) => {
      const v = T.result[i][j], b = document.createElement("button"), money = `${v < 0 ? "−" : v > 0 ? "+" : ""}$${Math.abs(v).toFixed(v % 1 ? 2 : 0)}`;
      b.type = "button"; b.textContent = money; b.setAttribute("aria-pressed", "false");
      if (v > 0) { b.className = "up"; b.style.setProperty("--a", `${Math.min(62, 14 + v * 0.4)}%`); }
      b.onclick = () => {
        $$("button", t).forEach((o) => o.setAttribute("aria-pressed", o === b));
        set("heat-say", `Right ${r}% of the time, gaining $${(+p).toFixed(2)} for each $1.00 a loss costs: ${v === 0 ? "exactly break even" : `${money} on average`} for each $100 at risk. At this payoff you need to be right ${T.break_even[j]}% of the time to break even.`);
      };
      row.insertCell().append(b);
    });
  });
}

// ---------- chapter 8 ----------
visible($("#proof"), async () => {
  const s = await getJSON("data/simulation.json"), t = s.summary;
  set("s-checks", n0(t.checks)); set("s-agree", `${t.agree} of ${t.checks}`); set("s-margin", `±${t.margin.toFixed(2)}`); set("s-gap", t.largest_gap.toFixed(2));
  const rows = s.rows.filter((r) => r.unit === "%"), groups = [...new Set(rows.map((r) => r.group))];
  new Chart($("#c-gaps"), (p) => {
    const x = linear(-0.6, 0.6, p.x0, p.x1), rowH = (p.y0 - p.y1) / groups.length;
    [-0.5, 0, 0.5].forEach((v) => el("line", { x1: x(v), x2: x(v), y1: p.y1 - 4, y2: p.y0, class: v ? "ref" : "grid" }, p.svg));
    xAxis(p, x, p.small ? [-0.5, 0, 0.5] : [-0.5, -0.25, 0, 0.25, 0.5], (v) => (v > 0 ? `+${v}` : `${v}`), "Dashed lines: the margin set in advance.");
    groups.forEach((g, i) => {
      const cy = p.y1 + rowH * (i + 0.5), list = rows.filter((r) => r.group === g);
      el("text", { x: 0, y: cy + 4, class: "lab" }, p.svg, g);
      list.forEach((r, j) => {
        const y = cy + ((j % 5) - 2) * Math.min(6, rowH / 7);
        el("circle", { cx: x(r.gap), cy: y, r: 4.5, class: "dot r2" }, p.svg);
        p.stops.push({ x: x(r.gap), y, r: 4.5, title: r.label, rows: [["Exact", pct(r.exact, 3)], ["Simulated", pct(r.simulated, 3)], ["Runs", n0(r.trials)]] });
      });
    });
    table($("#c-gaps").parentElement, "Every check", ["Check", "Exact", "Simulated", "Gap", "Runs"], s.rows.map((r) => [r.label, r.unit === "%" ? pct(r.exact, 3) : r.exact.toFixed(3), r.unit === "%" ? pct(r.simulated, 3) : r.simulated.toFixed(3), r.gap.toFixed(3), n0(r.trials)]));
  }, { height: 340, margin: { l: 96, t: 10 }, label: `Dot chart of ${rows.length} gaps. All lie within the margin of 0.5 percentage points.` });
});
$("#sources").replaceChildren(...M.sources.map((s) => {
  const li = document.createElement("li"), a = document.createElement("a"), d = document.createElement("span");
  li.id = `src-${s.id}`; a.href = s.url; a.textContent = s.title; a.rel = "noreferrer";
  const stop = (t) => (/[.)]$/.test(t) ? t : `${t}.`);
  d.textContent = `${stop(s.by)} ${stop(s.where)} ${s.used}${s.note ? ` ${s.note}` : ""}`;
  li.append(a, d); return li;
}));

// ---------- controls ----------
let settle;
function chances(ps, pr, from) {
  S.ps = ps; S.pr = pr;
  const m = middle(), same = ps === pr;
  if (from !== "both") $("#s-both").value = Math.min(60, Math.max(40, Math.round(m)));
  if (from !== "split") { $("#s-serve").value = ps; $("#s-return").value = pr; }
  set("p", same ? `${ps}%` : `${ps}% on serve, ${pr}% on return`);
  arena.setChances(String(Math.round(m)), String(100 - Math.round(m)));
  chapterOne(); chapterTwo();
  dots.data = []; dots.shown = 0; drawDots(); set("sim-share", "not yet"); $("#b-thousand").textContent = "Play 1,000 matches";
  clearTimeout(settle); settle = setTimeout(() => fresh(), 180);
}
$("#s-both").oninput = (e) => chances(+e.target.value, +e.target.value, "both");
$("#s-serve").oninput = $("#s-return").oninput = () => chances(+$("#s-serve").value, +$("#s-return").value, "split");
$("#b-club").onclick = () => { chances(58, 54); };
$$("[name=len]").forEach((r) => (r.onchange = () => { S.len = +r.value; chances(S.ps, S.pr); }));
$$("[name=first]").forEach((r) => (r.onchange = async () => { S.first = +r.value; toss((await live(S.ps))[S.pr]); }));
$("#s-rate").oninput = (e) => { S.q = +e.target.value; decide(); };
$("#s-size").oninput = (e) => { S.f = +e.target.value; sizeWords(); };
$("#s-slices").oninput = (e) => { S.slices = +e.target.value; sliceWords(); };
$("#s-cost").oninput = (e) => { S.c = +e.target.value; costWords(); };
$("#s-group").oninput = (e) => { S.g = +e.target.value; blocks.data = null; groupWords(); };

// ---------- scroll: current chapter, and a ball that crosses each painted table ----------
const links = $$(".bar nav a");
const current = new IntersectionObserver((es) => es.forEach((e) => {
  const a = links.find((l) => l.hash === `#${e.target.id}`);
  if (!a) return;
  if (e.isIntersecting) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
}), { rootMargin: "-45% 0px -54% 0px" });
$$(".chapter").forEach((c) => current.observe(c));
const fields = $$(".field").map((f, i) => ({ f, ball: $(".roller", f), dir: i % 2 ? -1 : 1 }));
let queued = false;
function roll() {
  queued = false;
  if (calm.matches) return;
  for (const { f, ball, dir } of fields) {
    const r = f.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) continue;
    const t = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight + r.height)));
    const along = dir > 0 ? t : 1 - t, bounce = 0.36, land = r.height - 46;
    const u = t < bounce ? t / bounce : (t - bounce) / (1 - bounce);
    const h = t < bounce ? (1 - u) * (1 + u) : 4 * u * (1 - u) * 0.82;      // falls, bounces once, rises and falls
    ball.style.opacity = "1";
    ball.style.transform = `translate(${along * (r.width - 20)}px, ${land - h * (r.height - 90)}px)`;
  }
}
addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(roll); } }, { passive: true });
roll();

themed();
chances(52, 52);
chapterThree(); deal(); decide();
// The page fills in after loading. A link to one section is followed, and held in place until the page
// has settled or the reader does something.
{
  const place = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (place) {
    const go = () => place.scrollIntoView({ behavior: "instant" }), watch = new ResizeObserver(go);
    const stop = () => watch.disconnect();
    go();
    watch.observe(document.body);
    for (const act of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(act, stop, { once: true, passive: true });
    requestAnimationFrame(() => setTimeout(stop, 2000));  // counted from the moment the page is looked at
  }
}
