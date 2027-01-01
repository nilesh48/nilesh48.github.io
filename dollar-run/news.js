// The seven events of the world map: what happened, who tells it, the question, and the theory behind it.
// The figures come from world-data.js or from the sources named here. tests/test_world.py compares the two.
"use strict";

const WORLD_BANK = "https://data.worldbank.org/";

const NEWS = [
  {
    id: "strait", year: "2026", short: "Oil", title: "The closed strait", place: [56.4, 26.5], view: [62, 24],
    news: ["One narrow strait, Hormuz, used to carry a fifth of the world's oil.", "In 2026, war and attacks on ships close it for months. The average price of oil goes from $69 to $97 a barrel."],
    who: { id: "kenji", name: "Kenji", role: "drives a taxi in Osaka", pet: null, from: [135.5, 34.7] },
    say: ["My taxi burns as much fuel as last year. But filling it costs much more.", "Japan has almost no oil of its own. That money leaves the country with every tank."],
    ask: "Oil costs 40% more. Which country gains the most?", options: ["NOR", "KWT", "JPN"], right: "NOR",
    why: "For its size, Kuwait sells more than twice as much fuel as Norway. But its ships have to pass the strait, so the high price does not help. Norway's ships do not.",
    after: "In May 2026, the producers of the Middle East had to hold back 10.9 million barrels a day.",
    map: { of: "strait", title: "First effect of oil at +40%", unit: "% of GDP" },
    theory: { name: "Terms of trade", text: "When the things you sell get dearer, your country can buy more of everything else. When the things you buy get dearer, it can buy less.", limit: "The map is a first guess. Later people drive less and buyers find other sellers. And much of the gain goes to oil companies and the state, not to every family." },
    sources: [["EIA, the Strait of Hormuz", "https://www.eia.gov/todayinenergy/detail.php?id=65504"], ["EIA, Short-Term Energy Outlook", "https://www.eia.gov/outlooks/steo/report/global_oil.php"], ["World Bank, commodity prices", "https://www.worldbank.org/en/research/commodity-markets"], ["IMF, terms of trade", "https://www.imf.org/en/publications/wp/issues/2020/12/11/terms-of-trade-shocks-are-not-all-alike-49920"]],
  },
  {
    id: "magnets", year: "2025", short: "Magnets", title: "The magnet rule", place: [110, 34], view: [100, 32],
    news: ["Every electric motor needs small, strong magnets. They are made with rare earths, and China digs up 69% of them.", "In April 2025, China decides that several of these metals may leave the country only with a license."],
    who: { id: "jonas", name: "Jonas", role: "builds electric motors in Stuttgart", pet: "cat", from: [9.2, 48.8] },
    say: ["This magnet is as small as a coin. My lunch costs more.", "The last box is half empty. The next one is waiting for a stamp."],
    ask: "The magnets stop coming. What happens at a car factory?", options: ["The cars get a little dearer", "The line stops", "The cars leave without them"], right: "The line stops",
    why: "A car with one part missing is not a cheaper car. It is no car. In May 2025, Ford stopped a factory in Chicago for a week because a supplier ran out of magnets.",
    after: "In November 2025, China put a second, wider set of rules on hold for a year. The rules of April stayed.",
    map: { of: "magnets", title: "Rare earths dug up in 2025", unit: "% of the world" },
    theory: { name: "The weakest link", text: "When every part is needed, the scarcest one decides. Whoever controls it has power far beyond its price. Economists call it the O-ring theory, after the small seal that brought down a space shuttle.", limit: "The power shrinks with time. High prices bring new mines and motors that need less. But a new mine takes years." },
    sources: [["USGS, rare earths 2026", "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf"], ["Fortune, Ford's plant", "https://fortune.com/2025/06/13/ford-ceo-says-rare-earth-supply-is-day-to-day-after-plant-halt/"], ["Kremer, the O-ring theory", "https://econpapers.repec.org/RePEc:oup:qjecon:v:108:y:1993:i:3:p:551-575."]],
  },
  {
    id: "rate", year: "2022", short: "Dollars", title: "The higher rate", place: [-77, 38.9], view: [46, 18],
    news: ["Early in 2022, the interest rate of the US central bank is close to zero. Sixteen months later it is 5.5%, to stop prices from rising at home.", "But many other countries borrow in dollars too."],
    who: { id: "ama", name: "Ama", role: "sells phones in Accra", pet: null, from: [-0.2, 5.6] },
    say: ["I buy my phones in dollars and sell them in cedis. Every month the same phone costs me more.", "My country has the same problem as my shop. Only with billions."],
    ask: "Interest on dollar loans rises by 5 points. Whose bill grows the most for its size?", options: ["CHN", "GHA", "IND"], right: "GHA",
    why: "China owes far more, but it is huge. Ghana's foreign debt was as large as 59% of its income in a year. India's was 20%, China's 15%.",
    after: "On December 19, 2022, Ghana stopped paying most of its foreign debts. They had been heavy before. Its prices rose 31% that year and 38% the next.",
    map: { of: "rate", title: "If all foreign debt cost 5.25 points more", unit: "% of a year's income" },
    theory: { name: "Original sin", text: "Most countries cannot borrow abroad in their own money. When the dollar gets stronger, their debt grows without anybody spending a cent.", limit: "The map shows the most it could be. Many loans have a fixed rate and get dearer only when they are replaced. The World Bank has these figures only for poor and middle-income countries." },
    sources: [["Federal Reserve, its rate", "https://www.federalreserve.gov/monetarypolicy/openmarket.htm"], ["World Bank, foreign debt", "https://data.worldbank.org/indicator/DT.DOD.DECT.GN.ZS"], ["Ghana's finance ministry", "https://www.mofep.gov.gh/sites/default/files/news/Suspension-of-Payments-on-Selected-External-Debts-of-The-GoG.pdf"], ["Original sin, NBER", "https://www.nber.org/papers/w10036"]],
  },
  {
    id: "harvest", year: "2022", short: "Bread", title: "The lost harvest", place: [33, 47.5], view: [32, 38],
    news: ["Russia and Ukraine together sell almost a third of the world's traded wheat.", "In February 2022, Russia invades Ukraine, and for months almost no ships leave Ukraine's ports. In that year wheat costs 36% more, and food as a whole 14%."],
    who: { id: "samir", name: "Samir", role: "bakes bread in Beirut", pet: "cat", from: [35.5, 33.9] },
    say: ["My flour comes by ship.", "When bread gets dearer, my customers do not buy less bread. They buy less of everything else."],
    ask: "Food costs 14% more. Which country pays the most for its size?", options: ["EGY", "FRA", "LBN"], right: "LBN",
    why: "Egypt buys more wheat than any other country. But for its size, Lebanon buys more food: 6.4% of its GDP, against 2.4% in Egypt. France sells more food than it buys.",
    after: "On May 13, 2022, India stopped selling its wheat abroad, to protect its own buyers. That made wheat even scarcer for everybody else.",
    map: { of: "harvest", title: "First effect of food at +14%", unit: "% of GDP" },
    theory: { name: "Engel's law", text: "The poorer a family, the larger the part of its money that goes to food. And nobody can stop eating. So dear food hits the poorest hardest.", limit: "The map shows whole countries. Inside a country, farmers who sell food can gain. And a state can keep bread cheap, for as long as it can pay for it." },
    sources: [["FAO food prices in 2022, UN", "https://reliefweb.int/report/world/fao-food-price-index-continued-drop-december-however-it-rose-substantially-yearly-basis-enarzhru"], ["India's export ban", "https://farmpolicynews.illinois.edu/2022/05/india-bans-wheat-exports/"], ["Our World in Data, Engel's law", "https://ourworldindata.org/engels-law-food-spending"], ["World Bank, food imports", "https://data.worldbank.org/indicator/TM.VAL.FOOD.ZS.UN"]],
  },
  {
    id: "airports", year: "2020", short: "Airports", title: "The empty airports", place: [73.5, 4.2], view: [66, 18],
    news: ["In the spring of 2020, a new virus closes borders all over the world.", "In that year, people make 74% fewer trips to other countries. It is the worst year in the history of tourism."],
    who: { id: "aisha", name: "Aisha", role: "takes tourists diving in the Maldives", pet: null, from: [73.5, 4.2] },
    say: ["Last year I heard six languages on my boat. Today I hear the water.", "My sister cooks for guests. My cousin flies them. My uncle sells them fish."],
    ask: "No guests for months. Whose economy shrinks the most?", options: ["DEU", "THA", "MDV"], right: "MDV",
    why: "In 2019, guests brought money worth 55% of the GDP of the Maldives, 12% in Thailand and 1.5% in Germany. In 2020, the Maldives shrank by 33%, Thailand by 6% and Germany by 4%.",
    after: "In 2021 the guests came back, and the Maldives grew by 38%.",
    map: { of: "airports", title: "What each economy did in 2020", unit: "% growth, measured" },
    theory: { name: "All eggs in one basket", text: "A country gets rich by doing what it does best. But if it does only one thing, one bad year hits everybody at once.", limit: "Nobody can choose freely. A small island has sun and sea, and little room for factories. Saving in good years is its insurance." },
    sources: [["UN Tourism, the year 2020", "https://www.untourism.int/news/2020-worst-year-in-tourism-history-with-1-billion-fewer-international-arrivals"], ["World Bank, growth", "https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG"], ["World Bank, tourism", "https://data.worldbank.org/indicator/ST.INT.RCPT.CD"]],
  },
  {
    id: "tariff", year: "2018", short: "Tariff", title: "The washing machine tariff", place: [-95, 39], view: [-166, 28],
    news: ["In January 2018, the United States puts a tariff on washing machines from abroad.", "A tariff is a tax at the border. The plan: more machines built at home."],
    who: { id: "carol", name: "Carol", role: "needs a new washing machine in Ohio", pet: "dog", from: [-83, 40] },
    say: ["My old machine died on a Monday. With three grandchildren in the house!", "Now all of them cost more. Even the American ones."],
    ask: "Who pays most of this tariff in the end?", options: ["American buyers", "The foreign factories", "The US government"], right: "American buyers",
    why: "Washing machines got about 12% dearer in American stores. So did dryers, which had no tariff at all: people buy the two together, so the stores raised both.",
    after: "It brought about 1,800 jobs. Each one cost the buyers about $815,000 a year.",
    map: { of: "tariff", title: "Goods sold abroad: who has the most to lose", unit: "% of GDP" },
    theory: { name: "Who really pays a tax", text: "The one who hands over the money is often not the one who pays. The side that cannot walk away pays. Economists call it tax incidence.", limit: "If the foreign factories need the market badly, they cut their price and carry a part. And a country may accept the cost on purpose, for jobs or for safety." },
    sources: [["American Economic Association, the study", "https://www.aeaweb.org/research/washing-machines-2018-tariffs-effect"], ["World Bank, goods sold abroad", "https://data.worldbank.org/indicator/TX.VAL.MRCH.CD.WT"]],
  },
  {
    id: "building", year: "2015", short: "Copper", title: "The building stops", place: [112, 32], view: [72, 6],
    news: ["For years, China builds towers, trains and power lines, and buys copper and iron from the whole world.", "In 2015 it builds less. Copper gets 20% cheaper, iron ore 42%."],
    who: { id: "chanda", name: "Chanda", role: "drives a copper truck in Zambia", pet: "dog", from: [28.2, -12.8] },
    say: ["I have never been to China. But when they stop building, my truck stands still.", "Copper pays for our roads and our schools."],
    ask: "China builds less. Which of these feels it the most?", options: ["DEU", "ZMB", "CHL"], right: "ZMB",
    why: "In 2014, Zambia sold metals worth 26% of its GDP. Chile, the giant of copper, sold 16%. Germany sold 1%. At a price 20% lower, Zambia loses about 5% of its GDP.",
    after: "Zambia's growth fell from 4.7% in 2014 to 2.9% in 2015.",
    map: { of: "building", title: "First effect of metals at −20%", unit: "% of GDP" },
    theory: { name: "Living from raw materials", text: "The UN calls a country dependent when raw materials are more than 60% of what it sells abroad. Its good and bad years are then decided somewhere else.", limit: "It is not fate. Chile has a rule for its budget: copper money is put aside in good years. In 2015 it still grew by 2.2%." },
    sources: [["World Bank, commodity prices", "https://www.worldbank.org/en/research/commodity-markets"], ["World Bank, metals sold", "https://data.worldbank.org/indicator/TX.VAL.MMTL.ZS.UN"], ["UN Trade and Development", "https://unctad.org/publication/state-commodity-dependence-2025"], ["IMF, Chile's rule", "https://www.imf.org/en/publications/wp/issues/2016/12/31/chiles-structural-fiscal-surplus-rule-a-model-based-evaluation-22807"]],
  },
];

