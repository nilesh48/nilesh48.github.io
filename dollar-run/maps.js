// The five maps. This file is only data: to change, merge or remove a map, edit
// it here. The rules are in engine.js and the questions are in questions.js.
//
//   id        the name the questions use
//   accent    blue, orange, green, yellow or pink (the colors are in draw.js)
//   line      what is special about this map, in one sentence
//   forks     one entry for each room: the group its question is drawn from,
//             or a list of groups
//   inflation how many seconds until inflation takes the next cent (optional)
//   rooms     one drawing for each fork
//
// A drawing shows the way to a fork. You roll in at the bottom, in the middle,
// and the fork with its doors is added at the top. Every row has nine letters.
// In every second room the drawing is seen in a mirror.
//
//   .  floor             #  block             ~  nothing
//   G  gate, closed until the room is solved
//   $  a gate that is always open but costs cents ("toll")
//   m  month, y  one more day: touch every month, then the day
//   a b c d  plates: touch them in this order ("plates" names them)
//   1 to 9   numbers: touch some so that left and right are equal
//   ^ v < >  belts    i  interest (gives back what inflation took)    s  start
//
// "fees" are the blocks that move. A path is a list of [column, row], both
// counted from the top left letter, starting at 0. "round" goes around in a
// loop, "ride" travels one way and starts again, anything else goes back and
// forth. "pace" is in tiles a second, "at" (0 to 1) is where on the path it is
// at the start, "cost" is in cents.
//
// "say" is the hint for the room, and "calm" the one to use instead when nothing
// moves. "gate" and "toll" name its gates, and "laps" is how many times every
// month must be touched.
//
// "scenery" and "sign" are only for looks. Scenery is [model, column, row, turn]
// and the models are in draw.js. A sign is a word painted on the ground beside
// the room: [text, column, row, size].
"use strict";

