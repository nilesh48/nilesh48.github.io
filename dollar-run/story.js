// The story: one short trip through all five subjects. This file is only data,
// written like the maps in maps.js. What is different here:
//
//   subject   the map this chapter belongs to
//   accent    every chapter has its own color
//   title     the name of the chapter
//   tale      what happens in the story, in one or two sentences
//   names     words for the numbers on the ground (optional)
//   inflation belongs to a room here, not to the whole map
//
// Maya, her coffee shop and the fund are made up.
"use strict";

const STORY = {
  id: "story",
  name: "Maya's coffee shop",
  accent: "yellow",
  line: "From the first dollar in the till to the sale of the shop.",
  forks: ["books", "app", "offer", "sale", "after"],
  rooms: [
    {
      subject: "accountancy",
      accent: "yellow",
      title: "Opening day",
      tale: "Maya opens a coffee shop with her savings and a bank loan. You are the first dollar in her till.",
      say: "Touch the numbers. When left equals right, the gate opens.",
      sign: ["DAY ONE", 10.6, -6, 2.6],
      scenery: [
        ["cafe", 14.6, 4.2],
        ["maya", 12.6, 6.9],
        ["guest", 14.2, 6.8],
        ["guest2", 15.7, 6.9],
        ["cups", 5.4, 11.5],
        ["house", -7, 8, 1],
      ],
      yard: [
        "####G####",
        ".........",
        "......3..",
        ".........",
        ".5.....2.",
        ".........",
        "~~~...~~~",
        "~~~.s.~~~",
      ],
      names: { 5: "Cash", 3: "Bank loan", 2: "Savings" },
      gate: "Balance",
    },
    {
      subject: "tech",
      accent: "green",
      title: "The app",
      tale: "Lines grow at the counter, so Maya builds an app. Orders fly in.",
      say: "Cross the belts. Red blocks are fees: each one takes a cent.",
      calm: "Roll across the belts. They stand still in calm mode.",
      sign: ["THE APP", 10.6, -1, 3.3],
      scenery: [
        ["phone", 15, 2.2],
        ["coder", 13.1, 4.4],
        ["servers", 18, 6],
        ["guest3", 13.2, -1.6],
      ],
      yard: [
        ".........",
        ">>>>>>>>>",
        ".........",
        "<<<<<<<<<",
        ".........",
      ],
      fees: [
        { path: [[0, 1], [8, 1]], ride: true, pace: 3.4 },
        { path: [[0, 1], [8, 1]], ride: true, pace: 3.4, at: 0.5 },
        { path: [[8, 3], [0, 3]], ride: true, pace: 3.4, at: 0.25 },
        { path: [[8, 3], [0, 3]], ride: true, pace: 3.4, at: 0.75 },
      ],
    },
    {
      subject: "finance",
      accent: "orange",
      title: "The offer",
      tale: "Three shops later, a fund wants to buy the company. Everyone wants a part of the money.",
      say: "Who is paid first, second and last? Touch the plates in that order.",
      sign: ["THE OFFER", 10.6, -1.5, 2.9],
      scenery: [
        ["tower", 18.5, -1.5],
        ["banker", 13.4, 3.2],
        ["maya", 14.6, 2],
        ["cafe", 17.5, 6.5],
        ["highrise", -7, -5, 1],
      ],
      yard: [
        "####G####",
        ".........",
        ".c.....a.",
        "...###...",
        "...###...",
        "....b....",
        ".........",
      ],
      gate: "Paid",
      plates: ["The bank", "The investor", "Maya"],
      fees: [{ path: [[0, 1], [8, 1]], pace: 2.2 }],
    },
    {
      subject: "tax",
      accent: "blue",
      title: "The sale",
      tale: "Maya sells. A gain on shares held for more than a year is usually taxed at a lower rate.",
      say: "Roll over twelve months and one more day. Or pay 5 cents and leave early.",
      sign: ["THE SALE", 10.6, -2, 3],
      scenery: [
        ["calendar", 15, 1.8],
        ["clerk", 13, 3.6],
        ["courthouse", 17.5, 7],
        ["forms", 14, 7],
      ],
      yard: [
        "##G###$##",
        "..y......",
        ".mmmm....",
        ".m##m....",
        ".m##m....",
        ".mmmm....",
        ".........",
      ],
      gate: "Long-term",
      toll: { name: "Short-term", cost: 5 },
      fees: [{ path: [[7, 6], [7, 1]], pace: 2.2 }],
    },
    {
      subject: "economics",
      accent: "pink",
      inflation: 3,
      title: "After the sale",
      tale: "The money is in the bank, and prices keep rising.",
      say: "The ring around you is inflation: a cent every 3 seconds. A +2 is interest.",
      calm: "Roll through the blocks to the doors.",
      sign: ["AFTER", 10.6, -1.5, 3.3],
      scenery: [
        ["cafe", 15, 3.6],
        ["maya", 12.7, 6.2],
        ["guest", 14.4, 6.2],
        ["house", 16.5, -4],
        ["shop", -7, -2, 1],
        ["guest3", -4.6, 1, 1],
        ["factory", -9, -9, 1],
      ],
      yard: [
        ".........",
        ".#.#.#.#.",
        "..i......",
        ".#.#.#.#.",
        "......i..",
        ".#.#.#.#.",
        ".........",
      ],
      fees: [
        { path: [[0, 2], [8, 2]], pace: 2.4 },
        { path: [[8, 4], [0, 4]], pace: 2.4 },
      ],
    },
  ],
  exit: "One last stretch. Roll in.",
  // The last line of the story depends on the cents that are left.
  endings: [
    [90, "Maya frames you and hangs you over the counter of her next shop."],
    [60, "Maya puts you into the till of her next shop. The trip begins again."],
    [0, "Maya spends what is left of you on a coffee. In somebody else's shop."],
  ],
};
