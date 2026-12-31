// The method page: tie-out, measured accuracy and the full rules, all read from the data files.
import { $, count, easternDate, el, load, showDate } from "./common.js";

const data = await load();
if (data) {
  tieOut();
  accuracy();
  changes();
  try {
    const answer = await fetch("data/rules.json", { cache: "no-cache" });
    if (!answer.ok) throw new Error(`rules.json answered ${answer.status}`);
    rules(await answer.json());
  } catch (error) {
    $("#rules").append(el("p", {}, "The rule list did not load. Reload the page to try again."));
    console.warn(error);
  }
}

function table(place, head, body, foot) {
  const cell = (tag) => (value, index) => el(index ? tag : "th", { class: index ? "n" : null, scope: index ? null : "row", style: index || foot === undefined ? null : "font-weight:400" }, String(value));
  $(place).append(
    el("thead", {}, el("tr", {}, head.map((text, index) => el("th", { scope: "col", class: index ? "n" : null }, text)))),
    el("tbody", {}, body.map((row) => el("tr", {}, row.map(cell("td"))))));
  if (foot) $(place).append(el("tfoot", {}, el("tr", {}, foot.map(cell("td")))));
}

function tieOut() {
  const t = data.tie_out, sum = t.federal_register + t.bulletin_items;
  table("#tie", ["Source", "Documents"], [
    ["Federal Register rules and proposed rules", t.federal_register],
    [`Items printed in ${t.bulletins} Internal Revenue Bulletins`, t.bulletin_items],
  ], ["Added together", sum]);
  // The IRS puts a bulletin online before the date printed on it.
  const early = data.items.filter((item) => item.published > easternDate(Date.now())).length;
  $("#reprints").textContent = `The radar holds ${t.total} documents: ${t.total === sum ? "the count agrees" : "THE COUNT DOES NOT AGREE"}.${early ? ` ${early} of them ${early === 1 ? "is" : "are"} dated later than today, and the radar page shows ${early === 1 ? "it" : "them"} from that date.` : ""} The bulletins also reprint ${t.bulletin_reprints} documents that were already in the Federal Register. Those are linked to the original, not counted twice. Bulletin entries the reader could not understand: ${t.not_understood}. Entries whose full text was not found: ${t.text_not_found}. Documents that the official source has taken off its list: ${t.no_longer_listed}.`;
}

