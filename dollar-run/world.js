// The world map game: seven events, a globe, and the people who live through them. Then your own shock.
// The events are in news.js, the figures in world-data.js, the shapes in globe.js, the words in paper.js.
"use strict";

(() => {
  const { V, M, KIND, Shape } = GL, $ = (id) => document.getElementById(id), canvas = $("stage-view"), stage = $("stage");
  const calm = { on: matchMedia("(prefers-reduced-motion: reduce)").matches };
  const keep = { get(k) { try { return JSON.parse(localStorage.getItem("shock:" + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem("shock:" + k, JSON.stringify(v)); } catch { /* private window: play on without it */ } } };
  const view = GL.open(canvas);
  if (!view) { $("no-3d").hidden = false; $("start-panel").hidden = true; stage.classList.add("flat"); Paper.stories(); return; }

  const old = keep.get("first"), S = { mode: "start", i: 0, step: "", t: 0, first: old && typeof old === "object" ? old : {}, lon: 20, lat: 14, wantLon: 20, wantLat: 14, speed: 0, zoom: 1, wantZoom: 1, drag: null, lit: 0, wave: -9, waveAt: [0, 0], shock: -99, over: null, look: null, map: null, box: [0, 0, 1, 1], cam: null };
  const event = () => NEWS[S.i], land = Paper.land, name = Paper.name;

  // ------------------------------------------------------------- shapes
  const mesh = {}, put = (key, make) => { const s = new Shape(); make(s); mesh[key] = view.upload(s); };
  put("sea", (s) => s.ball(0, 0, 0, 1, 1, 1, "#123f63", KIND.leather, 96));
  put("floor", (s) => { s.lathe(0, 0, [[0.01, 0], [1.74, 0], [1.75, -0.01], [1.75, -0.05]], "#22303b", 0, 96); s.lathe(0, 0, [[1.752, -0.012], [1.752, -0.030]], "#f47230", KIND.lamp, 96); });
  put("ship", (s) => { // it sails towards +z, its deck is up (+y)
    const hull = (y, w, l) => ({ c: y > 0 ? "#22282f" : "#b3261e", p: [[-w, y, -l], [w, y, -l], [w, y, l * 0.55], [w * 0.55, y, l * 0.88], [0, y, l], [-w * 0.55, y, l * 0.88], [-w, y, l * 0.55]] });
    s.skin([hull(-0.05, 0.13, 0.9), hull(0.03, 0.18, 0.96), hull(0.14, 0.19, 1)], 0, { ends: true, flat: true }); s.box(0, 0.14, -0.74, 0.26, 0.24, 0.16, "#f4f1ea"); s.box(0, 0.38, -0.78, 0.10, 0.10, 0.08, "#e2571a");
    ["#e2571a", "#f4f1ea", "#257de0", "#f2a600", "#0b7a5b"].forEach((c, i) => s.box(0, 0.14, -0.48 + i * 0.22, 0.30, 0.12 + (i % 2) * 0.07, 0.19, c));
  });
  put("bulk", (s) => { // for oil, grain and ore: a long deck with hatches
    const hull = (y, w, l, c) => ({ c, p: [[-w, y, -l], [w, y, -l], [w, y, l * 0.6], [w * 0.6, y, l * 0.9], [0, y, l], [-w * 0.6, y, l * 0.9], [-w, y, l * 0.6]] });
    s.skin([hull(-0.05, 0.14, 0.95, "#8f2f14"), hull(0.03, 0.20, 1.02, "#22282f"), hull(0.12, 0.21, 1.06, "#22282f"), hull(0.121, 0.19, 1.02, "#c2532a")], 0, { ends: true, flat: true }); s.box(0, 0.12, -0.80, 0.30, 0.26, 0.16, "#f4f1ea"); s.box(0, 0.38, -0.84, 0.10, 0.10, 0.08, "#257de0"); for (let i = 0; i < 5; i++) s.box(0, 0.12, -0.50 + i * 0.27, 0.24, 0.05, 0.20, "#f2d7c0");
  });
  put("plane", (s) => { s.ball(0, 0, 0, 0.11, 0.11, 0.95, "#ffffff", KIND.shine, 14); s.tri([0.05, 0, 0.32], [0.98, 0, -0.32], [0.05, 0, -0.10], "#dfe5ea"); s.tri([0.05, 0, -0.10], [0.98, 0, -0.32], [0.05, 0, 0.32], "#dfe5ea"); s.tri([-0.05, 0, 0.32], [-0.05, 0, -0.10], [-0.98, 0, -0.32], "#dfe5ea"); s.tri([-0.05, 0, 0.32], [-0.98, 0, -0.32], [-0.05, 0, -0.10], "#dfe5ea"); s.box(0, 0.05, -0.80, 0.03, 0.34, 0.20, "#e2571a"); s.box(0, 0.02, -0.82, 0.62, 0.02, 0.16, "#dfe5ea"); });
  put("coin", (s) => s.within([M.turnX(Math.PI / 2)], () => s.lathe(0, 0, [[0.01, -0.09], [0.52, -0.09], [0.60, -0.05], [0.60, 0.05], [0.52, 0.09], [0.01, 0.09]], "#f2a600", KIND.metal, 24)));
  put("ring", (s) => { for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, b = (i + 1) / 64 * Math.PI * 2, p = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r]; s.quad(p(a, 1), p(a, 0.86), p(b, 0.86), p(b, 1), [2.4, 0.75, 0.25], KIND.lamp); } });
  const dash = (at, key) => put(key, (s) => { const L = way(at), n = Math.round(L.total / 0.034); for (let i = 0; i < n; i++) { const a = along(L, i / n), b = along(L, (i + 0.5) / n), up = V.unit(a), side = V.mul(V.unit(V.cross(V.sub(b, a), up)), 0.0022), r = 1.0035; s.quad(...[V.add(a, side), V.add(b, side), V.sub(b, side), V.sub(a, side)].map((p) => V.mul(p, r)), [1, 1, 1], 0); } });

  // A way over the globe: great circles from bend to bend.
  function way(at) { const p = at.map((q) => Globe.on(...q)), len = p.slice(1).map((b, i) => Math.acos(Math.min(1, V.dot(p[i], b)))); return { p, len, total: len.reduce((a, b) => a + b, 0) }; }
  function along(L, s) { let d = Math.min(0.99999, Math.max(0, s)) * L.total, i = 0; while (i < L.len.length - 1 && d > L.len[i]) d -= L.len[i++]; const t = L.len[i] ? d / L.len[i] : 0, o = L.len[i], k = Math.sin(o) || 1; return V.add(V.mul(L.p[i], Math.sin((1 - t) * o) / k), V.mul(L.p[i + 1], Math.sin(t * o) / k)); }

  // ------------------------------------------------------------- countries, people and animals arrive one by one, so that the page stays alive
  const FLOOR = -1.10, lands = LANDS.map((l) => ({ l, mesh: null, up: 0, wantUp: 0, paint: GL.color(Globe.TONE.calm).slice(), want: GL.color(Globe.TONE.calm), from: 0, shown: Globe.TONE.calm })), byCode = new Map(lands.map((x) => [x.l.c, x])), people = {}, pets = {}, work = [];
  for (const x of lands) work.push(() => { x.mesh = view.upload(Globe.country(x.l)); });
  const GROUP = [["kenji", -1.17, 0.62], ["ama", -0.84, 0.90], ["jonas", -0.46, 1.00], ["chanda", -0.03, 1.06], ["samir", 0.40, 1.00], ["carol", 0.79, 0.88], ["aisha", 1.15, 0.62]];
  GROUP.forEach(([id, x, z], i) => work.push(() => { const o = CAST[id]; people[id] = People.actor(view.upload(People.person(o)), { size: (o.size || 1) * 0.36, seed: i * 1.7 + 0.4, looks: o, x, y: FLOOR, z, turn: -x * 0.35, way: i % 3 === 0 ? "wave" : "stand", mood: 1 }); }));
  const pet = (id, looks, o) => work.push(() => { const made = Animals.fourLegs(looks); pets[id] = Animals.actor(view.upload(made.shape), made, { y: FLOOR, size: (looks.scale || 1) * 0.36, ...o }); });
  pet("cat", { cat: true, back: "#8f8a84", belly: "#f2efe9", stripes: true, eyes: "#7fa33a" }, { x: -0.25, z: 1.18, turn: 0.2, way: "sit" }); pet("dog", { collar: "#257de0" }, { x: 0.20, z: 1.20, turn: -0.2, way: "sit" });

  // ------------------------------------------------------------- the map: a value for every country becomes a color and a height
  const PLAIN = { title: "", values: null };
  function show(map, wave = true) { // map: { of, title, unit, full, amount, value(l) → number, "shut" or null }
    S.map = map; S.wave = wave && !calm.on ? S.t : -9; let shut = false, gaps = false; const rows = [];
    for (const x of lands) {
      const v = map ? map.value(x.l) : 0; x.value = v; let tone = Globe.TONE.calm, up = 0;
      if (map) { if (v === "shut") { tone = Globe.TONE.shut; shut = true; } else if (v === null || v === undefined) { tone = Globe.TONE.none; if (x.l.gdp) gaps = true; } else { tone = Globe.tone(v / map.full, map.amount); up = Math.min(1, Math.abs(v) / map.full) * 0.055; rows.push(x); } }
      if (map && map.quiet && v === 0) { tone = "#4a5560"; up = 0; }
      x.want = GL.color(tone); x.wantUp = up; x.shown = tone; const a = Globe.on(...x.l.at), b = Globe.on(...S.waveAt); x.from = S.wave + Math.acos(Math.max(-1, Math.min(1, V.dot(a, b)))) * 0.75;
    }
    Paper.key(map ? { ...map, shut, gaps } : null); rows.sort((a, b) => b.value - a.value); if (map) Paper.table(`${map.title}, ${map.unit}`, [...rows.map((x) => [x.l, text(x.value)]), ...lands.filter((x) => x.value === "shut").map((x) => [x.l, "cannot ship"])]); return rows;
  }
  const text = (v) => (v === "shut" ? "cannot ship" : v === null || v === undefined ? "no figures" : S.map && S.map.amount ? Paper.round(v) + "%" : Paper.change(v));
  const mapOf = (n) => { const [full, amount] = Globe.SCALE[n.map.of]; return { ...n.map, full, amount: Boolean(amount), quiet: n.id === "magnets", value: Globe.EFFECT[n.map.of] }; };

  // ------------------------------------------------------------- what moves over the globe
  const SEA = { ship: true, bulk: true }; let traffic = [];
  function routes(id) {
    traffic = []; const list = id === "lab" || id === "start" ? [...ROUTES.building, ...ROUTES.tariff, ...ROUTES.strait, ...ROUTES.airports.slice(0, 5)] : ROUTES[id];
    list.forEach((r, k) => { const L = way(r.at), key = `line-${id}-${k}`; if (r.kind !== "coin" && !mesh[key]) dash(r.at, key); traffic.push({ ...r, L, line: r.kind === "coin" ? null : key, speed: (r.kind === "plane" ? 0.16 : r.kind === "coin" ? 0.10 : 0.05) / L.total, on: Array.from({ length: r.n }, (_, i) => ({ s: (i + 0.5) / r.n, back: r.kind === "plane" && i % 2 === 1, size: 1 })) }); });
  }
  function move(dt) {
    const hit = S.shock > -90, slow = calm.on ? 0 : dt;
    for (const r of traffic) {
      const held = hit && r.hold ? r.on.filter((q) => q.s <= r.hold).sort((a, b) => b.s - a.s) : [];
      r.on.forEach((q, i) => {
        let v = r.speed * (r.kind === "coin" && hit ? 2 : 1), want = 1; const rank = held.indexOf(q); if (rank >= 0 && q.s + v * slow > r.hold - rank * 0.011) v = 0;
        q.s += v * slow; if (q.s >= 1) { q.s = 0; if (hit && r.hold) q.s = Math.max(0.0001, r.hold - (held.length + 1) * 0.011); if (hit && r.stops) q.gone = true; }
        if (hit && ((r.fewer && i % 3 !== 0) || (r.stops && i % 4 !== 9 && S.t - S.shock > 2 + (i * 1.3) % 3))) want = 0; if (SEA[r.kind]) want *= Math.min(1, q.s * 60 + 0.2, (1 - q.s) * 60); else want *= Math.min(1, q.s * 14, (1 - q.s) * 14); q.size += (Math.max(0, want) - q.size) * Math.min(1, dt * 3);
      });
    }
  }
  function drawTraffic(things, world) {
    for (const r of traffic) {
      if (r.line) things.push({ mesh: mesh[r.line], model: world, tint: S.shock > -90 && r.hold ? [0.9, 0.28, 0.08, 0.9] : [0.30, 0.46, 0.60, 0.95], shadow: false });
      for (const q of r.on) {
        if (q.size < 0.03) continue; const s = q.back ? 1 - q.s : q.s, a = along(r.L, s), b = along(r.L, Math.min(1, Math.max(0, s + (q.back ? -0.004 : 0.004)))), high = SEA[r.kind] ? 1.004 : 1.02 + Math.sin(Math.PI * s) * Math.min(0.34, r.L.total * 0.17), size = (SEA[r.kind] ? 0.031 : r.kind === "plane" ? 0.034 : 0.030) * q.size;
        const up = V.unit(a); let ahead = V.sub(V.mul(b, SEA[r.kind] ? 1 : (1.02 + Math.sin(Math.PI * Math.min(1, Math.max(0, s + (q.back ? -0.004 : 0.004)))) * Math.min(0.34, r.L.total * 0.17)) / high), a); ahead = V.unit(V.len(ahead) > 1e-6 ? ahead : V.cross(up, [0, 1, 0]));
        const side = V.unit(V.cross(up, ahead)), top = V.cross(ahead, side), p = V.mul(up, high); let m = new Float32Array([...side, 0, ...top, 0, ...ahead, 0, ...p, 1]); m = GL.chain(world, m, M.size(size), ...(r.kind === "coin" ? [M.turnY(S.t * 3 + q.s * 40)] : [])); things.push({ mesh: mesh[r.kind], model: m });
      }
    }
  }

  // ------------------------------------------------------------- the camera: the scene always fits into the free part of the picture
  const FOV = 0.42, TILT = 0.10;
  function free() { // the part of the picture without words, in shares of its size
    const w = canvas.clientWidth, h = canvas.clientHeight, wide = w > 900, p = S.mode === "start" ? $("start-panel") : $("panel"), top = S.mode === "start" ? 0 : $("years").offsetHeight, low = !$("key").hidden ? $("key").offsetHeight : 0;
    const at = wide || p.hidden ? "" : p.offsetHeight + "px"; if ($("key").style.bottom !== at) $("key").style.bottom = at;
    if (wide) return [p.hidden ? 0 : p.offsetWidth / w, top / h, $("facts").hidden ? 1 : 1 - $("facts").offsetWidth / w, 1 - (S.mode === "start" ? 0 : low * 0.5 / h)];
    return S.mode === "start" ? [0, p.offsetHeight / h, 1, 1] : [0, top / h, 1, 1 - ((p.hidden ? 0 : p.offsetHeight) + low) / h];
  }
  function frame() { // what has to be seen: [middle x, middle y, half width, half height]
    if (S.mode === "start") return [0, -0.23, 1.44, 1.30]; if (S.step === "news") return [0, 0, 0.80, 0.80]; if (S.mode === "lab" || S.mode === "end" || S.step === "answer" || S.step === "theory") return [0, 0, 1.08, 1.08]; return [-0.30, -0.19, 1.44, 1.29];
  }
  let base = M.one(), undo = M.one(), pic = null;
  function camera(dt) {
    const b = free(), f = frame(), w = canvas.width, h = canvas.height, k = 1 - Math.exp(-dt * (calm.on ? 60 : 3.4)); if (!S.cam) S.cam = [...b, ...f]; else [...b, ...f].forEach((v, i) => { S.cam[i] += (v - S.cam[i]) * k; });
    const [x0, y0, x1, y1, cx, cy, hw, hh] = S.cam, tall = Math.tan(FOV / 2), px = Math.min((x1 - x0) * w / 2 / hw, Math.max(0.12, y1 - y0) * h / 2 / hh), D = h / 2 / (tall * px), ox = ((x0 + x1) / 2 * w - w / 2) / px, oy = (h / 2 - (y0 + y1) / 2 * h) / px;
    const ahead = [0, -Math.sin(TILT), -Math.cos(TILT)], up = [0, Math.cos(TILT), -Math.sin(TILT)], at = V.add([cx - ox, 0, 0], V.mul(up, cy - oy)), eye = V.sub(at, V.mul(ahead, D)); return { eye, at, D };
  }

  // ------------------------------------------------------------- the clock
  let last = 0, sharp = Math.min(2, devicePixelRatio || 1), slow = 0, paused = false, ready = false; if (matchMedia("(pointer: coarse)").matches) { sharp = Math.min(1.6, sharp); view.setShadow(1024); }
  const fit = () => { const w = Math.round(canvas.clientWidth * sharp), h = Math.round(canvas.clientHeight * sharp); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } }, total = work.length;
  function tick(now) {
    requestAnimationFrame(tick); const real = Math.min(0.1, (now - last) / 1000); last = now; if (document.hidden) return;
    if (work.length) { const until = performance.now() + 24; while (work.length && performance.now() < until) work.shift()(); Paper.loading(1 - work.length / total); if (!work.length) { ready = true; stage.classList.add("ready"); } }
    const dt = paused ? 0 : Math.min(0.05, real); S.t += dt; if (S.t > 3 && ready) { slow = slow * 0.95 + real * 0.05; if (slow > 0.030 && sharp > 0.7) { sharp = Math.max(0.7, sharp * 0.85); slow = 0.016; } } fit(); draw(dt, real);
  }
  function draw(dt, real) {
    // the globe turns: by itself, by hand, or to the place of the event
    if (!S.drag) { if (S.mode === "start" || S.mode === "end") S.wantLon += calm.on ? 0 : dt * -5; else if (Math.abs(S.speed) > 0.5) { S.wantLon -= S.speed * dt; S.speed *= Math.exp(-dt * 3); } const k = 1 - Math.exp(-real * (calm.on ? 60 : 2.6)); let d = ((S.wantLon - S.lon) % 360 + 540) % 360 - 180; S.lon += d * k; S.lat += (S.wantLat - S.lat) * k; }
    const world = base = M.mul(M.turnX(S.lat * Globe.RAD), M.turnY(-S.lon * Globe.RAD)), cam = camera(real), things = [{ mesh: mesh.sea }];
    if (S.mode !== "lab" && S.step !== "news" && S.step !== "answer" && S.step !== "theory" && S.mode !== "end") things.push({ mesh: mesh.floor, model: M.move(0, FLOOR, 0.1) });
    for (const x of lands) {
      if (!x.mesh) continue; if (S.t >= x.from) { const k = calm.on ? 1 : 1 - Math.exp(-real * 5); for (let i = 0; i < 3; i++) x.paint[i] += (x.want[i] - x.paint[i]) * k; x.up += (x.wantUp - x.up) * k; }
      const near = S.over === x.l || S.look === x.l || (S.step === "ask" && event().options.includes(x.l.c)), up = x.up + (near ? 0.018 : 0); things.push({ mesh: x.mesh, model: up > 0.0005 ? M.mul(world, M.size(1 + up)) : world, paint: near ? x.paint.map((v) => v * 0.6 + 0.4) : x.paint });
    }
    move(dt); drawTraffic(things, world);
    if (S.shock > -90 && S.step === "news" && !calm.on) for (const lag of [0, 0.7]) { const a = ((S.t - S.shock + lag) % 1.4) / 1.4, p = Globe.on(...event().place), up = V.unit(p), side = V.unit(V.cross([0, 1, 0], up)), fwd = V.cross(side, up), r = 0.015 + a * 0.11; things.push({ mesh: mesh.ring, model: M.mul(world, new Float32Array([...V.mul(side, r), 0, ...up, 0, ...V.mul(fwd, r), 0, ...V.mul(up, 1.010 + a * 0.004), 1])), tint: [0.02, 0.07, 0.12, a * a], shadow: false }); }
    for (const p of cast()) { p.step(real && !paused ? Math.min(0.05, real) : 0, S.t); things.push({ mesh: p.mesh, model: p.model, bones: p.bones }); }
    // while the map has colors, the light comes from the front, so that no color lies in the shadow
    S.lit += ((S.map ? 1 : 0) - S.lit) * (1 - Math.exp(-real * 3)); const sun = V.unit(V.mix([0.80, 0.78, 0.62], [0.30, 0.55, 1.0], S.lit)), soft = (a, b) => V.mix(a, b, S.lit);
    pic = view.draw(things, { eye: cam.eye, at: cam.at, fov: FOV, near: 0.5, far: 60, sun, sunColor: soft([2.9, 2.6, 2.25], [1.9, 1.82, 1.72]), sky: soft([0.26, 0.40, 0.62], [0.50, 0.56, 0.66]), haze: [0.30, 0.38, 0.48], ground: soft([0.20, 0.20, 0.22], [0.52, 0.52, 0.54]), time: S.t, exposure: 0.60, fog: 0, space: 1, shadowAt: [0, -0.1, 0.2], shadowSpan: 4.4 }); undo = M.back(pic); signs();
  }

  // ------------------------------------------------------------- the person who tells, and the animal beside them
  const SPOT = [-1.24, 0.62];
  function cast() { if (S.mode === "start") return Object.values(pets); if (S.mode !== "event" || S.step === "news" || S.step === "answer" || S.step === "theory") return []; const w = event().who; return [people[w.id], ...(w.pet ? [pets[w.pet]] : [])].filter(Boolean); }
  function enter(n) { const p = people[n.who.id], a = n.who.pet && pets[n.who.pet], o = CAST[n.who.id]; if (p) { Object.assign(p, { x: SPOT[0], z: SPOT[1], turn: 0.10, way: "wave", mood: 0.6, size: (o.size || 1) * 0.58 }); setTimeout(() => { if (event() === n && S.step === "say") p.way = "talk"; }, 900); } if (a) Object.assign(a, { x: SPOT[0] + 0.40, z: SPOT[1] + 0.26, turn: -0.25, way: "sit", size: 0.58 }); }
  const act = (wayOf, mood) => { const p = people[event().who.id]; if (p) { p.way = wayOf; p.mood = mood; } };
  function voice(line) { const p = people[event().who.id]; if (p) p.voice = 1; clearTimeout(S.hush); S.hush = setTimeout(() => { if (p) p.voice = 0; }, 900 + line.length * 45); Sound.speak(Paper.on("voices") ? line : "", CAST[event().who.id].voice, NEWS.indexOf(event())); }

  // ------------------------------------------------------------- one event, from the news to the theory
  const turnTo = (lon, lat) => { S.wantLon = lon; S.wantLat = Math.max(-55, Math.min(60, lat)); S.speed = 0; };
  const step = (s) => { S.step = s; Paper.facts(null); S.look = null; Paper.years(S.first, event().id); };
  function open(id) {
    begin(); S.mode = "event"; S.i = NEWS.findIndex((n) => n.id === id); const n = event(); S.waveAt = n.place; S.shock = -99; Sound.speak(""); show(null, false); routes(n.id); step("news"); turnTo(...n.place); Paper.news(n, listen); setTimeout(() => { if (event() === n && S.mode === "event") { S.shock = S.t; Sound.play("wave"); } }, calm.on ? 0 : 1500);
  }
  function listen() { const n = event(); if (S.shock < -90) S.shock = S.t; step("say"); turnTo(...n.who.from); enter(n); line(0); }
  function line(i) { const n = event(); if (i) act("show", 0); voice(n.say[i]); Paper.say(n, i, () => (i + 1 < n.say.length ? line(i + 1) : question())); }
  function question() { const n = event(); step("ask"); act("think", 0); voice(n.ask); turnTo(...n.view); Paper.ask(n, choose); }
  function choose(option) {
    const n = event(), right = option === n.right; if (!(n.id in S.first)) { S.first[n.id] = right; keep.set("first", S.first); } Sound.play(right ? "right" : "wrong"); Sound.speak(""); step("answer"); turnTo(...(right && /^[A-Z]{3}$/.test(n.right) ? n.view : n.view)); show(mapOf(n)); Paper.answer(n, right, theory);
  }
  function theory() { const n = event(), left = NEWS.filter((x) => !(x.id in S.first)), next = left.find((x) => NEWS.indexOf(x) > S.i) || left[0]; step("theory"); Paper.theory(n, next, !next); }
  function end() { begin(); S.mode = "end"; S.step = ""; show(null); routes("start"); S.shock = -99; Paper.facts(null); Paper.years(S.first, ""); Paper.end(S.first); Sound.play("done"); }
  function begin() { $("start-panel").hidden = true; stage.classList.add("playing"); $("years").hidden = false; }

  // ------------------------------------------------------------- your own shock
  const SLIDERS = [{ id: "oil", name: "Fuel", min: -60, max: 100, step: 1, unit: "%" }, { id: "food", name: "Food", min: -40, max: 60, step: 1, unit: "%" }, { id: "metal", name: "Metals", min: -60, max: 60, step: 1, unit: "%" }, { id: "guests", name: "Foreign guests", min: -100, max: 50, step: 1, unit: "%" }, { id: "sent", name: "Money sent home", min: -60, max: 40, step: 1, unit: "%" }, { id: "rate", name: "Debt interest", min: -3, max: 6, step: 0.25, unit: " points" }], own = { oil: 0, food: 0, metal: 0, guests: 0, sent: 0, rate: 0, shut: false };
  const first = (l) => { // the sum of all first effects, in percent of GDP
    if (own.shut && WORLD.behind.includes(l.c)) return "shut"; let sum = 0, any = false; for (const [k, move_] of [["fuel", own.oil], ["food", own.food], ["metal", own.metal], ["guests", own.guests], ["sent", own.sent], ["debt", -own.rate]]) if (move_ && l[k]) { sum += l[k][0] * move_ / 100; any = true; } return any ? sum : SLIDERS.some((s) => own[s.id]) ? null : 0;
  };
  function recount(wave) {
    const full = 5, rows = show({ of: "own", title: "First effect of your shock", unit: "% of GDP", full, amount: false, value: first }, wave), real = rows.filter((x) => Math.abs(x.value) > 0.05), big = real.filter((x) => x.l.people && x.l.people[0] > 3e5); // very small islands stay on the map, but not in the list
    Paper.rank(big.filter((x) => x.value > 0).slice(0, 5).map((x) => [x.l, x.value]), big.filter((x) => x.value < 0).slice(-5).reverse().map((x) => [x.l, x.value]), (l) => look(l));
  }
  function openLab() {
    begin(); S.mode = "lab"; S.step = ""; Sound.speak(""); S.shock = -99; routes("lab"); Paper.facts(null); S.look = null; Paper.years(S.first, "lab"); turnTo(30, 20); if (!SLIDERS.some((s) => own[s.id])) own.oil = 20; drawLab(); S.waveAt = [30, 20]; recount(true);
  }
  const drawLab = () => Paper.lab(SLIDERS, own, { move: () => recount(false), shut: () => recount(false), preset: (p) => { for (const k in own) own[k] = k === "shut" ? false : 0; Object.assign(own, p.set); drawLab(); recount(true); Sound.play("tick"); } });
  function look(l) { S.look = l; turnTo(...l.at); const x = byCode.get(l.c), m = S.map; Paper.facts(l, m ? text(x.value) : undefined, m ? (m.of === "own" ? "of GDP, the first effect of your shock" : `${m.unit.replace("% ", "")}: ${m.title[0].toLowerCase() + m.title.slice(1)}`) : undefined); }

  // ------------------------------------------------------------- signs on the globe
  const spot = (lon, lat, high = 1.03) => { const p = M.at(base, Globe.on(lon, lat, high)); const c = S.eye || [0, 0, 6]; void c; const q = M.at(pic, p); const see = p[2] > 0.16; return see && q[3] > 0 ? [(q[0] / q[3] * 0.5 + 0.5) * canvas.clientWidth, (0.5 - q[1] / q[3] * 0.5) * canvas.clientHeight] : null; };
  function signs() {
    const list = [], sign = (l, o = {}) => { if (!list.some((s) => s.id === l.c)) list.push({ id: l.c, at: spot(...l.at, 1.02 + byCode.get(l.c).up), name: l.n, ...o }); };
    if (S.mode === "event") {
      const n = event(), codes = n.options.filter((o) => /^[A-Z]{3}$/.test(o)); if (S.step === "news") list.push({ id: "place", at: spot(...n.place, 1.03), name: PLACES[n.id], cls: "big" });
      if (S.step === "say") list.push({ id: "home", at: spot(...n.who.from), name: HOME[n.who.id] }); if (S.step === "ask") codes.forEach((c) => sign(land(c), { cls: "option" }));
      if ((S.step === "answer" || S.step === "theory") && S.t > byCode.get(codes[0] || "USA").from) for (const c of [...codes, ...(EXTRA[n.id] || [])]) sign(land(c), { value: text(byCode.get(c).value), cls: c === n.right ? "option" : "" });
    }
    if (S.mode === "lab") { const v = lands.filter((x) => typeof x.value === "number" && Math.abs(x.value) > 0.05 && x.l.people && x.l.people[0] > 3e5).sort((a, b) => b.value - a.value); for (const x of [...v.filter((x) => x.value > 0).slice(0, 3), ...v.filter((x) => x.value < 0).slice(-3)]) sign(x.l, { value: text(x.value) }); }
    for (const l of [S.look, S.over]) if (l) { const has = list.find((s) => s.id === l.c); if (has) { if (S.map) has.value = text(byCode.get(l.c).value); has.cls = "option"; } else sign(l, { value: S.map ? text(byCode.get(l.c).value) : "", cls: "option" }); }
    Paper.signs(list);
  }
  const PLACES = { strait: "Strait of Hormuz", magnets: "China", rate: "Washington", harvest: "Ukraine", airports: "Maldives", tariff: "United States", building: "China" }, HOME = { kenji: "Osaka", jonas: "Stuttgart", ama: "Accra", samir: "Beirut", aisha: "Malé", carol: "Ohio", chanda: "Kitwe" };
  const EXTRA = { strait: ["DEU", "IND"], magnets: ["CHN", "USA", "AUS", "MMR"], rate: ["MNG", "EGY"], harvest: ["UKR", "BRA"], airports: ["USA", "CHN"], tariff: ["VNM", "MEX", "KOR", "USA"], building: ["MNG", "PER"] };

  // ------------------------------------------------------------- hands: turn the globe, pick a country
  function under(e) { // the country under the pointer
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, un = (z) => { const p = M.at(undo, [x, y, z]); return [p[0] / p[3], p[1] / p[3], p[2] / p[3]]; }, a = un(-1), d = V.unit(V.sub(un(1), a)), R = 1.02, b = V.dot(a, d), q = b * b - V.dot(a, a) + R * R; if (q < 0) return null;
    const p = V.add(a, V.mul(d, -b - Math.sqrt(q))), m = base, back = [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[4] * p[0] + m[5] * p[1] + m[6] * p[2], m[8] * p[0] + m[9] * p[1] + m[10] * p[2]]; return Globe.find(...Globe.place(back));
  }
  canvas.addEventListener("pointerdown", (e) => { if (!ready || S.mode === "start") return; canvas.setPointerCapture(e.pointerId); S.drag = { x: e.clientX, y: e.clientY, far: 0, t: e.timeStamp }; S.speed = 0; });
  canvas.addEventListener("pointermove", (e) => {
    if (S.drag) { const dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y, k = 0.22 * 640 / Math.max(300, canvas.clientHeight); S.drag.far += Math.abs(dx) + Math.abs(dy); if (S.drag.far > 4) { S.lon -= dx * k; S.lat = Math.max(-70, Math.min(70, S.lat + dy * k)); S.wantLon = S.lon; S.wantLat = S.lat; S.speed = dx * k / Math.max(0.008, (e.timeStamp - S.drag.t) / 1000); } Object.assign(S.drag, { x: e.clientX, y: e.clientY, t: e.timeStamp }); return; }
    if (e.pointerType === "mouse" && S.mode !== "start" && S.step !== "news") { S.over = under(e); canvas.style.cursor = S.over ? "pointer" : "grab"; }
  });
  canvas.addEventListener("pointerup", (e) => { const d = S.drag; S.drag = null; if (!d || d.far > 6) return; S.speed = 0; const l = under(e); if (l) picked(l); });
  canvas.addEventListener("pointercancel", () => { S.drag = null; }); canvas.addEventListener("pointerleave", () => { S.over = null; });
  function picked(l) { if (S.mode === "event" && S.step === "ask") { const i = event().options.indexOf(l.c); if (i >= 0) Paper.pick(i); else Paper.toast(`${l.n} is not one of the three.`); } else look(l); }
  addEventListener("keydown", (e) => {
    if ((e.target.matches && e.target.matches("input, select, textarea")) || e.metaKey || e.ctrlKey || e.altKey) return; const turn = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (turn && document.activeElement === canvas) { e.preventDefault(); S.wantLon += turn[0]; S.wantLat = Math.max(-70, Math.min(70, S.wantLat + turn[1])); } else if (/^[1-3]$/.test(e.key)) Paper.pick(Number(e.key) - 1); else if (e.key === "Escape" && !$("facts").hidden) { Paper.facts(null); S.look = null; }
  });

  Paper.setup({
    start: () => { Sound.play("gate"); const n = NEWS.find((x) => !(x.id in S.first)); if (n) open(n.id); else end(); }, open, lab: openLab, end, again: () => { S.first = {}; keep.set("first", {}); open(NEWS[0].id); }, look: (l) => { if (S.mode === "start") openLab(); look(l); stage.scrollIntoView({ block: "start" }); }, closed: () => { S.look = null; canvas.focus({ preventScroll: true }); },
    calm: (v) => { calm.on = v; }, pause: (v) => { paused = v; }, sound: (v) => { Sound.turn(v); Sound.music(v); }, voices: (v) => { if (!v) Sound.speak(""); else if (S.mode === "event" && S.step === "say") voice($("panel").querySelector(".speech").textContent); },
  }, calm.on, Object.keys(S.first).length > 0 && Object.keys(S.first).length < 7);
  routes("start"); requestAnimationFrame(tick);
  window.SHOCK = { S, own, lands, open, listen, question, choose, theory, end, lab: openLab, recount, look, under, first, people }; // for the tests
})();
