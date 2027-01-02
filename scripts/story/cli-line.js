// `story line …`, `story move <id> first|--before|above`, `story set <id> --track` and the commands the one list replaced
// (#1191 value 6). Tests: test/story/one-list.test.js.
const OneList = require("./one-list");
const { shortName } = require("./planner");
const { oneLine } = require("./text");

const ONLY = "only the main conversation changes order, line and track: report it in your hand-off (agent's call in the last 30 s: run it again after the agent stops)";
const LINE_USAGE = 'Usage: trickster story line [after <id> [--goal "…"] [--until "…"] [--new] | none]';

/** A command the one list replaced: the line that names the new one, or null. It changes nothing, for one release */
function replaced(args = []) {
  const [command, sub, third] = args, flag = (...names) => args.find((one) => names.includes(one));
  const line = "trickster story line after <id>", move = 'trickster story move <id> first | --before <id> | above --why "<reason>"';
  const end = 'trickster story end <id> answered|dropped --why "<text>"';
  const sorted = `trickster story accept <id>, trickster story put <x> into <y>, or ${end}`;
  // the ship-blocker mark is the one tag that stays (#1192): the night and Away merges read it
  const marks = ["ship-blocker", "none"].includes(args[args.indexOf("--tag") + 1]);
  if (command === "add" && args.includes("--tag") && !marks) return "trickster story add --tag is gone: trickster story add \"<title>\" --track <track>";
  const idea = 'trickster story idea "<text>" --track <track>';
  if (command === "add" && args.includes("--from-track")) return `trickster story add --from-track is gone: ${idea}, then trickster story accept <id>`;
  if (command === "step" && sub === "move" && args[args.indexOf("--to") + 1] === "track") return `trickster story step move --to track is gone: ${idea}, then trickster story step drop <id>.<n> --why "<text>"`;
  if (command === "decision" || command === "decisions") return `trickster story ${command} is gone: trickster story log <id> --kind decision "<text>"`;
  if (command === "round") return "trickster story round is gone";
  if (command === "track" && sub === "todo") return `trickster story track todo is gone: ${idea}`;
  if (command === "release-import") return `trickster story release-import is gone: order by the list (${move}), and mark a ship blocker (trickster story set <id> --tag ship-blocker)`;
  if (command === "set") {
    const gone = flag("--parent", ...(marks ? [] : ["--tag"]), "--milestone", "--size", "--aim", "--gain", "--next-up", "--release");
    const instead = gone === "--parent" ? "trickster story put <id> into <story>, or trickster story set <id> --track <track>"
      : gone === "--tag" || gone === "--milestone" ? "trickster story set <id> --track <track>"
      : gone === "--release" ? "trickster story set <id> --tag ship-blocker" : move;
    if (gone) return `trickster story set ${gone} is gone: ${instead}`;
  }
  if (command === "idea" && flag("--main")) return 'trickster story idea --main is gone: trickster story idea "<text>" --track <track>';
  const by = command === "points" ? 'an old open line is ticked, moved or dropped: trickster story tick <id>.<n> <commit>, or trickster story step drop <id>.<n> --why "<text>"'
    : ["done", "drop", "delete"].includes(command) ? `${end} (a story with built work is Done by its merge)`
    : command === "resolve" && !/\.\d+$/.test(sub || "") ? `${end}, or trickster story put <x> into <y>`
    : command === "resolve" ? 'trickster story step move <id>.<n> --to <story>, or trickster story step drop <id>.<n> --why "<text>" (to end the story: trickster story end <id> dropped --why "<text>")'
    : command === "merge" ? "trickster story put <x> into <y>"
    : command === "triage" || command === "sweep" ? sorted
    : command === "main" ? "trickster story track add|set, or trickster story put <x> into <y>"
    : command === "upkeep" ? `${end} (a story with built work is Done by its merge)`
    : command === "milestones" ? "trickster story list"
    : command === "step-done" || command === "step-undo" ? "trickster story tick <id>.<n> <commit> | untick <id> <n>"
    : command === "batch" ? line
    : command === "status" && sub === "step" ? move
    : command === "track" && ["order", "move", "remove", "loose", "keep", "decline", "first"].includes(sub) ? `trickster story set <id> --track <track> (or --track none), or ${move}`
    : command === "next-list" ? "trickster story list"
    : command === "plan" ? "trickster story line" : null;
  return by && `trickster story ${[command, ["status", "track"].includes(command) ? sub : null].filter(Boolean).join(" ")} is gone: ${by}`;
}

function show({ store, out }) {
  const list = store.read();
  if (!list.line) { out("No line: the whole list is the plan"); return 0; }
  const { done, all } = OneList.countOf(list);
  out([`◆ ${oneLine(list.line.goal || "Plan")}`, ...(list.line.until ? [oneLine(list.line.until)] : []), `${done} of ${all} done`].join(" · "));
  for (const text of require("./next-start").lines(list, store)) out(text);
  return 0;
}

/** `line` and `move` */
function run(command, rest, { store, out, err, local, caller }) {
  const fail = (text) => { err(text); return 1; };
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1] ?? ""; };
  const [verb, ref] = rest;
  if (command === "line" && verb === undefined) return show({ store, out });
  if (caller()) return fail(`story ${command}: ${ONLY}`);
  if (command === "line" && verb === "none") {
    const done = store.change(({ line, ...list }) => ({ status: 200, list, lineMoved: true }));
    if (done.error) return fail(done.error);
    out("No line: the whole list is the plan");
    return 0;
  }
  if (command === "line" && (verb !== "after" || ref === undefined)) return fail(LINE_USAGE);
  const target = local(command === "line" ? ref : verb);
  if (target.error) return fail(target.error);
  const id = Number(target.id), now = store.now();
  let done;
  if (command === "line") {
    done = store.change((list) => OneList.setLine(list, id, { goal: option("--goal"), until: option("--until"), fresh: rest.includes("--new") }, { now }));
  } else {
    const above = ref === "above", why = option("--why")?.trim();
    const before = rest.includes("--before") ? local(option("--before")) : null;
    if (before?.error) return fail(before.error);
    if (above && !why) return fail('story move <id> above needs --why "<reason>"');
    const where = ref === "first" ? "first" : before ? `before #${before.id}` : "above the line";
    done = store.change((list) => {
      const moved = OneList.move(list, id, { first: ref === "first", above, ...(before ? { before: Number(before.id) } : {}) }, { now });
      if (!moved.list) return moved;
      if (require("./list-notes").isPunch(moved.item)) return moved; // a note there is a finding
      // who, when and why stay in the story's log
      return require("./stories").withItem(moved.list, id, (item) => require("./management").logEntry(item, "note", `Moved ${where}${why ? `: ${why}` : ""}`, { now }), { now });
    }, { why });
  }
  if (done.error) return fail(done.error);
  out(`${command === "line" ? "Line after" : "Moved"} #${id}: ${oneLine(shortName(done.item?.title))}`);
  return 0;
}

/** `set <id> --track <track>|none` → { error } or { said } */
function setTrack(store, id, ref) {
  const T = require("./tracks");
  const done = T.write(store, (plan, list) => {
    if (ref !== "none") return T.VERBS.move({ words: [String(id), ref] }, plan, list);
    return T.activeOf(plan).some((track) => track.stories.includes(Number(id))) ? T.VERBS.remove({ words: [String(id)] }, plan) : { plan, said: `#${id} is in no track` };
  });
  return done.error ? { error: done.error } : { said: done.said };
}

module.exports = { replaced, run, setTrack, ONLY };
