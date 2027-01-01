// Twelve people in one town, and what each of them needs to know. This file is only data and a little counting.
//
//   from     the question in questions.js that this story uses. Its rule and its sources were checked there.
//   place    where the person stands: x, z and the direction they look
//   tale     what they tell you. "look" turns the camera to a place, "way" is how they stand while they speak
//   worth    what the answer is worth. "sum" is the calculation, "amount" what it adds up to
//   show     what happens in the street afterwards
//
// The people, the town and the amounts in their lives are made up. The rules are real.
"use strict";

const TOWN = {
  name: "Maple Street",
  parts: [
    { id: "morning", name: "Morning", text: "Your first day as the town's tax adviser. Four people are waiting for you." },
    { id: "afternoon", name: "Afternoon", text: "Word gets around. Four more people want to talk to you." },
    { id: "evening", name: "Evening", text: "The lamps come on. The last four have the hardest questions." },
  ],
  finale: [
    { who: "grant", say: "This morning nobody here knew your name." },
    { who: "walter", say: "Tonight the whole street came. Even Ben, and Ben doesn't go out." },
    { who: "maya", say: "Coffee is free tonight. Is a free coffee taxable? No, don't answer that!" },
    { who: "grant", say: "To our new tax adviser. Sam, play the fast one!" },
  ],
};

