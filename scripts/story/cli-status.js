// `trickster story status [--json] [--no-file] [--since <ISO>]` (part 1a): the plan as one view,
// built from the story list, the facts, view.json and the running-check files alone (never gh, never a write to the list or the
// facts), printed and written to <the main checkout's state folder>/status.md. Also `story track …` and
// `story status need …` (tracks.js). `--night` (#1270): night-status.js, never status.md. Tests:
// test/story/status.test.js, test/story/status-tracks.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { oneLine } = require("./text");
const { readView } = require("./view");
const T = require("./tracks");
const { statusModel, specStories } = require("./status");
const { statusText, trackLines } = require("./status-print");
const { writeText } = require("../lib/artifacts");
const { readChecks } = require("../lib/check-runs");
const { switchLine, lastChange } = require("../lib/switches");

const SPEC_BUDGET_MS = 2000;
const HOOK_MS = 3000; // a hook's deadline for the whole model (value 18)

/** The Notes part (value 20): the session hand-off, printed last and outside `max`; read plain, a broken file is never moved */
function notesOf(dir, skipped) {
  try {
    const session = JSON.parse(fs.readFileSync(path.join(dir, "handoffs", "session.json"), "utf8").replace(/^\uFEFF/, ""));
    const text = String(session?.text || "").trim();
    return text ? `\n## Notes (saved ${oneLine(session.at)})\n${text.split(/\r?\n/).map((line) => oneLine(line, line.length + 1)).join("\n")}` : "";
  } catch (error) {
    if (error.code !== "ENOENT") skipped.push("session hand-off not read");
    return "";
  }
}

/** Away's start while the mode is on (value 23), else null */
function awaySince(store, settings) {
  const at = require("../lib/workflow-mode").currentMode(store.root, store.config, Date.now(), settings) === "Away" ? Date.parse(settings.read("trickster.awayStarted")) : NaN;
  return Number.isFinite(at) ? at : null;
}

/** #1192 value 6: the number of ideas, beside the line */
const ideasOf = (list) => { const n = list.items.filter((item) => item.inbox && !item.resolution).length; return `${n} ${n === 1 ? "idea" : "ideas"}`; };

/** { model, text }: the view every reader prints. A read not started by `deadline` is skipped and named in Not verified */
function build(store, { since = null, specBudget = SPEC_BUDGET_MS, deadline = Infinity, max = Infinity, modelOnly = false, snapshot = {} } = {}) {
  const skipped = [];
  const timed = (name, read, empty) => {
    if (Date.now() < deadline) return read();
    skipped.push(`${name} not read`);
    return empty;
  };
  const list = snapshot.list || store.read();
  let read = snapshot.settings; // this clone's settings: one git call for both readers below, none when neither reads
  const settings = () => (read ||= require("../lib/workflow-mode").settingsOf(store.root));
  const facts = snapshot.facts ? T.factsForClone(snapshot.facts, store.clone()) : timed("facts", () => T.localFacts(store), []);
  const plan = snapshot.plan || timed("plan.json", () => T.readPlan(store.dir), {});
  const view = snapshot.view || timed("PR and branch states", () => readView(store.dir), {});
  const checks = snapshot.checks !== undefined ? snapshot.checks : Date.now() < deadline ? readChecks(store.dir) : null; // never throws; null is named by the model
  // Spec presence (rows 16-17) only for the To do stories that print a row
  const todo = specStories(list, plan);
  const specs = todo.length ? require("./specs").specSources(store, todo, { budgetMs: Math.max(0, Math.min(specBudget, deadline - Date.now())), memo: snapshot.memo }) : new Map();
  const notes = timed("session hand-off", () => notesOf(store.dir, skipped), "");
  const pointsDays = modelOnly ? 0 : require("./points").everyOf(store, settings()); // #689
  const mergeNeedsUser = (item) => require("./needs-you").mergeNeedsUser(store, item, facts);
  const model = statusModel({ pointsDays, list, facts, view, plan, checks, specs, config: store.config, now: store.now(), since: since ?? awaySince(store, settings()), skipped, withStates: modelOnly, drift: snapshot.drift, clone: store.clone(), waitDays: modelOnly ? 0 : require("./waits").waitDaysOf(store, settings()), mergeNeedsUser });
  if (modelOnly) return { model }; // the dashboard draws its own text: no print, no switch-line read
  const due = Date.now() < deadline ? require("./roles-due").dueLine(store) : null; // #1190: with or without a line set
  // the switch lines and the Notes end the text, so the file and the print stay one text (test/story/status.test.js)
  const text = [statusText(model, { max }), ...(model.count ? [`Line: ${model.count.done} of ${model.count.all} done · ${ideasOf(list)}`, ...require("./next-start").lines(list, store)] : []), due, switchLine(store.root, "localGate"), lastChange(store.dir), notes].filter(Boolean).join("\n");
  return { model, text };
}

