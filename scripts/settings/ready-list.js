// #1211: how a question's value is read, and the change list that names every write of `ready.js`, in all three day profiles.
const { isDeepStrictEqual } = require("node:util");
const Work = require("../lib/config-work");
const { SETS } = require("./ready-table");

const DAY = ["light", "normal", "turbo"];
const keyOf = (profile, knob) => (knob === "modes.usageCap" ? knob : `work.profiles.${profile}.${knob}`);
const asked = (context) => context.questions.filter((one) => !one.hidden);

/** One knob the way its reader reads it */
function valueOf(config, root, profile, knob) {
  if (knob === "modes.usageCap") return config.modes.usageCap;
  if (knob === "stories") return require("../story/one-list").storyCap(config, root, profile).cap;
  if (knob === "runTokens") return config.work.profiles[profile].runTokens ?? "off";
  const kind = /^agents\.(.+)\.model$/.exec(knob)?.[1];
  if (kind) return config.work.profiles[profile].agents?.[kind]?.model ?? Work.SHIPPED[kind].model;
  return knob.split(".").reduce((value, part) => value?.[part], config.work.profiles[profile]);
}
const valuesOf = (config, root, profile, question) => question.knobs.map((knob) => valueOf(config, root, profile, knob));

function shown(question, values) {
  const one = [...new Set(values)].join(" / ");
  if (question.id === "pace") return values.join(" / ");
  if (question.id === "stop") return one === "off" ? one : `${one}%`;
  if (question.id === "place") return one || "not chosen";
  if (question.id === "short") return one === "0" ? "off" : `${one} lines`;
  return one;
}
const moveText = (question, from, to) => `${question.label}: ${shown(question, from)} -> ${shown(question, to)}${question.id === "lines" ? " lines" : ""}`;

/** The change list between two { entries, config }: the rows of the profile in use, then an `other` row for every difference in a
 * day profile those do not say; the first and last line; `unchanged` when not one own value differs */
function changes(context, request, { now, view, night }, before, after) {
  const rows = [], others = [];
  const read = (side, profile, question) => valuesOf(side.config, context.root, profile, question);
  const owns = (side, profile, question) => question.knobs.some((knob) => Object.hasOwn(side.entries, keyOf(profile, knob)));
  for (const question of context.questions) {
    const from = read(before, now, question), to = read(after, view, question), main = from.join() !== to.join();
    if (main) rows.push({ question, text: `${moveText(question, from, to)}${question.id === "pace" && now !== view ? ` (work profile ${view})` : ""}` });
    for (const profile of question.id === "stop" ? [] : DAY) { // the weekly stop is one value for every profile
      const old = read(before, profile, question), next = read(after, profile, question);
      if (old.join() !== next.join()) {
        if (!(main && old.join() === from.join() && next.join() === to.join())) // a change the main line already says is not repeated
          others.push({ question, other: true, text: `also in ${profile}: ${moveText(question, old, next)}` });
      } else if (owns(before, profile, question) && !owns(after, profile, question)) {
        others.push({ question, other: true, text: `also in ${profile}: your own ${question.label} goes, it is the project's` });
      }
    }
  }
  if (now !== view && !rows.some((row) => row.question.id === "pace")) rows.unshift({ text: `work profile: ${now} -> ${view}` });
  rows.push(...others);
  const own = Object.keys(request.answers).filter((id) => request.answers[id] !== "project").map((id) => context.questions.find((one) => one.id === id).label);
  const head = `After this: ${request.set ? SETS[request.set].label : night ? "night" : view}${own.length ? `, with your own ${own.join(" and ")}` : ""}`;
  const same = context.questions.filter((one) => one.topic).length - new Set(rows.filter((row) => row.question?.topic).map((row) => row.question.id)).size;
  const values = ({ entries }) => Object.fromEntries(Object.entries(entries).map(([key, entry]) => [key, entry?.value])); // not the time of writing
  return { head, rows, tail: `${same} ${same === 1 ? "answer stays as it is" : "answers stay as they are"}`,
    unchanged: !rows.length && isDeepStrictEqual(values(before), values(after)) };
}

module.exports = { DAY, keyOf, valueOf, valuesOf, asked, shown, changes };
