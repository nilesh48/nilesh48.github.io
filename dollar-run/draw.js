// Draws the maps. It only looks at the game, and never changes it.
//
// The view is isometric: one tile is a flat diamond, twice as wide as it is
// high. "T" is half the width of a tile in pixels, and heights use the same
// unit. Everything is flat color: one shade for the top of a thing, one for
// its left side and one for its right side.
"use strict";

const Draw = (() => {
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const SLAB = 0.34; // thickness of the path
  const FLOAT = 1.15; // how far the path hovers over the ground
  const WALL = 0.95; // height of the wall with the doors
  const BLOCK = 0.55; // height of the other blocks

  // ------------------------------------------------------------- color

  // field: the ground. low: a shadow on it. left and right: the sides of the
  // path. pale: a light tint for tiles. The second set is for dark mode.
  const ACCENTS = {
    blue: { field: "#338ced", low: "#2a79d1", left: "#1f5ca3", right: "#174880", pale: "#dbeafc", night: "#3385de", nightLow: "#2b70bd" },
    orange: { field: "#f47230", low: "#dc6020", left: "#a9430f", right: "#873409", pale: "#fde3d5", night: "#dd6123", nightLow: "#bf5019" },
    green: { field: "#00b894", low: "#00a182", left: "#047560", right: "#025b4b", pale: "#cdf3ea", night: "#009f82", nightLow: "#00876e" },
    yellow: { field: "#f2a600", low: "#d99400", left: "#9d6a00", right: "#7d5400", pale: "#fdedc4", night: "#d19005", nightLow: "#b47a00" },
    pink: { field: "#ee7fac", low: "#dc6c9a", left: "#a63e6b", right: "#873056", pale: "#fce1ec", night: "#dc5b8f", nightLow: "#c04a7a" },
  };

  const INK = "#14181c";

  function palette(accent, dark) {
    const a = ACCENTS[accent];
    const ink = ["#3b444d", "#14181c", "#232a31"];
    const paper = ["#ffffff", "#dfe4e8", "#c3cbd2"];
    const both = {
      dark,
      accent: a.field,
      ink: INK,
      text: INK, // for anything written on the ground
      tones: { ink, paper, color: [a.field, a.left, a.right], fee: ["#ff6a5e", "#c22c22", "#97211a"] },
    };
    if (dark) {
      return {
        ...both,
        field: a.night,
        low: a.nightLow,
        tile: "#171c21",
        plaza: "#28313a",
        tint: "#34404a",
        line: "rgba(240, 242, 244, 0.17)",
        slab: ["#0a0d10", "#050708"],
        mark: "#f0f2f4", // for anything drawn on the path
        coin: { face: "#ffffff", edge: "#a9b3bc", text: INK },
        shade: "rgba(0, 0, 0, 0.38)",
        wall: ["#ffffff", "#ccd4da", "#a4afb8"],
        door: { rest: [a.field, a.field, a.field], aimed: ["#ffe08a", "#ffd04d", "#ffd04d"] },
      };
    }
    return {
      ...both,
      field: a.field,
      low: a.low,
      tile: "#ffffff",
      plaza: a.pale,
      tint: a.pale,
      line: "rgba(20, 24, 28, 0.13)",
      slab: [a.left, a.right],
      mark: INK,
      coin: { face: INK, edge: "#56616b", text: "#ffffff" },
      shade: "rgba(20, 24, 28, 0.16)",
      wall: ink,
      door: { rest: ["#ffffff", "#f1f4f6", "#f1f4f6"], aimed: ["#ffe08a", "#ffd04d", "#ffd04d"] },
    };
  }

  // ---------------------------------------------------------- geometry

  // Everything below draws through a "pen": the canvas, the size and the colors.
  function penFor(ctx, T, colors) {
    const X = (x, y) => (x - y) * T;
    const Y = (x, y, z = 0) => ((x + y) / 2 - z) * T;

    function shape(points, fill, seam) {
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const [x, y, z] = points[i];
        if (i) ctx.lineTo(X(x, y), Y(x, y, z));
        else ctx.moveTo(X(x, y), Y(x, y, z));
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (seam) {
        // A hairline of the same color closes the gap between two shapes.
        ctx.strokeStyle = fill;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }

    function box(x, y, z, w, d, h, tone, seam = false) {
      const [top, left, right] = Array.isArray(tone) ? tone : colors.tones[tone];
      const u = z + h;
      shape([[x, y + d, u], [x + w, y + d, u], [x + w, y + d, z], [x, y + d, z]], left, seam);
      shape([[x + w, y + d, u], [x + w, y, u], [x + w, y, z], [x + w, y + d, z]], right, seam);
      shape([[x, y, u], [x + w, y, u], [x + w, y + d, u], [x, y + d, u]], top, seam);
    }

    // A flat rectangle on one side of a box. "a" runs from left to right as
    // you see it, "b" runs up from the bottom.
    function onLeft(x, y, z, a, b, wide, high, fill) {
      shape([[x + a, y, z + b], [x + a + wide, y, z + b], [x + a + wide, y, z + b + high], [x + a, y, z + b + high]], fill);
    }
    function onRight(x, y, z, a, b, wide, high, fill) {
      shape([[x, y - a, z + b], [x, y - a - wide, z + b], [x, y - a - wide, z + b + high], [x, y - a, z + b + high]], fill);
    }
    function onTop(x, y, z, w, d, fill) {
      shape([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], fill);
    }

    // Text painted on the ground. It reads along +x, or along -y when turned.
    // The size is in tiles.
    function floorText(text, x, y, z, size, turned, fill, align = "center") {
      ctx.save();
      ctx.translate(X(x, y), Y(x, y, z));
      const k = (T * size) / 100;
      if (turned) ctx.transform(k, -k / 2, k, k / 2, 0, 0);
      else ctx.transform(k, k / 2, -k, k / 2, 0, 0);
      ctx.fillStyle = fill;
      ctx.font = `800 100px ${FONT}`;
      ctx.textAlign = align;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(text, 0, 36);
      ctx.restore();
    }

    // Text on the side of a box: the left side, or the right one when turned.
    function sideText(text, x, y, z, size, turned, fill) {
      ctx.save();
      ctx.translate(X(x, y), Y(x, y, z));
      const k = (T * size) / 100;
      ctx.transform(k, turned ? -k / 2 : k / 2, 0, k, 0, 0);
      ctx.fillStyle = fill;
      ctx.font = `800 100px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(text, 0, 36);
      ctx.restore();
    }

    // A flat circle on the ground.
    function disc(x, y, z, r, fill) {
      ctx.beginPath();
      ctx.ellipse(X(x, y), Y(x, y, z), r * T * Math.SQRT2, r * T * Math.SQRT1_2, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function ring(x, y, z, r, stroke, width) {
      ctx.beginPath();
      ctx.ellipse(X(x, y), Y(x, y, z), r * T * Math.SQRT2, r * T * Math.SQRT1_2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }

    function line(points, stroke, width) {
      ctx.beginPath();
      points.forEach(([x, y, z], i) => (i ? ctx.lineTo(X(x, y), Y(x, y, z)) : ctx.moveTo(X(x, y), Y(x, y, z))));
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    return { ctx, T, X, Y, colors, shape, box, onLeft, onRight, onTop, floorText, sideText, disc, ring, line };
  }

  // ------------------------------------------------------------ models

  // The things beside the path. Each stands on the ground and is written once,
  // facing left. Turned around, it faces right. "size" is [width, depth, height].
  // "live" adds what moves, a few shapes on top of the finished picture. "hops"
  // is for people, who cheer when a door was right.
  const PEOPLE = {
    maya: { skin: "#c98a5e", hair: "#2a1a14", shirt: "#ffffff", apron: "#c22c22", bun: true },
    guest: { skin: "#f0c6a0", hair: "#7a4a22", shirt: "#3f7fbf" },
    guest2: { skin: "#8a5a3c", hair: "#17110e", shirt: "#e9b949" },
    guest3: { skin: "#e3ab82", hair: "#c9ced3", shirt: "#5a9a78" },
    coder: { skin: "#eec39a", hair: "#17110e", shirt: "#5b5f97", screen: true },
    banker: { skin: "#e3b18b", hair: "#4a3020", shirt: "#232a31", tie: "#c22c22", bag: true },
    clerk: { skin: "#a8704a", hair: "#17110e", shirt: "#4a5a68", tie: "#ffffff", paper: true },
  };
  function person(look) {
    return {
      size: [1, 0.6, 2.35],
      hops: true,
      build(m) {
        const cloth = shades(look.shirt);
        const skin = shades(look.skin);
        const hair = shades(look.hair);
        m.box(0.24, 0.12, 0, 0.22, 0.32, 0.62, "ink");
        m.box(0.54, 0.12, 0, 0.22, 0.32, 0.62, "ink");
        m.box(0.02, 0.16, 0.66, 0.16, 0.26, 0.66, cloth);
        m.box(0.16, 0.08, 0.6, 0.68, 0.42, 0.8, cloth);
        m.box(0.82, 0.16, 0.66, 0.16, 0.26, 0.66, cloth);
        m.front(0.16, 0.5, 0.6, 0.68, (q) => {
          if (look.apron) {
            q(0.1, -0.12, 0.48, 0.66, look.apron);
            q(0.16, 0.54, 0.06, 0.26, look.apron);
            q(0.46, 0.54, 0.06, 0.26, look.apron);
          }
          if (look.tie) q(0.3, 0.3, 0.09, 0.48, look.tie);
        });
        m.box(0.24, 0.06, 1.42, 0.52, 0.44, 0.5, skin);
        m.box(0.2, 0.02, 1.84, 0.6, 0.5, 0.2, hair);
        m.box(0.2, 0.02, 1.5, 0.6, 0.14, 0.4, hair);
        if (look.bun) m.box(0.36, 0.1, 2.02, 0.28, 0.28, 0.24, hair);
        m.front(0.24, 0.5, 1.42, 0.52, (q) => {
          q(0.11, 0.2, 0.07, 0.11, INK);
          q(0.34, 0.2, 0.07, 0.11, INK);
        });
        if (look.bag) m.box(0.86, 0.2, 0.3, 0.12, 0.38, 0.32, shades("#8a5a30"));
        if (look.screen || look.paper) {
          m.box(0.22, 0.52, 0.86, 0.56, 0.06, 0.4, look.paper ? "paper" : "ink");
          m.front(0.22, 0.58, 0.86, 0.56, (q) => [0, 1, 2].forEach((i) => q(0.08, 0.08 + i * 0.1, i === 1 ? 0.24 : 0.36, 0.04, look.paper ? "#7b8791" : m.colors.accent)));
        }
      },
    };
  }

  // The three shades of a box from one color.
  function shades(hex) {
    const part = (i) => parseInt(hex.slice(i, i + 2), 16);
    const mix = (k) => `#${[1, 3, 5].map((i) => Math.round(part(i) * k).toString(16).padStart(2, "0")).join("")}`;
    return [hex, mix(0.84), mix(0.68)];
  }

  const MODELS = {
    ...Object.fromEntries(Object.entries(PEOPLE).map(([name, look]) => [name, person(look)])),
    cafe: {
      size: [3.8, 2.9, 4.1],
      build(m) {
        m.box(0, 0, 0, 3.8, 2.3, 2, "paper");
        m.box(0.12, 0.12, 2, 3.56, 2.06, 0.2, "ink");
        m.front(0, 2.3, 0, 3.8, (q) => {
          q(0.3, 0, 0.75, 1.15, INK);
          q(0.92, 0.5, 0.06, 0.16, "#ffffff");
          q(1.4, 0.4, 2.1, 0.75, "#3b4a57");
          q(1.4, 0.32, 2.1, 0.08, INK);
          for (let i = 0; i < 4; i++) q(1.56 + i * 0.5, 0.4, 0.22, 0.26, i % 2 ? "#ffffff" : m.tone("fee")[0]);
        });
        m.awning(0, 2.3, 1.25, 3.8, 0.55, 0.4);
        m.cup(1.9, 1.15, 2.2, 0.72, 1.05);
      },
      live(m, time) {
        m.steam(1.9, 1.15, 3.3, time, 0.2, 1.3);
      },
    },
    cups: {
      size: [2.6, 1.6, 1.7],
      build(m) {
        m.cup(0.75, 0.6, 0, 0.6, 0.95);
        m.cup(1.95, 0.95, 0, 0.42, 0.62);
      },
      live(m, time) {
        m.steam(0.75, 0.6, 1, time, 0.15, 0.9);
      },
    },
    phone: {
      size: [2.1, 0.35, 3.9],
      build(m) {
        m.box(0, 0, 0, 2.1, 0.35, 3.9, "ink");
        m.front(0, 0.35, 0, 2.1, (q) => {
          q(0.12, 0.14, 1.86, 3.6, "#ffffff");
          q(0.12, 3.1, 1.86, 0.64, m.colors.accent);
          q(0.3, 3.32, 0.95, 0.18, INK);
          for (let i = 0; i < 3; i++) {
            q(0.28, 2.42 - i * 0.66, 0.42, 0.46, "#dfe4e8");
            q(0.39, 2.5 - i * 0.66, 0.2, 0.26, "#6b3f22");
            q(0.84, 2.68 - i * 0.66, 0.9 - i * 0.14, 0.12, INK);
            q(0.84, 2.48 - i * 0.66, 0.55, 0.09, "#9aa5ae");
          }
          q(0.28, 0.32, 1.54, 0.5, INK);
        });
      },
      live(m, time) {
        // A new order lights up, one after the other.
        const i = Math.floor(time * 1.4) % 3;
        m.front(0, 0.35, 0, 2.1, (q) => q(1.55, 2.44 - i * 0.66, 0.26, 0.26, "#00b894"));
      },
    },
    courthouse: {
      size: [4.4, 3.4, 3],
      build(m) {
        m.box(0, 0, 0, 4.4, 3.4, 0.2, "paper");
        m.box(0.25, 0.25, 0.2, 3.9, 2.9, 0.2, "paper");
        m.box(0.6, 0.6, 0.4, 3.2, 2.2, 1.55, "ink");
        for (let i = 0; i < 5; i++) m.box(0.55 + i * 0.75, 2.75, 0.4, 0.28, 0.28, 1.55, "paper");
        for (let i = 0; i < 3; i++) m.box(3.72, 0.6 + i * 0.8, 0.4, 0.28, 0.28, 1.55, "paper");
        m.box(0.4, 0.4, 1.95, 3.7, 2.7, 0.28, "paper");
        m.box(0.75, 0.75, 2.23, 3, 2, 0.24, "paper");
        m.box(1.1, 1.1, 2.47, 2.3, 1.3, 0.24, "paper");
      },
    },
    calendar: {
      size: [3, 0.7, 3],
      build(m) {
        m.box(0, 0, 0, 3, 0.7, 2.8, "paper");
        m.front(0, 0.7, 0, 3, (q) => {
          q(0, 2.15, 3, 0.65, m.tone("fee")[1]);
          q(0.55, 2.62, 0.2, 0.34, "#ffffff");
          q(2.25, 2.62, 0.2, 0.34, "#ffffff");
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 6; c++) {
              const done = r * 6 + c < 15;
              q(0.27 + c * 0.42, 1.66 - r * 0.46, 0.3, 0.3, r * 6 + c === 15 ? m.tone("fee")[1] : done ? INK : "#a9b4bd");
            }
          }
        });
      },
    },
    forms: {
      size: [2, 1.6, 1.3],
      build(m) {
        for (let i = 0; i < 6; i++) m.box(0.12 * (i % 2), 0.1 * ((i + 1) % 2), i * 0.17, 1.8, 1.4, 0.15, "paper");
        for (let i = 0; i < 5; i++) m.top(0.3, 0.35 + i * 0.22, 1.01, i === 4 ? 0.7 : 1.3, 0.07, "#7b8791");
      },
    },
    tower: {
      size: [2.2, 2.2, 5.4],
      build(m) {
        m.box(0, 0, 0, 2.2, 2.2, 5, "ink");
        m.windows(2.2, 2.2, 5, 5, 9, "#ffffff");
        m.box(0.6, 0.6, 5, 0.9, 0.9, 0.4, "ink");
      },
    },
    highrise: {
      size: [1.9, 1.9, 3.8],
      build(m) {
        m.box(0, 0, 0, 1.9, 1.9, 3.6, "paper");
        m.windows(1.9, 1.9, 3.6, 4, 7, "#3b4a57");
        m.box(0.2, 0.2, 3.6, 1.5, 1.5, 0.18, "paper");
      },
    },
    chart: {
      size: [3.2, 0.9, 3],
      build(m) {
        // The bars nearest to the back are painted first, and the chart rises
        // to the right either way.
        const bars = [0.7, 1.25, 1.05, 1.9, 2.8];
        for (let i = 0; i < 5; i++) {
          const k = m.turned ? 4 - i : i;
          m.box(i * 0.66, 0, 0, 0.52, 0.9, bars[k], k === 4 ? "ink" : "paper");
        }
      },
    },
    vault: {
      size: [2.4, 2, 2.6],
      build(m) {
        m.box(0, 0, 0, 2.4, 2, 2.4, "ink");
        m.wheel(1.2, 2, 1.2, 0.85);
      },
    },
    coins: {
      size: [2.6, 2.2, 1.9],
      build(m) {
        m.pile(0.7, 0.7, 7);
        m.pile(1.9, 0.9, 4);
        m.pile(1.1, 1.75, 2);
      },
    },
    servers: {
      size: [4.1, 1.3, 2.9],
      build(m) {
        for (let i = 0; i < 3; i++) {
          m.box(i * 1.4, 0, 0, 1.3, 1.3, 2.8, "ink");
          m.front(i * 1.4, 1.3, 0, 1.3, (q) => {
            for (let r = 0; r < 8; r++) {
              q(0.14, 0.2 + r * 0.32, 1.02, 0.22, "#3a4650");
              q(0.22, 0.27 + r * 0.32, 0.09, 0.09, (r * 3 + i) % 4 ? m.colors.accent : "#ffffff");
              q(0.38, 0.27 + r * 0.32, 0.09, 0.09, (r + i) % 3 ? m.colors.accent : "#ffffff");
            }
          });
        }
      },
      live(m, time) {
        for (let i = 0; i < 3; i++) {
          m.front(i * 1.4, 1.3, 0, 1.3, (q) => {
            for (let r = 0; r < 8; r++) if (Math.sin(time * (3 + ((r * 5 + i) % 4)) + r * 2 + i) > 0.2) q(0.22 + (r % 2) * 0.16, 0.27 + r * 0.32, 0.09, 0.09, "#ffd04d");
          });
        }
      },
    },
    chip: {
      size: [3, 3, 0.4],
      build(m) {
        for (let i = 0; i < 5; i++) {
          m.box(0, 0.62 + i * 0.4, 0, 3, 0.16, 0.08, "paper");
          m.box(0.62 + i * 0.4, 0, 0, 0.16, 3, 0.08, "paper");
        }
        m.box(0.4, 0.4, 0, 2.2, 2.2, 0.28, "ink");
        m.top(0.95, 0.95, 0.281, 1.1, 1.1, m.colors.accent);
      },
    },
    cloud: {
      size: [3.4, 1.2, 3.4],
      drifts: true,
      build(m) {
        m.cloud(1.7, 0.6, 2.1, 1.25);
      },
    },
    screen: {
      size: [2.8, 1, 2.4],
      build(m) {
        m.box(1, 0.2, 0, 0.8, 0.6, 0.12, "ink");
        m.box(1.25, 0.35, 0.12, 0.3, 0.3, 0.5, "ink");
        m.box(0, 0.35, 0.5, 2.8, 0.3, 1.8, "ink");
        m.front(0, 0.65, 0.5, 2.8, (q) => {
          q(0.12, 0.12, 2.56, 1.56, "#ffffff");
          [0.35, 0.6, 0.5, 0.85, 1.2].forEach((h, i) => q(0.35 + i * 0.44, 0.25, 0.28, h, m.colors.accent));
        });
      },
    },
    books: {
      size: [2.6, 2, 2],
      build(m) {
        const book = (x, y, z, w, d, h, tone) => {
          m.box(x, y, z, w, d, h, tone);
          m.front(x, y + d, z, w, (q) => q(0.08, 0.09, w - 0.08, h - 0.18, "#f4f6f8"));
        };
        book(0, 0, 0, 2.6, 1.9, 0.5, "ink");
        book(0.2, 0.15, 0.5, 2.2, 1.6, 0.42, "paper");
        book(0.05, 0.05, 0.92, 2.4, 1.7, 0.46, "color");
        book(0.35, 0.2, 1.38, 1.9, 1.4, 0.36, "ink");
      },
    },
    cabinet: {
      size: [2.7, 1.3, 2.8],
      build(m) {
        for (let i = 0; i < 2; i++) {
          m.box(i * 1.38, 0, 0, 1.3, 1.3, 2.7, i ? "ink" : "paper");
          m.front(i * 1.38, 1.3, 0, 1.3, (q) => {
            for (let r = 0; r < 4; r++) {
              q(0.1, 0.1 + r * 0.65, 1.1, 0.55, i ? "#39444e" : "#ffffff");
              q(0.45, 0.4 + r * 0.65, 0.4, 0.09, i ? "#ffffff" : INK);
            }
          });
        }
      },
    },
    scales: {
      size: [3.4, 1.4, 3.2],
      build(m) {
        m.box(1.2, 0.3, 0, 1, 0.8, 0.16, "ink");
        m.box(1.6, 0.6, 0.16, 0.2, 0.2, 2.5, "ink");
        m.box(0.2, 0.62, 2.6, 3, 0.16, 0.16, "ink");
        for (const x of [0.3, 3.1]) {
          m.line([[x, 0.7, 2.6], [x - 0.42, 0.7, 1.5]]);
          m.line([[x, 0.7, 2.6], [x + 0.42, 0.7, 1.5]]);
          m.dish(x, 0.7, 1.5, 0.42);
        }
      },
    },
    calculator: {
      size: [2, 2.6, 0.6],
      build(m) {
        m.box(0, 0, 0, 2, 2.6, 0.45, "ink");
        m.top(0.2, 0.2, 0.451, 1.6, 0.55, "#dfeee6");
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) m.top(0.2 + c * 0.42, 0.92 + r * 0.4, 0.451, 0.34, 0.3, c === 3 ? m.colors.accent : "#ffffff");
      },
    },
    shop: {
      size: [2.8, 2.5, 2],
      build(m) {
        m.box(0, 0, 0, 2.8, 2, 1.7, "paper");
        m.box(0.15, 0.15, 1.7, 2.5, 1.7, 0.16, "ink");
        m.front(0, 2, 0, 2.8, (q) => {
          q(0.25, 0, 0.6, 1, INK);
          q(1.1, 0.35, 1.4, 0.65, "#3b4a57");
        });
        m.awning(0, 2, 1.05, 2.8, 0.55, 0.35);
      },
    },
    factory: {
      size: [3.6, 2.4, 3.2],
      build(m) {
        m.box(0, 0, 0, 3.6, 2.4, 1.3, "ink");
        m.windows(3.6, 2.4, 1.3, 6, 2, "#ffffff");
        m.box(0.35, 0.35, 1.3, 0.5, 0.5, 1.9, "paper");
        m.box(1.35, 0.35, 1.3, 0.5, 0.5, 1.4, "paper");
      },
      live(m, time) {
        m.steam(0.6, 0.6, 3.25, time, 0.32, 1.9);
        m.steam(1.6, 0.6, 2.75, time + 0.6, 0.28, 1.7);
      },
    },
    containers: {
      size: [3, 2.4, 2],
      build(m) {
        const one = (x, y, z, tone) => {
          m.box(x, y, z, 3, 1.1, 0.95, tone);
          m.front(x, y + 1.1, z, 3, (q) => {
            for (let i = 0; i < 11; i++) q(0.12 + i * 0.26, 0.08, 0.1, 0.79, "rgba(20, 24, 28, 0.28)");
          });
        };
        one(0, 0, 0, "paper");
        one(0, 1.2, 0, "ink");
        one(0, 0.55, 0.95, "color");
      },
    },
    house: {
      size: [2.1, 2.1, 2.2],
      build(m) {
        m.box(0.1, 0.1, 0, 1.9, 1.9, 1.1, "paper");
        m.front(0.1, 2, 0, 1.9, (q) => {
          q(0.25, 0, 0.45, 0.75, INK);
          q(1.05, 0.35, 0.55, 0.42, "#3b4a57");
        });
        m.roof(0, 0, 1.1, 2.1, 2.1, 0.95);
      },
    },
  };

  // Gives a model its tools. When turned, the two directions change places, so
  // the front of the model looks to the right instead of to the left.
  function modelTools(pen, turned) {
    const { colors } = pen;
    const at = (x, y) => (turned ? [y, x] : [x, y]);
    const [paperTop, paperLeft, paperRight] = colors.tones.paper;
    return {
      colors,
      turned,
      tone: (name) => colors.tones[name],
      box(x, y, z, w, d, h, tone) {
        if (turned) pen.box(y, x, z, d, w, h, tone);
        else pen.box(x, y, z, w, d, h, tone);
      },
      top(x, y, z, w, d, fill) {
        if (turned) pen.onTop(y, x, z, d, w, fill);
        else pen.onTop(x, y, z, w, d, fill);
      },
      // The front side: starts at x, stands at depth y, and is "wide" long.
      front(x, y, z, wide, paint) {
        paint((a, b, w, h, fill) => {
          if (turned) pen.onRight(y, x + wide, z, a, b, w, h, fill);
          else pen.onLeft(x, y, z, a, b, w, h, fill);
        });
      },
      windows(w, d, h, columns, rows, fill) {
        const [a, b] = turned ? [d, w] : [w, d];
        const cell = (long) => long / columns;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < columns; c++) {
            if ((r * 7 + c * 5) % 11 === 0) continue; // a dark window
            const high = h / rows;
            pen.onLeft(0, b, 0, (c + 0.25) * cell(a), (r + 0.3) * high, cell(a) * 0.5, high * 0.42, fill);
            pen.onRight(a, b, 0, (c + 0.25) * cell(b), (r + 0.3) * high, cell(b) * 0.5, high * 0.42, fill);
          }
        }
      },
      line(points) {
        pen.line(points.map(([x, y, z]) => [...at(x, y), z]), colors.tones.ink[1], Math.max(1, pen.T * 0.05));
      },
      dish(x, y, z, r) {
        pen.disc(...at(x, y), z, r, colors.tones.ink[1]);
        pen.disc(...at(x, y), z + 0.07, r, paperTop);
      },
      pile(x, y, count) {
        const [cx, cy] = at(x, y);
        const { ctx, T, X, Y } = pen;
        const rx = 0.5 * T * Math.SQRT2;
        const ry = rx / 2;
        for (let i = 0; i < count; i++) {
          const z = i * 0.2;
          ctx.beginPath();
          ctx.ellipse(X(cx, cy), Y(cx, cy, z), rx, ry, 0, 0, Math.PI);
          ctx.ellipse(X(cx, cy), Y(cx, cy, z + 0.17), rx, ry, 0, Math.PI, 0, true);
          ctx.fillStyle = i % 2 ? paperRight : paperLeft;
          ctx.fill();
          pen.disc(cx, cy, z + 0.17, 0.5, paperTop);
        }
        pen.ring(cx, cy, count * 0.2 - 0.03, 0.36, paperRight, Math.max(1, T * 0.05));
      },
      wheel(x, y, z, r) {
        // A round vault door on the front side.
        const spot = (angle, far) => (turned ? [y, x - Math.cos(angle) * far, z + Math.sin(angle) * far] : [x + Math.cos(angle) * far, y, z + Math.sin(angle) * far]);
        const circle = (far) => Array.from({ length: 28 }, (_, i) => spot((i / 28) * Math.PI * 2, far));
        pen.shape(circle(r), paperRight);
        pen.shape(circle(r * 0.86), paperTop);
        for (let i = 0; i < 3; i++) pen.line([spot((i / 3) * Math.PI, r * 0.55), spot((i / 3) * Math.PI + Math.PI, r * 0.55)], INK, Math.max(1.2, pen.T * 0.09));
        pen.shape(circle(r * 0.2), INK);
      },
      awning(x, y, z, wide, deep, drop) {
        const stripes = 8;
        for (let i = 0; i < stripes; i++) {
          const a = x + (wide / stripes) * i;
          const b = a + wide / stripes;
          const points = [[a, y, z + drop], [b, y, z + drop], [b, y + deep, z], [a, y + deep, z]];
          pen.shape(points.map(([px, py, pz]) => [...at(px, py), pz]), i % 2 ? "#ffffff" : colors.tones.color[1]);
        }
      },
      roof(x, y, z, w, d, h) {
        const p = (a, b, c) => [...at(a, b), c];
        const [, left, right] = colors.tones.ink;
        // The slope that faces the front, and the end that faces the side.
        pen.shape([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d / 2, z + h), p(x, y + d / 2, z + h)], turned ? right : left);
        pen.shape([p(x + w, y + d, z), p(x + w, y, z), p(x + w, y + d / 2, z + h)], turned ? paperLeft : paperRight);
      },
      // A round cup with a handle, full of coffee.
      cup(x, y, z, r, high) {
        const [cx, cy] = at(x, y);
        const { ctx, T, X, Y } = pen;
        const wide = r * T * Math.SQRT2;
        const low = wide * 0.74;
        const px = X(cx, cy);
        const foot = Y(cx, cy, z);
        const rim = Y(cx, cy, z + high);
        ctx.beginPath();
        ctx.ellipse(px + wide * 0.96, (foot + rim) / 2, wide * 0.36, high * T * 0.28, 0, 0, Math.PI * 2);
        ctx.strokeStyle = paperRight;
        ctx.lineWidth = Math.max(1.5, wide * 0.17);
        ctx.stroke();
        const side = (from, to, fill) => {
          // A band of the cup between two heights, each from 0 to 1.
          const w = (t) => low + (wide - low) * t;
          const h = (t) => foot + (rim - foot) * t;
          ctx.beginPath();
          ctx.moveTo(px - w(to), h(to));
          ctx.lineTo(px - w(from), h(from));
          ctx.ellipse(px, h(from), w(from), w(from) / 2, 0, Math.PI, 0, true);
          ctx.lineTo(px + w(to), h(to));
          ctx.ellipse(px, h(to), w(to), w(to) / 2, 0, 0, Math.PI, false);
          ctx.fillStyle = fill;
          ctx.fill();
        };
        side(0, 1, paperLeft);
        side(0.32, 0.68, colors.tones.fee[1]);
        const oval = (k, fill) => {
          ctx.beginPath();
          ctx.ellipse(px, rim, wide * k, (wide * k) / 2, 0, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
        };
        oval(1, paperTop);
        oval(0.82, "#5a3218");
      },
      // Puffs that rise and fade.
      steam(x, y, z, time, size, rise) {
        const [cx, cy] = at(x, y);
        const { ctx, T, X, Y } = pen;
        for (let i = 0; i < 4; i++) {
          const t = (time * 0.3 + i / 4) % 1;
          ctx.globalAlpha = 0.75 * Math.min(1, t * 5) * (1 - t);
          ctx.beginPath();
          ctx.arc(X(cx, cy) + Math.sin(t * 5 + i * 2) * T * 0.14, Y(cx, cy, z + t * rise), (size + size * 1.3 * t) * T, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
      cloud(x, y, z, r) {
        const { ctx, T, X, Y } = pen;
        const [cx, cy] = at(x, y);
        const px = X(cx, cy);
        const py = Y(cx, cy, z);
        const puff = (dx, dy, size, fill) => {
          ctx.beginPath();
          ctx.arc(px + dx * T, py + dy * T, size * T, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
        };
        for (const [lift, fill] of [[0.16, paperRight], [0, paperTop]]) {
          puff(-0.85 * r, 0.12 + lift, 0.55 * r, fill);
          puff(0.9 * r, 0.16 + lift, 0.5 * r, fill);
          puff(-0.12 * r, -0.28 + lift, 0.8 * r, fill);
          puff(0.42 * r, 0.05 + lift, 0.62 * r, fill);
          ctx.fillRect(px - 0.85 * r * T, py + (0.12 + lift) * T, 1.75 * r * T, 0.55 * r * T);
        }
      },
    };
  }

  // A finished picture of each model, so it is painted only once per size.
  function sprite(cache, name, turned, T, colors, dpr) {
    const key = `${name}${turned ? "/" : ""}`;
    if (cache.has(key)) return cache.get(key);
    const model = MODELS[name];
    const [w, d, h] = model.size;
    const [a, b] = turned ? [d, w] : [w, d];
    const pad = 6;
    const canvas = document.createElement("canvas");
    const left = b * T + pad;
    const top = h * T + pad;
    canvas.width = Math.ceil(((a + b) * T + pad * 2) * dpr);
    canvas.height = Math.ceil((((a + b) / 2 + h) * T + pad * 2) * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, left * dpr, top * dpr);
    model.build(modelTools(penFor(ctx, T, colors), turned));
    const made = { canvas, left, top, wide: canvas.width / dpr, high: canvas.height / dpr, a, b, h };
    cache.set(key, made);
    return made;
  }

  // ------------------------------------------------------------- rooms

  // The still parts of a room, as ready-made outlines.
  function outline(world, room, T) {
    const has = (x, y) => world.tileAt(x, y);
    const path = { shadow: new Path2D(), left: new Path2D(), right: new Path2D(), tile: new Path2D(), plaza: new Path2D(), tint: new Path2D(), line: new Path2D() };
    const X = (x, y) => (x - y) * T;
    const Y = (x, y, z = 0) => ((x + y) / 2 - z) * T;
    const add = (p, points) => {
      points.forEach(([x, y, z], i) => (i ? p.lineTo(X(x, y), Y(x, y, z)) : p.moveTo(X(x, y), Y(x, y, z))));
      p.closePath();
    };
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const t of room.tiles) {
      const { x, y } = t;
      const flat = [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]];
      const kind = t.kind === "plaza" || t.kind === "door" || t.kind === "bridge" ? "plaza" : t.kind === "belt" || t.kind === "month" ? "tint" : "tile";
      add(path[kind], flat);
      add(path.shadow, flat.map(([a, b]) => [a, b, -FLOAT]));
      if (!has(x, y + 1)) add(path.left, [[x, y + 1, 0], [x + 1, y + 1, 0], [x + 1, y + 1, -SLAB], [x, y + 1, -SLAB]]);
      if (!has(x + 1, y)) add(path.right, [[x + 1, y + 1, 0], [x + 1, y, 0], [x + 1, y, -SLAB], [x + 1, y + 1, -SLAB]]);
      if (has(x + 1, y)) {
        path.line.moveTo(X(x + 1, y), Y(x + 1, y));
        path.line.lineTo(X(x + 1, y + 1), Y(x + 1, y + 1));
      }
      if (has(x, y + 1)) {
        path.line.moveTo(X(x, y + 1), Y(x, y + 1));
        path.line.lineTo(X(x + 1, y + 1), Y(x + 1, y + 1));
      }
      box.left = Math.min(box.left, X(x, y + 1));
      box.right = Math.max(box.right, X(x + 1, y));
      box.top = Math.min(box.top, Y(x, y));
      box.bottom = Math.max(box.bottom, Y(x + 1, y + 1));
    }
    return { path, box };
  }

  // Where the things beside a room stand, and the word painted next to it.
  function placeScenery(room) {
    const { plan, odd } = room;
    return (plan.scenery || []).map(([name, column, row, turn]) => {
      const turned = odd !== Boolean(turn);
      const [w, d] = MODELS[name].size;
      const middle = room.world(column + 0.5, room.yard - 1 - row + 0.5);
      const [a, b] = turned ? [d, w] : [w, d];
      return { name, turned, x: middle.x - a / 2, y: middle.y - b / 2, a, b };
    });
  }

  // ------------------------------------------------------------- board

  // One board draws one game onto one canvas.
  function board(canvas) {
    const ctx = canvas.getContext("2d");
    let T = 0;
    let dpr = 1;
    let colors = null;
    let pen = null;
    let world = null;
    let rooms = [];
    let look = "";

    // In the story every room has its own color. A kit holds everything that
    // depends on it, and "use" says which one the next lines draw with.
    let kits = new Map();
    function use(kit) {
      colors = kit.colors;
      pen = kit.pen;
    }

    function prepare(game, view, accent, dark) {
      const now = `${view.T}|${view.dpr}|${accent}|${dark}`;
      if (now === look && world === game.world) return;
      if (now !== look) kits = new Map();
      look = now;
      T = view.T;
      dpr = view.dpr;
      world = game.world;
      let own = accent;
      rooms = world.rooms.map((room) => {
        own = room.plan.accent || own;
        if (!kits.has(own)) {
          const tones = palette(own, dark);
          kits.set(own, { accent: own, colors: tones, pen: penFor(ctx, T, tones), sprites: new Map() });
        }
        return { room, kit: kits.get(own), ...outline(world, room, T), scenery: placeScenery(room) };
      });
      use(rooms[0].kit);
    }

    // The ground. Where the color changes, the border runs under the bridge.
    function ground() {
      let x = Infinity;
      let y = Infinity;
      const far = 300;
      rooms.forEach(({ room, kit }, k) => {
        if (k) {
          const { bridge } = rooms[k - 1].room;
          if (room.odd) x = bridge.x + 0.5;
          else y = bridge.y + 0.5;
          if (kit !== rooms[k - 1].kit) {
            const [a, b] = [Math.min(x, bridge.x + far), Math.min(y, bridge.y + far)];
            pen.shape([[a, b, -FLOAT], [a, b - far * 2, -FLOAT], [a - far * 2, b - far * 2, -FLOAT], [a - far * 2, b, -FLOAT]], kit.colors.field);
          }
        }
      });
    }

    // Pulls a value toward its goal, for doors and tiles that move a little.
    const eased = new Map();
    function ease(key, goal, dt, speed = 12) {
      const old = eased.has(key) ? eased.get(key) : goal;
      const next = dt ? old + (goal - old) * (1 - Math.exp(-dt * speed)) : goal;
      eased.set(key, next);
      return next;
    }

    function floor(entry, game, fx, dt) {
      const { room } = entry;
      const state = game.state[room.index];
      const { tones } = colors;
      const lit = [...game.lit];
      let litHere = 0;
      const order = new Map();
      for (const t of lit) if (t.room === room.index) order.set(t, litHere++);

      if (room.plan.fees && !game.calm) {
        // A thin rail shows where a fee will go.
        for (const fee of game.fees) {
          if (fee.room !== room.index || fee.kind === "ride") continue;
          pen.line(fee.path.map(([x, y]) => [x, y, 0]), colors.dark ? "rgba(255, 122, 112, 0.5)" : "rgba(194, 44, 34, 0.38)", Math.max(1, T * 0.045));
        }
      }

      for (const t of room.tiles) {
        const { x, y } = t;
        if (t.kind === "month") {
          const on = game.lit.has(t) || state.full;
          const up = ease(t, on ? 1 : 0, dt, 14);
          if (up > 0.02) {
            const s = 0.5 * up;
            pen.onTop(x + 0.5 - s, y + 0.5 - s, 0, s * 2, s * 2, colors.accent);
          }
          if (on) {
            const n = state.full && !game.lit.has(t) ? null : order.get(t);
            if (n !== null && n !== undefined) pen.floorText(MONTHS[n % 12], x + 0.5, y + 0.5, 0, 0.36, room.odd, INK);
          } else {
            pen.disc(x + 0.5, y + 0.5, 0, 0.08, colors.dark ? "#8b98a3" : tones.color[1]);
          }
        } else if (t.kind === "day") {
          const on = ease(t, state.solved ? 1 : 0, dt);
          pen.onTop(x + 0.08, y + 0.08, 0, 0.84, 0.84, state.full || on > 0.5 ? colors.accent : colors.tint);
          pen.floorText("+1", x + 0.5, y + 0.5, 0, 0.56, room.odd, state.full || !colors.dark ? INK : colors.mark);
          if (state.full && !state.solved && fx) pen.ring(x + 0.5, y + 0.5, 0, 0.5 + 0.12 * fx.pulse, colors.mark, Math.max(1.5, T * 0.06));
        } else if (t.kind === "belt") {
          belt(t, game);
        } else if (t.kind === "plate" || t.kind === "number") {
          pad(t, game, room, dt);
        } else if (t.kind === "toll") {
          for (let i = 0; i < 4; i++) pen.shape([[x + i / 4, y, 0], [x + (i + 0.5) / 4, y, 0], [x + (i + 0.5) / 4, y + 1, 0], [x + i / 4, y + 1, 0]], i % 2 ? tones.fee[1] : tones.fee[0]);
        } else if (t.kind === "exit") {
          pen.onTop(x + 0.02, y + 0.02, 0, 0.96, 0.96, colors.accent);
          pen.disc(x + 0.5, y + 0.5, 0, 0.36, INK);
          pen.disc(x + 0.5, y + 0.5, 0, 0.28, "#2d353d");
        } else if (t.kind === "gate" && state.solved) {
          pen.onTop(x, y, 0, 1, 1, colors.accent);
        } else if (t.kind === "interest" && !game.calm && !game.on.has(t)) {
          pen.disc(x + 0.5, y + 0.5, 0, 0.3, colors.shade);
        }
      }
      if (room.index === 0) {
        const p = room.world(4.5, 0.5);
        pen.ring(p.x, p.y, 0, 0.4, colors.accent, Math.max(1.5, T * 0.07));
      }
      if (!room.plan.last) {
        const p = room.world(4.5, room.yard + 1.1);
        pen.ring(p.x, p.y, 0, 0.42, colors.dark ? "rgba(240, 242, 244, 0.35)" : tones.color[1], Math.max(1.2, T * 0.045));
      }
    }

    // Arrows that travel along a belt.
    function belt(t, game) {
      const go = game.calm ? 0.25 : (game.clock * 1.8) % 0.5;
      ctx.lineWidth = Math.max(1.5, T * 0.085);
      ctx.strokeStyle = colors.dark ? colors.accent : colors.tones.color[1];
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const px = -t.dy;
      const py = t.dx;
      ctx.beginPath();
      for (let i = 0; i < 2; i++) {
        const f = go + i * 0.5 - 0.5;
        const cx = t.x + 0.5 + t.dx * f;
        const cy = t.y + 0.5 + t.dy * f;
        const at = (a, b) => [cx + t.dx * a + px * b, cy + t.dy * a + py * b];
        const [ax, ay] = at(-0.06, -0.2);
        const [bx, by] = at(0.12, 0);
        const [dx, dy] = at(-0.06, 0.2);
        ctx.moveTo(pen.X(ax, ay), pen.Y(ax, ay));
        ctx.lineTo(pen.X(bx, by), pen.Y(bx, by));
        ctx.lineTo(pen.X(dx, dy), pen.Y(dx, dy));
      }
      ctx.stroke();
    }

    // A raised pad that goes down when it counts.
    function pad(t, game, room, dt) {
      const on = game.on.has(t) || (t.kind === "plate" && game.state[room.index].solved);
      const down = ease(t, on ? 1 : 0, dt, 16);
      const h = 0.16 * (1 - down);
      const { tones } = colors;
      const tone = on ? (colors.dark ? ["#ffffff", "#ffffff", "#ffffff"] : [INK, INK, INK]) : tones.color;
      pen.box(t.x + 0.06, t.y + 0.06, 0, 0.88, 0.88, Math.max(0.012, h), tone);
      const text = t.kind === "number" ? String(t.amount) : on ? String(t.order + 1) : "";
      if (text) pen.floorText(text, t.x + 0.5, t.y + 0.5, h, 0.86, room.odd, on ? (colors.dark ? INK : "#ffffff") : INK);
    }

    // The word painted on the ground beside a room.
    function sign(entry) {
      const { room } = entry;
      if (!room.plan.sign) return;
      const [text, column, row, size] = room.plan.sign;
      const p = room.world(column + 0.5, room.yard - 1 - row + 0.5);
      pen.floorText(text, p.x, p.y, -FLOAT, size, !room.odd, INK);
    }

    function raised(list, entry, game, fx, dt) {
      const { room } = entry;
      const state = game.state[room.index];
      const { tones } = colors;
      const doors = game.doors[room.index] || [];
      const add = (depth, paint) =>
        list.push({
          depth,
          paint: () => {
            use(entry.kit);
            paint();
          },
        });
      for (const t of room.tiles) {
        const { x, y } = t;
        const depth = x + y + 1;
        if (t.kind === "wall") {
          const high = t.v === room.wall ? WALL : room.plan.high || BLOCK;
          add(depth, () => pen.box(x, y, 0, 1, 1, high, colors.wall, true));
        } else if (t.kind === "gate") {
          const up = ease(t, state.solved ? 0 : 1, dt, 9);
          if (up > 0.03) add(depth, () => gate(t, room, BLOCK * up));
        } else if (t.kind === "door") {
          const i = doors.findIndex((d) => d.tile === t);
          // No door here, or one that was closed for two cents.
          if (i < 0 || game.run.forks[room.index].out === i) {
            add(depth, () => pen.box(x, y, 0, 1, 1, WALL, colors.wall, true));
            continue;
          }
          const open = game.open.has(t);
          const pushed = game.push.door === i && game.room === room.index ? Math.min(1, game.push.time / Engine.LEAN) * 0.35 : 0;
          const up = ease(t, open ? 0 : 1 - pushed, dt, open ? 9 : 24);
          const fork = game.run.forks[room.index];
          const seen = fork.chosen !== null;
          const aimed = game.aim === i && game.room === room.index && !seen;
          if (open) {
            const right = fork.right === i;
            pen.onTop(x + 0.04, y + 0.04, 0.001, 0.92, 0.92, right ? colors.accent : tones.fee[0]);
          }
          if (up > 0.03) add(depth, () => door(t, room, i, WALL * up, aimed, seen && fork.right === i));
        } else if (t.kind === "toll") {
          const { side } = room;
          const c = { x: x + 0.5, y: y + 0.5 };
          for (const s of [-0.46, 0.46]) {
            const px = c.x + side.x * s - 0.07;
            const py = c.y + side.y * s - 0.07;
            add(px + py + 0.14, () => pen.box(px, py, 0, 0.14, 0.14, 1.05, tones.fee));
          }
        } else if (t.kind === "interest" && !game.calm && !game.on.has(t)) {
          add(depth, () => token(t, fx));
        }
      }
    }

    function gate(t, room, high) {
      const { tones } = colors;
      pen.box(t.x, t.y, 0, 1, 1, high, tones.color, true);
      // Bars on the front.
      const k = high / BLOCK;
      for (let i = 0; i < 4; i++) {
        const a = 0.14 + i * 0.22;
        if (room.odd) pen.onRight(t.x + 1, t.y + 1, 0, a, 0.08 * k, 0.07, 0.56 * k, colors.accent);
        else pen.onLeft(t.x, t.y + 1, 0, a, 0.08 * k, 0.07, 0.56 * k, colors.accent);
      }
    }

    function door(t, room, i, high, aimed, reveal) {
      const tone = reveal ? [colors.accent, colors.accent, colors.accent] : aimed ? colors.door.aimed : colors.door.rest;
      pen.box(t.x, t.y, 0, 1, 1, high, tone, true);
      if (high > 0.4) {
        const at = room.odd ? [t.x + 1, t.y + 0.5] : [t.x + 0.5, t.y + 1];
        pen.sideText(String(i + 1), at[0], at[1], high - WALL * 0.5, 0.86, room.odd, INK);
      }
    }

    function token(t, fx) {
      const z = 0.55 + (fx ? fx.pulse * 0.1 : 0);
      const px = pen.X(t.x + 0.5, t.y + 0.5);
      const py = pen.Y(t.x + 0.5, t.y + 0.5, z);
      const r = T * 0.36;
      ctx.beginPath();
      ctx.arc(px + T * 0.06, py + T * 0.03, r, 0, Math.PI * 2);
      ctx.fillStyle = colors.tones.color[1];
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = colors.accent;
      ctx.fill();
      label("+2", px, py, T * 0.36, INK);
    }

    function label(text, x, y, size, fill) {
      ctx.fillStyle = fill;
      ctx.font = `800 ${size}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(text, x, y + size * 0.36);
    }

    function fee(f) {
      const half = 0.37 * f.size;
      const high = 0.62 * f.size;
      pen.box(f.x - half, f.y - half, 0.04, half * 2, half * 2, high, "fee");
      if (f.size > 0.8) pen.floorText(`\u2212${f.cost}`, f.x, f.y, 0.04 + high, 0.58, true, "#ffffff");
    }

    // The coin: it faces you, so the cents can always be read. Its rim turns
    // as it rolls, and it leans a little into the direction it goes.
    function coin(game, fx) {
      const c = game.coin;
      const r = fx ? fx.radius : T * 0.68;
      const px = pen.X(c.x, c.y);
      const ground = pen.Y(c.x, c.y);
      const lift = fx ? fx.lift * T : 0;
      const drop = fx ? fx.sink : 0;
      const squash = fx ? fx.squash : 0;
      const skew = fx ? fx.skew : 0;
      const small = 1 - drop;
      if (small <= 0.02) return;
      const ry = r * (1 - squash) * small;
      const rx = r * (1 + squash * 0.7) * small;
      ctx.save();
      ctx.translate(px, ground - ry - lift + drop * T * 0.4);
      ctx.transform(1, skew, 0, 1, 0, 0);
      const thick = r * 0.2 * small;
      const side = fx ? -fx.facing : -1;
      const blink = c.safe > 0 && Math.floor(c.safe * 9) % 2 === 0;
      ctx.globalAlpha = blink ? 0.55 : 1;
      // The edge behind the face gives the coin its thickness.
      ctx.fillStyle = colors.coin.edge;
      ctx.beginPath();
      ctx.ellipse(side * thick, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors.coin.face;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // The rim.
      const turn = (fx ? fx.rim : c.turn) * 0.5;
      ctx.strokeStyle = colors.coin.text;
      ctx.lineWidth = Math.max(1, r * 0.075);
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = turn + (i / 14) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * rx * 0.8, Math.sin(a) * ry * 0.8);
        ctx.lineTo(Math.cos(a) * rx * 0.9, Math.sin(a) * ry * 0.9);
      }
      ctx.stroke();
      const text = String(fx ? fx.shown : game.run.cents);
      label(text, 0, ry * 0.26, r * (text.length > 2 ? 0.66 : 0.8) * small, colors.coin.text);
      face(rx, ry, fx, c);
      ctx.restore();
    }

    // Two eyes that look where the coin goes. They blink, they shut after a
    // hit, and they smile after a right door.
    function face(rx, ry, fx, c) {
      const look = fx ? fx.look : { x: 0.4, y: -0.2 };
      const happy = fx && fx.cheer > 0;
      const hurt = !happy && (c.safe > 0.7 || (fx && fx.hurt > 0));
      const shut = fx && fx.alive && fx.time % 3.4 < 0.12;
      ctx.strokeStyle = colors.coin.text;
      ctx.fillStyle = colors.coin.text;
      ctx.lineWidth = Math.max(1.2, rx * 0.085);
      for (const side of [-1, 1]) {
        const x = side * rx * 0.25 + look.x * rx * 0.07;
        const y = -ry * 0.36 + look.y * ry * 0.05;
        const s = rx * 0.13;
        ctx.beginPath();
        if (hurt) {
          ctx.moveTo(x + side * s, y - s);
          ctx.lineTo(x - side * s * 0.7, y);
          ctx.lineTo(x + side * s, y + s);
          ctx.stroke();
        } else if (happy) {
          ctx.moveTo(x - s, y + s * 0.5);
          ctx.lineTo(x, y - s * 0.6);
          ctx.lineTo(x + s, y + s * 0.5);
          ctx.stroke();
        } else if (shut) {
          ctx.moveTo(x - s, y);
          ctx.lineTo(x + s, y);
          ctx.stroke();
        } else {
          ctx.ellipse(x, y, s, s * 1.25, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x + look.x * s * 0.42, y + look.y * s * 0.5, s * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = colors.coin.face;
          ctx.fill();
          ctx.fillStyle = colors.coin.text;
        }
      }
    }

    function shadow(x, y, r, lift) {
      const spread = 1 + lift * 0.35;
      pen.disc(x, y, 0, r * 1.25 * spread, colors.dark ? "rgba(0, 0, 0, 0.3)" : "rgba(20, 24, 28, 0.10)");
      pen.disc(x, y, 0, r * 0.95 * spread, colors.dark ? "rgba(0, 0, 0, 0.35)" : "rgba(20, 24, 28, 0.16)");
    }

    function penny(p) {
      const left = Engine.PENNY - p.age;
      if (left < 1.4 && Math.floor(left * 7) % 2 === 0) return;
      const px = pen.X(p.x, p.y);
      const py = pen.Y(p.x, p.y, p.z);
      const r = Math.max(6, T * 0.25);
      ctx.beginPath();
      ctx.arc(px, py - r, r, 0, Math.PI * 2);
      ctx.fillStyle = colors.coin.face;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, T * 0.05);
      ctx.strokeStyle = colors.accent;
      ctx.stroke();
      label("1", px, py - r, r * 1.25, colors.coin.text);
    }

    // Draws one picture. "fx" holds the small touches the page adds: dust,
    // numbers that float up, the bounce. "dt" is the time since the last one.
    function frame(game, view, accent, dark, fx = null, dt = 0) {
      prepare(game, view, accent, dark);
      const ox = view.focusX - pen.X(view.x, view.y);
      const oy = view.focusY - pen.Y(view.x, view.y);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = rooms[0].kit.colors.field;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, Math.round(ox * dpr), Math.round(oy * dpr));
      ground();

      const edge = { left: -ox - T * 2, right: view.w - ox + T * 2, top: -oy - T * 2, bottom: view.h - oy + T * 3 };
      const seen = rooms.filter(({ box }) => box.right > edge.left && box.left < edge.right && box.bottom + T * 2 > edge.top && box.top < edge.bottom);

      if (!view.plain) for (const entry of rooms) sign(entry);
      for (const { path, kit } of seen) {
        ctx.fillStyle = kit.colors.low;
        ctx.fill(path.shadow);
      }

      const list = [];
      const alive = fx && fx.alive;
      for (const entry of rooms) {
        const { kit } = entry;
        use(kit);
        for (const s of entry.scenery) {
          const left = pen.X(s.x, s.y + s.b);
          const right = pen.X(s.x + s.a, s.y);
          const bottom = pen.Y(s.x + s.a, s.y + s.b, -FLOAT);
          if (right < edge.left || left > edge.right || bottom < edge.top || pen.Y(s.x, s.y, 6) > edge.bottom) continue;
          // A flat shadow, then the picture of the model.
          pen.shape([[s.x, s.y + s.b, -FLOAT], [s.x + s.a, s.y + s.b, -FLOAT], [s.x + s.a + 0.9, s.y + s.b - 0.5, -FLOAT], [s.x + s.a + 0.9, s.y - 0.5, -FLOAT], [s.x + s.a, s.y, -FLOAT], [s.x, s.y, -FLOAT]], colors.low);
          const art = sprite(kit.sprites, s.name, s.turned, T, colors, dpr);
          const model = MODELS[s.name];
          const own = Math.abs(s.x * 1.7 + s.y); // so that they do not all move together
          let px = pen.X(s.x, s.y) - art.left;
          let py = pen.Y(s.x, s.y, -FLOAT) - art.top;
          if (alive && model.drifts) px += Math.sin(fx.time * 0.5 + own) * T * 0.5;
          if (alive && model.hops) py -= Math.abs(Math.sin(fx.time * (fx.cheer > 0 ? 8 : 2.2) + own)) * T * (fx.cheer > 0 ? 0.55 : 0.09);
          list.push({
            depth: s.x + s.y + (s.a + s.b) / 2 - 2,
            paint: () => {
              ctx.drawImage(art.canvas, px, py, art.wide, art.high);
              if (!alive || !model.live) return;
              ctx.save();
              ctx.translate(kit.pen.X(s.x, s.y), kit.pen.Y(s.x, s.y, -FLOAT));
              model.live(modelTools(kit.pen, s.turned), fx.time + own);
              ctx.restore();
            },
          });
        }
      }
      // These come first, so the path never disappears under them.
      list.sort((a, b) => a.depth - b.depth);
      for (const it of list) it.paint();
      list.length = 0;

      for (const entry of seen) {
        const { path } = entry;
        use(entry.kit);
        ctx.fillStyle = colors.slab[0];
        ctx.fill(path.left);
        ctx.fillStyle = colors.slab[1];
        ctx.fill(path.right);
        ctx.fillStyle = colors.tile;
        ctx.fill(path.tile);
        ctx.fillStyle = colors.plaza;
        ctx.fill(path.plaza);
        ctx.fillStyle = colors.tint;
        ctx.fill(path.tint);
        ctx.strokeStyle = colors.line;
        ctx.lineWidth = 1;
        ctx.stroke(path.line);
        floor(entry, game, fx, dt);
      }

      const here = rooms[game.room].kit;
      use(here);
      if (fx) {
        for (const d of fx.dust) pen.disc(d.x, d.y, 0, 0.16 * d.life, colors.dark ? "rgba(240, 242, 244, 0.35)" : "rgba(20, 24, 28, 0.22)");
        if (fx.mark) {
          pen.ring(fx.mark.x, fx.mark.y, 0, 0.3 + 0.1 * fx.pulse, colors.accent, Math.max(2, T * 0.08));
          pen.disc(fx.mark.x, fx.mark.y, 0, 0.1, colors.accent);
        }
      }
      const c = game.coin;
      if (!fx || fx.sink < 0.5) shadow(c.x, c.y, 0.3, fx ? fx.lift : 0);
      for (const p of game.pennies) shadow(p.x, p.y, 0.14, p.z);
      if (fx && fx.ring) {
        // Economics: the ring closes when inflation takes the next cent.
        pen.ring(c.x, c.y, 0, 0.52, colors.dark ? "rgba(240, 242, 244, 0.25)" : "rgba(20, 24, 28, 0.15)", Math.max(2, T * 0.07));
        ctx.beginPath();
        ctx.ellipse(pen.X(c.x, c.y), pen.Y(c.x, c.y), 0.52 * T * Math.SQRT2, 0.52 * T * Math.SQRT1_2, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fx.ring);
        ctx.strokeStyle = colors.tones.fee[0];
        ctx.lineWidth = Math.max(2, T * 0.09);
        ctx.stroke();
      }

      for (const entry of seen) {
        use(entry.kit);
        raised(list, entry, game, fx, dt);
      }
      use(here);
      if (!game.calm) {
        for (const f of game.fees) {
          if (f.size < 0.1) continue;
          const px = pen.X(f.x, f.y);
          const py = pen.Y(f.x, f.y);
          if (px < edge.left || px > edge.right || py < edge.top || py > edge.bottom) continue;
          pen.disc(f.x + 0.06, f.y + 0.06, 0, 0.36 * f.size, colors.dark ? "rgba(0, 0, 0, 0.4)" : "rgba(20, 24, 28, 0.18)");
          list.push({ depth: f.x + f.y, paint: () => fee(f) });
        }
      }
      for (const p of game.pennies) list.push({ depth: p.x + p.y, paint: () => penny(p) });
      list.push({ depth: c.x + c.y, paint: () => coin(game, fx) });
      list.sort((a, b) => a.depth - b.depth);
      for (const it of list) it.paint();
      use(here);

      if (fx) {
        for (const b of fx.bits) {
          ctx.globalAlpha = Math.min(1, b.life * 2);
          pen.box(b.x - 0.07, b.y - 0.07, b.z, 0.14, 0.14, 0.14, b.tone);
        }
        ctx.globalAlpha = 1;
        for (const w of fx.words) {
          ctx.globalAlpha = Math.min(1, w.life * 2.5);
          label(w.text, pen.X(w.x, w.y), pen.Y(w.x, w.y, w.z), Math.max(15, T * 0.52), w.good ? colors.mark : colors.dark ? "#ff8f86" : "#b3261e");
        }
        ctx.globalAlpha = 1;
      }
    }

    // Where a place in the world is on the page, for the labels.
    const place = (view, x, y, z = 0) => ({
      left: view.focusX + ((x - y) - (view.x - view.y)) * view.T,
      top: view.focusY + ((x + y) / 2 - z - (view.x + view.y) / 2) * view.T,
    });

    // The place in the world under a point on the page.
    function under(view, left, top) {
      const a = (left - view.focusX) / view.T + view.x - view.y;
      const b = ((top - view.focusY) / view.T) * 2 + view.x + view.y;
      return { x: (a + b) / 2, y: (b - a) / 2 };
    }

    return { frame, place, under };
  }

  return { board, palette, penFor, modelTools, ACCENTS, MODELS, WALL, BLOCK };
})();
