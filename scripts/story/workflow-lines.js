// The words of `trickster next` (value 2): the lines for one story from the workflow map. The story, the map and what the
// caller read (config, work profile, fact kinds) come in; only `momentLines` reads the config and profile itself. It asks GitHub nothing. Tests: test/story/workflow-map.test.js.
const { ENTRIES } = require("./workflow-map");

const MAX_SETTINGS = 2;
let defaults;
const pathOf = (tree, key) => key.split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), tree);
const isOff = (config, key, off) => JSON.stringify(off.value) === JSON.stringify(pathOf(config, key));

/** "key is value" for the first two settings of the step that are not at their default or that keep a named part off (`offs`: "Codex: off here, key is value") */
function settingsOf(step, { config, profile = "normal" }) {
  const offs = step.offs || [];
  if (!config || !(step.settings?.length || offs.length)) return "";
  defaults ??= require("../lib/config").withDefaults({ project: { name: "x", owner: "t" } });
  const fill = (key) => key.replace("<profile>", profile);
  const keys = [...new Set([...(step.settings || []), ...offs.map((one) => one.key)].map(fill))];
  const off = (key) => offs.find((one) => fill(one.key) === key && isOff(config, key, one));
  const shown = keys.filter((key) => pathOf(config, key) !== undefined && (JSON.stringify(pathOf(config, key)) !== JSON.stringify(pathOf(defaults, key)) || off(key)));
  return shown.slice(0, MAX_SETTINGS).map((key) => `${off(key) ? `${off(key).part}: off here, ` : ""}${key} is ${JSON.stringify(pathOf(config, key)).replace(/^"|"$/g, "")}`).join("; ");
}

/** The step the story's state says comes next, by its route */
function afterOf(story, entries) {
  const step = entries.find((one) => one.kind === "step" && one.id === story.state.id);
  const change = step?.byRoute?.[story.route];
  const id = change?.after ?? step?.after;
  return { step, change, after: id === undefined ? null : entries.find((one) => one.kind === "step" && one.id === id) || null };
}

/** The `next:` line alone ("" when no step follows or the state has no entry): status, the panel and the command say this */
function nextLine(story, { entries = ENTRIES } = {}) {
  const { after } = afterOf(story, entries);
  return after ? `next: ${after.name}, by ${after.actor}` : "";
}

/** story = { id, title, state: { id, text }, route? }; opts: { entries, config, profile, used: Set of fact kinds, stage: { name, line } } → at most 6 lines */
function linesFor(story, { entries = ENTRIES, config, profile, used, stage } = {}) {
  const first = `#${story.id} (${story.title}): ${story.state.text}`;
  const { step, change, after } = afterOf(story, entries);
  if (!step) return [first, `no workflow entry for state "${story.state.id}": trickster story show ${story.id}`];
  const own = change?.yours !== undefined ? change.yours : step.yoursUnless && story[step.yoursUnless] ? null : step.yours;
  const yours = own || (story.asks ? "answer its open question (the question stays in the story)" : null); // an open question is the owner's at a step that asks nothing else
  const settings = settingsOf(step, { config, profile });
  const rule = [step, after].find((one) => one?.id === "no-spec")?.line; // #1490: the small-change rule, while the spec is not settled
  const lines = [first, nextLine(story, { entries }), after?.command && (story.pr || !after.command.includes("<pr>")) ? `run: ${after.command.replace("<id>", story.id).replace("<pr>", story.pr)}` : "", `Yours: ${yours || "nothing"}`, rule || "",
    settings ? `Settings: ${settings} (trickster.config.json)` : "", stage ? `Stage: ${stage.line || `${stage.name} (trickster.config.json)`}` : "",
    after?.usedBy && used && !used.has(after.usedBy) ? `not yet used here: ${after.line}` : ""];
  return lines.filter(Boolean).slice(0, 6);
}

// Where an `opens` phrase may stand: the start of a sentence (only the start of the message: drop the class after ^)
const BEFORE = "(?:^|[.!?\\n])[ \\t]*(?:(?:ok|please|so|let['’]s|can you)\\b,?[ \\t]*)*";
const AFTER = "(?=[ \\t]*(?:$|[.!?,\\r\\n])|[ \\t]+(?:and|please|now|for today|for now|for tonight)\\b)";

/** The moment the message's words open, or undefined */
function momentOf(message) {
  return ENTRIES.find((one) => one.kind === "moment" && new RegExp(`${BEFORE}(?:${one.opens.join("|")})${AFTER}`, "i").test(String(message)));
}

/** A moment's head line and its steps, without those a setting keeps off; null without a config at the checkout's top folder */
function momentLines(cwd, moment) {
  const root = require("node:path").resolve(require("../ship/context").git(cwd, "rev-parse", "--show-toplevel"));
  const config = require("../lib/config").loadConfig(root);
  if (!config) return null;
  const profile = require("../lib/workflow-mode").profileOf(root, config).name;
  const shown = moment.steps.filter((step) => !(step.offs || []).some((off) => isOff(config, off.key.replace("<profile>", profile), off)));
  return [`${moment.name}: ${moment.line}. Do the steps in this order (how: skill ${moment.skill}).`, ...shown.map((step) => `- ${step.line}`)];
}

module.exports = { linesFor, nextLine, settingsOf, momentOf, momentLines };
