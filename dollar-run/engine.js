// The rules of Dollar Run. Nothing here draws or touches the page, so the game
// and the tests use exactly the same rules.
//
// The world is a grid of square tiles seen from above. "Up" on the screen is
// toward smaller x and smaller y. Rooms take turns: the first runs toward
// smaller y (up and to the right on the screen), the next toward smaller x (up
// and to the left), and so on, so a map climbs the screen in a zigzag.
"use strict";

const Engine = (() => {
  // Every room is nine tiles wide.
  const MIDDLE = 4; // the tile where you roll in
  const SPOTS = [1, 4, 7]; // the places for doors in the back wall
  const PLAZA = 3; // rows of open floor in front of the doors

  const FULL = 100; // cents at the start of a map
  const WRONG_DOOR = 10; // cents
  const WRONG_ORDER = 2; // cents
  const INTEREST = 2; // cents
  const HELP = 2; // cents, for closing one wrong door
  const REWARD = 2; // cents that a right door gives back

  const RADIUS = 0.3; // of the coin, in tiles
  const SPEED = 6.6; // tiles a second
  const PUSH = 3.6; // how fast a belt carries the coin
  const TICK = 1 / 120; // the world moves in steps of this many seconds
  const THINK = 0.9; // seconds before the doors of a fork can be opened
  const LEAN = 0.24; // seconds of pushing that open a door
  const SAFE = 1.4; // seconds without another hit after a fee
  const PENNY = 5; // seconds a dropped cent stays on the floor

  // ------------------------------------------------------------- chance

  // A small repeatable source of chance: the same seed gives the same game.
  function dice(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // ------------------------------------------- questions, money, answers

  // Draws one question for each fork. Questions from the last run (seen) are
  // used only when nothing else is left in the group.
  function draw(map, questions, seed, seen = []) {
    const random = dice(seed);
    const mine = shuffle(questions.filter((q) => q.map === map.id), random);
    const line = [...mine.filter((q) => !seen.includes(q.id)), ...mine.filter((q) => seen.includes(q.id))];
    const taken = new Set();
    return map.forks.map((groups) => {
      const wanted = [].concat(groups);
      const free = line.filter((q) => !taken.has(q.id));
      const question = free.find((q) => wanted.includes(q.group)) || free[0];
      taken.add(question.id);
      const doors = shuffle([question.right, ...question.wrong], random);
      return { question, doors, right: doors.indexOf(question.right), chosen: null, out: null };
    });
  }

  // One run through a map: the money and the answers. The map and the text
  // version both use this.
  function newRun(map, questions, seed, seen) {
    return {
      map: map.id,
      cents: FULL,
      lost: { door: 0, fee: 0, toll: 0, order: 0, inflation: 0, help: 0 },
      forks: draw(map, questions, seed, seen),
      after: [], // the cents that were left after each room
    };
  }

  // Takes cents away and says how many were really there to take.
  function charge(run, cause, cents) {
    const taken = Math.min(run.cents, cents);
    run.cents -= taken;
    run.lost[cause] += taken;
    return taken;
  }

  // A dropped cent that is picked up again.
  function giveBack(run) {
    if (run.cents >= FULL || run.lost.fee === 0) return 0;
    run.cents += 1;
    run.lost.fee -= 1;
    return 1;
  }

  // Interest gives back cents that inflation took, never more.
  function interest(run) {
    const cents = Math.min(INTEREST, run.lost.inflation, FULL - run.cents);
    run.cents += cents;
    run.lost.inflation -= cents;
    return cents;
  }

  // A right door gives back cents that were lost on the way, but never the ones
  // that a wrong door took.
  function reward(run) {
    let left = REWARD;
    for (const cause of ["fee", "inflation", "order", "toll", "help"]) {
      const cents = Math.min(left, run.lost[cause]);
      run.lost[cause] -= cents;
      run.cents += cents;
      left -= cents;
    }
    return REWARD - left;
  }

  // Closes one wrong door for two cents. Only where three doors are open.
  const canHelp = (run, fork) => {
    const it = run.forks[fork];
    return Boolean(it) && it.chosen === null && it.out === null && it.doors.length > 2;
  };
  function help(run, fork, random = Math.random) {
    if (!canHelp(run, fork)) return null;
    const it = run.forks[fork];
    const wrong = it.doors.map((_, i) => i).filter((i) => i !== it.right);
    it.out = wrong[Math.floor(random() * wrong.length)];
    return { type: "help", fork, door: it.out, lost: charge(run, "help", HELP) };
  }

  // Records the answer at a fork. Each fork can be answered once.
  function answer(run, fork, door) {
    const it = run.forks[fork];
    if (!it || it.chosen !== null || !(door in it.doors) || door === it.out) return null;
    it.chosen = door;
    const right = door === it.right;
    return { type: "door", fork, door, right, lost: right ? 0 : charge(run, "door", WRONG_DOOR), back: right ? reward(run) : 0 };
  }

  // A title for the end, from the cents that are left.
  const RANKS = [[100, "Perfect dollar"], [90, "Partner"], [75, "Director"], [60, "Manager"], [40, "Associate"], [0, "Intern"]];
  const rank = (cents) => RANKS.find(([least]) => cents >= least)[1];

  const missed = (run) => run.forks.filter((f) => f.chosen !== null && f.chosen !== f.right);

  // -------------------------------------------------------------- world

  const KINDS = {
    ".": "floor",
    "#": "wall",
    s: "start",
    G: "gate",
    $: "toll",
    m: "month",
    y: "day",
    P: "plaza",
    D: "door",
    X: "exit",
    i: "interest",
  };

  function readTile(letter) {
    if (letter in KINDS) return { kind: KINDS[letter] };
    if ("abcd".includes(letter)) return { kind: "plate", order: "abcd".indexOf(letter) };
    if ("^v<>".includes(letter)) return { kind: "belt", way: letter };
    if (/[1-9]/.test(letter)) return { kind: "number", amount: Number(letter) };
    return null;
  }

  // Every room ends the same way: open floor, the wall with the doors, a short
  // lane behind each door, and one lane that joins them and leads on.
  const FORK = [
    "........~",
    "~.~~.~~.~",
    "#D##D##D#",
    ...Array(PLAZA).fill("PPPPPPPPP"),
  ];

  const FINISH = ["~~.....~~", "~~.....~~", "~~..X..~~", "~~.....~~", "~~.....~~"];

  // Turns the drawings in maps.js into one world of tiles.
  function build(map) {
    const tiles = new Map();
    const rooms = [];
    let at = { x: 0, y: 0 }; // the tile where the next room begins

    const plans = [...map.rooms, { yard: FINISH, last: true }];
    plans.forEach((plan, index) => {
      const odd = index % 2 === 1;
      const rows = (plan.last ? plan.yard : [...FORK, ...plan.yard]).slice().reverse();
      const from = at;
      const room = {
        index,
        plan,
        odd,
        long: rows.length,
        yard: plan.yard.length,
        wall: plan.last ? null : plan.yard.length + PLAZA,
        ahead: odd ? { x: -1, y: 0 } : { x: 0, y: -1 },
        side: odd ? { x: 0, y: 1 } : { x: 1, y: 0 },
        // Positions inside the room: u counts from the far (upper) side, v
        // counts forward. Whole numbers are the edges of tiles.
        world: (u, v) =>
          odd ? { x: from.x + 1 - v, y: from.y - MIDDLE + u } : { x: from.x - MIDDLE + u, y: from.y + 1 - v },
        local: (x, y) =>
          odd ? { u: y - from.y + MIDDLE, v: from.x + 1 - x } : { u: x - from.x + MIDDLE, v: from.y + 1 - y },
        tiles: [],
      };
      const put = (u, v, tile) => {
        const x = odd ? from.x - v : from.x + u - MIDDLE;
        const y = odd ? from.y + u - MIDDLE : from.y - v;
        const whole = { ...tile, x, y, u, v, room: index };
        if (whole.kind === "belt") {
          const way = { "^": room.ahead, v: back(room.ahead), ">": room.side, "<": back(room.side) }[whole.way];
          whole.dx = way.x;
          whole.dy = way.y;
        }
        const key = `${x},${y}`;
        if (tiles.has(key)) throw new Error(`Two tiles at ${key} in ${map.id}`);
        tiles.set(key, whole);
        room.tiles.push(whole);
        return whole;
      };
      rows.forEach((row, v) => {
        [...row].forEach((letter, u) => {
          const tile = readTile(letter);
          if (tile) put(u, v, tile);
        });
      });
      if (!plan.last) {
        // The bridge to the next room.
        const v = room.long - 1;
        room.bridge = put(-1, v, { kind: "bridge" });
        at = odd
          ? { x: from.x - v, y: from.y - MIDDLE - 2 }
          : { x: from.x - MIDDLE - 2, y: from.y - v };
      }
      rooms.push(room);
    });

    // A plain array makes looking up a tile fast.
    const all = [...tiles.values()];
    const left = Math.min(...all.map((t) => t.x)) - 1;
    const top = Math.min(...all.map((t) => t.y)) - 1;
    const wide = Math.max(...all.map((t) => t.x)) - left + 2;
    const high = Math.max(...all.map((t) => t.y)) - top + 2;
    const grid = new Array(wide * high).fill(null);
    for (const t of all) grid[(t.y - top) * wide + (t.x - left)] = t;
    const tileAt = (x, y) => {
      const i = Math.floor(x) - left;
      const j = Math.floor(y) - top;
      return i < 0 || j < 0 || i >= wide || j >= high ? null : grid[j * wide + i];
    };
    return { map, rooms, tiles: all, tileAt, exit: all.find((t) => t.kind === "exit") };
  }

  const back = (way) => ({ x: -way.x || 0, y: -way.y || 0 });

  // The moving fees of one room, with their paths in world positions.
  function placeFees(room) {
    const spot = ([column, row]) => {
      const p = room.world(column + 0.5, room.yard - 1 - row + 0.5);
      return [p.x, p.y];
    };
    return (room.plan.fees || []).map((fee) => {
      const path = fee.path.map(spot);
      if (fee.round) path.push(path[0]);
      const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
      return {
        room: room.index,
        cost: fee.cost || 1,
        pace: fee.pace || 2,
        at: fee.at || 0,
        kind: fee.round ? "round" : fee.ride ? "ride" : "patrol",
        path,
        lengths,
        whole: lengths.reduce((a, b) => a + b, 0),
        x: path[0][0],
        y: path[0][1],
        size: 1,
      };
    });
  }

  function moveFee(fee, clock) {
    const { whole } = fee;
    let along;
    fee.size = 1;
    if (fee.kind === "patrol") {
      // There and back again, slowing down at both ends.
      const phase = ((clock * fee.pace) / whole + fee.at * 2) % 2;
      const t = phase > 1 ? 2 - phase : phase;
      along = whole * t * t * (3 - 2 * t);
    } else {
      along = (clock * fee.pace + fee.at * whole) % whole;
      if (fee.kind === "ride") fee.size = Math.max(0, Math.min(1, along / 0.7, (whole - along) / 0.7));
    }
    let i = 0;
    while (i < fee.lengths.length - 1 && along > fee.lengths[i]) along -= fee.lengths[i++];
    const t = fee.lengths[i] ? along / fee.lengths[i] : 0;
    fee.x = fee.path[i][0] + (fee.path[i + 1][0] - fee.path[i][0]) * t;
    fee.y = fee.path[i][1] + (fee.path[i + 1][1] - fee.path[i][1]) * t;
  }

  // --------------------------------------------------------------- game

  function newGame(map, questions, { seed = 1, calm = false, seen = [] } = {}) {
    const world = build(map);
    const run = newRun(map, questions, seed, seen);
    const start = world.rooms[0].world(MIDDLE + 0.5, 0.5);
    const game = {
      world,
      run,
      calm,
      random: dice(seed + 77),
      phase: "roll", // roll, fork, told (reading why a door was wrong), done
      room: 0,
      clock: 0, // for everything that moves by itself
      coin: { x: start.x, y: start.y, vx: 0, vy: 0, turn: 0, safe: 0, stun: 0, touching: false },
      tile: null,
      trail: [],
      lean: null, // the door the coin is rolling to by itself
      push: { door: null, time: 0 },
      aim: null,
      asked: 0,
      deaf: null,
      held: null, // the direction being steered right now
      slip: null, // the opening the coin slips into
      inflation: 0,
      moved: false,
      pennies: [],
      paid: new Set(),
      lit: new Set(),
      on: new Set(),
      open: new Set(),
      // One entry for each room: how far its puzzle is, and its doors.
      state: world.rooms.map(() => ({ count: 0, next: 0, full: false, solved: false, asked: false })),
      doors: [],
      fees: world.rooms.flatMap((room) => (room.plan.last ? [] : placeFees(room))),
    };
    run.forks.forEach((fork, k) => {
      const room = world.rooms[k];
      const spots = fork.doors.length === 2 ? [SPOTS[0], SPOTS[2]] : SPOTS;
      // Doors are numbered from left to right as you see them on the screen.
      const seenOrder = room.odd ? spots.slice().reverse() : spots;
      game.doors.push(
        seenOrder.map((u) => {
          const middle = room.world(u + 0.5, room.wall + 0.5);
          return {
            u,
            tile: world.tileAt(middle.x, middle.y),
            front: room.world(u + 0.5, room.wall - 0.5),
            middle,
            behind: room.world(u + 0.5, room.wall + 1.5),
          };
        })
      );
    });
    game.tile = world.tileAt(start.x, start.y);
    for (const fee of game.fees) moveFee(fee, 0);
    return game;
  }

  // Whether a tile stops the coin.
  function solid(game, tile) {
    if (!tile || tile.kind === "wall") return true;
    if (tile.kind === "gate") return !game.state[tile.room].solved;
    if (tile.kind === "door") return !game.open.has(tile);
    return false;
  }

  // Tiles that would cost or undo something. A route never crosses one unless
  // someone pointed at it. The plate that is next in the order is always fine.
  function matters(game, tile) {
    if (tile.kind === "toll") return !game.paid.has(tile);
    const state = game.state[tile.room];
    if (tile.kind === "plate") return !state.solved && tile.order > state.next;
    return tile.kind === "number" && !state.solved;
  }

  // The shortest way from the coin to a tile, or to the open tile nearest to it.
  function route(game, tx, ty) {
    const { tileAt } = game.world;
    const start = tileAt(game.coin.x, game.coin.y);
    const goal = tileAt(tx, ty);
    if (!start) return [];
    const cost = new Map([[start, 0]]);
    const from = new Map();
    const open = [start];
    const near = (t) => Math.hypot(t.x + 0.5 - tx, t.y + 0.5 - ty);
    let best = start;
    while (open.length) {
      let pick = 0;
      for (let i = 1; i < open.length; i++) if (cost.get(open[i]) < cost.get(open[pick])) pick = i;
      const here = open.splice(pick, 1)[0];
      if (near(here) < near(best) - 0.001) best = here;
      if (here === goal) break;
      if (cost.get(here) > 60) break;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const there = tileAt(here.x + dx, here.y + dy);
          if (!there || solid(game, there)) continue;
          if (matters(game, there) && there !== goal) continue;
          if (dx && dy) {
            // No cutting corners: both tiles beside the diagonal must be free.
            const a = tileAt(here.x + dx, here.y);
            const b = tileAt(here.x, here.y + dy);
            if (solid(game, a) || solid(game, b) || matters(game, a) || matters(game, b)) continue;
          }
          const against = there.kind === "belt" && !game.calm ? Math.max(0, -(there.dx * dx + there.dy * dy)) : 0;
          const total = cost.get(here) + Math.hypot(dx, dy) + against;
          if (!cost.has(there) || total < cost.get(there) - 1e-9) {
            if (!cost.has(there)) open.push(there);
            cost.set(there, total);
            from.set(there, here);
          }
        }
      }
    }
    // Someone who points into the empty space beside the path means the path.
    if (best === start && near(start) > 6) return [];
    const way = [];
    for (let t = best; t && t !== start; t = from.get(t)) way.unshift({ x: t.x + 0.5, y: t.y + 0.5 });
    return way;
  }

  // Rolls to the place someone pointed at. A closed door counts as choosing it.
  function rollTo(game, x, y) {
    if (game.phase !== "roll" && game.phase !== "fork") return [];
    const tile = game.world.tileAt(x, y);
    if (game.phase === "fork" && tile) {
      const door = game.doors[game.room].findIndex((d) => d.tile === tile);
      if (door >= 0) return chooseDoor(game, door);
    }
    game.lean = null;
    game.deaf = null;
    game.trail = route(game, x, y);
    return game.trail;
  }

  // Closes a wrong door on the map. The coin forgets it, if it was on its way.
  function helpOut(game) {
    if (game.phase !== "fork") return null;
    const event = help(game.run, game.room, game.random);
    if (event && game.lean === event.door) game.trail = [];
    if (event && game.lean === event.door) game.lean = null;
    if (event && game.aim === event.door) game.aim = null;
    return event;
  }
  const closed = (game, door) => game.run.forks[game.room].out === door;

  // Sends the coin to a door, as if someone had rolled it there.
  function chooseDoor(game, door) {
    if (game.phase !== "fork" || !(door in game.doors[game.room]) || closed(game, door)) return [];
    const { front } = game.doors[game.room][door];
    game.trail = route(game, front.x, front.y);
    game.lean = door;
    game.aim = door;
    game.deaf = null;
    return game.trail;
  }

  // Goes on after a wrong door. The coin rolls to the next bridge by itself,
  // until someone steers it.
  function rollOn(game) {
    if (game.phase !== "told") return;
    game.phase = "roll";
    leaveRoom(game);
  }

  function leaveRoom(game) {
    const { bridge } = game.world.rooms[game.room];
    game.trail = route(game, bridge.x + 0.5, bridge.y + 0.5);
  }

  // --------------------------------------------------------------- time

  // Moves the world forward. "wish" is the direction someone is steering, as a
  // vector on the grid, or null. Returns what happened, for sound and text.
  function advance(game, wish, seconds) {
    const events = [];
    for (let left = seconds; left > 1e-9; left -= TICK) step(game, wish, Math.min(TICK, left), events);
    return events;
  }

  function step(game, wish, dt, events) {
    if (game.phase === "told" || game.phase === "done") return;
    const { coin } = game;
    const room = game.world.rooms[game.room];
    coin.safe = Math.max(0, coin.safe - dt);
    coin.stun = Math.max(0, coin.stun - dt);
    if (game.phase === "roll") {
      if (game.moved) game.clock += dt;
      if (!game.calm) moveFees(game);
    } else {
      game.asked += dt;
    }

    let want = steer(game, wish, room);
    if (coin.stun > 0) want = { x: 0, y: 0 };
    if (want.x || want.y) game.moved = true;

    // Quick to start, a little quicker to stop.
    const grip = 1 - Math.exp(-dt * (coin.stun > 0 ? 7 : want.x || want.y ? 17 : 21));
    coin.vx += (want.x * SPEED - coin.vx) * grip;
    coin.vy += (want.y * SPEED - coin.vy) * grip;

    let dx = coin.vx * dt;
    let dy = coin.vy * dt;
    if (game.tile && game.tile.kind === "belt" && !game.calm) {
      dx += game.tile.dx * PUSH * dt;
      dy += game.tile.dy * PUSH * dt;
    }
    const speed = Math.hypot(coin.vx, coin.vy);
    const old = { x: coin.x, y: coin.y };
    coin.x += dx;
    coin.y += dy;
    const hit = settle(game);
    if (hit > 0.004 && speed > 3 && !coin.touching) events.push({ type: "bump", speed });
    coin.touching = hit > 0;
    // On a belt the coin is carried, so only its own rolling turns it.
    coin.turn += Math.min(speed * dt, Math.hypot(coin.x - old.x, coin.y - old.y)) / RADIUS;

    enter(game, events);
    if (game.phase === "roll") {
      if (!game.calm) {
        fees(game, events);
        inflation(game, dt, events);
      }
      pennies(game, dt, events);
    } else if (game.phase === "fork") {
      lean(game, want, dt, events);
    }
  }

  // Where the coin wants to go: the keys first, then the trail.
  function steer(game, wish, room) {
    const { coin } = game;
    const length = wish ? Math.hypot(wish.x, wish.y) : 0;
    const way = length > 0.01 ? { x: wish.x / length, y: wish.y / length } : null;

    if (game.deaf) {
      // At a new fork the coin rolls to the middle and waits. The key that
      // brought you here does not count: let go, or turn, to move again.
      const { spot, held } = game.deaf;
      const same = way && held && way.x * held.x + way.y * held.y > 0.9;
      const far = Math.hypot(spot.x - coin.x, spot.y - coin.y);
      if (!way) game.deaf.held = null;
      if ((way && !same && game.asked > 0.25) || (!way && far < 0.04)) game.deaf = null;
      else if (far < 0.04) return { x: 0, y: 0 };
      else {
        const pull = Math.min(1, 0.15 + far * 1.4) / far;
        return { x: (spot.x - coin.x) * pull, y: (spot.y - coin.y) * pull };
      }
    }
    game.held = way;

    if (way) {
      game.trail = [];
      game.lean = null;
      const door = game.phase === "fork" ? aimedDoor(game, way, room) : null;
      game.aim = door;
      return door === null ? slide(game, way, room) : toDoor(game, door, room);
    }
    game.slip = null;

    // Follow the trail from tile to tile.
    while (game.trail.length) {
      const next = game.trail[0];
      const far = Math.hypot(next.x - coin.x, next.y - coin.y);
      const last = game.trail.length === 1;
      if (far < (last ? 0.06 : 0.34)) {
        game.trail.shift();
        continue;
      }
      const pull = (last ? Math.min(1, 0.25 + far * 1.5) : 1) / far;
      return { x: (next.x - coin.x) * pull, y: (next.y - coin.y) * pull };
    }
    if (game.lean !== null && game.phase === "fork") return toDoor(game, game.lean, room);
    return { x: 0, y: 0 };
  }

  // At a fork, the direction you push picks the door that lies that way. Any
  // push toward the wall ends at a door, never between two of them.
  function aimedDoor(game, way, room) {
    const across = way.x * room.side.x + way.y * room.side.y;
    const ahead = way.x * room.ahead.x + way.y * room.ahead.y;
    if (ahead < 0.3) return null;
    const here = room.local(game.coin.x, game.coin.y);
    let best = null;
    let most = -Infinity;
    game.doors[game.room].forEach((door, i) => {
      if (closed(game, i)) return;
      const u = door.u + 0.5 - here.u;
      const v = room.wall + 0.2 - here.v;
      const fit = (u * across + v * ahead) / Math.hypot(u, v);
      if (fit > most) {
        most = fit;
        best = i;
      }
    });
    return best;
  }

  function toDoor(game, door, room) {
    const here = room.local(game.coin.x, game.coin.y);
    const u = game.doors[game.room][door].u + 0.5 - here.u;
    const v = room.wall - RADIUS - 0.1 - here.v;
    const ready = Math.abs(u) < 0.12;
    const across = ready ? u * 3 : u;
    const ahead = ready ? 1 : Math.max(0, v);
    const long = Math.max(1, Math.hypot(across, ahead));
    const pull = ready ? 1 : Math.min(1, 0.3 + Math.hypot(u, v)) / Math.max(0.001, Math.hypot(across, ahead));
    return {
      x: (room.side.x * across + room.ahead.x * ahead) * (ready ? 1 / long : pull),
      y: (room.side.y * across + room.ahead.y * ahead) * (ready ? 1 / long : pull),
    };
  }

  function nearestDoor(game, u) {
    let best = 0;
    game.doors[game.room].forEach((door, i, all) => {
      if (Math.abs(door.u + 0.5 - u) < Math.abs(all[best].u + 0.5 - u)) best = i;
    });
    return best;
  }

  // Steering into a wall at an angle slides along it at full speed. A corner
  // never catches the coin, and a coin that is pushed into a dead end slips
  // into an opening right beside it. So one key is enough to get somewhere.
  function slide(game, way, room) {
    const { coin } = game;
    const reach = RADIUS + 0.05;
    const sx = Math.abs(way.x) > 0.3 ? Math.sign(way.x) : 0;
    const sy = Math.abs(way.y) > 0.3 ? Math.sign(way.y) : 0;
    const shut = (x, y) => solid(game, game.world.tileAt(x, y));

    if (game.slip) {
      const { way: old, tile, alongX } = game.slip;
      if (tile === game.tile || old.x * way.x + old.y * way.y < 0.95) game.slip = null;
      else {
        // First along the wall, then in.
        const off = alongX ? tile.x + 0.5 - coin.x : tile.y + 0.5 - coin.y;
        const pull = Math.max(-1, Math.min(1, off * 3));
        if (Math.abs(off) > 0.1) return alongX ? { x: pull, y: 0 } : { x: 0, y: pull };
        return alongX ? { x: 0, y: sy } : { x: sx, y: 0 };
      }
    }

    const wallX = sx !== 0 && shut(coin.x + sx * reach, coin.y);
    const wallY = sy !== 0 && shut(coin.x, coin.y + sy * reach);
    if (wallX && sy && !wallY) return { x: 0, y: sy };
    if (wallY && sx && !wallX) return { x: sx, y: 0 };
    if (wallX || wallY) {
      game.slip = opening(game, way, sx, sy, room);
      return way;
    }
    if (sx && sy && shut(coin.x + sx * reach, coin.y + sy * reach)) {
      // The corner of a block: pass it on the side that has more room.
      const gapX = Math.abs(Math.floor(coin.x + sx * reach) + (sx > 0 ? 0 : 1) - coin.x);
      const gapY = Math.abs(Math.floor(coin.y + sy * reach) + (sy > 0 ? 0 : 1) - coin.y);
      const alongX = Math.abs(gapX - gapY) < 0.1 ? room.ahead.x !== 0 : gapY > gapX;
      return alongX ? { x: sx, y: 0 } : { x: 0, y: sy };
    }
    return way;
  }

  // An open tile diagonally ahead, one step along the wall. The way forward
  // comes first. It never leads onto a tile that costs something.
  function opening(game, way, sx, sy, room) {
    const { tileAt } = game.world;
    const here = tileAt(game.coin.x, game.coin.y);
    const free = (tile) => tile && !solid(game, tile) && !matters(game, tile);
    const found = [];
    for (const d of [-1, 1]) {
      const beyondY = tileAt(here.x + d, here.y + sy);
      const beyondX = tileAt(here.x + sx, here.y + d);
      if (sy && free(tileAt(here.x + d, here.y)) && free(beyondY)) found.push({ way, tile: beyondY, alongX: true });
      if (sx && free(tileAt(here.x, here.y + d)) && free(beyondX)) found.push({ way, tile: beyondX, alongX: false });
    }
    const forward = ({ alongX }) => (alongX ? room.ahead.y : room.ahead.x) !== 0;
    const far = ({ tile, alongX }) => Math.abs(alongX ? tile.x + 0.5 - game.coin.x : tile.y + 0.5 - game.coin.y);
    return found.sort((a, b) => forward(b) - forward(a) || far(a) - far(b))[0] || null;
  }

  // Pushes the coin out of walls and back onto the path. Round corners come
  // for free, because the push follows the shortest way out.
  function settle(game) {
    const { coin } = game;
    let pushed = 0;
    for (let again = 0; again < 3; again++) {
      let deepest = 0;
      let nx = 0;
      let ny = 0;
      const cx = Math.floor(coin.x);
      const cy = Math.floor(coin.y);
      for (let x = cx - 1; x <= cx + 1; x++) {
        for (let y = cy - 1; y <= cy + 1; y++) {
          if (!solid(game, game.world.tileAt(x, y))) continue;
          const px = Math.max(x, Math.min(x + 1, coin.x));
          const py = Math.max(y, Math.min(y + 1, coin.y));
          const far = Math.hypot(coin.x - px, coin.y - py);
          const deep = RADIUS - far;
          if (deep > deepest && far > 1e-6) {
            deepest = deep;
            nx = (coin.x - px) / far;
            ny = (coin.y - py) / far;
          }
        }
      }
      if (!deepest) break;
      coin.x += nx * deepest;
      coin.y += ny * deepest;
      pushed += deepest;
    }
    return pushed;
  }

  // ------------------------------------------------- rolling onto a tile

  function enter(game, events) {
    const tile = game.world.tileAt(game.coin.x, game.coin.y);
    if (!tile || tile === game.tile) return;
    game.tile = tile;
    // While a question is open, its room stays the room of the game, even if the coin rolls back.
    if (tile.room !== game.room && tile.kind !== "bridge" && game.phase !== "fork") {
      game.room = tile.room;
      events.push({ type: "room", room: tile.room });
    }
    const { run } = game;
    const room = game.world.rooms[tile.room];
    const state = game.state[tile.room];

    if (tile.kind === "month" && !state.full && !game.lit.has(tile)) {
      // Every month tile counts once. In a room with laps, a full year clears
      // the tiles for the next one.
      const months = room.tiles.filter((t) => t.kind === "month");
      game.lit.add(tile);
      state.count += 1;
      state.full = state.count === months.length * (room.plan.laps || 1);
      const year = months.every((t) => game.lit.has(t));
      if (year && !state.full) months.forEach((t) => game.lit.delete(t));
      events.push({ type: "month", count: state.count, year, full: state.full, x: tile.x + 0.5, y: tile.y + 0.5 });
    } else if (tile.kind === "day" && state.full && !state.solved) {
      openGate(game, room, state, events);
    } else if (tile.kind === "plate" && !state.solved) {
      if (tile.order === state.next) {
        state.next += 1;
        game.on.add(tile);
        events.push({ type: "plate", right: true, x: tile.x + 0.5, y: tile.y + 0.5 });
        if (state.next === room.plan.plates.length) openGate(game, room, state, events);
      } else if (tile.order > state.next) {
        state.next = 0;
        room.tiles.forEach((t) => t.kind === "plate" && game.on.delete(t));
        const lost = charge(run, "order", WRONG_ORDER);
        events.push({ type: "plate", right: false, lost, x: tile.x + 0.5, y: tile.y + 0.5 });
      }
    } else if (tile.kind === "number" && !state.solved) {
      if (game.on.has(tile)) game.on.delete(tile);
      else game.on.add(tile);
      const sums = balance(game, room);
      events.push({ type: "number", on: game.on.has(tile), ...sums, x: tile.x + 0.5, y: tile.y + 0.5 });
      if (sums.left && sums.left === sums.right) openGate(game, room, state, events);
    } else if (tile.kind === "toll" && !game.paid.has(tile)) {
      game.paid.add(tile);
      const lost = charge(run, "toll", room.plan.toll.cost);
      events.push({ type: "toll", lost, x: tile.x + 0.5, y: tile.y + 0.5 });
    } else if (tile.kind === "interest" && !game.on.has(tile) && !game.calm) {
      game.on.add(tile);
      events.push({ type: "interest", back: interest(run), x: tile.x + 0.5, y: tile.y + 0.5 });
    } else if (tile.kind === "plaza" && !state.asked) {
      state.asked = true;
      ask(game, room, events);
    } else if (tile.kind === "exit") {
      game.phase = "done";
      game.trail = [];
      events.push({ type: "done" });
    }
  }

  function openGate(game, room, state, events) {
    state.solved = true;
    const gate = room.tiles.find((t) => t.kind === "gate");
    events.push({ type: "gate", room: room.index, x: gate.x + 0.5, y: gate.y + 0.5 });
  }

  // The two totals of a room with numbers, as seen on the screen.
  function balance(game, room) {
    const sums = { left: 0, right: 0 };
    for (const t of room.tiles) {
      if (t.kind !== "number" || !game.on.has(t)) continue;
      sums[sideOf(room, t)] += t.amount;
    }
    return sums;
  }

  const sideOf = (room, tile) => (tile.u < MIDDLE !== room.odd ? "left" : "right");

  function ask(game, room, events) {
    game.phase = "fork";
    game.asked = 0;
    game.slip = null;
    game.trail = [];
    game.lean = null;
    game.push = { door: null, time: 0 };
    game.pennies = [];
    game.deaf = { spot: room.world(MIDDLE + 0.5, room.yard + 1.1), held: game.held };
    game.aim = null;
    events.push({ type: "fork", fork: room.index });
  }

  // Leaning on a door for a moment opens it.
  function lean(game, want, dt, events) {
    const room = game.world.rooms[game.room];
    const here = room.local(game.coin.x, game.coin.y);
    const i = nearestDoor(game, here.u);
    const forward = want.x * room.ahead.x + want.y * room.ahead.y;
    const inFront = Math.abs(game.doors[game.room][i].u + 0.5 - here.u) < 0.3;
    const touching = here.v > room.wall - RADIUS - 0.05;
    if (game.asked < THINK || !touching || !inFront || forward < 0.6 || closed(game, i)) {
      game.push = { door: null, time: 0 };
      return;
    }
    if (game.push.door !== i) game.push = { door: i, time: 0 };
    game.push.time += dt;
    if (game.push.time < LEAN) return;
    const byItself = game.lean !== null;
    const event = answer(game.run, game.room, i);
    game.open.add(game.doors[game.room][i].tile);
    game.push = { door: null, time: 0 };
    game.lean = null;
    game.aim = null;
    game.phase = event.right ? "roll" : "told";
    if (!event.right) game.coin.vx = game.coin.vy = 0;
    if (event.right && byItself) leaveRoom(game);
    events.push({ ...event, x: game.coin.x, y: game.coin.y });
  }

  // ------------------------------------- fees, dropped cents, inflation

  function moveFees(game) {
    for (const fee of game.fees) if (Math.abs(fee.room - game.room) < 2) moveFee(fee, game.clock);
  }

  function fees(game, events) {
    const { coin, run } = game;
    if (coin.safe > 0) return;
    for (const fee of game.fees) {
      if (fee.room !== game.room || fee.size < 0.7) continue;
      const half = 0.36;
      const px = Math.max(fee.x - half, Math.min(fee.x + half, coin.x));
      const py = Math.max(fee.y - half, Math.min(fee.y + half, coin.y));
      if (Math.hypot(coin.x - px, coin.y - py) > RADIUS * 0.85) continue;
      const lost = charge(run, "fee", fee.cost);
      const far = Math.hypot(coin.x - fee.x, coin.y - fee.y) || 1;
      coin.vx = ((coin.x - fee.x) / far) * 8;
      coin.vy = ((coin.y - fee.y) / far) * 8;
      coin.safe = SAFE;
      coin.stun = 0.2;
      game.trail = [];
      for (let i = 0; i < lost; i++) drop(game, fee);
      events.push({ type: "fee", lost, x: coin.x, y: coin.y });
      return;
    }
  }

  // A lost cent lands nearby and can be picked up for a few seconds.
  function drop(game, fee) {
    const { coin } = game;
    const away = Math.atan2(coin.y - fee.y, coin.x - fee.x);
    let spot = { x: coin.x, y: coin.y };
    for (let i = 0; i < 14; i++) {
      const angle = away + (game.random() - 0.5) * (1.6 + i * 0.35);
      const far = 1.5 + game.random() * 0.9;
      const tile = game.world.tileAt(coin.x + Math.cos(angle) * far, coin.y + Math.sin(angle) * far);
      if (tile && tile.room === game.room && ["floor", "belt", "month"].includes(tile.kind)) {
        spot = { x: tile.x + 0.5, y: tile.y + 0.5 };
        break;
      }
    }
    game.pennies.push({ fromX: coin.x, fromY: coin.y, toX: spot.x, toY: spot.y, x: coin.x, y: coin.y, z: 0, age: 0 });
  }

  function pennies(game, dt, events) {
    if (!game.pennies.length) return;
    const { coin } = game;
    game.pennies = game.pennies.filter((p) => {
      p.age += dt;
      const t = Math.min(1, p.age / 0.45);
      p.x = p.fromX + (p.toX - p.fromX) * t;
      p.y = p.fromY + (p.toY - p.fromY) * t;
      p.z = Math.sin(Math.PI * t) * 1.1;
      if (p.age > 0.5 && Math.hypot(p.x - coin.x, p.y - coin.y) < 0.62) {
        const back = giveBack(game.run);
        events.push({ type: "penny", back, x: p.x, y: p.y });
        return false;
      }
      return p.age < PENNY;
    });
  }

  // How many seconds a cent lasts in this room, or nothing where prices rest.
  function inflates(game) {
    const { plan } = game.world.rooms[game.room];
    return plan.last ? 0 : plan.inflation || game.world.map.inflation || 0;
  }

  function inflation(game, dt, events) {
    const every = inflates(game);
    if (!every || !game.moved) return;
    game.inflation += dt / every;
    if (game.inflation < 1) return;
    game.inflation -= 1;
    const lost = charge(game.run, "inflation", 1);
    events.push({ type: "inflation", lost, x: game.coin.x, y: game.coin.y });
  }

  return {
    FULL,
    WRONG_DOOR,
    WRONG_ORDER,
    HELP,
    REWARD,
    RADIUS,
    SPEED,
    MIDDLE,
    PENNY,
    SAFE,
    LEAN,
    dice,
    draw,
    newRun,
    answer,
    canHelp,
    help,
    helpOut,
    rank,
    missed,
    build,
    newGame,
    advance,
    route,
    rollTo,
    chooseDoor,
    rollOn,
    inflates,
    solid,
    balance,
    sideOf,
  };
})();