const MAPS = [
  {
    id: "tax",
    name: "Tax",
    accent: "blue",
    line: "Hold for more than a year, or pay to leave early.",
    forks: ["easy", "easy", "middle", "middle", "hard", "hard"],
    rooms: [
      {
        say: "Roll over twelve months and one more day. Then the long-term gate opens.",
        sign: ["TAX", 10.8, 6, 5],
        scenery: [
          ["courthouse", 18, 1],
          ["forms", 15.5, 12],
          ["clerk", 13.2, 9.4],
          ["forms", 16, -7],
        ],
        yard: [
          "~~~#G#~~~",
          "~~~.y.~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~~m~~~~",
          "~~~...~~~",
          "~~~.s.~~~",
        ],
        gate: "Long-term",
      },
      {
        say: "Go around for a full year, or take the short-term gate and pay 5 cents.",
        sign: ["ONE YEAR", 10.4, -1.5, 2.9],
        scenery: [
          ["calendar", 16, -4],
          ["forms", 15.5, 3],
        ],
        yard: [
          "##G###$##",
          "..y......",
          ".........",
          ".mmmm....",
          ".m##m....",
          ".m##m....",
          ".mmmm....",
          ".........",
        ],
        gate: "Long-term",
        toll: { name: "Short-term", cost: 5 },
        fees: [{ path: [[0, 2], [8, 2]], pace: 2.2 }],
      },
      {
        say: "The year has a bend in it. The long-term gate waits at its end.",
        sign: ["HOLD ON", 10.4, -2, 2.9],
        scenery: [
          ["courthouse", 18, 0],
        ],
        yard: [
          "#G#####$#",
          ".y.......",
          ".mmmmmm..",
          ".####.m..",
          ".####.m..",
          "...mmmm..",
          ".........",
        ],
        gate: "Long-term",
        toll: { name: "Short-term", cost: 5 },
        fees: [
          { path: [[4, 1], [4, 2]], pace: 0.9 },
          { path: [[8, 6], [8, 1]], pace: 2.4, at: 0.5 },
        ],
      },
      {
        say: "The months are scattered. Touch all twelve, in any order.",
        sign: ["TWELVE", 10.4, -1, 3.1],
        scenery: [
          ["calendar", 16.5, 3],
          ["forms", 16, -4],
        ],
        yard: [
          "###G##$##",
          "...y.....",
          "m..m..m..",
          ".........",
          ".m..m..m.",
          ".........",
          "..m..m..m",
          ".........",
          "m..m..m..",
          ".........",
        ],
        gate: "Long-term",
        toll: { name: "Short-term", cost: 5 },
        fees: [
          { path: [[0, 3], [8, 3]], pace: 2.6 },
          { path: [[8, 7], [0, 7]], pace: 2.6, at: 0.3 },
        ],
      },
      {
        say: "Half a year on each side.",
        sign: ["HALF TIME", 10.4, -3, 2.8],
        scenery: [
          ["calendar", 17, -3],
          ["forms", 15.5, 3],
        ],
        yard: [
          "$###G####",
          "....y....",
          "mm..#..mm",
          "m#..#..#m",
          "m#..#..#m",
          "mm..#..mm",
          ".........",
        ],
        gate: "Long-term",
        toll: { name: "Short-term", cost: 5 },
        fees: [
          { path: [[3, 1], [3, 6]], pace: 2.4 },
          { path: [[5, 6], [5, 1]], pace: 2.4, at: 0.2 },
        ],
      },
      {
        say: "A fund manager's share must be held for three years: three times around.",
        sign: ["THREE YEARS", 10.4, -2.5, 2.4],
        scenery: [
          ["courthouse", 17.5, 1],
          ["calendar", -6.5, -3, 1],
          ["courthouse", -12, -9, 1],
        ],
        yard: [
          "####G##$#",
          "....y....",
          ".........",
          "..mmmm...",
          "..m##m...",
          "..m##m...",
          "..mmmm...",
          ".........",
        ],
        laps: 3,
        gate: "Long-term",
        toll: { name: "Short-term", cost: 5 },
        fees: [
          { path: [[0, 2], [8, 2]], pace: 2.8, cost: 2 },
          { path: [[7, 7], [7, 3]], pace: 2.2 },
        ],
      },
    ],
  },

  {
    id: "finance",
    name: "Finance",
    accent: "orange",
    line: "Touch the plates in the order people get paid.",
    forks: ["basics", "basics", "deals", "venture", "credit", ["deals", "venture", "credit"]],
    rooms: [
      {
        wing: "Basics",
        say: "Who gets paid first? Roll over the lender, then the owner.",
        sign: ["FINANCE", 10.8, -0.5, 3.5],
        scenery: [
          ["tower", 18.5, 2],
          ["highrise", 17.5, -5],
          ["coins", 15, 7],
          ["banker", 12.8, 5],
        ],
        yard: [
          "~~~#G#~~~",
          "~~~...~~~",
          "~~~~b~~~~",
          "~~~~.~~~~",
          "~~~~a~~~~",
          "~~~...~~~",
          "~~~.s.~~~",
        ],
        gate: "Paid",
        plates: ["Lender", "Owner"],
      },
      {
        wing: "Basics",
        say: "A company closes. Who is paid first, second and last?",
        sign: ["BASICS", 10.4, -1.5, 3.1],
        scenery: [
          ["chart", 16, -4],
          ["coins", 15.5, 2],
          ["highrise", 19, 3],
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
        plates: ["Bonds", "Preferred stock", "Common stock"],
        fees: [{ path: [[0, 1], [8, 1]], pace: 2.2 }],
      },
      {
        wing: "Deals",
        say: "A buyout goes wrong. The loans have an order too.",
        sign: ["DEALS", 10.4, -1.5, 3.3],
        scenery: [
          ["tower", 18.5, -2],
          ["vault", 16.5, 4],
          ["banker", 13.2, 2.6],
        ],
        yard: [
          "##G######",
          ".........",
          ".a.###.b.",
          "...###...",
          ".........",
          "...###...",
          ".c.###...",
          ".........",
        ],
        gate: "Paid",
        plates: ["First-lien loan", "Second-lien loan", "Shares"],
        fees: [
          { path: [[0, 4], [8, 4]], pace: 2.6 },
          { path: [[8, 1], [3, 1]], pace: 1.8, at: 0.4 },
        ],
      },
      {
        wing: "Venture",
        say: "A startup is sold. Investors hold preferred stock, founders hold common stock.",
        sign: ["VENTURE", 10.4, -2, 3],
        scenery: [
          ["highrise", 17, -4],
          ["chart", 16, 3],
        ],
        yard: [
          "######G##",
          ".........",
          ".#.#.#.#.",
          "...b.....",
          ".#.#.#.#.",
          ".....c.a.",
          ".#.#.#.#.",
          ".........",
        ],
        gate: "Paid",
        plates: ["Bank loan", "Investors", "Founders"],
        fees: [
          { path: [[0, 1], [8, 1]], pace: 2.8 },
          { path: [[4, 7], [4, 2]], pace: 2.2, at: 0.5 },
        ],
      },
      {
        wing: "Private credit",
        say: "A credit fund hands out its money. The manager's share of the profit comes last.",
        sign: ["CREDIT", 10.4, -1.5, 3.1],
        scenery: [
          ["vault", 16.5, -3],
          ["tower", 19.5, 1],
          ["coins", 15.5, 4],
        ],
        yard: [
          "##G######",
          ".........",
          "....b....",
          ".........",
          "###...###",
          ".c.....a.",
          "###...###",
          ".........",
        ],
        gate: "Paid",
        plates: ["The fund's bank", "Investors", "Manager's 20%"],
        fees: [
          { path: [[4, 3], [4, 7]], pace: 2.4 },
          { path: [[8, 1], [0, 1]], pace: 3, cost: 2 },
        ],
      },
      {
        wing: "The sale",
        say: "Everyone is waiting for the same money. Four plates, one order.",
        sign: ["THE SALE", 10.4, -2.5, 2.9],
        scenery: [
          ["tower", 18, -1],
          ["highrise", 17, 5],
          ["tower", -7, -3],
          ["highrise", -11, -7],
          ["vault", -13, -12, 1],
        ],
        yard: [
          "####G####",
          ".........",
          ".d.....b.",
          "...###...",
          "...###...",
          ".a.....c.",
          ".........",
        ],
        gate: "Paid",
        plates: ["First-lien loan", "Second-lien loan", "Preferred stock", "Common stock"],
        fees: [
          { path: [[2, 2], [6, 2], [6, 5], [2, 5]], round: true, pace: 2.6 },
          { path: [[2, 2], [6, 2], [6, 5], [2, 5]], round: true, pace: 2.6, at: 0.5 },
        ],
      },
    ],
  },

  {
    id: "tech",
    name: "Tech",
    accent: "green",
    line: "The floor moves. Ride the belts that go your way.",
    forks: ["easy", "easy", "middle", "middle", "hard", "hard"],
    rooms: [
      {
        say: "A belt makes you faster. Hold on.",
        calm: "The belts stand still in calm mode. Roll to the doors.",
        sign: ["TECH", 10.8, 3, 4.6],
        scenery: [
          ["servers", 17.5, 3],
          ["cloud", 16.5, -4],
          ["chip", 16.5, 10],
          ["coder", 13.6, 8],
        ],
        yard: [
          "~~~...~~~",
          "~~~^^^~~~",
          "~~~^^^~~~",
          "~~~^^^~~~",
          "~~~^^^~~~",
          "~~~^^^~~~",
          "~~~^^^~~~",
          "~~~^^^~~~",
          "~~~...~~~",
          "~~~.s.~~~",
        ],
      },
      {
        say: "Cross the belts between the boxes.",
        calm: "The boxes are gone in calm mode. Roll across.",
        sign: ["RIDE", 10.4, -1, 3.3],
        scenery: [
          ["screen", 16, -4],
          ["chip", 16.5, 3],
        ],
        yard: [
          ".........",
          ">>>>>>>>>",
          ".........",
          "<<<<<<<<<",
          "<<<<<<<<<",
          ".........",
        ],
        fees: [
          { path: [[0, 1], [8, 1]], ride: true, pace: 3.6 },
          { path: [[0, 1], [8, 1]], ride: true, pace: 3.6, at: 0.5 },
          { path: [[8, 3], [0, 3]], ride: true, pace: 3.6, at: 0.2 },
          { path: [[8, 4], [0, 4]], ride: true, pace: 3.6, at: 0.7 },
        ],
      },
      {
        say: "Fast with boxes, slow against the belt, or the long way around?",
        calm: "Three ways lead through. Straight ahead is the shortest.",
        sign: ["SWITCH", 10.4, -1.5, 3.1],
        scenery: [
          ["servers", 17, -1],
          ["cloud", 16.5, 5],
        ],
        yard: [
          ".........",
          "^^#vv#..#",
          "^^#vv##..",
          "^^#vv#..#",
          "^^#vv##..",
          "^^#vv#..#",
          "^^#vv##..",
          ".........",
        ],
        fees: [
          { path: [[0, 6], [0, 1]], ride: true, pace: 3.6 },
          { path: [[1, 6], [1, 1]], ride: true, pace: 3.6, at: 0.5 },
        ],
      },
      {
        say: "One side of this loop goes your way. The other does not.",
        calm: "Take either side of the loop.",
        sign: ["LOOP", 10.4, -1, 3.3],
        scenery: [
          ["cloud", 16.5, -4],
          ["servers", 17, 3],
        ],
        yard: [
          ".........",
          "~>>>>>>v~",
          "~^#####v~",
          "~^#####v~",
          "~^#####v~",
          "~^<<<<<<~",
          ".........",
        ],
        fees: [
          { path: [[1, 1], [7, 1], [7, 5], [1, 5]], round: true, pace: 3.6 },
          { path: [[1, 1], [7, 1], [7, 5], [1, 5]], round: true, pace: 3.6, at: 0.33 },
          { path: [[1, 1], [7, 1], [7, 5], [1, 5]], round: true, pace: 3.6, at: 0.66 },
        ],
      },
      {
        say: "More belts, more boxes. Look, then go.",
        calm: "Straight across.",
        sign: ["RUSH", 10.4, -1.5, 3.3],
        scenery: [
          ["chip", 16.5, -3],
          ["screen", 16, 4],
        ],
        yard: [
          ".........",
          "<<<<<<<<<",
          ">>>>>>>>>",
          ".........",
          "<<<<<<<<<",
          ">>>>>>>>>",
          ".........",
        ],
        fees: [
          { path: [[8, 1], [0, 1]], ride: true, pace: 3.6 },
          { path: [[8, 1], [0, 1]], ride: true, pace: 3.6, at: 0.5 },
          { path: [[0, 2], [8, 2]], ride: true, pace: 3.6, at: 0.25 },
          { path: [[8, 4], [0, 4]], ride: true, pace: 3.6, at: 0.1 },
          { path: [[8, 4], [0, 4]], ride: true, pace: 3.6, at: 0.6 },
          { path: [[0, 5], [8, 5]], ride: true, pace: 3.6, at: 0.8 },
        ],
      },
      {
        say: "Full speed. Steer around the blocks.",
        calm: "Steer around the blocks.",
        sign: ["FULL SPEED", 10.4, -0.5, 2.8],
        scenery: [
          ["servers", 17.5, 3],
          ["cloud", 16.5, -4],
          ["servers", -7, -3, 1],
          ["cloud", -11, -9],
          ["screen", -6, 3, 1],
        ],
        yard: [
          "~~.....~~",
          "~~^^^^^~~",
          "~~^^#^^~~",
          "~~^^^^^~~",
          "~~^^^^^~~",
          "~~#^^^#~~",
          "~~^^^^^~~",
          "~~^^^^^~~",
          "~~^^#^^~~",
          "~~^^^^^~~",
          "~~.....~~",
        ],
        fees: [
          { path: [[2, 3], [6, 3]], pace: 2.6, cost: 2 },
          { path: [[6, 7], [2, 7]], pace: 2.6, at: 0.3, cost: 2 },
        ],
      },
    ],
  },

  {
    id: "accountancy",
    name: "Accountancy",
    accent: "yellow",
    line: "Left and right must balance before the gate opens.",
    forks: ["easy", "easy", "middle", "middle", "hard", "hard"],
    rooms: [
      {
        say: "Touch a number on each side. Equal sides open the gate.",
        sign: ["ACCOUNTS", 10.8, -1.5, 3.1],
        scenery: [
          ["cabinet", 16.5, -3],
          ["books", 15.5, 4],
          ["clerk", 13.2, 2.4],
        ],
        yard: [
          "####G####",
          ".........",
          "..5...5..",
          ".........",
          "~~~.s.~~~",
        ],
        gate: "Balance",
      },
      {
        say: "Choose numbers so that both sides are equal. Touch one again to take it back.",
        sign: ["DEBIT", 10.4, -1, 3.3],
        scenery: [
          ["scales", 16.5, -3],
          ["calculator", 15.5, 3],
        ],
        yard: [
          "####G####",
          ".........",
          ".4..#..7.",
          "....#....",
          ".3..#..2.",
          ".........",
        ],
        gate: "Balance",
        fees: [{ path: [[0, 1], [8, 1]], pace: 2 }],
      },
      {
        say: "Not every number belongs in the books.",
        sign: ["CREDIT", 10.4, -1.5, 3.2],
        scenery: [
          ["books", 16, -4],
          ["cabinet", 17, 3],
        ],
        yard: [
          "####G####",
          ".........",
          ".6..#..8.",
          "....#....",
          "..2.#.4..",
          "....#....",
          ".5..#..9.",
          ".........",
        ],
        gate: "Balance",
        fees: [
          { path: [[0, 3], [3, 3]], pace: 1.6 },
          { path: [[8, 5], [5, 5]], pace: 1.6, at: 0.5 },
        ],
      },
      {
        say: "One side has fewer numbers. That is where to start.",
        sign: ["ASSETS", 10.4, -1.5, 3.2],
        scenery: [
          ["calculator", 16, -4],
          ["scales", 17, 2],
        ],
        yard: [
          "####G####",
          ".........",
          ".7.....4.",
          "...###...",
          "......3..",
          "...###...",
          ".5.....6.",
          ".........",
        ],
        gate: "Balance",
        fees: [
          { path: [[0, 1], [8, 1]], pace: 2.6 },
          { path: [[2, 7], [2, 3]], pace: 2, at: 0.5 },
        ],
      },
      {
        say: "What a company owns equals what it owes plus what belongs to its owners.",
        sign: ["DEBTS", 10.4, -1.5, 3.3],
        scenery: [
          ["cabinet", 16.5, -3],
          ["books", 15.5, 4],
        ],
        yard: [
          "####G####",
          ".........",
          ".9..#..5.",
          "....#....",
          "......3..",
          "....#....",
          ".8..#..4.",
          ".........",
        ],
        gate: "Balance",
        fees: [
          { path: [[2, 1], [2, 7]], pace: 2.4 },
          { path: [[8, 7], [8, 1]], pace: 2.4, at: 0.4 },
        ],
      },
      {
        say: "Closing the books: three numbers on each side.",
        sign: ["BALANCE", 10.4, -2, 3],
        scenery: [
          ["scales", 16.5, 1],
          ["scales", -6.5, -3, 1],
          ["cabinet", -11, -8, 1],
          ["books", -6, 3, 1],
        ],
        yard: [
          "####G####",
          ".........",
          ".8.....7.",
          "...#.#...",
          "..6...5..",
          "...#.#...",
          ".3.....2.",
          ".........",
        ],
        gate: "Balance",
        fees: [
          { path: [[0, 1], [8, 1], [8, 7], [0, 7]], round: true, pace: 3.2 },
          { path: [[0, 1], [8, 1], [8, 7], [0, 7]], round: true, pace: 3.2, at: 0.5 },
        ],
      },
    ],
  },

  {
    id: "economics",
    name: "Economics",
    accent: "pink",
    line: "Inflation takes a cent every 3 seconds. Keep moving.",
    forks: ["easy", "easy", "middle", "middle", "hard", "hard"],
    inflation: 3,
    rooms: [
      {
        say: "The clock around you is inflation. A +2 is interest: it gives back what inflation took.",
        calm: "There is no inflation in calm mode. Roll to the doors.",
        sign: ["ECONOMICS", 10.8, -3.5, 2.8],
        scenery: [
          ["shop", 17, -2],
          ["house", 16, 4],
          ["guest", 13.4, 1.4],
          ["guest2", 13.6, 5.6],
        ],
        yard: [
          ".........",
          ".###.###.",
          ".###i###.",
          ".###.###.",
          "....s....",
        ],
        fees: [{ path: [[4, 1], [4, 3]], pace: 1.3 }],
      },
      {
        say: "Market day. Every street leads across.",
        sign: ["MARKET", 10.4, -2, 3.1],
        scenery: [
          ["shop", 16.5, -5],
          ["shop", 16.5, 2],
          ["guest3", 13.2, 0],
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
          { path: [[0, 2], [8, 2]], pace: 2.6 },
          { path: [[8, 4], [0, 4]], pace: 2.6 },
        ],
      },
      {
        say: "A short bridge with traffic, or the long way with none.",
        calm: "The bridge in the middle is the short way.",
        sign: ["RISK", 10.4, -1, 3.4],
        scenery: [
          ["containers", 16.5, -3],
          ["factory", 18.5, 4],
        ],
        yard: [
          ".........",
          ".~~~.~~~.",
          ".~~~.~~~.",
          ".~~~i~~~.",
          ".~~~.~~~.",
          ".~~~.~~~.",
          ".........",
        ],
        fees: [
          { path: [[2, 2], [6, 2]], pace: 2.4 },
          { path: [[6, 4], [2, 4]], pace: 2.4, at: 0.3 },
        ],
      },
      {
        say: "More risk pays more interest.",
        calm: "Through the middle, or around it.",
        sign: ["REWARD", 10.4, -2, 3],
        scenery: [
          ["factory", 18, -3],
          ["house", 16, 3],
        ],
        yard: [
          ".........",
          ".###.###.",
          "...#.#...",
          ".#..i..#.",
          "...#.#...",
          ".###.###.",
          ".........",
        ],
        fees: [
          { path: [[4, 1], [4, 5]], pace: 2.2 },
          { path: [[0, 6], [0, 0]], pace: 2.6, at: 0.4 },
          { path: [[8, 0], [8, 6]], pace: 2.6, at: 0.4 },
        ],
      },
      {
        say: "Prices go around. So do the fees.",
        calm: "Go around the blocks.",
        sign: ["PRICES", 10.4, -1.5, 3.2],
        scenery: [
          ["house", 16, -5],
          ["shop", 16.5, 0],
          ["containers", 17, 6],
        ],
        yard: [
          ".........",
          ".##.i.##.",
          ".##...##.",
          ".........",
          ".##...##.",
          ".##.i.##.",
          ".........",
        ],
        fees: [
          { path: [[0, 3], [3, 3], [3, 6], [0, 6]], round: true, pace: 2.6 },
          { path: [[5, 0], [8, 0], [8, 3], [5, 3]], round: true, pace: 2.6 },
          { path: [[4, 0], [4, 6]], pace: 2.2, at: 0.5 },
        ],
      },
      {
        say: "The last stretch. Is the interest worth the wait?",
        calm: "The last stretch.",
        sign: ["INTEREST", 10.4, -0.5, 2.9],
        scenery: [
          ["factory", 18, 1],
          ["house", -6, -3, 1],
          ["shop", -10.5, -8, 1],
          ["house", -6, 3, 1],
        ],
        yard: [
          ".........",
          "~.~~.~~.~",
          "~.~~i~~.~",
          "~.~~.~~.~",
          ".........",
          ".#.#.#.#.",
          "..i...i..",
          ".#.#.#.#.",
          ".........",
        ],
        fees: [
          { path: [[2, 2], [6, 2]], pace: 2.6, cost: 2 },
          { path: [[0, 6], [8, 6]], pace: 3 },
          { path: [[8, 4], [0, 4]], pace: 3, at: 0.3 },
        ],
      },
    ],
  },
];
