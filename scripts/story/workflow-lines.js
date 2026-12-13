// The words of `trickster next` (docs/specs/workflow-map.md value 2): the lines for one story from the workflow map. Pure: the story, the map and
// what the caller read (config, work profile, fact kinds) come in; it starts nothing and asks GitHub nothing. Tests: test/journeys/workflow-map.test.js.
const { ENTRIES } = require("./workflow-map");

const MAX_SETTINGS = 2;
let defaults;
const pathOf = (tree, key) => key.split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), tree);

/** "key is value" for the first two settings of the step that are not at their default or that keep a named part off (`offs`: "merge train: off here, key is value") */
function settingsOf(step, { config, profile = "normal" }) {
  const offs = step.offs || [];
  if (!config || !(step.settings?.length || offs.length)) return "";
  defaults ??= require("../lib/config").withDefaults({ project: { name: "x", owner: "t" } });
  const fill = (key) => key.replace("<profile>", profile);
  const keys = [...new Set([...(step.settings || []), ...offs.map((one) => one.key)].map(fill))];
  const off = (key) => offs.find((one) => fill(one.key) === key && JSON.stringify(one.value) === JSON.stringify(pathOf(config, key)));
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
  const lines = [first, story.round >= 2 ? `fix round ${story.round}: after it the owner is asked: more, accept, split or drop` : "", nextLine(story, { entries }), after?.command && (story.pr || !after.command.includes("<pr>")) ? `run: ${after.command.replace("<id>", story.id).replace("<pr>", story.pr)}` : "", `Yours: ${yours || "nothing"}`,
    settings ? `Settings: ${settings} (trickster.config.json)` : "", stage ? `Stage: ${stage.line || `${stage.name} (trickster.config.json)`}` : "",
    after?.usedBy && used && !used.has(after.usedBy) ? `not yet used here: ${after.line}` : ""];
  return lines.filter(Boolean).slice(0, 6);
}

module.exports = { linesFor, nextLine, settingsOf };