/** status.md written whole; its path. Throws when it cannot be */
function write(store, { model, text }) {
  const file = path.join(store.dir, "status.md");
  writeText(file, `<!-- generated by trickster story status ${model.at}; edits are lost -->\n${text}\n`);
  return fs.realpathSync.native(file);
}

const TAKES = ["--name", "--direction", "--story"];
/** { words, name?, direction?, story? } or { error } */
function inputOf(args) {
  const input = { words: [] };
  for (let at = 0; at < args.length; at++) {
    if (TAKES.includes(args[at])) {
      if (args[at + 1] === undefined) return { error: `${args[at]} needs a value` };
      input[args[at].slice(2)] = args[++at];
    } else if (args[at].startsWith("--")) return { error: `unknown flag ${args[at]}` };
    else input.words.push(args[at]);
  }
  return input;
}

/** `story track add|set|retire` and `story status need <verb>`: one write, one printed line */
function change(label, verbs, [verb, ...rest], { store, out, err, local }) {
  const fail = (error) => { err(`trickster story ${label}: ${error}`); return 1; };
  if (!Object.hasOwn(verbs, verb || "")) return fail(`one of ${Object.keys(verbs).join(", ")}`);
  const input = inputOf(rest);
  if (input.error) return fail(input.error);
  const bad = [];
  const number = (ref) => { const found = local(ref); if (found.error) bad.push(found.error); return found.id; };
  if (verbs === T.VERBS && verb === "add") input.words = input.words.map((word, at) => (at > 0 ? number(word) : word));
  for (const key of ["story"]) if (input[key] !== undefined) input[key] = number(input[key]);
  if (bad.length) return fail(bad[0]);
  const done = T.write(store, (plan, list) => verbs[verb]({ ...input, now: store.now() }, plan, list));
  if (done.stateError) return require("./state-refusal").reportStateError(done.stateError,
    { root: store.root, command: `story ${label} ${verb}`, err, message: `trickster story ${label}: ${done.error}` });
  if (done.error) return fail(done.error);
  out(done.said);
  return 0;
}

function run(command, args, context) {
  const { store, out, err } = context;
  if (command === "track" && Object.hasOwn(T.VERBS, args[0] || "") && (context.env?.TRICKSTER_AGENT || context.caller?.())) { err("Agents propose a home: ask the main conversation to place it"); return 1; }
  if (command === "track" && args[0] && !args[0].startsWith("--") && args[0] !== "list") return change("track", T.VERBS, args, context);
  if (command === "status" && args[0] === "need") return change("status need", T.NEEDS, args.slice(1), context);
  if (command === "status" && args.includes("--night")) return require("./night-status").run(context, build); // passed in: no import cycle
  const at = args.indexOf("--since");
  const since = at < 0 ? null : Date.parse(args[at + 1]);
  if (at >= 0 && !Number.isFinite(since)) { err("trickster story status: --since needs an ISO time"); return 1; }
  if (command === "track") {
    const plan = T.readPlan(store.dir);
    if (plan.unreadable) return require("./state-refusal").reportStateError(plan.stateError,
      { root: store.root, command: `story track ${args[0]}`, err, message: `trickster story track ${args[0]}: plan.json does not parse: fix or delete it` });
    const { tracks } = build(store, { since }).model;
    out(args.includes("--json") ? JSON.stringify(tracks, null, 2) : [...require("./track-todo").lines(plan, store.read()), ...trackLines(tracks)].join("\n"));
    return 0;
  }
  const built = build(store, { since });
  if (args.includes("--json")) { out(JSON.stringify(built.model, null, 2)); return 0; }
  if (args.includes("--no-file")) { out(built.text); return 0; }
  try {
    out(`${built.text}\nFile: ${write(store, built)}`);
  } catch (error) {
    err(`trickster story status: status.md not written: ${error.message}`);
    out(built.text);
  }
  return 0;
}

module.exports = { run, build, write, HOOK_MS };
