// Connects the page to the game: keys, touch, the panel with the questions, the
// camera, and the screens before and after a map. The rules are in engine.js
// and the pictures are in draw.js.
"use strict";

const App = (() => {
  const $ = (id) => document.getElementById(id);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  const night = matchMedia("(prefers-color-scheme: dark)");
  const touch = matchMedia("(pointer: coarse)");
  const small = matchMedia("(max-width: 899px)");

  // Makes an element. Text is always added as text, never as HTML.
  function make(tag, settings = {}, ...inside) {
    const { data, ...rest } = settings;
    const element = Object.assign(document.createElement(tag), rest);
    Object.assign(element.dataset, data);
    element.append(...inside);
    return element;
  }
  const button = (text, className, onclick) => make("button", { type: "button", className, onclick }, text);
  const cents = (n) => `${n} ${n === 1 ? "cent" : "cents"}`;

  // The story comes first, then the five subjects.
  const ALL = [STORY, ...MAPS];
  const byId = (id) => ALL.find((one) => one.id === id);
  // The rooms that make up a map, by what they are called on the screen.
  const PART = (one) => (one === STORY ? "chapter" : "fork");

  // ------------------------------------------- what this device remembers

  const KEY = "dollar-run:v1";
  const saved = { best: {}, text: {}, seen: {}, calm: null, sound: false };
  try {
    const old = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const map of ALL) {
      for (const list of ["best", "text"]) {
        const number = (old[list] || {})[map.id];
        if (Number.isInteger(number) && number >= 0 && number <= Engine.FULL) saved[list][map.id] = number;
      }
      const seen = (old.seen || {})[map.id];
      if (Array.isArray(seen)) saved.seen[map.id] = seen.filter((id) => typeof id === "string");
    }
    if (typeof old.calm === "boolean") saved.calm = old.calm;
    if (typeof old.sound === "boolean") saved.sound = old.sound;
  } catch {
    // Nothing saved, or saving is blocked. The game works without it.
  }
  function keep() {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Same as above.
    }
  }

  // The questions of a new run, and a note of them, so the next run is new.
  function remember(run) {
    saved.seen[run.map] = run.forks.map((fork) => fork.question.id);
    keep();
  }
  function record(list, run) {
    const old = saved[list][run.map];
    const better = old === undefined || run.cents > old;
    if (better) saved[list][run.map] = run.cents;
    keep();
    return { better: better && old !== undefined, best: saved[list][run.map] };
  }

  // ----------------------------------------------------------- switches

  const calm = () => saved.calm ?? quiet.matches;
  function showSwitches() {
    for (const element of document.querySelectorAll("[data-switch]")) {
      const on = element.dataset.switch === "calm" ? calm() : saved.sound;
      element.setAttribute("aria-checked", String(on));
    }
  }
  function switchFor(name, text) {
    const element = make("button", { type: "button", className: "switch", data: { switch: name }, onclick: () => flip(name) }, text);
    element.setAttribute("role", "switch");
    return element;
  }
  function flip(name) {
    if (name === "calm") {
      saved.calm = !calm();
      if (game) {
        game.calm = calm();
        game.pennies = [];
        if (panel.dataset.kind === "hint") hint();
      }
      tell(calm() ? "Calm is on. Only you move now." : "Calm is off.");
    } else {
      saved.sound = !saved.sound;
      Sound.turn(saved.sound);
      Sound.play("cent");
    }
    keep();
    showSwitches();
  }

  // A short message for people who listen to the page.
  function tell(text) {
    $("say").textContent = text;
  }

  // ------------------------------------------------------------ screens

  let screen = "start";
  function show(name) {
    screen = name;
    for (const id of ["start", "play", "end", "text"]) $(id).hidden = id !== name;
    document.body.classList.toggle("playing", name === "play");
    if (name !== "play") {
      loop += 1; // the running game stops
      window.scrollTo(0, 0);
    }
    if (name === "start") drawCards();
    tell("");
  }

  // The browser's Back button leads to the maps, not off the page.
  function open(name) {
    if (location.hash !== `#${name}`) history.pushState(null, "", `#${name}`);
  }
  function followAddress() {
    const name = location.hash.slice(1);
    if (byId(name)) start(name);
    else if (name === "text") textMenu();
    else show("start");
  }
  function home() {
    if (location.hash) history.pushState(null, "", location.pathname + location.search);
    show("start");
    $("main").focus({ preventScroll: true });
  }

  // ------------------------------------------------------- start screen

  const cards = [];
  function buildCards() {
    $("maps").style.setProperty("--n", MAPS.length);
    for (const map of ALL) {
      const story = map === STORY;
      const canvas = make("canvas");
      canvas.setAttribute("aria-hidden", "true");
      const best = make("span", { className: "best" });
      const card = make(
        "button",
        { type: "button", className: `${story ? "story" : "map"} ${map.accent}` },
        ...(story ? [make("span", { className: "tag" }, "Start here")] : []),
        make("span", { className: "name" }, map.name),
        make("span", { className: "line" }, story ? "She opens a shop, builds an app, gets an offer, sells, and pays the tax. You are the first dollar in her till." : map.line),
        make("span", { className: "go" }, make("span", { className: "play-word" }, story ? "Play the story" : "Play"), best),
        canvas
      );
      card.addEventListener("click", () => {
        open(map.id);
        wipe(card, () => start(map.id));
      });
      if (story) $("story").append(card);
      else $("maps").append(make("li", {}, card));
      const entry = { map, story, card, canvas, best, board: Draw.board(canvas), game: Engine.newGame(map, QUESTIONS, { seed: 5 }), up: 0, goal: 0 };
      for (const event of ["pointerenter", "focus"]) card.addEventListener(event, () => lift(entry, 1));
      for (const event of ["pointerleave", "blur"]) card.addEventListener(event, () => lift(entry, 0));
      cards.push(entry);
    }
  }

  // Each card shows the real map. Pointing at it travels up the path.
  function drawCard(entry) {
    const { canvas, game: still, map, story } = entry;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    // The first room or two, with the coin at the start, fill the picture.
    const band = small.matches && !story;
    const count = story ? 3 : band ? 1 : 2;
    const box = boxOf(still.world.rooms.slice(0, count));
    const low = band || story ? 8 : 58; // room for the Play button
    const T = Math.min((w - 16) / box.wide, (h - low - 6) / box.high, story ? 26 : 13) * (story ? 1.25 : 1);
    const from = { a: box.a, b: box.b };
    const last = boxOf(still.world.rooms.slice(-count));
    const t = entry.up * entry.up * (3 - 2 * entry.up);
    const a = from.a + (last.a - from.a) * t;
    const b = from.b + (last.b - from.b) * t;
    const view = { T, dpr, w, h, x: b + a / 2, y: b - a / 2, focusX: w / 2, focusY: (h - low + 6) / 2, plain: !story };
    entry.board.frame(still, view, map.accent, night.matches);
  }

  // The size of some rooms on the screen, in halves of a tile, and their middle.
  function boxOf(rooms) {
    const tiles = rooms.flatMap((room) => room.tiles);
    const left = Math.min(...tiles.map((t) => t.x - t.y - 1));
    const right = Math.max(...tiles.map((t) => t.x - t.y + 1));
    const top = Math.min(...tiles.map((t) => (t.x + t.y) / 2)) - 0.6;
    const bottom = Math.max(...tiles.map((t) => (t.x + t.y) / 2 + 1)) + 0.4;
    return { wide: right - left, high: bottom - top, a: (left + right) / 2, b: (top + bottom) / 2 };
  }
  function drawCards() {
    for (const entry of cards) {
      drawCard(entry);
      const best = saved.best[entry.map.id];
      entry.best.textContent = best === undefined ? "" : `Best: ${best}\u00a2, ${Engine.rank(best)}`;
    }
  }

  let lifting = 0;
  function lift(entry, goal) {
    entry.goal = goal;
    if (quiet.matches || lifting) return;
    let before = performance.now();
    const move = (now) => {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      let busy = false;
      for (const one of cards) {
        const step = one.goal ? dt / (one.story ? 8 : 5) : -dt / 0.6;
        const next = Math.max(0, Math.min(1, one.up + step));
        if (next !== one.up) {
          one.up = next;
          drawCard(one);
          busy = true;
        }
      }
      lifting = busy && screen === "start" ? requestAnimationFrame(move) : 0;
    };
    lifting = requestAnimationFrame(move);
  }

  // The color of the map you chose grows until it fills the screen.
  function wipe(from, then) {
    if (quiet.matches || !from.animate) return then();
    const box = from.getBoundingClientRect();
    const sheet = make("div", { className: `wipe ${from.className}` });
    document.body.append(sheet);
    const inset = (top, right, bottom, left) => `inset(${top}px ${right}px ${bottom}px ${left}px)`;
    const grow = sheet.animate(
      [{ clipPath: inset(box.top, innerWidth - box.right, innerHeight - box.bottom, box.left) }, { clipPath: inset(0, 0, 0, 0) }],
      { duration: 260, easing: "cubic-bezier(.5, 0, .2, 1)", fill: "forwards" }
    );
    grow.onfinish = () => {
      then();
      sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }).onfinish = () => sheet.remove();
    };
  }

  // ------------------------------------------------------------ playing

  let map = null;
  let game = null;
  let board = null;
  let fx = null;
  let loop = 0; // counts the games, so that an old one stops by itself
  let before = 0;
  let paused = false;
  let ending = 0;
  const panel = $("panel");
  const view = { T: 36, dpr: 1, w: 0, h: 0, x: 0, y: 0, focusX: 0, focusY: 0 };
  const free = { x: 0, y: 0 }; // the middle of the part no text covers

  function start(id, seed = Math.floor(Math.random() * 2 ** 32)) {
    map = byId(id);
    game = Engine.newGame(map, QUESTIONS, { seed, calm: calm(), seen: saved.seen[id] || [] });
    remember(game.run);
    fx = { lift: 0, speed: 0, squash: 0, skew: 0, facing: 1, rim: 0, shown: Engine.FULL, dust: [], bits: [], words: [], ring: 0, pulse: 0, sink: 0, radius: 24, mark: null, way: 0, time: 0, alive: false, cheer: 0, hurt: 0, look: { x: 0, y: 0 } };
    paused = false;
    ending = 0;
    pressed.clear();
    finger = null;
    lastAnswer = null;
    show("play");
    $("play").className = `play ${map.accent}`;
    $("play-title").textContent = map === STORY ? map.name : `The ${map.name} map`;
    document.title = `${map.name}: The coin run`;
    $("steps").replaceChildren(...map.forks.map(() => make("li")));
    showCents();
    enterRoom(0);
    measure();
    aimCamera();
    Object.assign(view, camera, { focusX: free.x, focusY: free.y });
    Object.assign(drift, { x: 0, y: 0, focusX: 0, focusY: 0 });
    $("main").focus({ preventScroll: true });
    before = performance.now();
    const mine = (loop += 1);
    const next = (now) => {
      if (mine !== loop) return;
      requestAnimationFrame(next);
      tick(now);
    };
    requestAnimationFrame(next);
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - before) / 1000));
    before = now;
    if (paused || !dt) return;
    follow(now);
    for (const event of Engine.advance(game, wish(), dt)) happen(event);
    animate(now, dt);
    moveCamera(dt);
    board.frame(game, view, map.accent, night.matches, fx, dt);
    placeLabels();
    if (ending && now > ending) finish();
  }

  // ------------------------------------------------------------- moving

  // The arrow keys follow the screen: up is toward the upper corner.
  const KEYS = { ArrowUp: [-1, -1], ArrowRight: [1, -1], ArrowDown: [1, 1], ArrowLeft: [-1, 1], KeyW: [-1, -1], KeyD: [1, -1], KeyS: [1, 1], KeyA: [-1, 1] };
  const pressed = new Set();
  function wish() {
    let x = 0;
    let y = 0;
    for (const key of pressed) {
      x += KEYS[key][0];
      y += KEYS[key][1];
    }
    return x || y ? { x, y } : null;
  }

  function keyDown(event) {
    if (screen !== "play" || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key in KEYS ? event.key : event.code;
    if (key === "Escape" || key === "KeyP") {
      event.preventDefault();
      if (!event.repeat) pause(!paused);
      return;
    }
    if (paused) return;
    if (key in KEYS) {
      event.preventDefault();
      if (!pressed.has(key)) pressed.add(key);
      fx.mark = null;
      return;
    }
    const door = ["Digit1", "Digit2", "Digit3", "Numpad1", "Numpad2", "Numpad3"].indexOf(event.code) % 3;
    if (door >= 0 && game.phase === "fork") pick(door);
    if (event.code === "KeyH" && game.phase === "fork") helpOut();
    const free = !event.target.closest("a, button");
    if (game.phase === "told" && free && (key === "Enter" || key === "Space")) {
      event.preventDefault();
      rollOn();
    }
  }
  function keyUp(event) {
    pressed.delete(event.key);
    pressed.delete(event.code);
  }

  // A tap rolls to a tile. Holding and moving makes the coin follow.
  let finger = null;
  function spotOf(event) {
    const box = $("board").getBoundingClientRect();
    return { left: event.clientX - box.left, top: event.clientY - box.top };
  }
  function pointerDown(event) {
    if (event.button || paused || game.phase === "told" || game.phase === "done") return;
    const spot = spotOf(event);
    finger = { id: event.pointerId, ...spot, from: spot, drag: false, next: 0, room: game.room, phase: game.phase };
    try {
      $("board").setPointerCapture(event.pointerId);
    } catch {
      // The finger is already gone.
    }
    go(spot);
  }
  function pointerMove(event) {
    if (!finger || finger.id !== event.pointerId) return;
    Object.assign(finger, spotOf(event));
    if (Math.hypot(finger.left - finger.from.left, finger.top - finger.from.top) > 14) finger.drag = true;
  }
  function pointerUp(event) {
    if (!finger || finger.id !== event.pointerId) return;
    if (finger.drag && game.phase === "roll") {
      game.trail = [];
      fx.mark = null;
    }
    finger = null;
  }
  function follow(now) {
    if (!finger || !finger.drag || now < finger.next) return;
    // A new question ends the drag, so nobody slides into a door.
    if (finger.phase !== game.phase) {
      finger = null;
      return;
    }
    finger.next = now + 70;
    go(finger);
  }
  function go({ left, top }) {
    if (game.phase === "fork") {
      // Anywhere near a door means that door.
      let near = null;
      game.doors[game.room].forEach((door, i) => {
        if (game.run.forks[game.room].out === i) return;
        const at = board.place(view, door.middle.x, door.middle.y, Draw.WALL / 2);
        const far = Math.hypot(at.left - left, at.top - top);
        if (far < Math.max(34, view.T * 1.15) && (!near || far < near.far)) near = { i, far };
      });
      if (near) return pick(near.i);
    }
    const spot = board.under(view, left, top);
    const trail = Engine.rollTo(game, spot.x, spot.y);
    fx.mark = trail.length ? trail[trail.length - 1] : null;
  }

  function pick(door) {
    if (game.phase !== "fork" || !(door in game.doors[game.room])) return;
    pressed.clear();
    fx.mark = null;
    Engine.chooseDoor(game, door);
  }

  // Two cents close one wrong door, on the map and in the panel.
  function helpOut() {
    const event = Engine.helpOut(game);
    if (!event) return;
    lose({ ...event, x: game.coin.x, y: game.coin.y }, "fee");
    makeLabels();
    ask(game.room);
    tell(`Door ${event.door + 1} is closed. It was wrong. That cost ${cents(event.lost)}.`);
  }
  const helpText = () => make("span", {}, "Close one wrong door", make("b", {}, `\u2212${Engine.HELP}\u00a2`));

  function rollOn() {
    Engine.rollOn(game);
    $("labels").classList.add("used");
    fill("empty");
    $("main").focus({ preventScroll: true });
  }

  // ------------------------------------------------------ what happened

  let lastAnswer = null; // a right answer stays on the panel for a while

  function happen(event) {
    const { type } = event;
    if (type === "room") enterRoom(event.room);
    else if (type === "fork") ask(event.fork);
    else if (type === "door") told(event);
    else if (type === "done") {
      ending = performance.now() + (quiet.matches ? 200 : 1150);
      hop(7);
      Sound.play("done");
      burst(game.coin.x, game.coin.y, 26);
    } else if (type === "bump") {
      hop(Math.min(2.4, event.speed * 0.3));
      Sound.play("bump");
    } else if (type === "month") {
      if (event.year) hop(3.2);
      Sound.play("tile", event.count);
    } else if (type === "number") {
      hop(1.6);
      Sound.play("tile", event.on ? 5 : 0);
    } else if (type === "plate") {
      if (event.right) {
        hop(1.8);
        Sound.play("tile", 4);
      } else {
        lose(event, "wrong");
        tell(`That one is not next. The order starts again, and it cost ${cents(event.lost)}.`);
      }
    } else if (type === "gate") {
      hop(3.4);
      Sound.play("gate");
      burst(event.x, event.y, 10);
      tell("The gate is open.");
    } else if (type === "fee" || type === "toll") {
      lose(event, "fee");
    } else if (type === "inflation") {
      lose(event, "tick");
    } else if (type === "penny" || type === "interest") {
      if (event.back) word(event, `+${event.back}\u00a2`, true);
      hop(1.4);
      Sound.play("cent");
    }
    if (["month", "number", "plate", "gate"].includes(type)) labelGate();
  }

  function lose(event, sound) {
    if (event.lost) word(event, `\u2212${event.lost}\u00a2`, false);
    Sound.play(sound);
    const number = $("number");
    number.classList.remove("drop");
    void number.offsetWidth; // starts the small shake again
    number.classList.add("drop");
    if (event.lost && sound !== "tick") fx.hurt = 0.8;
  }

  // --------------------------------------------------- the panel's words

  function fill(kind, ...inside) {
    panel.dataset.kind = kind;
    panel.replaceChildren(...inside);
    settlePanel();
  }

  const DAY = (iso) => {
    const [year, month, day] = iso.split("-").map(Number);
    return `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month - 1]} ${day}, ${year}`;
  };

  function sourceLine(question) {
    const line = make("p", { className: "source" }, question.sources.length > 1 ? "Sources: " : "Source: ");
    question.sources.forEach(({ name, url }, i) => {
      if (i) line.append(i === question.sources.length - 1 ? " and " : ", ");
      const link = make("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, name);
      link.append(make("span", { className: "unseen" }, " (opens in a new tab)"));
      line.append(link);
    });
    line.append(`. Read on ${DAY(question.read)}.`);
    return line;
  }

  // The small picture beside some questions. It repeats the question's numbers.
  function exhibit({ rows, bars, time }) {
    if (rows) {
      return make("dl", { className: "show rows" }, ...rows.map(([name, value]) => make("div", { className: value === "?" ? "asked" : "" }, make("dt", {}, name), make("dd", {}, value))));
    }
    if (bars) {
      const most = Math.max(...bars.map((bar) => bar[1]));
      return make(
        "dl",
        { className: "show bars" },
        ...bars.map(([name, size, value]) => {
          const bar = make("i");
          bar.style.setProperty("--size", String(size / most));
          return make("div", {}, make("dt", {}, name), make("dd", {}, bar, make("span", {}, value)));
        })
      );
    }
    return make("ol", { className: "show time" }, ...time.map(([name, when]) => make("li", {}, make("b", {}, name), make("span", {}, when))));
  }

  function doorButton(text, i, onclick) {
    return make("button", { type: "button", className: "door", data: { door: i }, onclick }, make("span", { className: "n" }, String(i + 1)), make("span", {}, text));
  }

  function enterRoom(k) {
    const { plan } = game.world.rooms[k];
    if (k) game.run.after[k - 1] = game.run.cents;
    // Every chapter of the story has its own color.
    if (plan.accent) $("play").className = `play ${plan.accent}`;
    [...$("steps").children].forEach((li, i) => {
      const fork = game.run.forks[i];
      li.className = fork.chosen === null ? (i === k ? "now" : "") : fork.chosen === fork.right ? "right" : "wrong";
    });
    // A phone has room for the short form only.
    const place = plan.last ? "the exit" : `${PART(map)} ${k + 1} of ${map.forks.length}`;
    const short = place[0].toUpperCase() + place.slice(1);
    $("where").replaceChildren(
      make("span", { className: "long" }, map === STORY ? short : `${map.name}${plan.wing ? `, ${plan.wing}` : ""}: ${place}`),
      make("span", { className: "short" }, short)
    );
    makeLabels();
    hint();
  }

  function hint() {
    const { plan, index } = game.world.rooms[game.room];
    if (game.state[index].asked && !plan.last) return;
    const inside = [];
    if (lastAnswer) inside.push(...lastAnswer);
    if (plan.last) inside.push(make("p", { className: "hint" }, map.exit || "The exit. Roll in."));
    else {
      const say = game.calm && plan.calm ? plan.calm : plan.say;
      if (plan.tale) inside.push(make("h3", { className: "chapter" }, plan.title), make("p", { className: "tale" }, plan.tale));
      inside.push(make("p", { className: "hint" }, say));
      if (index === 0) inside.push(make("p", { className: "small keys" }, touch.matches ? "Tap where you want to roll, or drag." : "Arrow keys or WASD, or click where you want to roll."));
    }
    fill("hint", ...inside);
  }

  function ask(k) {
    const { question, doors, out } = game.run.forks[k];
    lastAnswer = null;
    finger = null;
    fx.mark = null;
    const title = make("h2", { id: "ask", tabIndex: -1 }, question.ask);
    const list = make("div", { className: "doors" });
    doors.forEach((text, i) => {
      const one = doorButton(text, i, () => pick(i));
      if (i === out) shutDoor(one);
      for (const event of ["pointerenter", "focus"]) one.addEventListener(event, () => (game.aim = i === out ? null : i));
      list.append(one);
    });
    const inside = [title, list];
    if (question.show) inside.splice(1, 0, exhibit(question.show));
    if (Engine.canHelp(game.run, k)) {
      const aid = make("button", { type: "button", className: "aid", onclick: helpOut }, helpText());
      inside.push(aid);
    }
    inside.push(make("p", { className: "small keys" }, touch.matches ? "Tap a door, here or on the map." : `Roll into a door, or press ${doors.length === 2 ? "1 or 2" : "1, 2 or 3"}.`));
    fill("question", ...inside);
    makeLabels();
    title.focus({ preventScroll: true });
  }
  function shutDoor(one) {
    one.disabled = true;
    one.classList.add("shut");
  }

  function told(event) {
    const fork = game.run.forks[event.fork];
    const { question } = fork;
    [...$("steps").children][event.fork].className = event.right ? "right" : "wrong";
    labels.forEach((label) => label.door !== undefined && label.element.classList.add(label.door === fork.right ? "yes" : "no"));
    if (event.right) {
      lastAnswer = [make("p", { className: "answer" }, make("strong", {}, event.back ? `Right, and ${cents(event.back)} back. ` : "Right. "), question.why), sourceLine(question)];
      const mine = lastAnswer;
      setTimeout(() => {
        if (lastAnswer !== mine) return;
        lastAnswer = null;
        if (screen === "play" && panel.dataset.kind === "hint" && !paused) hint();
      }, 12000);
      fill("hint", ...lastAnswer);
      $("labels").classList.add("used");
      if (event.back) word(event, `+${event.back}\u00a2`, true);
      fx.cheer = 1.6;
      hop(4.6);
      burst(event.x, event.y, 18);
      Sound.play("right");
      tell(`Right. ${question.why}`);
      return;
    }
    word(event, `\u2212${event.lost}\u00a2`, false);
    lose({ lost: 0 }, "wrong");
    const title = make("h2", { id: "ask", tabIndex: -1 }, event.lost ? `Not that one. It cost you ${cents(event.lost)}.` : "Not that one. You have no cents left to lose.");
    fill(
      "told",
      title,
      make("p", {}, make("strong", {}, `Door ${fork.right + 1} was right: ${fork.doors[fork.right]}. `.replace(/\.\. $/, ". "))),
      make("p", {}, question.why),
      sourceLine(question),
      button("Roll on", "main", rollOn)
    );
    title.focus({ preventScroll: true });
  }

  let setAside = null;
  function pause(on) {
    if (paused === on || ending) return;
    paused = on;
    pressed.clear();
    finger = null;
    $("pause").textContent = on ? "Go on" : "Pause";
    if (on) {
      setAside = { kind: panel.dataset.kind, inside: [...panel.childNodes] };
      const title = make("h2", { id: "ask", tabIndex: -1 }, "Paused");
      fill(
        "paused",
        title,
        make("p", {}, `You have ${cents(game.run.cents)} left.`),
        button("Go on", "main", () => pause(false)),
        button("Start this map again", "plain", () => start(map.id)),
        button("Play as text instead", "plain", () => textRun(map.id)),
        button("All maps", "plain", home),
        make("div", { className: "choices" }, switchFor("calm", "Calm"), switchFor("sound", "Sound"))
      );
      showSwitches();
      title.focus({ preventScroll: true });
    } else {
      fill(setAside.kind, ...setAside.inside);
      before = performance.now();
      $("main").focus({ preventScroll: true });
    }
  }

  // ------------------------------------------------- labels on the map

  let labels = [];
  function makeLabels() {
    const room = game.world.rooms[game.room];
    const { plan } = room;
    const state = game.state[game.room];
    labels = [];
    const add = (tile, z, text, kind, more = {}) => {
      const element = make("div", { className: `label ${kind}` }, text);
      labels.push({ element, x: tile.x + 0.5, y: tile.y + 0.5, z, ...more });
      return element;
    };
    if (game.phase === "fork") {
      const { doors } = game.run.forks[game.room];
      game.doors[game.room].forEach((door, i, all) => {
        if (game.run.forks[game.room].out === i) return;
        const text = make("span", {}, doors[i]);
        const element = add(door.tile, Draw.WALL + 0.2, "", "at-door", { door: i, lean: all.length === 2 ? i * 1.4 - 0.7 : (i - 1) * 0.55 });
        element.append(make("b", {}, String(i + 1)), text);
        element.addEventListener("click", () => pick(i));
      });
    } else if (plan.last) {
      add(game.world.exit, 0.5, "Exit", "at-exit");
    } else if (!state.asked) {
      for (const t of room.tiles) {
        if (t.kind === "gate" && !state.solved) add(t, Draw.BLOCK + 0.25, "", "at-gate", { gate: true });
        if (t.kind === "toll") add(t, 1.25, `${plan.toll.name}: \u2212${plan.toll.cost}\u00a2`, "at-toll");
        if (t.kind === "plate") add(t, 0.3, plan.plates[t.order], "at-plate", { plate: t });
        if (t.kind === "number" && plan.names) add(t, 0.45, plan.names[t.amount], "at-plate", { plate: t });
      }
    }
    $("labels").classList.remove("used");
    $("labels").replaceChildren(...labels.map((label) => label.element));
    labelGate();
  }

  // The label of the gate says what is still missing.
  function labelGate() {
    const room = game.world.rooms[game.room];
    const { plan } = room;
    const state = game.state[game.room];
    for (const label of labels) {
      if (label.plate) label.element.classList.toggle("yes", game.on.has(label.plate) || state.solved);
      if (!label.gate) continue;
      let text = plan.gate;
      const months = room.tiles.filter((t) => t.kind === "month").length * (plan.laps || 1);
      if (state.solved) text = "Open";
      else if (months) text += state.full ? ": one more day" : `: ${state.count} of ${months} months`;
      else if (plan.plates) text += `: ${state.next} of ${plan.plates.length}`;
      else {
        const sums = Engine.balance(game, room);
        text = `Left ${sums.left}, right ${sums.right}`;
      }
      label.element.textContent = text;
      label.element.classList.toggle("yes", state.solved);
      label.half = 0; // measure it again
    }
  }

  // Measures the labels. On a very small screen long answers would slide under
  // the top bar. Then the map shows the numbers, and the buttons have the words.
  function sizeLabels() {
    const crowded = () => {
      for (const label of labels) {
        label.half = label.element.offsetWidth / 2;
        label.high = label.element.offsetHeight;
      }
      layLabels({ ...view, ...camera, focusX: free.x, focusY: free.y });
      return labels.some((label) => label.door !== undefined && label.foot - label.high < free.top);
    };
    $("labels").classList.remove("brief");
    if (crowded()) {
      $("labels").classList.add("brief");
      crowded();
    }
  }

  // Finds the place of every label for one position of the camera.
  function layLabels(eye) {
    for (const label of labels) {
      const at = board.place(eye, label.x, label.y, label.z);
      // Labels lean outward, away from their neighbors, and stay on screen.
      const left = at.left + (label.lean || 0) * label.half * 0.8;
      label.left = Math.max(label.half + 6, Math.min(view.w - label.half - 6, left));
      label.foot = at.top;
    }
    // A tall label never covers its neighbor: the one farther back moves up.
    const doors = labels.filter((label) => label.door !== undefined).sort((a, b) => b.foot - a.foot);
    doors.forEach((label, i) => {
      for (const front of doors.slice(0, i)) {
        const roof = front.foot - front.high - 3;
        const beside = Math.abs(label.left - front.left) >= label.half + front.half + 3;
        if (!beside && label.foot > roof) label.foot = roof;
      }
    });
  }

  function placeLabels() {
    const coin = board.place(view, game.coin.x, game.coin.y);
    coin.top -= fx.radius + fx.lift * view.T;
    if (labels.some((label) => !label.half)) sizeLabels();
    layLabels(view);
    for (const label of labels) {
      const { element, half, high, left, foot } = label;
      element.style.transform = `translate(${Math.round(left - half)}px, ${Math.round(foot - high)}px)`;
      if (game.phase === "fork" || game.phase === "told") element.classList.toggle("aimed", game.aim === label.door);
      else {
        // The coin is never hidden behind a word.
        const over = Math.abs(coin.left - left) < half + fx.radius * 0.7 && Math.abs(coin.top - foot + high / 2) < high / 2 + fx.radius * 0.8;
        if (over !== label.over) element.classList.toggle("under", (label.over = over));
      }
    }
    if (panel.dataset.kind === "question") {
      for (const one of panel.querySelectorAll(".door")) one.classList.toggle("aimed", Number(one.dataset.door) === game.aim);
    }
  }

  function showCents() {
    $("cents").textContent = String(fx.shown);
  }

  // -------------------------------------------------- camera and polish

  function measure() {
    const canvas = $("board");
    if (!board) board = Draw.board(canvas);
    view.w = canvas.clientWidth;
    view.h = canvas.clientHeight;
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    // A whole room fits on a computer. On a phone, about two thirds of one.
    view.T = Math.max(21, Math.min(52, Math.max(Math.min(view.w / 25, view.h / 17), view.w / 16.5 > 30 ? 0 : view.w / 16.5)));
    fx.radius = Math.max(17, view.T * 0.68);
    settlePanel();
    for (const label of labels) label.half = 0; // measure them again
  }

  // Finds the middle of the free part of the screen.
  function settlePanel() {
    if (screen !== "play" || !view.w) return;
    free.x = view.w / 2;
    free.y = view.h * 0.53;
    free.top = 0;
    if (!small.matches) return;
    free.top = $("score").getBoundingClientRect().bottom;
    const low = panel.childNodes.length ? panel.getBoundingClientRect().top : view.h;
    free.y = free.top + (low - free.top) * 0.54;
  }

  const camera = { x: 0, y: 0 };
  function aimCamera() {
    const { coin } = game;
    const room = game.world.rooms[game.room];
    if (game.phase === "fork" || game.phase === "told") {
      const spot = room.world(4.5, room.wall - 0.4);
      camera.x = spot.x;
      camera.y = spot.y;
      return;
    }
    // Follows the coin, but leans toward the middle of the room, so you see
    // where you are going. A big screen shows the whole room. The spring trails
    // behind a moving coin, and adding some of its speed makes up for that.
    const middle = room.world(4.5, room.long * 0.5);
    const lean = small.matches ? 0.3 : 0.55;
    const ahead = ((1 - lean) * 2) / SPRING + 0.06;
    camera.x = coin.x + (middle.x - coin.x) * lean + coin.vx * ahead;
    camera.y = coin.y + (middle.y - coin.y) * lean + coin.vy * ahead;
  }

  // A spring that never swings past its goal: it starts softly, moves fast and
  // stops softly. This is its exact formula, so slow computers get the same.
  const SPRING = 7;
  const drift = { x: 0, y: 0, focusX: 0, focusY: 0 };
  function spring(name, goal, dt) {
    const stiff = quiet.matches ? 24 : SPRING;
    const off = view[name] - goal;
    const pull = drift[name] + stiff * off;
    const fade = Math.exp(-stiff * dt);
    view[name] = goal + (off + pull * dt) * fade;
    drift[name] = (drift[name] - stiff * pull * dt) * fade;
  }
  function moveCamera(dt) {
    aimCamera();
    spring("x", camera.x, dt);
    spring("y", camera.y, dt);
    spring("focusX", free.x, dt);
    spring("focusY", free.y, dt);
  }

  function hop(speed) {
    if (!quiet.matches) fx.speed = Math.max(fx.speed, speed);
  }
  function word(event, text, good) {
    fx.words.push({ x: event.x, y: event.y, z: 1.5, text, good, life: 1 });
  }
  function burst(x, y, count) {
    if (quiet.matches) return;
    const { tones } = Draw.palette(game.world.rooms[game.room].plan.accent || map.accent, night.matches);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const fast = 1 + Math.random() * 2.6;
      fx.bits.push({ x, y, z: 0.4, vx: Math.cos(angle) * fast, vy: Math.sin(angle) * fast, vz: 3 + Math.random() * 4, life: 1, tone: [tones.color, tones.ink, tones.paper][i % 3] });
    }
  }

  function animate(now, dt) {
    const { coin } = game;
    fx.pulse = quiet.matches ? 0.5 : (Math.sin(now / 160) + 1) / 2;
    fx.alive = !quiet.matches && !game.calm;
    fx.time += dt;
    fx.cheer = Math.max(0, fx.cheer - dt);
    fx.hurt = Math.max(0, fx.hurt - dt);

    // A small bounce, and a small squash when it lands.
    if (fx.speed || fx.lift > 0) {
      fx.lift += fx.speed * dt;
      fx.speed -= 30 * dt;
      if (fx.lift <= 0) {
        fx.lift = 0;
        fx.squash = Math.min(0.2, -fx.speed * 0.035);
        fx.speed = fx.speed < -3 ? -fx.speed * 0.34 : 0;
      }
    }
    fx.squash *= Math.exp(-dt * 11);

    // The coin leans with the direction it rolls, and its rim turns.
    const across = coin.vx - coin.vy;
    const down = coin.vx + coin.vy;
    const speed = Math.hypot(coin.vx, coin.vy);
    const slope = speed > 0.4 ? ((2 * across * down) / (across * across + down * down)) * 0.34 * Math.min(1, speed / 4) : 0;
    fx.skew += (slope - fx.skew) * (1 - Math.exp(-dt * 10));
    const see = speed > 0.6 ? { x: across / (speed * 1.42), y: down / (speed * 1.42) } : { x: 0, y: 0 };
    for (const axis of ["x", "y"]) fx.look[axis] += (see[axis] - fx.look[axis]) * (1 - Math.exp(-dt * 8));
    if (Math.abs(across) > 0.8) fx.facing += (Math.sign(across) - fx.facing) * (1 - Math.exp(-dt * 12));
    fx.rim += (coin.turn - fx.way) * (across < -0.3 ? -1 : 1);
    fx.way = coin.turn;

    // Dust.
    if (!quiet.matches && speed > 2.5 && fx.lift < 0.05) {
      fx.puff = (fx.puff || 0) + speed * dt;
      if (fx.puff > 0.42) {
        fx.puff = 0;
        fx.dust.push({ x: coin.x - coin.vx * 0.03, y: coin.y - coin.vy * 0.03, life: 1 });
      }
    }
    for (const d of fx.dust) d.life -= dt * 2.1;
    fx.dust = fx.dust.filter((d) => d.life > 0);
    for (const b of fx.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z = Math.max(0, b.z + b.vz * dt);
      b.vz -= 18 * dt;
      b.life -= dt * 0.9;
    }
    fx.bits = fx.bits.filter((b) => b.life > 0);
    for (const w of fx.words) {
      w.z += dt * 1.1;
      w.life -= dt * 0.85;
    }
    fx.words = fx.words.filter((w) => w.life > 0);

    // The number on the coin runs to its new value.
    if (fx.shown !== game.run.cents) {
      fx.count = (fx.count || 0) + dt;
      if (fx.count > 0.045) {
        fx.count = 0;
        fx.shown += Math.sign(game.run.cents - fx.shown);
        showCents();
      }
    }
    fx.ring = Engine.inflates(game) && !game.calm && game.phase === "roll" ? Math.max(0.001, game.inflation) : 0;
    if (fx.mark && !game.trail.length) fx.mark = null;

    if (ending) {
      // Into the slot.
      const { exit } = game.world;
      const pull = 1 - Math.exp(-dt * 14);
      coin.x += (exit.x + 0.5 - coin.x) * pull;
      coin.y += (exit.y + 0.5 - coin.y) * pull;
      if (fx.lift <= 0.02 && fx.speed <= 0) fx.sink = Math.min(1, fx.sink + dt * 3.4);
    }
  }

  // --------------------------------------------------------- end screen

  function finish() {
    const { run } = game;
    ending = 0;
    ended(run, map, record("best", run), false);
  }

  const CAUSES = [
    ["door", "wrong doors"],
    ["fee", "fees"],
    ["toll", "leaving early"],
    ["order", "wrong order"],
    ["inflation", "inflation"],
    ["help", "help with a door"],
  ];

  function ended(run, played, result, asText) {
    const missed = Engine.missed(run);
    const kept = run.cents === Engine.FULL ? "all 100 cents" : cents(run.cents);
    const causes = CAUSES.filter(([key]) => run.lost[key]);
    const story = played === STORY;
    // After the story: the subject of the first chapter that went wrong.
    const weak = story ? played.rooms[Math.max(0, run.forks.findIndex((fork) => missed.includes(fork)))].subject : null;
    const next = story ? byId(weak) : MAPS[(MAPS.indexOf(played) + 1) % MAPS.length];

    const dots = make("div", { className: "dots" });
    dots.setAttribute("role", "img");
    dots.setAttribute("aria-label", `${run.cents} of 100 cents left`);
    const lost = causes.flatMap(([key]) => Array(run.lost[key]).fill(key));
    for (let i = 0; i < Engine.FULL; i++) dots.append(make("i", { className: i < run.cents ? "" : `lost ${lost[i - run.cents] || ""}` }));

    const again = button("Play again", "main", () => (asText ? textRun(played.id) : start(played.id)));
    const onward = button(story ? (missed.length ? `Practice: ${next.name}` : `Next: ${next.name}`) : `Next map: ${next.name}`, "main", () => {
      open(asText ? "text" : next.id);
      if (asText) textRun(next.id);
      else start(next.id);
    });
    const listed = causes.map(([key, name]) => make("li", { className: key }, `${name[0].toUpperCase()}${name.slice(1)}: ${cents(run.lost[key])}`));
    const title = make("h2", { id: "end-title", tabIndex: -1 }, "You kept ", make("span", { className: "kept" }, kept), " of your dollar.");
    const section = $("end");
    section.className = played.accent;
    section.replaceChildren(
      make(
        "div",
        { className: "result" },
        make(
          "div",
          { className: "wrap" },
          make("div", {}, title, ...(story ? [make("p", { className: "ending" }, STORY.endings.find(([least]) => run.cents >= least)[1])] : []), make("p", { className: "best" }, make("span", { className: "rank" }, Engine.rank(run.cents)), result.better ? "A new best." : `Your best${asText ? " as text" : ""}: ${cents(result.best)}.`), make("div", { className: "choices" }, again, onward, button("All maps", "plain", home))),
          make("div", { className: "where-gone" }, story ? journey(run) : dots, make("ul", {}, ...(listed.length ? listed : [make("li", {}, "Nothing lost.")])))
        )
      ),
      make(
        "div",
        { className: "wrap review" },
        ...(missed.length
          ? [make("h3", {}, missed.length === 1 ? "The one you missed" : `The ${missed.length} you missed`), make("ol", { className: "missed" }, ...missed.map((fork) => reviewed(fork, true)))]
          : [make("h3", {}, "You found the right door every time.")]),
        ...(missed.length < run.forks.length
          ? [make("details", {}, make("summary", {}, `The ${run.forks.length - missed.length} you got right, with the reasons`), make("ol", { className: "missed" }, ...run.forks.filter((fork) => !missed.includes(fork)).map((fork) => reviewed(fork, false))))]
          : [])
      )
    );
    game = null;
    document.title = "The coin run: your result";
    show("end");
    title.focus({ preventScroll: true });
  }

  // The way of the dollar through the story: what was left after each chapter.
  function journey(run) {
    const list = make("ol", { className: "journey" });
    STORY.rooms.forEach((room, k) => {
      const left = run.after[k] ?? run.cents;
      const bar = make("i");
      bar.style.setProperty("--size", String(left / Engine.FULL));
      const fork = run.forks[k];
      list.append(make("li", { className: room.accent }, make("span", { className: "title" }, room.title), make("span", { className: "track" }, bar), make("span", { className: "left" }, `${left}\u00a2`), make("span", { className: "unseen" }, fork.chosen === fork.right ? " Right door." : " Wrong door.")));
    });
    return list;
  }

  function reviewed({ question, doors, chosen, right }, wrong) {
    return make(
      "li",
      {},
      make("h4", {}, question.ask),
      make("p", {}, make("strong", {}, doors[right]), wrong ? ` was the right door. You took \u201c${doors[chosen]}.\u201d` : ""),
      make("p", {}, question.why),
      sourceLine(question)
    );
  }

  // --------------------------------------------------------------- text

  function textMenu() {
    open("text");
    const list = make("ul", { className: "text-maps" });
    for (const one of ALL) {
      const best = saved.text[one.id];
      list.append(make("li", {}, button(best === undefined ? one.name : `${one.name}, best ${cents(best)}`, "plain", () => textRun(one.id))));
    }
    const title = make("h2", { id: "text-title", tabIndex: -1 }, "Play as text");
    $("text").className = "wrap";
    $("text").replaceChildren(title, make("p", {}, "The same questions without the map. You start with 100 cents, and a wrong answer costs 10. Choose a subject."), list, button("Back to the maps", "plain", home));
    document.title = "Play as text: The coin run";
    game = null;
    show("text");
    title.focus({ preventScroll: true });
  }

  function textRun(id, seed = Math.floor(Math.random() * 2 ** 32)) {
    open("text");
    const subject = byId(id);
    const run = Engine.newRun(subject, QUESTIONS, seed, saved.seen[id] || []);
    remember(run);
    game = null;
    document.title = `${subject.name} as text: The coin run`;
    $("text").className = "wrap";

    function question(k) {
      const fork = run.forks[k];
      const title = make("h2", { id: "text-title", tabIndex: -1 }, fork.question.ask);
      const doors = make("div", { className: "doors" }, ...fork.doors.map((text, i) => doorButton(text, i, () => choose(k, i))));
      if (fork.out !== null) shutDoor(doors.children[fork.out]);
      const { title: name, tale } = subject.rooms[k];
      const aid = make("button", { type: "button", className: "aid", onclick: () => Engine.help(run, k) && question(k) }, helpText());
      $("text").replaceChildren(
        make("p", { className: "where" }, `${subject.name}: question ${k + 1} of ${run.forks.length}. You have ${cents(run.cents)}.`),
        ...(tale ? [make("p", { className: "tale" }, make("strong", {}, `${name}. `), tale)] : []),
        title,
        ...(fork.question.show ? [exhibit(fork.question.show)] : []),
        doors,
        make("div", { className: "choices" }, ...(Engine.canHelp(run, k) ? [aid] : []), button("Leave", "plain", textMenu))
      );
      show("text");
      title.focus({ preventScroll: true });
    }

    function choose(k, i) {
      const fork = run.forks[k];
      const event = Engine.answer(run, k, i);
      run.after[k] = run.cents;
      const last = k === run.forks.length - 1;
      const title = make("h2", { id: "text-title", tabIndex: -1 }, event.right ? (event.back ? `Right, and ${cents(event.back)} back.` : "Right.") : `Not that one. It cost you ${cents(event.lost)}.`);
      $("text").replaceChildren(
        make("p", { className: "where" }, `${subject.name}: question ${k + 1} of ${run.forks.length}. You have ${cents(run.cents)}.`),
        title,
        make("p", {}, `${fork.question.ask} `, make("strong", {}, `${fork.doors[fork.right]}.`)),
        make("p", {}, fork.question.why),
        sourceLine(fork.question),
        button(last ? "See your result" : "Next question", "main", () => (last ? ended(run, subject, record("text", run), true) : question(k + 1)))
      );
      title.focus({ preventScroll: true });
    }

    question(0);
  }

  // ---------------------------------------------------------- beginning

  buildCards();
  Sound.turn(saved.sound);
  showSwitches();
  for (const element of document.querySelectorAll("[data-switch]")) element.addEventListener("click", () => flip(element.dataset.switch));
  $("as-text").addEventListener("click", textMenu);
  $("pause").addEventListener("click", () => pause(!paused));
  document.addEventListener("keydown", keyDown);
  document.addEventListener("keyup", keyUp);
  // Browsers allow sound only after a first touch or key.
  document.addEventListener("pointerdown", () => saved.sound && Sound.turn(true));
  const canvas = $("board");
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  window.addEventListener("blur", () => pressed.clear());
  // Someone who looks away comes back to a paused game, not to a lost cent.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && screen === "play" && game.phase === "roll") pause(true);
  });
  window.addEventListener("popstate", followAddress);
  window.addEventListener("resize", () => {
    if (screen === "start") drawCards();
    if (screen === "play") measure();
  });
  night.addEventListener("change", () => screen === "start" && drawCards());
  quiet.addEventListener("change", showSwitches);
  followAddress();

  return {
    start,
    textRun,
    get game() {
      return game;
    },
    get view() {
      return { ...view };
    },
  };
})();
