// The town as a game: walk, meet people, listen, answer, and see what happens.
// The stories are in tales.js, the looks in cast.js, the streets in town.js. This file moves everything.
"use strict";

(() => {
  const { V, M, KIND, Shape } = GL, $ = (id) => document.getElementById(id);
  const canvas = $("stage-view"), stage = $("stage");
  const calm = { on: matchMedia("(prefers-reduced-motion: reduce)").matches };
  const keep = { get(k) { try { return JSON.parse(localStorage.getItem("maple:" + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem("maple:" + k, JSON.stringify(v)); } catch { /* private window: play on without it */ } } };
  const view = GL.open(canvas);
  if (!view) { $("no-3d").hidden = false; $("start-panel").hidden = true; stage.classList.add("flat"); Pages.stories(); return; }

  // ------------------------------------------------------------- the day
  const DAY = [ // morning, afternoon, evening, night
    { sun: [0.70, 0.50, 0.55], sunColor: [3.2, 2.5, 1.75], sky: [0.20, 0.42, 0.86], haze: [0.86, 0.80, 0.72], ground: [0.32, 0.27, 0.22], night: 0, lamp: 0, exposure: 0.68 },
    { sun: [0.12, 0.86, 0.52], sunColor: [3.2, 2.95, 2.55], sky: [0.16, 0.38, 0.86], haze: [0.70, 0.82, 0.94], ground: [0.34, 0.31, 0.27], night: 0, lamp: 0, exposure: 0.62 },
    { sun: [-0.80, 0.27, 0.48], sunColor: [3.6, 1.85, 0.88], sky: [0.26, 0.30, 0.62], haze: [1.0, 0.60, 0.36], ground: [0.30, 0.21, 0.17], night: 0.5, lamp: 3, exposure: 0.74 },
    { sun: [-0.35, 0.70, 0.52], sunColor: [0.13, 0.18, 0.36], sky: [0.014, 0.024, 0.075], haze: [0.055, 0.065, 0.14], ground: [0.055, 0.055, 0.08], night: 1, lamp: 5.5, exposure: 1.05 },
  ];
  const light = (time) => { const a = DAY[Math.floor(time)], b = DAY[Math.min(3, Math.floor(time) + 1)], t = time - Math.floor(time), o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? V.mix(a[k], b[k], t) : a[k] + (b[k] - a[k]) * t; o.sun = V.unit(o.sun); return o; };

  // ------------------------------------------------------------- everything that is in the town
  const sheet = view.texture(Town.signs()), town = Town.build(), walls = Town.paths(town.walls);
  const S = { mode: "start", time: 0, wantTime: 0, t: 0, part: 0, first: {}, you: null, path: [], aim: null, fov: 0.62, yaw: 0.35, pitch: 0.20, far: 5.0, eye: [-14, 3.4, 5], at: [-22, 2, -9], event: null, particles: [], tint: 0, hold: 0, drag: null, stick: null, keys: new Set(), pets: 0 };
  const people = {}, walkers = [], animals = [], birds = [], cars = [], props = {}, meshes = {};
  const put = (name, make) => { const s = new Shape(); make(s); meshes[name] = view.upload(s); return meshes[name]; };
  const street = view.upload(town.shape); town.shape = null;

  const P = Town.places, flat = (name, w, h) => put(name, (s) => s.picture(0, -h / 2, 0, w, h, P[name], name === "note" || name === "ask" || name === "done" || name === "coin"));
  flat("ask", 0.5, 0.5); flat("done", 0.4, 0.4); flat("note", 0.32, 0.32); flat("k1", 0.42, 0.55); flat("paper", 0.3, 0.4);
  put("coin", (s) => { s.within([M.turnX(Math.PI / 2)], () => s.lathe(0, 0, [[0.10, -0.012], [0.115, -0.008], [0.115, 0.008], [0.10, 0.012]], "#e0a100", KIND.metal, 20)); });
  put("puff", (s) => s.ball(0, 0, 0, 0.5, 0.45, 0.5, "#f4f1ec", 0, 12)); put("drop", (s) => s.ball(0, 0, 0, 0.05, 0.07, 0.05, "#bfe2f5", KIND.water, 7));
  put("pool", (s) => { s.lathe(0, 0, [[0.01, 0.555], [2.62, 0.55]], "#2f7f9a", KIND.water, 40); s.lathe(0, 0, [[0.01, 1.76], [1.12, 1.755]], "#2f7f9a", KIND.water, 28); });
  put("balloon", (s) => { s.ball(0, 0, 0, 0.17, 0.21, 0.17, "#ffffff", KIND.shine, 16, (q) => [q[0] * (1 + 0.15 * q[1]), q[1], q[2] * (1 + 0.15 * q[1])]); s.bar([0, -0.2, 0], [0.02, -0.95, 0.01], 0.003, "#ffffff", 0, 4); });
  put("spark", (s) => s.ball(0, 0, 0, 0.09, 0.09, 0.09, [2, 2, 2], KIND.lamp, 6)); put("scrap", (s) => s.box(0, 0, 0, 0.09, 0.06, 0.004, "#ffffff"));
  const board = (name) => put("board-" + name, (s) => { s.box(-0.62, 0, 0, 0.09, 1.75, 0.09, "#f4f1ea"); s.box(0.62, 0, 0, 0.09, 1.75, 0.09, "#f4f1ea"); s.box(0, 0.72, 0, 1.3, 0.96, 0.05, "#ffffff"); s.picture(0, 0.76, 0.03, 1.18, 0.88, P[name]); s.within([M.turnY(Math.PI)], () => s.picture(0, 0.76, 0.03, 1.18, 0.88, P[name])); });
  board("sale"); board("sold");
  for (const n of ["early", "late"]) put("screen-" + n, (s) => s.within([M.move(21.4, 0, -15), M.turnY(-Math.PI / 2)], () => s.picture(-0.6, 3.36, 5.73, 5.7, 3.34, P[n], true)));
  put("floor", (s) => { for (const r of [0, 1, 2, 3]) s.within([M.turnY(r * Math.PI / 2)], () => s.quad([-5.6, 0.3, 5.73], [5.6, 0.3, 5.73], [5.6, 2.9, 5.73], [-5.6, 2.9, 5.73], [1.0, 0.62, 0.26], KIND.lamp)); });
  put("rocket", (s) => { s.lathe(0, 0, [[0.16, 0], [0.24, 0.3], [0.26, 1.0], [0.24, 1.5], [0.14, 1.95], [0.01, 2.25]], "#f4f1ea", KIND.shine, 20); s.lathe(0, 0, [[0.262, 0.95], [0.262, 1.1]], "#e2571a", KIND.shine, 20); s.lathe(0, 0, [[0.145, 1.94], [0.012, 2.27]], "#e2571a", KIND.shine, 20); for (let i = 0; i < 4; i++) s.within([M.turnY(i * Math.PI / 2)], () => { s.tri([0.2, 0.55, 0], [0.5, -0.12, 0], [0.18, 0.02, 0], "#e2571a", KIND.shine); }); s.within([M.move(0, 1.35, 0.235)], () => s.ball(0, 0, 0, 0.09, 0.09, 0.02, "#1c2a35", KIND.glass, 14)); });
  meshes.van = view.upload(Town.car("#efe9dc", true));
  ["#b3261e", "#155a98", "#e8b23a", "#e9e6df"].forEach((c, i) => { meshes["car" + i] = view.upload(Town.car(c)); });

  // ------------------------------------------------------------- the people arrive one by one, so that the page stays alive
  const work = [], add = (what) => work.push(what);
  const person = (key, looks, o = {}) => { const mesh = view.upload(People.person(looks)); return People.actor(mesh, { size: looks.size || 1, seed: work.length * 1.7 + 0.3, looks, key, y: 0.12, ...o }); };
  const YOU_SPOTS = [-21.4, -19.8];
  CAST.you.forEach((looks, i) => add(() => { people["you" + i] = person("you" + i, looks, { x: YOU_SPOTS[i], z: -6.6, turn: 0, way: i % 2 ? "stand" : "wave", mood: 1 }); }));
  for (const t of TALES) add(() => { people[t.id] = person(t.id, CAST[t.id], { x: t.place[0], z: t.place[1], turn: t.place[2], way: t.sits ? "sit" : t.plays ? "play" : "stand", mood: 0.3, tale: t }); });
  add(() => { people.theo = person("theo", CAST.theo, { x: 3.4, z: -28.4, turn: -0.4, way: "think" }); });
  add(() => { people.mia = person("mia", CAST.mia, { x: -25.0, z: 7.3, turn: 0.35, way: "think", mood: 1 }); });
  CAST.walkers.forEach((looks, i) => add(() => { walkers.push(person("walker" + i, looks, { x: [-45, -12, 27, 6, 40, -8][i], z: [-6.2, 6.2, -6.4, -11.5, 6.4, -28][i], pace: 1.15 + (i % 3) * 0.14, route: [], rest: i })); }));
  const beast = (looks, o) => { const made = Animals.fourLegs(looks), a = Animals.actor(view.upload(made.shape), made, { y: 0.12, seed: animals.length * 2.1, ...o }); animals.push(a); return a; };
  add(() => { props.biscuit = beast({ collar: "#b3261e" }, { name: "Biscuit", x: -4.0, z: -14.2, turn: 0.4, way: "lie" }); });
  add(() => beast({ cat: true }, { name: "Marmalade", cat: true, x: -32.6, z: -9.3, turn: 0.4, way: "sit" }));
  add(() => beast({ cat: true, back: "#3a3d42", belly: "#f2efe9", stripes: false, blaze: true, eyes: "#c9a227" }, { name: "Ledger", cat: true, x: -17.3, z: -8.6, turn: -0.5, way: "sit" }));
  add(() => { const a = beast({ scale: 0.62, long: 0.60, hip: 0.36, back: "#8a4a22", belly: "#f6efe2", ears: "point", tail: 0.18, blaze: true, collar: "#0b5c4b" }, { name: "Waffles", x: 27, z: -5.6, way: "walk" }); a.owner = 2; });
  add(() => { const a = beast({ patch: "#22262b", back: "#efe9dc", belly: "#f6f2ea", collar: "#257de0", scale: 0.9 }, { name: "Domino", x: 33.9, z: 7.9, turn: 3.0, way: "sit" }); a.home = true; });
  add(() => { const greys = [Animals.pigeon(), Animals.pigeon({ body: "#e9e6df", wing: "#f6f3ec", neck: "#c9c2b4", bars: "#b9b2a4" }), Animals.pigeon({ body: "#7a5a4a", wing: "#a08272", neck: "#5a7a68", bars: "#4a3528" })], up = greys.map((g) => view.upload(g.shape)); for (let i = 0; i < 14; i++) { const k = i % 5 === 3 ? 1 : i % 7 === 5 ? 2 : 0, a = Animals.actor(up[k], greys[k], { x: -2 + (i % 5) * 1.05 + Math.sin(i * 7) * 0.6, z: -12.6 - Math.floor(i / 5) * 0.95 + Math.cos(i * 5) * 0.4, y: 0.12, turn: i * 2.3, seed: i * 1.3, way: "" }); a.nest = [a.x, a.z]; birds.push(a); } });
  [[1, 0, 1.9, 6.2], [-1, 1, -1.9, 5.4], [1, 2, 1.9, 6.8]].forEach(([way, k, z, speed], i) => cars.push({ mesh: meshes["car" + k], x: [-74, 20, 58][i], z, way, speed, v: speed }));
  props.van = { mesh: meshes.van, x: -48.5, z: 2.7, way: -1, v: 0, still: true };

  // ------------------------------------------------------------- the shots the camera knows
  const SHOT = {
    cafe: [[-27.5, 2.2, -1.6], [-31, 2.3, -10]], roof: [[-22.5, 5.5, 0.5], [-28.5, 8.6, -15]], house: [[-35.2, 2.0, 0.6], [-37.2, 3.0, 12]], theo: [[1.7, 1.75, -25.9], [3.5, 1.45, -28.6]], studio: [[30.5, 2.2, -0.6], [33.4, 3.6, -11]], screen: [[6.8, 2.6, -11.6], [15.8, 4.8, -14.3]],
    fountain: [[5.4, 2.6, -14.4], [0, 1.4, -21]], hall: [[7.5, 3.2, -17.5], [0, 6.4, -34]], mia: [[-24.0, 1.35, 5.0], [-25.2, 0.95, 7.5]], music: [[-2.4, 1.9, 0.4], [-5.4, 2.7, 10]], tower: [[37.5, 1.9, 3.2], [46, 17, -14]], garage: [[24.5, 2.2, 0.2], [30, 3.2, 10.5]], boxes: [[21.0, 1.75, 4.9], [22.8, 0.65, 8.2]],
    start: [[-20.4, 1.75, -1.35], [-20.55, 1.42, -8]], square: [[-7.2, 2.6, -9.4], [1.2, 1.9, -23]],
  };
  const inside = (x, z, r = 0.25) => town.walls.some((b) => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r);

  // ------------------------------------------------------------- small pieces that fly, fall or float
  const rnd = (a = 1, b = 0) => b + (a - b) * Math.random();
  const fly = (o) => { if (S.particles.length < 260) S.particles.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 2, size: 1, grow: 0, spin: 0, r: rnd(6), tint: null, face: false, sway: 0, age: 0, ...o }); };
  const COLORS = ["#f47230", "#257de0", "#f2a600", "#0b9a6a", "#e2447a", "#ffffff"], tone = (c, a = 1) => [...GL.color(c), a];
  const confetti = (x, y, z, n = 70) => { for (let i = 0; i < (calm.on ? n / 4 : n); i++) fly({ mesh: "scrap", x: x + rnd(1.5, -1.5), y: y + rnd(0.8), z: z + rnd(1, -1), vx: rnd(1.6, -1.6), vy: rnd(5, 2), vz: rnd(1.6, -1.6), g: 4.5, life: rnd(4.5, 2.5), spin: rnd(9, -9), tumble: true, drag: 1.4, tint: tone(COLORS[i % 6]) }); };
  const puff = (x, y, z, size = 0.5, up = 1.1) => fly({ mesh: "puff", x: x + rnd(0.15, -0.15), y, z: z + rnd(0.15, -0.15), vx: rnd(0.35, 0.05), vy: up, vz: rnd(0.12, -0.12), life: rnd(3.4, 2.2), size, grow: 0.45, tint: [0.93, 0.92, 0.9, 0.5], soft: true });
  function burst(x, y, z) { const c = tone(COLORS[Math.floor(rnd(6))], 0.75), n = calm.on ? 12 : 46; for (let i = 0; i < n; i++) { const a = i * 2.39996, h = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - h * h), v = rnd(8.6, 7.4); fly({ mesh: "spark", x, y, z, vx: Math.cos(a) * r * v, vy: h * v, vz: Math.sin(a) * r * v, g: 3.2, drag: 1.1, life: rnd(2.1, 1.4), size: 1.9, grow: -0.85, tint: c }); } sound("boom"); }

  // ------------------------------------------------------------- what happens after an answer
  const to = (a, x, z, pace = 3.2) => { a.route = walls.way(a.x, a.z, x, z); a.pace = pace; a.then = null; };
  const everySome = (e, every, act) => { e.tick = (e.tick || 0) + e.dt; while (e.tick > every) { e.tick -= every; act(); } };
  const SHOW = {
    roaster: { long: 6.5, shot: [[-26.7, 2.0, -3.0], [-29.0, 2.5, -10]], begin() { props.roasting = true; [0, 1, 3].forEach((i, n) => { const w = walkers[i]; if (!w) return; w.x = -22.4 + n * 1.3; w.z = -5.8 - n * 0.25; to(w, -27.4 + n * 0.95, -8.7 + n * 0.1, 2.0); w.stay = 14; w.face = -1.7; }); confetti(-28.9, 2, -7.6, 40); } },
    tips: { long: 5, begin(p) { for (let i = 0; i < 46; i++) setTimeout(() => S.event && fly({ mesh: "coin", x: p.x + rnd(0.2, -0.2), y: 1.35, z: p.z + 0.3, vx: rnd(1.9, -1.9), vy: rnd(5.6, 3.8), vz: rnd(0.35, -0.9), g: 9, life: 2.8, spin: rnd(12, 5), size: 0.8, bounce: true }), calm.on ? 0 : i * 45); } },
    sold: { long: 5.5, shot: [[-34.0, 1.8, 2.9], [-36.3, 1.7, 9.5]], begin() { props.sold = true; confetti(-36.4, 1.9, 7.6, 60); [4, 5].forEach((i, n) => { const w = walkers[i]; if (!w) return; w.x = -41.5 - n; w.z = 6.4 + n * 0.6; to(w, -38.6 + n * 0.8, 8.0, 2.4); w.stay = 12; w.face = 1.4; w.glad = true; }); } },
    hug: { long: 7, shot: [[-1.4, 1.7, -14.5], [-5.2, 1.3, -15.0]], begin(p) { S.you.x = -6.9; S.you.z = -13.2; S.you.turn = turnTo(S.you, p); const t = people.theo; t.x = 0.6; t.z = -16.9; to(t, -4.55, -14.35, 4.4); t.then = () => { t.turn = -2.0; t.way = "cheer"; t.mood = 1; p.way = "clap"; p.sits = false; p.x = -5.2; p.z = -14.6; p.turn = 1.0; confetti(-4.8, 1.8, -14.4, 36); }; props.biscuit.way = "jump"; } , end() { people.theo.way = "clap"; props.biscuit.way = "stand"; props.biscuit.follows = true; } },
    forms: { long: 5.5, shot: [[28.4, 1.9, -3.4], [32.2, 2.7, -9.6]], step(e) { everySome(e, 0.14, () => fly({ mesh: rnd() < 0.5 ? "k1" : "paper", x: rnd(36, 30.4), y: 6.0, z: -9.4, vx: rnd(0.5, -0.5), vy: 0.8, vz: rnd(1.5, 0.4), g: 1.3, drag: 0.8, life: 6, spin: rnd(2, -2), sway: 1, tumble: true, land: true })); } },
    screen: { long: 5, shot: [[8.0, 2.1, -10.4], [14.6, 4.0, -14.0]], begin() { props.late = true; confetti(12.6, 2.2, -12.4, 60); sound("done"); } },
    water: { long: 7, shot: [[6.6, 2.5, -13.4], [0, 2.1, -21]], begin() { props.water = true; scare(); [2, 5].forEach((i, n) => { const w = walkers[i]; if (w) { w.x = 6 - n * 12; w.z = -17; to(w, 3.9 - n * 7.8, -18.2, 3); w.stay = 14; w.glad = true; w.face = n ? 2 : -2; } }); } },
    balloons: { long: 6, shot: [[-20.9, 1.5, 2.4], [-24.4, 2.9, 8]], begin() { people.mia.way = "cheer"; for (let i = 0; i < 26; i++) fly({ mesh: "balloon", x: -24.9 + rnd(1.1, -1.1), y: 1.3 + rnd(0.6), z: 6.9 + rnd(0.5, -0.5), vx: rnd(0.4, -0.2), vy: rnd(1.5, 0.75), vz: rnd(0.1, -0.35), life: 13, sway: 0.5, size: 1.15, tint: tone(COLORS[i % 5]), delay: i * 0.09 }); }, end() { people.mia.way = "wave"; } },
    dance: { long: 7.5, shot: [[-6.4, 1.8, 0.6], [-3.4, 1.35, 7.0]], begin(p) { p.way = "play"; [0, 1, 3, 5].forEach((i, n) => { const w = walkers[i]; if (!w) return; const a = 2.4 + n * 0.52; w.route = []; w.x = p.x + Math.sin(a) * 2.5; w.z = Math.max(4.5, p.z + Math.cos(a) * 2.2); w.turn = a + Math.PI; w.way = "dance"; w.stay = 16; w.glad = "dance"; }); music(true); }, step(e) { everySome(e, 0.32, () => fly({ mesh: "note", face: true, x: -3.4 + rnd(0.7, -0.7), y: 1.4, z: 6.4, vx: rnd(0.6, -0.6), vy: rnd(1.3, 0.8), vz: rnd(0.2, -0.5), life: 2.8, sway: 0.7, size: rnd(1.3, 0.9) })); } },
    tower: { long: 6, shot: [[37.0, 2.0, 3.0], [45.5, 15.5, -13]], begin() { props.floors = 0; }, step(e) { const n = Math.min(11, Math.floor(e.age * 2.6)); if (n !== props.floors) { props.floors = n; sound("tile", n); } }, end() { props.floors = 11; } },
    rocket: { long: 8, begin() { props.rocket = { y: 0, v: 0 }; }, step(e) { const r = props.rocket; if (e.age > 1.1) { r.v += e.dt * (3 + r.v * 0.55); r.y += r.v * e.dt; if (!r.gone) sound("rumble"); } if (r.y < 60) everySome(e, 0.045, () => { puff(27.6 + rnd(0.3, -0.3), 5.1 + r.y, 15.5, 0.55, -1.4); if (e.age > 1.1) fly({ mesh: "spark", x: 27.6, y: 5.0 + r.y, z: 15.5, vx: rnd(0.8, -0.8), vy: -5, vz: rnd(0.8, -0.8), life: 0.4, size: 2.4, grow: -3, tint: tone("#ffb02e", 0.8) }); }); if (r.y > 62 && !r.gone) { r.gone = true; burst(27.6, 58, 15.5); burst(31, 52, 14); } e.shot = [[26.0, 1.9, 1.4], [27.6, Math.min(5.8 + r.y, 44), 15.5]]; } },
    papers: { long: 6.5, shot: [[20.7, 1.8, 3.5], [22.6, 2.7, 8.4]], step(e) { if (e.age < 4.5) everySome(e, 0.05, () => { const a = rnd(6.3); fly({ mesh: "paper", x: 22.8 + Math.cos(a) * 0.5, y: 0.9, z: 7.9 + Math.sin(a) * 0.3, vx: Math.cos(a) * 1.4, vy: rnd(5.2, 3), vz: Math.sin(a) * 0.9 - 0.8, g: 0.6, drag: 0.7, life: 5.5, swirl: 2.6, spin: rnd(6, -6), tumble: true }); }); } },
  };
  const scare = () => birds.forEach((b, i) => { if (!b.fly) { b.fly = 0.01; b.from = [b.x, b.z]; b.loop = 5.5 + i * 0.28; b.turnTo = rnd(6.3); } });

  // ------------------------------------------------------------- sound: only when it is switched on
  const sound = (name, detail) => Sound.play(name, detail), music = (on) => Sound.music(on);
  const speak = (text, who) => Sound.speak(Pages.on("voices") ? text : "", CAST[who].voice, Object.keys(CAST).indexOf(who));

  // ------------------------------------------------------------- the talk
  const here = () => TALES.filter((t) => t.part === S.part && !(t.id in S.first));
  const goal = () => { const list = here(); if (!list.length || !S.you) return null; const near = list.map((t) => [Math.hypot(people[t.id].x - S.you.x, people[t.id].z - S.you.z), t]).sort((a, b) => a[0] - b[0]); return S.wish && list.includes(S.wish) ? S.wish : near[0][1]; };
  let line = 0, who = null, choices = [];
  const turnTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  function talk(p) {
    who = p; line = 0; S.mode = "talk"; S.path = []; S.keys.clear(); S.stick = null; S.you.way = "stand"; S.you.m = 0;
    const t = p.tale; let d = [Math.sin(p.turn), Math.cos(p.turn)], x = p.x + d[0] * 1.7, z = p.z + d[1] * 1.7;
    if (inside(x, z, 0.3)) { d = V.unit([S.you.x - p.x, 0, S.you.z - p.z]); x = p.x + d[0] * 1.7; z = p.z + d[2] * 1.7; }
    S.you.x = x; S.you.z = z; S.you.turn = turnTo(S.you, p); if (!p.sits && !t.plays) p.turn = turnTo(p, S.you); p.look = [S.you.x, 1.62, S.you.z]; S.you.look = [p.x, p.sits ? 1.2 : 1.6 * p.size, p.z];
    if (props.biscuit && props.biscuit.follows) { const side = [Math.cos(S.you.turn), -Math.sin(S.you.turn)]; Object.assign(props.biscuit, { x: S.you.x + side[0] * 0.9, z: S.you.z + side[1] * 0.9, way: "sit", turn: S.you.turn, m: 0 }); }
    Pages.panel(true); say();
  }
  function voiceOf(p, text) { p.voice = 1; clearTimeout(p.hush); p.hush = setTimeout(() => { p.voice = 0; }, 500 + text.length * 48); }
  function say() {
    const t = who.tale, now = t.tale[line];
    who.way = now.way || (t.sits ? "sit" : t.plays ? "talk" : "talk"); if (t.sits && !now.way) who.way = "sit"; who.mood = who.way === "worry" ? -1 : 0.5;
    S.look = now.look && SHOT[now.look] ? SHOT[now.look] : null; voiceOf(who, now.say); speak(now.say, t.id); sound("tick");
    Pages.line(t, now.say, { text: line + 1 < t.tale.length ? "Go on" : "What do you want to know?", act: () => { line++; if (line < t.tale.length) say(); else ask(); } }, `${line + 1} of ${t.tale.length}`);
  }
  function ask() {
    const t = who.tale; S.look = null; who.way = t.sits ? "sit" : "think"; who.mood = 0; voiceOf(who, t.ask); speak(t.ask, t.id);
    choices = [t.right, ...t.wrong]; for (let i = choices.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [choices[i], choices[j]] = [choices[j], choices[i]]; }
    Pages.ask(t, choices, (picked) => answer(picked));
  }
  function answer(picked) {
    const t = who.tale, right = picked === t.right; S.first[t.id] = right; keep.set("visit", { first: S.first, part: S.part, you: S.chosen });
    const text = right ? t.good : t.bad; who.way = right ? (t.sits ? "sit" : t.plays ? "play" : "cheer") : t.sits ? "sit" : "worry"; who.mood = right ? 1 : -1; voiceOf(who, text); speak(text, t.id); sound(right ? "right" : "wrong"); S.you.way = right ? "clap" : "think";
    Pages.said(t, right, text); Pages.hud(S, goal());
    const show = SHOW[t.show]; setTimeout(() => { S.event = { ...show, age: 0, dt: 0, name: t.show, shot: show.shot || null, p: who }; if (show.begin) show.begin(who); if (!right && !t.sits && !t.plays) who.way = "clap"; who.mood = 1; }, right ? 900 : 2100);
    S.after = () => Pages.why(t, right, leave);
  }
  function leave() {
    const t = who.tale; who.way = t.sits && who.sits !== false ? "sit" : t.plays ? "play" : "wave"; who.look = null; S.you.look = null; S.you.way = "stand"; S.look = null; S.event = null; music(false); Pages.panel(false); S.mode = "walk"; S.wish = null; who = null; S.yaw = S.you.turn + Math.PI + 0.35;
    if (props.biscuit.follows) props.biscuit.way = "stand";
    if (!here().length) { if (S.part < 2) { S.part++; S.wantTime = S.part; Pages.part(TOWN.parts[S.part], () => { canvas.focus(); }); keep.set("visit", { first: S.first, part: S.part, you: S.chosen }); } else finale(); }
    Pages.hud(S, goal()); canvas.focus();
  }

  // The last scene: everybody in the square, at night.
  function finale() {
    S.mode = "finale"; S.wantTime = 3; S.time = Math.max(S.time, 2.4); S.look = SHOT.square; props.water = true; S.keys.clear(); S.path = [];
    const front = [...TALES.map((t) => people[t.id]), people.mia], all = [...front, people.theo, ...walkers]; Object.assign(S.you, { x: -2.0, z: -13.7, turn: Math.PI - 0.15, way: "stand", m: 0 });
    all.forEach((a, i) => { const back = i >= front.length, f = back ? (i - front.length + 0.5) / (all.length - front.length) : i / (front.length - 1), ang = -1.02 + f * 2.04, R = back ? 4.5 : 5.8; Object.assign(a, { x: Math.sin(ang) * R, z: -21 + Math.cos(ang) * R * 0.95, y: 0.12, route: [], stay: 1e9, sits: false, look: null, way: a.looks.guitar ? "play" : ["clap", "cheer", "dance", "wave"][i % 4], mood: 1, m: 0 }); a.turn = turnTo(a, { x: -2.2, z: -12.5 }); });
    Object.assign(props.biscuit, { x: -0.9, z: -13.5, way: "jump", turn: -2.8 }); animals.forEach((a, i) => { if (a !== props.biscuit && !a.home) Object.assign(a, { x: 1.6 + i * 0.8, z: -14.0, owner: undefined, way: "sit", turn: -2.9 + i * 0.2 }); }); music(true);
    let i = 0; const next = () => { const l = TOWN.finale[i]; if (!l) { S.mode = "end"; S.look = SHOT.square; const r = Tales.result(S.first), best = keep.get("best") || 0; if (r.kept > best) keep.set("best", r.kept); keep.set("visit", null); Pages.end(r, S.first, Math.max(best, r.kept)); return; } const p = people[l.who]; TALES.forEach((t) => { people[t.id].voice = 0; }); p.way = "talk"; voiceOf(p, l.say); speak(l.say, l.who); { const d = Math.hypot(p.x, p.z + 21), s = 2.5 / d; S.look = [[p.x + p.x * s, 1.75, p.z + (p.z + 21) * s], [p.x, 1.45, p.z]]; p.turn = turnTo(p, { x: p.x + p.x * s, z: p.z + (p.z + 21) * s }); } i++; Pages.line(p.tale, l.say, { text: i < TOWN.finale.length ? "Go on" : "Start the music", act: next }, ""); };
    Pages.panel(true); next();
  }

  // ------------------------------------------------------------- moving everything by one step
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function follow(a, dt, pace) { // along its route; true while it walks
    if (!a.route || !a.route.length) return false; const [x, z] = a.route[0], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), s = pace * dt;
    if (d <= s) { a.x = x; a.z = z; a.route.shift(); if (!a.route.length && a.then) { const f = a.then; a.then = null; f(); return false; } } else { a.x += dx / d * s; a.z += dz / d * s; turn(a, Math.atan2(dx, dz), dt, 9); }
    a.p += s * 3.9 / a.size; a.m = Math.min(1, pace / 5.5); return true;
  }
  const turn = (a, want, dt, quick = 7) => { let d = want - a.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); a.turn += d * (1 - Math.exp(-dt * quick)); };
  function walkYou(dt) {
    const y = S.you, k = S.keys; let f = (k.has("up") ? 1 : 0) - (k.has("down") ? 1 : 0), r = (k.has("right") ? 1 : 0) - (k.has("left") ? 1 : 0), pace = k.has("run") ? 6.2 : 3.6;
    if (S.stick) { f = -S.stick[1]; r = S.stick[0]; pace = 1.5 + 4.4 * Math.min(1, Math.hypot(f, r)); }
    if (f || r) {
      S.path = []; S.aim = null; const l = Math.hypot(f, r), s = Math.sin(S.yaw), c = Math.cos(S.yaw), dx = (-s * f + c * r) / l, dz = (-c * f - s * r) / l, step = pace * dt, nx = y.x + dx * step, nz = y.z + dz * step;
      const free = (x, z) => walls.open(x, z) && !Object.values(people).some((p) => p !== y && p.tale && Math.hypot(p.x - x, p.z - z) < 0.5 && Math.hypot(p.x - x, p.z - z) < Math.hypot(p.x - y.x, p.z - y.z));
      if (free(nx, nz)) { y.x = nx; y.z = nz; } else if (free(nx, y.z)) y.x = nx; else if (free(y.x, nz)) y.z = nz;
      turn(y, Math.atan2(dx, dz), dt, 11); y.way = "walk"; y.p += step * 3.9; y.m = pace / 6.2; if (!S.drag) { let d = y.turn + Math.PI - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); S.yaw += d * dt * (Math.abs(d) > 2.4 ? 0 : 0.7); }
    } else if (S.path.length) {
      y.route = S.path; if (follow(y, dt, S.aim && S.aim.far > 14 ? 5.6 : 4.0)) { y.way = "walk"; if (!S.drag) { let d = y.turn + Math.PI - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); S.yaw += d * dt * 1.5; } } S.path = y.route;
      if (S.aim && S.aim.p && near(y, S.aim.p) < 2.0) { const p = S.aim.p; S.path = []; S.aim = null; meet(p); }
    } else { y.way = "stand"; y.m = 0; }
  }
  const THANKS = ["Thanks again! Have a good day.", "You're still here? So is my gratitude.", "I told three people about you already.", "Go on, the others need you more."];
  function meet(p) {
    if (p.tale && here().includes(p.tale)) return talk(p); if (p.name) return pet(p); if (!p.tale) return;
    p.turn = p.sits ? p.turn : turnTo(p, S.you); const text = p.tale.id in S.first ? THANKS[Object.keys(S.first).indexOf(p.tale.id) % 4] : p.tale.id === "sam" ? "Come back this evening. I'm still learning the fourth song." : "Hello! I'm a bit busy right now. See you later?"; voiceOf(p, text); speak(text, p.tale.id); Pages.toast(p.tale.name, text);
  }
  const PET = { Biscuit: "Biscuit leans on your leg. He would like a sandwich.", Marmalade: "Marmalade closes one eye. That is a yes.", Ledger: "Ledger, your office cat, checks your shoes and finds no errors.", Waffles: "Waffles wants to walk on. He has a schedule.", Domino: "Domino smells of rocket fuel and is very proud of it." };
  function pet(a) { a.turn = turnTo(a, S.you); S.you.turn = turnTo(S.you, a); a.happy = 2.2; S.pets++; sound(a.cat ? "purr" : "bark"); Pages.toast(a.name, PET[a.name]); }

  function moveAll(dt, t) {
    S.time += Math.sign(S.wantTime - S.time) * Math.min(Math.abs(S.wantTime - S.time), dt * 0.32); if (S.mode === "walk") walkYou(dt);
    // people who pass by
    walkers.forEach((w, i) => { if (S.mode === "finale" || S.mode === "end") return; if (w.stay > 0) { w.stay -= dt; if (!follow(w, dt, w.pace)) { w.way = w.glad ? (w.glad === true ? "clap" : w.glad) : "stand"; if (w.face !== undefined) turn(w, w.face, dt); } else w.way = "walk"; if (w.stay <= 0) { w.glad = false; w.face = undefined; w.pace = 1.25; } return; } if (follow(w, dt, w.pace)) { w.way = "walk"; if (S.you && near(w, S.you) < 0.9) w.route = []; } else { w.way = i === 3 ? "think" : "stand"; w.m = 0; w.rest -= dt; if (w.rest <= 0) { w.rest = rnd(6, 1.5); const g = walls.near(rnd(50, -50), rnd() < 0.6 ? (rnd() < 0.5 ? -6.3 : 6.3) : rnd(-11, -28)); w.route = walls.way(w.x, w.z, g[0], g[1]); w.pace = 1.15 + (i % 3) * 0.16; } } });
    if (people.theo && people.theo.route) { const a = people.theo; if (a.route.length) { a.way = "walk"; follow(a, dt, a.pace); } }
    // animals
    for (const a of animals) {
      a.happy = Math.max(0, (a.happy || 0) - dt); a.look = S.you && near(a, S.you) < 6 ? [S.you.x, a.happy ? 1.5 : 1.0, S.you.z] : null;
      if (a.happy && !a.cat) { a.way = "jump"; continue; }
      if (a.owner !== undefined) { const w = walkers[a.owner]; if (w) { const x = w.x + Math.cos(w.turn) * 0.75 + Math.sin(w.turn) * 0.7, z = w.z - Math.sin(w.turn) * 0.75 + Math.cos(w.turn) * 0.7, d = Math.hypot(x - a.x, z - a.z); if (d > 0.12) { const s = Math.min(d, dt * (1.0 + d * 2.2)); a.x += (x - a.x) / d * s; a.z += (z - a.z) / d * s; turn(a, d > 0.4 ? Math.atan2(x - a.x, z - a.z) : w.turn, dt); a.p += s * 9; a.m = 0.4; a.way = "walk"; } else { a.way = "stand"; a.m = 0; } } continue; }
      if (a === props.biscuit && a.follows && S.mode === "walk") { // he runs ahead to the next person, and waits for you
        const g = goal(), y = S.you, moving = y.way === "walk"; let x = y.x + Math.cos(y.turn) * 1.1, z = y.z - Math.sin(y.turn) * 1.1;
        if (g && moving) { if (!a.plan || a.planFor !== g.id || (a.planAge = (a.planAge || 0) + dt) > 1.2) { a.plan = walls.way(y.x, y.z, people[g.id].x, people[g.id].z); a.planFor = g.id; a.planAge = 0; } let left = 3.2, px = y.x, pz = y.z; for (const [qx, qz] of a.plan) { const d = Math.hypot(qx - px, qz - pz); if (d >= left) { px += (qx - px) / d * left; pz += (qz - pz) / d * left; left = 0; break; } left -= d; px = qx; pz = qz; } x = px; z = pz; }
        const d = Math.hypot(x - a.x, z - a.z); if (d > (moving ? 0.35 : 1.4)) { const v = Math.min(7.2, 1.2 + d * 1.7), s = Math.min(d, v * dt); a.x += (x - a.x) / d * s; a.z += (z - a.z) / d * s; turn(a, Math.atan2(x - a.x, z - a.z), dt, 9); a.p += s * 5.4; a.m = Math.min(1, v / 6); a.way = "walk"; a.idle = 0; } else { a.idle = (a.idle || 0) + dt; a.way = a.idle > 2.5 ? "sit" : "stand"; a.m = 0; if (!moving) turn(a, turnTo(a, y), dt, 3); }
      } else if (a !== props.biscuit && a.way === "jump") a.way = "sit";
    }
    // pigeons: they walk and peck, and fly up when somebody comes close
    if (S.you && S.mode === "walk" && birds.some((b) => !b.fly && near(b, S.you) < 2.1) && !calm.on) { scare(); sound("wings"); }
    for (const b of birds) {
      if (b.fly) { b.fly += dt; const f = b.fly / b.loop, up = Math.sin(Math.min(1, f) * Math.PI), R = 7.5 * up; if (f >= 1) { b.fly = 0; b.x = b.from[0]; b.z = b.from[1]; b.y = 0.12; continue; } const a = b.turnTo + f * 6.6, x = b.from[0] + Math.sin(a) * R, z = b.from[1] - 3 * up + Math.cos(a) * R; b.turn = Math.atan2(x - b.x, z - b.z); b.x = x; b.z = z; b.y = 0.12 + up * 6.5; }
      else if (!calm.on) { b.rest = (b.rest ?? rnd(3)) - dt; if (b.rest < 0) { b.goal = [b.nest[0] + rnd(1.6, -1.6), b.nest[1] + rnd(1.2, -1.2)]; b.rest = rnd(7, 2.5); } if (b.goal) { const dx = b.goal[0] - b.x, dz = b.goal[1] - b.z, d = Math.hypot(dx, dz); if (d < 0.05) { b.goal = null; b.m = 0; } else { const s = Math.min(d, dt * 0.45); b.x += dx / d * s; b.z += dz / d * s; turn(b, Math.atan2(dx, dz), dt); b.p += s * 22; b.m = 1; } } }
    }
    // cars stop for people
    for (const c of cars) { const ahead = [S.you, ...walkers].some((a) => a && Math.abs(a.z - c.z) < 1.9 && (a.x - c.x) * c.way > 0 && (a.x - c.x) * c.way < 8) || cars.some((o) => o !== c && o.z === c.z && (o.x - c.x) * c.way > 0 && (o.x - c.x) * c.way < 8); c.v += ((ahead ? 0 : c.speed) - c.v) * (1 - Math.exp(-dt * (ahead ? 5 : 1.2))); c.x += c.way * c.v * dt; if (c.x * c.way > 84) c.x = -84 * c.way; }
    if (props.roasting && !calm.on) { props.smoke = (props.smoke || 0) + dt; if (props.smoke > 0.42) { props.smoke = 0; puff(-27.74, 10.6, -15.6, 0.42); } }
    if (props.water) { props.spray = (props.spray || 0) + dt; const gap = calm.on ? 0.12 : 0.022; while (props.spray > gap) { props.spray -= gap; const a = rnd(6.3), v = rnd() < 0.5 ? 1.05 : 0.42; fly({ mesh: "drop", x: 0, y: 2.55, z: -21, vx: Math.cos(a) * v, vy: rnd(3.5, 2.9), vz: Math.sin(a) * v, g: 7.5, life: v > 1 ? 1.28 : 0.98, size: rnd(1.3, 0.8) }); } }
    if (S.mode === "finale" || S.mode === "end") { S.fire = (S.fire || 0) - dt; if (S.fire < 0 && S.time > 2.7) { S.fire = calm.on ? 2.5 : rnd(1.3, 0.55); burst(rnd(24, -24), rnd(30, 20), rnd(-38, -62)); } }
    // the scene after an answer
    if (S.event) { const e = S.event; e.dt = dt; e.age += dt; if (e.step) e.step(e); if (e.age > e.long && !e.over) { e.over = true; if (e.end) e.end(); S.after(); } }
    S.particles = S.particles.filter((q) => { if (q.delay > 0) { q.delay -= dt; return true; } q.age += dt; q.vy -= q.g * dt; const drag = q.drag ? Math.exp(-q.drag * dt) : 1; q.vx *= drag; q.vz *= drag; if (q.drag) q.vy = Math.max(q.vy, -1.6 * (q.tumble ? 1 : 9)); if (q.swirl) { const c = Math.cos(q.swirl * dt), s = Math.sin(q.swirl * dt); [q.vx, q.vz] = [q.vx * c - q.vz * s, q.vx * s + q.vz * c]; } q.x += (q.vx + (q.sway ? Math.sin(q.age * 2.4 + q.r) * q.sway : 0)) * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.size = Math.max(0.01, q.size + q.grow * dt); if (q.y < 0.17 && (q.bounce || q.land || q.tumble)) { q.y = 0.17; if (q.bounce && q.vy < -1) q.vy *= -0.42; else { q.vy = 0; q.vx = q.vz = 0; q.spin = 0; q.sway = 0; q.flat = q.tumble; } } return q.age < q.life; });
  }

  // ------------------------------------------------------------- the camera
  function camera(dt) {
    let eye, at, quick = 5;
    if (S.event && S.event.shot) { [eye, at] = S.event.shot; quick = 3.2; }
    else if (S.look) { [eye, at] = S.look; quick = 3; }
    else if (S.mode === "start") { // the four stand in the part of the picture that the title leaves free
      const wide = canvas.clientWidth > 900, free = wide ? 1 - $("start-panel").offsetWidth / canvas.clientWidth : 1, half = 2.75 / free, tall = canvas.width < canvas.height, D = Math.max(4.6, half / (Math.tan(S.fov / 2) * canvas.width / canvas.height)), x = -20.8 - half * (1 - free); eye = [x, 1.7, -6.6 + D]; at = [x, tall ? 2.1 : 1.34, -6.6]; }
    else if (S.mode === "talk" && who) { const y = S.you, d = V.unit([y.x - who.x, 0, y.z - who.z]), side = [d[2], 0, -d[0]], h = who.sits !== false && who.tale.sits ? 1.12 : 1.55 * who.size, tall = canvas.width < canvas.height; eye = [who.x + d[0] * 1.95 + side[0] * 0.80, h + 0.10, who.z + d[2] * 1.95 + side[2] * 0.80]; at = [who.x + side[0] * -0.02, h - 0.04, who.z + side[2] * -0.02]; quick = 4; }
    else if (S.you) {
      const y = S.you, c = Math.cos(S.pitch), dir = [Math.sin(S.yaw) * c, Math.sin(S.pitch), Math.cos(S.yaw) * c]; at = [y.x, 1.5, y.z]; let far = S.far; for (let d = 0.6; d <= S.far; d += 0.2) if (inside(y.x + dir[0] * d, y.z + dir[2] * d, 0.12)) { far = Math.max(1.1, d - 0.35); break; } S.reach = (S.reach || far) + (far - (S.reach || far)) * (far < (S.reach || far) ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * 2.5)); eye = V.add(at, V.mul(dir, S.reach)); eye[1] = Math.max(0.5, eye[1]); quick = 11;
    }
    // The words cover the lower part of the picture, so the camera looks lower and the people stand above them.
    const words = Pages.height(); S.words = (S.words || 0) + (words - (S.words || 0)) * (1 - Math.exp(-dt * 4)); if (S.words > 0.02 && S.mode !== "walk") { const d = V.len(V.sub(at, eye)); at = [at[0], at[1] - d * Math.tan(S.fov / 2) * S.words * 0.82, at[2]]; }
    const away = V.len(V.sub(eye, S.eye)), cut = calm.on ? away > 1 : away > 16; const k = cut || S.first1 !== true ? 1 : 1 - Math.exp(-dt * quick); S.first1 = true; if (cut && away > 1) S.wipe = 1;
    S.eye = V.mix(S.eye, eye, k); S.at = V.mix(S.at, at, k); S.wipe = Math.max(0, (S.wipe || 0) - dt * 3);
  }

  // ------------------------------------------------------------- drawing
  let matrix = null;
  const spot = (p) => { if (!matrix) return null; const q = M.at(matrix, p); return q[3] < 0.2 ? null : [(q[0] / q[3] * 0.5 + 0.5) * canvas.clientWidth, (0.5 - q[1] / q[3] * 0.5) * canvas.clientHeight, q[3]]; };
  function draw(dt) {
    const l = light(S.time), list = [{ mesh: street }], f = V.unit(V.sub(S.at, S.eye)), seen = (x, z, r = 1.5) => { const dx = x - S.eye[0], dz = z - S.eye[2], d = dx * f[0] + dz * f[2]; return d > -r - 3 && dx * dx + dz * dz < 85 * 85; };
    const actors = [...(S.mode === "start" ? CAST.you.map((_, i) => people["you" + i]) : [S.you]), ...TALES.map((t) => people[t.id]), people.theo, people.mia, ...walkers, ...animals, ...birds];
    for (const a of actors) if (a && seen(a.x, a.z)) { a.step(dt, S.t + a.seed); list.push(a); }
    const at = (mesh, x, y, z, turn = 0, size = 1) => list.push({ mesh, model: GL.chain(M.move(x, y, z), M.turnY(turn), M.size(size)) });
    for (const c of [...cars, props.van]) if (seen(c.x, c.z, 4)) at(c.mesh, c.x, 0, c.z, c.way > 0 ? 0 : Math.PI);
    if (seen(-36.6, 8.3)) at(meshes[props.sold ? "board-sold" : "board-sale"], -36.6, 0.12, 8.2, Math.PI - 0.12);
    list.push({ mesh: meshes[props.late ? "screen-late" : "screen-early"], shadow: false }); if (props.water) at(meshes.pool, 0, 0, -21);
    for (let i = 0; i < (props.floors || 0); i++) list.push({ mesh: meshes.floor, model: GL.chain(M.move(46.5, 1.2 + i * 3, -17)), shadow: false });
    if (props.rocket && !props.rocket.gone) at(meshes.rocket, 27.6, 5.05 + props.rocket.y, 15.5); else if (!props.rocket) at(meshes.rocket, 27.6, 5.05, 15.5);
    // a sign above everyone who still waits for you
    const face = Math.atan2(S.eye[0] - S.at[0], S.eye[2] - S.at[2]); if (S.mode === "walk") for (const t of here()) { const p = people[t.id], d = Math.hypot(p.x - S.eye[0], p.z - S.eye[2]), size = 0.75 + Math.min(2.2, d * 0.045), h = (t.sits ? 1.5 : 1.98) + size * 0.27 + Math.sin(S.t * 2.6 + p.seed) * (calm.on ? 0 : 0.05); p.sign = h + size * 0.27; list.push({ mesh: meshes.ask, model: GL.chain(M.move(p.x, h, p.z), M.turnY(face), M.size(size)), shadow: false }); }
    for (const q of S.particles) if (!(q.delay > 0)) list.push({ mesh: meshes[q.mesh], tint: q.soft ? [q.tint[0], q.tint[1], q.tint[2], q.tint[3]] : q.tint, shadow: q.mesh !== "spark" && q.mesh !== "drop" && !q.soft, model: GL.chain(M.move(q.x, q.y, q.z), q.face ? M.turnY(face) : M.turnY(q.r + q.spin * q.age * 0.6), q.flat ? M.turnX(-Math.PI / 2) : q.tumble ? M.turnX(q.r + q.spin * q.age) : M.one(), M.size(q.size * (q.soft ? Math.min(1, (q.life - q.age) * 1.5) : 1))) });
    const lamps = town.lamps.map((p) => [...p, l.lamp]).sort((a, b) => Math.hypot(a[0] - S.at[0], a[2] - S.at[2]) - Math.hypot(b[0] - S.at[0], b[2] - S.at[2])).slice(0, l.lamp > 0 ? 10 : 0), close = S.mode === "talk" || S.mode === "start" || S.look || S.event; S.fov = canvas.width < canvas.height ? 1.02 : close && !(S.event || S.look) ? 0.62 : 0.86;
    matrix = view.draw(list, { ...l, eye: S.eye, at: S.at, fov: S.fov, near: 0.12, far: 300, time: calm.on ? 1 : S.t, fog: 0.0050, picture: sheet, lamps, lampColor: [1, 0.62, 0.28], shadowAt: V.mix(S.at, [S.at[0] + f[0] * 12, 0, S.at[2] + f[2] * 12], S.mode === "walk" ? 1 : 0.3), shadowSpan: S.mode === "walk" ? 52 : S.event || S.look ? 44 : 20 });
  }

  // ------------------------------------------------------------- the clock, and a picture as sharp as the computer allows
  let last = 0, sharp = Math.min(2, devicePixelRatio || 1), slow = 0, paused = false, ready = false; const phone = matchMedia("(pointer: coarse)").matches; if (phone) { sharp = Math.min(1.5, sharp); view.setShadow(1024); }
  const fit = () => { const w = Math.round(canvas.clientWidth * sharp), h = Math.round(canvas.clientHeight * sharp); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } };
  function frame(now) {
    requestAnimationFrame(frame); const real = Math.min(0.25, (now - last) / 1000 || 0.016), dt = Math.min(0.05, real); last = now;
    if (work.length) { const until = performance.now() + 14; do work.shift()(); while (work.length && performance.now() < until); Pages.loading(1 - work.length / total); if (!work.length) { ready = true; begin(); } return; }
    if (document.hidden || paused) return; S.t += dt; fit(); moveAll(dt, S.t); camera(dt); draw(dt); Pages.follow(labels()); Pages.wipe(S.wipe);
    if (S.t > 3) { slow = slow * 0.95 + real * 0.05; if (slow > 0.030 && sharp > 0.7) { sharp = Math.max(0.7, sharp * 0.85); slow = 0.016; if (sharp < 1) view.setShadow(1024); } }
  }
  const total = work.length;
  function labels() {
    const out = []; if (S.mode === "start") return CAST.you.map((c, i) => ({ id: "you" + i, at: spot([YOU_SPOTS[i], 0.05, -6.3]) })); if (S.mode !== "walk") return out;
    const g = goal(); for (const t of here()) { const p = people[t.id], d = near(p, S.you); if (t === g || d < 16) { const f = V.sub(S.at, S.eye); out.push({ id: t.id, name: t.name, far: Math.round(d), at: spot([p.x, p.sign || 2.4, p.z]), goal: t === g, side: f[0] * (p.z - S.eye[2]) - f[2] * (p.x - S.eye[0]) }); } }
    let best = null, reach = 2.4; for (const p of [...Object.values(people).filter((q) => q.tale), ...animals]) { const d = near(p, S.you) + (p.name ? 0.7 : 0) + (p === props.biscuit && p.follows ? 0.6 : 0); if (d < reach) { reach = d; best = p; } } S.close = best;
    Pages.prompt(best && !S.path.length ? (best.name ? `Pet ${best.name}` : here().includes(best.tale) ? `Talk to ${best.tale.name}` : `Say hello to ${best.tale.name}`) : null); return out;
  }

  // ------------------------------------------------------------- hands: keys, mouse, touch
  const KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ShiftLeft: "run", ShiftRight: "run" };
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const at = document.activeElement, busy = at && at !== document.body && at !== canvas && !stage.contains(at);
    if (busy) return; if (S.mode === "walk" && KEYS[e.code]) { S.keys.add(KEYS[e.code]); if (at !== canvas && KEYS[e.code] !== "run") canvas.focus({ preventScroll: true }); if (e.code.startsWith("Arrow")) e.preventDefault(); return; }
    if ((e.code === "KeyE" || ((e.code === "Enter" || e.code === "Space") && at === canvas)) && S.mode === "walk" && S.close) { e.preventDefault(); meet(S.close); return; } if (/^[1-3]$/.test(e.key)) Pages.pick(+e.key - 1);
  });
  addEventListener("keyup", (e) => { if (KEYS[e.code]) S.keys.delete(KEYS[e.code]); }); addEventListener("blur", () => S.keys.clear());
  const ground = (x, y) => { // where a click meets the street
    const box = canvas.getBoundingClientRect(), m = M.back(matrix), nx = (x - box.left) / box.width * 2 - 1, ny = 1 - (y - box.top) / box.height * 2, a = M.at(m, [nx, ny, -1]), b = M.at(m, [nx, ny, 1]), p = V.mul(a, 1 / a[3]), q = V.mul(b, 1 / b[3]), d = V.unit(V.sub(q, p)); return { from: p, dir: d, at: d[1] < -0.005 ? V.add(p, V.mul(d, (0.12 - p[1]) / d[1])) : null };
  };
  const GO = (p) => { S.aim = { p, far: near(p, S.you) }; S.path = walls.way(S.you.x, S.you.z, p.x + Math.sin(p.turn) * 1.5, p.z + Math.cos(p.turn) * 1.5); if (near(p, S.you) < 2.0) { S.path = []; S.aim = null; meet(p); } };
  canvas.addEventListener("pointerdown", (e) => { S.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { const d = S.drag; if (!d || d.id !== e.pointerId || S.mode !== "walk") return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY; if (d.moved > 7) { S.yaw -= dx * 0.0052; S.pitch = Math.max(-0.05, Math.min(1.0, S.pitch + dy * 0.004)); } });
  canvas.addEventListener("pointerup", (e) => {
    const d = S.drag; S.drag = null; if (!d || d.moved > 7 || S.mode !== "walk" || !matrix) return; const ray = ground(e.clientX, e.clientY);
    let best = null, close = 0.75; for (const p of [...Object.values(people).filter((q) => q.tale), ...animals]) { const h = p.name ? 0.35 : p.tale.sits ? 0.8 : 1.1, v = V.sub([p.x, h, p.z], ray.from), along = V.dot(v, ray.dir), off = V.len(V.sub(v, V.mul(ray.dir, along))), size = (p.name ? 0.55 : 0.85) + along * 0.012; if (along > 0 && off < size && off < close + along * 0.012 && along < 45) { close = off; best = p; } }
    if (best) GO(best); else if (ray.at && V.len(V.sub(ray.at, ray.from)) < 60) { S.aim = { far: 0 }; S.path = walls.way(S.you.x, S.you.z, ray.at[0], ray.at[2]); }
  });
  canvas.addEventListener("pointercancel", () => { S.drag = null; });
  canvas.addEventListener("wheel", (e) => { if (S.mode !== "walk" || document.activeElement !== canvas) return; e.preventDefault(); S.far = Math.max(2.6, Math.min(9, S.far + e.deltaY * 0.004)); }, { passive: false });
  const stick = $("stick"), knob = $("knob"); if (phone) stick.classList.add("shown");
  const move = (e) => { const b = stick.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * r * 0.62}px, ${y * r * 0.62}px)`; S.stick = l > 0.14 ? [x, y] : null; };
  stick.addEventListener("pointerdown", (e) => { stick.setPointerCapture(e.pointerId); move(e); }); stick.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "touch") move(e); }); for (const n of ["pointerup", "pointercancel"]) stick.addEventListener(n, () => { S.stick = null; knob.style.transform = ""; });

  // ------------------------------------------------------------- beginning
  function begin() {
    const old = keep.get("visit"); Pages.start({ looks: CAST.you, old, choose: (i, again) => { if (again) { S.first = old.first; S.part = old.part; S.time = S.wantTime = S.part; revive(); } S.chosen = i; S.you = people["you" + i]; S.you.way = "stand"; S.mode = "walk"; { const g = goal(); S.you.turn = g ? turnTo(S.you, people[g.id]) : 0; S.yaw = S.you.turn + Math.PI + 0.22; S.pitch = 0.16; } Pages.hud(S, goal()); canvas.focus({ preventScroll: true }); if (!again) Pages.part(TOWN.parts[0], () => canvas.focus({ preventScroll: true })); } });
  }
  function revive() { const f = S.first; if ("maya" in f) props.roasting = true; if ("nina" in f) props.sold = true; if ("nick" in f) props.late = true; if ("grant" in f) props.water = true; if ("victor" in f) props.floors = 11; if ("ada" in f) props.rocket = { gone: true }; if ("walter" in f) { props.biscuit.follows = true; props.biscuit.way = "stand"; Object.assign(people.theo, { x: -4.5, z: -13.4, turn: -2 }); } }
  Pages.setup({
    calm: (v) => { calm.on = v; }, calmNow: calm.on, sound: (v) => { Sound.turn(v); }, voices: (v) => { if (!v) Sound.speak(""); }, act: () => { if (S.close) meet(S.close); }, pause: (v) => { paused = v; if (v) S.keys.clear(); },
    people: () => TALES.map((t) => ({ t, state: t.id in S.first ? "met" : t.part === S.part ? "waiting" : "later" })), go: (t) => { S.wish = t; Pages.hud(S, t); GO(people[t.id]); canvas.focus({ preventScroll: true }); }, again: () => location.reload(),
  });
  window.MAPLE = { S, TALES, people, animals, talk: (id) => talk(people[id]), walls, SHOT, finale, draw: () => sharp }; // for the tests
  requestAnimationFrame(frame);
})();
