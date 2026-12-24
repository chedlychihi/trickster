// #1190 part G (docs/specs/gap-place.md values 1, 2 and 4): every workflow gap gets a place at once: it is on the gaps
// list (an idea marked `gap`) and the line says which story takes it along. A story is named only when its spec's Touches
// or its card names one of the gap's files word for word. Tests: test/story/gap-place*.test.js.
const Inbox = require("./inbox");
const { aboveLine } = require("./one-list");
const { isOpen } = require("./planner");
const { specSources } = require("./specs");
const { readFacts } = require("./facts");

const STARTED = ["building", "checks", "look", "merge"];
/** The build runs or is in review: its stage says so, or a builder or a PR was recorded on it */
const started = (store, item) => STARTED.includes(item.stage) || readFacts(store.factsFile).facts.some((fact) => String(fact.story).replace(/^[a-z]-/, "") === String(item.id)
  && (["codex-started", "built", "pr"].includes(fact.kind) || (["agent-started", "agent-resumed"].includes(fact.kind) && fact.data?.role === "builder")));
const plain = (file) => String(file).replace(/\\/g, "/").replace(/^\.\//, "");

/** The highest open story above the line that names one of `files`, else null */
function storyOf(store, files) {
  const wanted = files.map(plain);
  if (!wanted.length) return null;
  const open = aboveLine(store.read()).filter(isOpen);
  const sources = specSources(store, open);
  return open.find((item) => sources.get(item.id)?.files.some((file) => wanted.includes(file))) || null;
}

/** The line that says where a filed gap goes; `ask`: no story takes it before the user's answer */
function lineFor(store, { files = [], ask } = {}) {
  const item = ask ? null : storyOf(store, files);
  if (!item) return "gap → gaps list";
  return `gap → ${item.title}, ${started(store, item) ? "if it gets a fix round; else the gaps list" : "with its build"}`;
}

/** The open gaps on this story's files it can take, at most 3, each with its command; a gap that waits for the user is not one */
function takeLines(store, item) {
  const gaps = store.read().items.filter((one) => one.gap && one.inbox && !one.resolution && !one.needs && one.files?.length);
  if (!gaps.length) return [];
  const mine = new Set(specSources(store, [item]).get(item.id)?.files || []);
  return gaps.filter((gap) => gap.files.some((file) => mine.has(plain(file)))).slice(0, 3)
    .map((gap) => `open gap on its files: ${gap.title}: trickster story put ${gap.id} into ${item.id}`);
}

/** A report's gaps [{ text, files, ask }] onto the gaps list, each once (the hook may run twice) → the refusals */
function file(store, gaps, now) {
  // as learn does: a taken gap holds while its taker is open, a declined one for 30 days
  const known = (list, item, at = Date.now()) => {
    const end = item.resolution;
    if (!end) return true;
    if (end.kind === "put into") return list.items.some((one) => one.id === end.to && one.stage !== "done");
    return ["wont-do", "dropped"].includes(end.kind) && at - Date.parse(end.at) < 30 * 864e5;
  };
  const refusals = [];
  for (const { text, files, ask } of gaps) {
    const done = store.change((list) => {
      if (list.items.some((item) => item.gap && (item.details === text || item.title === text) && known(list, item, now))) return { status: 200, list };
      return Inbox.idea(list, text, { by: "hook", gap: true, files, ask: ask ? text : undefined, now, config: store.config });
    });
    if (done.error) refusals.push(done.error);
  }
  return refusals;
}

module.exports = { storyOf, lineFor, file, takeLines };