function accuracy() {
  const { fair, second, first } = data.scores, funds = fair.fund_list;
  $("#score-lead").append(
    el("p", {}, `The rules were fixed first. Then ${fair.topics.items} IRS documents from 2023 were drawn at random, a year that is not on this site. An AI, Claude, labeled them in a separate session that did not see the rules. The rules sorted the same documents, once, and the two answers were compared.`),
    el("p", {}, el("strong", {}, "No person has checked these labels, and Nilesh has not reviewed them."), ` So the figures show how often the rules agree with an AI, not with a tax expert. The AI called ${fair.close_calls} of its ${fair.topics.items} own decisions close.`));
  const big = (value, text) => el("div", {}, el("b", { class: "num" }, value), text);
  $("#scorebig").append(
    big(`${fair.topics.precision}%`, "of the topic tags the rules gave were right"),
    big(`${fair.topics.recall}%`, "of the topic tags they should have given were found"),
    big(`${fair.groups.precision}%`, "of the “who is affected” tags they gave were right"),
    big(`${fair.groups.recall}%`, "of the “who is affected” tags they should have given were found"),
    big(`${fair.main_topic_right} of ${fair.topics.items}`, "documents had the right main topic, the first one shown"));
  $("#fund-check").textContent = `Private equity and investment funds: this list was tested on all ${funds.documents} IRS documents of 2023, because the random sample held too few of them. A second AI session read every one. The rules put ${count(funds.right + funds.extra, "document")} on the list, ${funds.right} of them correctly, and missed ${funds.missed}. That is too few for a firm number. The test was widened to the whole year after the draw, but before any label existed.`;
  const rows = [];
  for (const [kind, label] of [["topics", "Topics"], ["groups", "Who is affected"]]) {
    for (const [source, s] of Object.entries(fair[kind].by_source)) rows.push([`${label}, ${source}`, s.items, s.right, s.extra, s.missed, `${s.precision}%`, `${s.recall}%`, `${s.exact} of ${s.items}`]);
    const s = fair[kind];
    rows.push([`${label}, both sources`, s.items, s.right, s.extra, s.missed, `${s.precision}%`, `${s.recall}%`, `${s.exact} of ${s.items}`]);
  }
  table("#by-source", ["", "Documents", "Right tags", "Wrong tags", "Missed tags", "Given and right", "Found", "Fully right"], rows);

  const names = { topics: Object.fromEntries(data.topics.map((t) => [t.id, t.label])), groups: Object.fromEntries(data.groups.map((g) => [g.id, g.label])) };
  const weak = [["topics", "Topic"], ["groups", "Who"]].flatMap(([kind, label]) => Object.entries(fair[kind].by_tag).filter(([, s]) => s.extra + s.missed > 1).map(([id, s]) => [`${label}: ${names[kind][id]}`, s.right, s.extra, s.missed])).sort((a, b) => b[2] + b[3] - a[2] - a[3]);
  table("#by-tag", ["Tags with two or more mistakes", "Right", "Wrong", "Missed"], weak);
  const line = (name, s) => [name, s.topics.items, ...["topics", "groups"].flatMap((k) => [`${s[k].precision}%`, `${s[k].recall}%`]), `${s.main_topic_right} of ${s.topics.items}`];
  table("#history", ["Test", "Documents", "Topics given and right", "Topics found", "Groups given and right", "Groups found", "Main topic right"],
    [line("2023, rules in use now", fair), line("2024, second rules", second), line("2025 and 2026, first rules", first)]);
  $("#score-notes").append(el("ul", {},
    el("li", {}, `${fair.topics.items} documents is a small sample. The true rate could be ten points higher or lower.`),
    el("li", {}, `This is the third test. The first rules were tested on ${first.topics.items} documents from 2025 and 2026, and improved with what that test showed. The improved rules were tested on ${second.topics.items} documents from 2024, and a review then used that sample to correct the fund list. So neither of them can fairly test the rules in use now.`),
    el("li", {}, `The rules were fixed before the draw. That is this project's own statement, and there is no outside proof of it.`),
    el("li", {}, `One phrase, “public charit*”, was added on December 31, 2026, after the rules had missed a proposal about Form 990. The ${fair.topics.items} documents get exactly the same tags with it and without it.`),
    el("li", {}, `Follow-up documents, such as corrections, take the tags of the rule they belong to.`)));
}

function changes() {
  if (!data.changes.length) return;
  $("#changes").append(el("h3", {}, "Changes made by the official source to documents already on the radar"),
    el("ul", {}, data.changes.slice(-20).reverse().map((change) => el("li", {}, el("a", { href: `index.html#${encodeURIComponent(change.id)}` }, change.id), `: “${change.field}” changed, seen ${showDate(change.seen)}`))));
}

function rules(published) {
  const list = (title, set) => el("details", { class: "others" }, el("summary", {}, `${title}: ${count(set.length, "rule")}`),
    ...set.map((rule) => el("div", { style: "padding-block:.7rem;border-bottom:1px solid var(--line)" }, el("h3", {}, rule.label),
      el("p", { class: "small" }, el("strong", {}, "Phrases: "), rule.phrases.join(", ")),
      rule.sections.length > 0 && el("p", { class: "small" }, el("strong", {}, "Code sections: "), rule.sections.flatMap(([number, heading], index) => [index ? ", " : "", el("a", { href: `https://uscode.house.gov/us/usc/t26/s${number.split("(")[0]}/`, title: heading }, number)])))));
  $("#rules").append(list("Topics", published.topics), list("Who is affected", published.groups),
    el("details", { class: "others" }, el("summary", {}, `Regular updates: ${count(published.routine.length, "phrase")}`), el("p", { class: "small", style: "padding-top:.6rem" }, `These change a number or a list, not a rule, so the radar hides them unless asked: ${published.routine.join(", ")}.`)));
}