// What moves over the globe. at: [longitude, latitude] of every bend. "hold": where the way is blocked, as a share of the way.
const ASIA = [[59, 24], [66, 15], [80, 5], [95, 6], [100, 3.5], [104, 1.3]], SUEZ = [[59, 12], [51, 13], [43.4, 12.4], [38, 20], [32.6, 29.8], [32.4, 31.4], [15, 36], [-5.6, 36], [-10.5, 44], [-5, 49], [3, 52.5]];
const ROUTES = {
  strait: [
    { kind: "bulk", n: 7, hold: 0.045, at: [[50, 28], [54, 25.9], [56.4, 26.5], ...ASIA, [110, 8], [121, 20], [130, 30], [136, 33.6]] },
    { kind: "bulk", n: 3, at: [[5, 60], [3, 56], [3.6, 52.4]] }, { kind: "bulk", n: 4, at: [[-94, 28.5], [-84, 24.5], [-79, 27], [-50, 40], [-12, 47.5], [-4, 49.5]] },
  ],
  magnets: [{ kind: "ship", n: 5, hold: 0.02, at: [[122, 31], [119, 21], [110, 8], [104, 1.3], [95, 6], [80, 5], ...SUEZ, [7, 54]] }, { kind: "ship", n: 4, hold: 0.03, at: [[122, 31], [131, 30], [142, 37], [180, 47], [-150, 48], [-125, 38]] }],
  rate: [[0, 8], [78, 22], [-50, -12], [30, 27], [33, 39], [28, -14], [80, 7.5], [-65, -34]].map((from) => ({ kind: "coin", n: 3, at: [from, [-77, 39]] })),
  harvest: [{ kind: "bulk", n: 5, hold: 0.06, at: [[31.5, 46], [29.5, 41.5], [26, 39.5], [26, 36], [30, 34], [35.2, 34]] }, { kind: "bulk", n: 5, hold: 0.03, at: [[37, 45], [29.5, 41.5], [26, 39.5], [26, 36], [32.4, 31.6], [32.6, 29.8], [38, 20], [43.4, 12.4], [51, 13], [66, 15], [80, 5], [95, 6]] }],
  airports: [[[0, 51], [73.5, 4.2]], [[55, 25], [73.5, 4.2]], [[8, 50], [100, 14]], [[116, 40], [151, -34]], [[-74, 41], [0, 51]], [[2, 49], [-43, -23]], [[77, 28], [73.5, 4.2]], [[103.8, 1.3], [73.5, 4.2]], [[37, 55], [100, 14]], [[140, 35], [-118, 34]]].map((at) => ({ kind: "plane", n: 2, stops: true, at })),
  tariff: [{ kind: "ship", n: 5, at: [[129, 35], [145, 39], [180, 45], [-150, 44], [-125, 37], [-118.5, 33.6]] }, { kind: "ship", n: 5, at: [[101, 12.5], [105, 6], [112, 12], [121, 20], [135, 31], [180, 42], [-140, 41], [-122, 37]] }],
  building: [{ kind: "bulk", n: 4, fewer: true, at: [[39.8, -7], [55, -3], [80, 3], [95, 6], [100, 3.5], [104, 1.3], [110, 8], [119, 21], [122, 30]] }, { kind: "bulk", n: 4, fewer: true, at: [[117, -20], [115, -11], [117.5, -8.5], [119, 0], [121, 8], [119, 19], [122, 30]] }, { kind: "bulk", n: 5, fewer: true, at: [[-71, -23], [-85, -15], [-120, -5], [-170, 8], [150, 20], [126, 28], [122, 31]] }],
};

const WORLD_WORD = (right) => (right === 7 ? "All seven. You think like an economist." : right >= 5 ? "You see behind the news." : right >= 3 ? "A good start. The map tells the rest." : "The world is hard to guess. That is why people study it.");
