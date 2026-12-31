// Draws random points and keeps score. The Laws come from Python as tables
// (model.json, "rules"), so this file does not contain them.
// State numbers: -1 means you won the game, -2 means you lost it.
export class Match {
  constructor(rules, { serve, ret, bestOf, first = Math.random() < 0.5 ? 0 : 1, random = Math.random }) {
    Object.assign(this, { rules, serve, ret, need: (bestOf + 1) / 2, first, random });
    this.games = [0, 0]; this.points = [0, 0]; this.score = [0, 0];
    this.state = rules.start; this.over = false; this.log = []; this.gameOver = false;
  }
  get server() { return this.rules.server[this.first][this.state]; }
  /** Play one point. Returns who served and who won. */
  next() {
    if (this.over) return null;
    if (this.gameOver) { this.score = [0, 0]; this.gameOver = false; }
    const server = this.server;
    const youWin = this.random() < (server === 0 ? this.serve : this.ret);
    const w = youWin ? 0 : 1;
    this.score[w]++; this.points[w]++;
    const to = (youWin ? this.rules.ifYouWin : this.rules.ifYouLose)[this.state];
    if (to < 0) {
      this.games[w]++; this.log.push([...this.score]);
      this.gameOver = true; this.state = this.rules.start; this.first = 1 - this.first;
      if (this.games[w] === this.need) this.over = true;
    } else this.state = to;
    return { server, youWin, gameEnd: to < 0 };
  }
  get youWon() { return this.games[0] === this.need; }
}

/** Chance of winning the match from here: blend the two possible results of the current game. */
export function liveChance(match, tables, scale) {
  if (match.over) return match.youWon ? 1 : 0;
  const g = tables.g[match.first][match.state] / scale;
  const m = tables.m[match.need * 2 - 1];
  const [a, b] = match.games;
  return g * m[a + 1][b] + (1 - g) * m[a][b + 1];
}

export async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
const files = new Map();
export function live(ps) {
  if (!files.has(ps)) files.set(ps, getJSON(`data/live/${ps}.json`));
  return files.get(ps);
}
export function decisions(p) {
  const k = `d${p}`;
  if (!files.has(k)) files.set(k, getJSON(`data/decisions/${p}.json`));
  return files.get(k);
}