const TALES = [
  {
    id: "maya", name: "Maya", role: "owns the coffee shop", part: 0, from: "tax-machine", place: [-28.9, -8.0, 0.15], find: "outside her coffee shop", show: "roaster",
    tale: [
      { say: "You're the new tax adviser? Thank goodness. I'm Maya, and this is my coffee shop.", way: "wave" },
      { say: "I opened it with my savings. That first winter I roasted the beans at home, in a frying pan.", look: "cafe" },
      { say: "In November I finally bought a real roaster. It cost $40,000, and it has been running every day since.", look: "roof" },
      { say: "Now I'm doing my taxes for 2026, and this number scares me.", way: "worry" },
    ],
    ask: "How much of the $40,000 can my shop deduct for 2026?",
    right: "All $40,000", wrong: ["$8,000, which is 20%", "Nothing until I sell it"],
    why: "Equipment bought after January 19, 2025 can usually be deducted in full in its first year. Under the old rule, the first-year share for 2026 would have been 20%.",
    worth: { amount: 7040, sum: "($40,000 − $8,000) × 22% = $7,040", text: "less tax this year. The deduction comes sooner, not twice." },
    good: "All of it? Then I can hire a second barista. Look at that line!", bad: "Then I'd have told my new barista to stay home. For nothing!",
  },
  {
    id: "leo", name: "Leo", role: "waits tables", part: 0, from: "tax-tips", place: [-35.0, -5.9, 0.5], find: "between the café tables", show: "tips",
    tale: [
      { say: "Table for one? Oh, you're the tax person. I'm Leo. I carry coffee, and people leave coins.", way: "wave" },
      { say: "The coins add up. Last year I earned $15,000 in tips, and I reported every one of them.", way: "show" },
      { say: "My cousin says tips are tax-free now. All of them, from every tax there is.", way: "talk" },
      { say: "My cousin also says the moon is a hotel. So I'm asking you.", way: "think" },
    ],
    ask: "Which taxes can the new deduction for tips lower?",
    right: "Only my income tax", wrong: ["Income tax and Social Security", "Only Social Security"],
    why: "From 2025 through 2028, up to $25,000 of tips a year can be deducted from taxable income. Social Security and Medicare taxes still apply.",
    worth: { amount: 1800, sum: "$15,000 × 12% = $1,800", text: "less income tax for the year." },
    good: "Eighteen hundred dollars! That's a real vacation. My first in four years!", bad: "So I'd have planned for money I don't get. I'll have a word with my cousin.",
  },
  {
    id: "nina", name: "Nina", role: "inherited a house", part: 0, from: "tax-inherit", place: [-33.7, 7.1, 3.0], find: "in front of the white house", show: "sold",
    tale: [
      { say: "This was my aunt Ruth's house. I learned to ride a bike on this sidewalk.", look: "house" },
      { say: "She paid $60,000 for it in 1984. On the day she died, it was worth $400,000.", way: "talk" },
      { say: "I live too far away, so I'm selling it. A family from across the street offers me $400,000.", way: "talk" },
      { say: "My brother says I'll pay tax on a gain of $340,000. I haven't slept since.", way: "worry" },
    ],
    ask: "What gain is usually taxed when I sell the house?",
    right: "$0", wrong: ["$340,000", "$400,000"],
    why: "A house you inherit usually starts over at its value on the day of death. The growth during your aunt's life is not taxed as a gain.",
    worth: { amount: 51000, sum: "$340,000 × 15% = $51,000", text: "of tax that Nina was afraid of and does not owe." },
    good: "Zero? Aunt Ruth would have danced. Tell them yes!", bad: "I almost took the house off the market because of that.",
  },
  {
    id: "walter", name: "Walter", role: "drove the town bus", part: 0, from: "tax-gift", place: [-5.6, -15.2, 0.75], sits: true, find: "on a bench in the square, with his dog", show: "hug",
    tale: [
      { say: "Sit down, if you like. Biscuit won't bite. He only bites sandwiches.", way: "sit" },
      { say: "I drove the bus in this town for 41 years. My grandson Theo starts college soon. He wants to build bridges.", look: "theo" },
      { say: "In December I gave him $19,000 from my savings. It was my only gift to him in 2026.", way: "sit" },
      { say: "Now he's afraid to touch it. He thinks the IRS wants a piece.", way: "sit" },
    ],
    ask: "Who owes federal tax on my gift?",
    right: "Nobody", wrong: ["Theo, because he got the money", "I do, because I gave it"],
    why: "In 2026 you can give each person up to $19,000 before the gift tax rules start to count. And a gift is not income for the person who gets it.",
    worth: { amount: 2280, sum: "$19,000 × 12% = $2,280", text: "is what Theo had put aside for a tax that does not exist." },
    good: "Theo! Come here, boy. It's all yours! And you, take Biscuit along. He knows everybody.", bad: "Then the poor boy would have paid for nothing. Take Biscuit along. He knows everybody here.",
  },
  {
    id: "tara", name: "Tara", role: "owns a third of a design studio", part: 1, from: "tax-partner", place: [31.0, -8.0, 0.2], find: "outside her studio, past the bank", show: "forms",
    tale: [
      { say: "Three of us own this studio. We draw websites, logos and, once, a very angry cheese.", way: "talk" },
      { say: "2026 was our best year. My share of the profit is $20,000.", look: "studio" },
      { say: "But we left the cash in the studio, to rent a bigger room. I never saw a cent of it.", way: "show" },
      { say: "Then a form called K-1 came in the mail. It has my name on it, and that big number.", way: "worry" },
    ],
    ask: "How much of the $20,000 is taxed to me for 2026?",
    right: "All $20,000", wrong: ["Nothing until it is paid out", "Only the cash I took home"],
    why: "A partnership does not pay income tax itself. Its partners are taxed on their share of the profit, whether or not they receive any cash.",
    worth: { amount: 4800, sum: "$20,000 × 24% = $4,800", text: "to put aside now, before a bill comes as a surprise." },
    good: "Then the studio should pay us enough cash to cover the tax. Partners! Meeting! Now!", bad: "I had already spent that money in my head. On the cheese.",
  },
  {
    id: "nick", name: "Nick", role: "owns his first shares", part: 1, from: "tax-one-year", place: [12.6, -12.6, 1.1], find: "under the big screen on the bank", show: "screen",
    tale: [
      { say: "See that screen? I look at it so much that my coffee is always cold.", look: "screen" },
      { say: "I bought my first shares on March 10, 2025. A year later they were up $10,000.", way: "talk" },
      { say: "On March 10, 2026 my finger was on the button. My neighbor shouted: wait! Long-term gains are taxed less!", way: "point" },
      { say: "So I waited. But I never understood how long I had to.", way: "think" },
    ],
    ask: "What was the first day my sale counted as long-term?",
    right: "March 11, 2026", wrong: ["March 10, 2026", "January 1, 2026"],
    why: "You must hold for more than one year, and you start counting the day after you buy. The anniversary itself is one day too early.",
    worth: { amount: 900, sum: "$10,000 × (24% − 15%) = $900", text: "for waiting one more night." },
    good: "One night! That was the best-paid sleep of my life.", bad: "One day too early! My neighbor gets a very big cake.",
  },
  {
    id: "grant", name: "Mayor Grant", role: "runs the town", part: 1, from: "tax-bond", place: [4.6, -26.4, -0.5], find: "at the dry fountain in the square", show: "water",
    tale: [
      { say: "I'm the mayor. This fountain has been dry since 1998, and children ask me about it every single day.", look: "fountain" },
      { say: "So the city borrows. People buy our bonds, we repair the pipes, and we pay them interest.", look: "hall" },
      { say: "Mr. Miller down the street put in his savings. He earns $3,500 of interest a year.", way: "talk" },
      { say: "Others are waiting to see what Washington takes from that.", way: "think" },
    ],
    ask: "Which interest is usually free of federal income tax?",
    right: "Interest on our city bond", wrong: ["Interest on a US Treasury bond", "Interest on a savings account"],
    why: "Most state and city bonds pay interest that is free of federal income tax. Treasury interest is the other way around: free of state income tax, but not of federal.",
    worth: { amount: 770, sum: "$3,500 × 22% = $770", text: "a year that Mr. Miller keeps. It is also why a city can borrow for a little less." },
    good: "Then the others will lend to us as well. Open the water!", bad: "Then nobody would have lent to us. Never mind. Open the water!",
  },
  {
    id: "laura", name: "Laura", role: "shops for five", part: 1, from: "tax-credit", place: [-23.4, 6.9, 3.4], find: "at the fruit stand of the grocery", show: "balloons",
    tale: [
      { say: "Mia, put the pineapple down. Sorry! Three children, one cart, no arms left.", look: "mia" },
      { say: "We're in the 22% bracket. My sister found two tax breaks for us, but we can only use one of them.", way: "talk" },
      { say: "One is a credit of $500. The other is a deduction of $2,000. Two thousand sounds better, right?", way: "show" },
    ],
    ask: "Which one saves us more tax?",
    right: "The $500 credit", wrong: ["The $2,000 deduction", "They save the same"],
    why: "A credit takes $500 straight off the tax. A deduction only lowers the income that is taxed, so $2,000 saves about $440.",
    worth: { amount: 60, sum: "$500 − $2,000 × 22% = $60", text: "more for the family." },
    good: "Sixty dollars! Mia, you can have the pineapple. And a balloon.", bad: "I would have picked the bigger number. That's how they get you.",
  },
  {
    id: "sam", name: "Sam", role: "teaches guitar", part: 2, from: "tax-bracket", place: [-3.4, 6.9, 3.14], plays: true, find: "playing outside the music shop", show: "dance",
    tale: [
      { say: "Any requests? I know four songs. Three of them are the same song.", way: "play" },
      { say: "I teach guitar in there. Now they want to make me the manager, for $6,000 more a year.", look: "music" },
      { say: "But that lifts me into the 24% bracket! My drummer says I'd take home less than before.", way: "talk" },
      { say: "So I was going to say no.", way: "worry" },
    ],
    ask: "Once I'm in the 24% bracket, what is taxed at 24%?",
    right: "Only the part above the line", wrong: ["All of my income", "My income up to the line"],
    why: "Each rate applies only to its own slice of income. Reaching a higher bracket does not change the tax on the slices below it.",
    worth: { amount: 4560, sum: "$6,000 × (100% − 24%) = $4,560", text: "more to take home, at the least, before other taxes." },
    good: "Then I'm the manager! This one's for you. It's the fourth song!", bad: "I nearly turned down a raise because of a drummer.",
  },
  {
    id: "victor", name: "Victor", role: "runs a small investment fund", part: 2, from: "tax-carried-interest", place: [43.8, -8.6, 0.0], find: "in front of the glass tower", show: "tower",
    tale: [
      { say: "People think I shout into phones all day. Mostly I read contracts.", way: "talk" },
      { say: "I run a small fund. Investors put in the money, I find the companies, and a share of the profit is mine.", look: "tower" },
      { say: "We just sold a company that we held for two years. My share of the gain is $100,000.", way: "show" },
      { say: "My investors pay the low long-term rate on theirs. I told my accountant that I do too.", way: "think" },
    ],
    ask: "How is my share of the profit taxed?",
    right: "As a short-term gain", wrong: ["As a long-term gain, like theirs", "Only when the fund closes"],
    why: "For a manager's share of the profit, called carried interest, long-term starts only after more than three years. For the fund's other investors, more than one year is enough.",
    worth: { amount: 17000, sum: "$100,000 × (37% − 20%) = $17,000", text: "more tax than Victor had planned for. Now he knows in time." },
    good: "Better to hear that from you than from the IRS. The next one we keep for more than three years.", bad: "Seventeen thousand dollars. I would have found out by letter.",
  },
  {
    id: "ada", name: "Ada", role: "builds rockets in a garage", part: 2, from: "tax-startup-stock", place: [33.2, 7.0, 3.3], find: "outside the garage with the orange sign", show: "rocket",
    tale: [
      { say: "Careful, that's rocket fuel. No, sorry, that's my coffee. The other one is the fuel.", way: "point" },
      { say: "We build small rockets that count whales. Four people, one garage, very little sleep.", look: "garage" },
      { say: "I got my shares in 2026, when we started. My lawyer calls them qualified small business stock.", way: "talk" },
      { say: "Somebody wants to buy us. If I wait, a part of my gain is tax-free. But wait how long?", way: "think" },
    ],
    ask: "When does the first part of my gain become tax-free?",
    right: "After 3 years", wrong: ["After 1 year", "After 5 years"],
    why: "For stock acquired after July 4, 2025, half the gain can be free after three years, 75% after four and all of it after five, up to a limit. Older stock must be held for more than five years.",
    worth: { amount: 12000, sum: "$200,000 × 20% − $100,000 × 28% = $12,000", text: "less tax on a gain of $200,000 if she waits three years." },
    good: "Three years. We can do three years. Team, light the candle!", bad: "I would have signed on the wrong day. Team, light the candle anyway!",
  },
  {
    id: "ben", name: "Ben", role: "keeps every piece of paper", part: 2, from: "tax-three-years", place: [20.6, 7.4, 3.6], find: "by the blue mailbox, with his boxes", show: "papers",
    tale: [
      { say: "Have you seen a receipt for a stapler? From 2019? No? Then please don't step on anything.", way: "worry" },
      { say: "I have kept every paper since 1987. My family would like the kitchen back.", look: "boxes" },
      { say: "Take my tax return for 2022. I sent it in on time, in April 2023, and I left nothing out.", way: "talk" },
      { say: "I only want to know when I can stop worrying about it.", way: "think" },
    ],
    ask: "How long does the IRS usually have to add more tax to a return like that?",
    right: "3 years", wrong: ["1 year", "10 years"],
    why: "Three years is the usual limit, and it is longer if a lot of income was left out. The ten-year limit is for collecting tax that is already due.",
    worth: { amount: 0, sum: "April 2023 + 3 years = April 2026", text: "That date has passed. Papers about a house or shares are worth keeping longer." },
    good: "April 2026? That was last year! Stand back, everybody!", bad: "I would have kept these boxes for no reason. Stand back, everybody!",
  },
];

// What a visit was worth. "first" holds, for every person, whether the first answer was right.
const Tales = {
  most: TALES.reduce((sum, t) => sum + t.worth.amount, 0),
  result(first) {
    const done = TALES.filter((t) => t.id in first), right = done.filter((t) => first[t.id]);
    return { met: done.length, right: right.length, kept: right.reduce((sum, t) => sum + t.worth.amount, 0) };
  },
  money: (n) => "$" + Math.round(n).toLocaleString("en-US"),
  word(right) { return right === TALES.length ? "Maple Street wants you to stay forever." : right >= 9 ? "Maple Street is keeping your number." : right >= 5 ? "A good first day. The coffee is on Maya." : "Everybody has a first day. They are glad you came."; },
};
