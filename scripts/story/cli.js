// `trickster story …`: the story list from the command line (the main checkout's <state>/stories.json, from any
// worktree). One line per change; a refusal on stderr with exit 1.
//   list                                  the groups (Needs you, Agents working, Next, Waiting merge, On hold), Done, the other clone's
//   add --from-track <track>.<n> (a "still to do" line as a story) | add "<title>" [fields] [--track <id|name>] [--step "<text>"]… [--by you] [--kind fix --repair: the repair of a red main]      fields: --details --kind --stage --needs --agent --pr --branch
//   put <x> into <y> | end <id> answered|dropped --why "…" | accept <id>   (ends.js; #1192)
//   set <id> [fields] [--force "<reason>"]                     [--why "<reason>"] --after <id|PR #n>…
//                                                              --about --next-up --release --title --seen
//   show <id> [--full] | log <id> | hold <id> "<why>" --after|--until|--ask | resume <id> | restore [<copy>] (cli-moves.js)
//   list --all (old Done too) | drawings save <spec> <file>… | get <spec | file@sha7> | built <spec> (drawings.js)
//   can-start <id> --as builder|test-writer [--model <m>] [--effort <e>] [--stronger]   every reason a start is refused; writes nothing
//   step add <id> task|question "<text>" [--serves <n>] | answer <id>.<n> "<text>" 
//   tick <id>.<n> <commit> | untick <id> <n> | step move <id>.<n> --to <story>|track | step drop <id>.<n> --why "…" (checklist.js) | log <id> --kind <type> [--source|--verdict|--role|--sha|--pr|--exit …] "<text>"
//   points [<id>] [--json] the open points due a check; points <id> --apply <file> [--yes <n,…>] | --apply --unread (points.js, #689)
//   note <id> "<text>" | note-answered <id> "<what I did>" | picture <id> <file>… [--label "<text>" [--replace]]
//   refact <id>   the main conversation records the story's refused fact lines that pass now (refact.js)
//   fact <id> <kind> [--by <actor>] [--data '<json>'] [--force "<reason>"]   an extension's fact kind, then the stories reconciled;
//                                         a core kind comes from its tool or hook: by hand only --force from the main conversation
//   watch [--once] | clone [<letter>] | pr-name <id> | release-import <gaps.json> | estimate, plan, of, decision, decisions, round, handoff, retro: the project's memory (cli-more.js)
//   catch-up --merged <sha> after a merge: each open story branch merges the new base, never pushed (ship/base-sync.js)
//   card, orchestrate: the job card and its tests-first gate, the orchestrator's check (cli-cards.js)
//   check [--new] [--json]                the list's 8 invariants, each break with its fix (check-invariants.js)
//   line [after <id> [--goal] [--until] [--new] | none] | move <id> first|--before <id>|above --why "…" | set <id> --track <track>|none (cli-line.js)
//   learn [--transcript <path>] | learn --apply <labels.json> (learn.js) | lessons [--since <date>] (lessons.js): prompts as a pack; repeated refusals
//   status [--json] [--no-file] [--since <ISO>]  the plan as one view, local data only; written to <state>/status.md (cli-status.js)
//   track add|set|retire|list, status need add|done: tracks.js
// The stage is derived (stageOf: flags, resolution, PR, branch), never typed: `story hold` and `story resume` set the flag. Tests: test/story/phase3-stories.test.js, test/unit/two-clones.test.js.
const fs = require("node:fs");
const S = require("./stories");
const extras = require("./extras");
const { openStore } = require("./store");
const { listText, showText, logText } = require("./print");
const { parseRef, branchName, prTitle } = require("./clone");
const pictures = require("./pictures");
const Facts = require("./facts");
const FIELDS = [["--title", "title"], ["--details", "details"], ["--kind", "kind"], ["--stage", "stage"], ["--needs", "needs"], ["--agent", "agent"], ["--pr", "pr"],
  ["--short", "short"], ["--branch", "branch"], ["--story-branch", "storyBranch"], ["--tag", "tag"], ["--about", "about"], ["--next-up", "nextUp"], ["--release", "release"], ["--milestone", "milestone"]];
const SWITCHES = [["--force-split", "forceSplit"], ["--seen", "seen"]]; const { typedSet, agentProposal } = require("./typed-set");
function parse(args) {
  const option = (name) => { const at = args.indexOf(name); return at < 0 || args[at + 1] === undefined ? undefined : args[at + 1]; };
  const all = (name) => args.flatMap((arg, at) => (arg === name && args[at + 1] !== undefined ? [args[at + 1]] : []));
  const fields = {};
  for (const [flag, key] of FIELDS) if (args.includes(flag)) fields[key] = option(flag) ?? "";
  for (const [flag, key] of SWITCHES) if (args.includes(flag)) fields[key] = true;
  if (args.includes("--after")) fields.after = all("--after");
  if (args.includes("--done-when")) fields.doneWhen = all("--done-when");
  return { option, all, fields };
}

const VALUE_FLAGS = [...FIELDS.map(([flag]) => flag), "--after", "--done-when", "--step", "--serves", "--by", "--force"];
const UNSET = { "--unrelease": "--release none" };
/** The refusal for the first flag `add`/`set` doesn't know (#407), naming the close match; null when all are known */
function unknownFlag(args, adding = false) {
  const values = [...VALUE_FLAGS, "--track", ...(adding ? [] : ["--why"])];
  const known = [...values, ...SWITCHES.map(([flag]) => flag), ...(adding ? ["--repair"] : [])];
  for (let at = 1; at < args.length; at++) {
    if (values.includes(args[at])) { at++; continue; }
    if (!args[at].startsWith("--") || known.includes(args[at])) continue;
    const name = args[at].slice(2);
    const close = UNSET[args[at]] || known.find((flag) => name.length >= 3 && (flag.includes(name) || name.includes(flag.slice(2))));
    return `unknown flag ${args[at]}${close ? ` (did you mean ${close}?)` : ""}`;
  }
  return null;
}

function main(args, { cwd = process.cwd(), env = process.env, out = console.log, err = console.error } = {}) {
  const startedAt = Date.now();
  const [command = "list", ...rest] = args;
  const { option, all, fields } = parse(rest);
  let store;
  try { store = openStore(cwd); } catch (error) {
    // A bad config or no git checkout: its one line, never a stack
    if (error.name === "ConfigError" || /not in a git checkout|has not imported/.test(error.message)) { err(`trickster story: ${error.message}`); return 1; }
    throw error;
  }
  const Line = require("./cli-line"), gone = Line.replaced(args);
  if (gone) { err(gone); return 1; }
  const before = command === "restore" ? null : store.raw(); // refuse before any write; this one takes a damaged list
  if (command === "can-start") return require("../hooks/start-list").canStart(rest, { store, out, err }); // #1208: the hook's words, no added titles
  return require("./short").printed(({ out, err: print }) => {
  const found = {}, err = (line) => { print(line); if (found.lost) /* #1172 value 8: the log holds no line of this call, only an agent near it */ { found.lost = false; print("trickster story: your own call was not recognised (a variable or a loop?): run each one as a plain command with the literal number"); } };
  const now = store.now;
  // who called: TRICKSTER_AGENT, else the agent of the logged call that holds this command (call-log.js)
  const caller = () => env.TRICKSTER_AGENT || require("./call-log").callerAgent(store.dir, startedAt, args, undefined, false, found);
  const by = option("--by") === "you" ? "you" : "claude";
  const fail = (error) => { err(error); return 1; };
  const told = (result, verb) => {
    if (result.error) return fail(result.error);
    out(`${verb} #${result.item.id}: ${result.item.title}`);
    if (result.warning) out(result.warning);
    return 0;
  };
  /** A typed ref ("7", "#7", "<this clone>-7") as the local number; another clone's: refused */
  const local = (ref) => {
    const parsed = parseRef(String(ref ?? "").replace(/^#/, ""));
    if (!parsed) return { error: `A story is its number, not "${ref ?? ""}"` };
    if (parsed.clone && parsed.clone !== store.clone()) return { error: `${ref} is clone ${parsed.clone}'s story: change it in that clone` };
    return { id: String(parsed.id) };
  };
  const more = require("./cli-more");
  const inbox = require("./cli-inbox");
  const moves = require("./cli-moves");
  if (["put", "end", "accept"].includes(command)) return require("./ends").run(command, rest, { store, out, err, local, cwd, caller });
  if (moves.COMMANDS.includes(command)) return moves.run(command, rest, { store, env, out, err, local, caller });
  if (inbox.COMMANDS.includes(command) || (command === "log" && rest.slice(1).some((arg) => arg !== "--full"))) return inbox.run(command, rest, { store, env, out, err, local, cwd, caller });
  if (more.COMMANDS.includes(command)) return more.run(command, rest, { store, env, out, err, local, caller });
  if (["tick", "untick"].includes(command) || (command === "step" && ["move", "drop"].includes(rest[0]))) return require("./checklist").run(command, rest, { store, env, out, err, local, cwd, caller });
  if (command === "add" && rest.includes("--from-track")) return require("./track-todo").take(option("--from-track"), { store, out, err, caller });
  if (command === "refact") return require("./refact").run(rest, { store, env, out, err, local, caller, cwd }); // #1001
  if (command === "drawings") return require("./drawings").run(rest, { cwd, out, err, built: (spec) => require("./drawings-current").built(cwd, store, spec) }); // #1252
  if (command === "look-shown") return require("./look-shown").run(rest, { store, out, err, local, caller, cwd });
  if (command === "short") return require("./short").run(rest, { store, out, err, by });
  if (command === "points") return require(rest.includes("--apply") ? "./points-apply" : "./points").run(rest, { store, out, err, local, caller }); // #689
  const cards = require("./cli-cards");
  if (cards.COMMANDS.includes(command)) return cards.run(command, rest, { store, env, out, err, local, cwd, caller });
  if (command === "line" || command === "move") return Line.run(command, rest, { store, out, err, local, caller });
  if (command === "check") return require("./check-invariants").main(rest, { store, env, out });
  if (command === "learn") return require("./learn").run(rest, { store, env, out, err, cwd });
  if (command === "lessons") return require("./lessons").run(rest, { store, out, err });
  if (["status", "track"].includes(command)) return require("./cli-status").run(command, rest, { store, env, out, err, local, caller, cwd });
  if (["step", "task"].includes(command) && (command !== "step" || rest[0] !== "add" || !["task", "question"].includes(rest[2]) || !rest[3])) return fail('Usage: story step add <id> task|question "<text>" [--serves <n>]');
  const target = local(command === "step" ? rest[1] : rest[0]);
  const needsTarget = !["list", "add", "watch", "clone", "release-import", "fact"].includes(command);
  if (needsTarget && target.error) return fail(target.error);
  const id = target.id;
  if (command === "set" || command === "add") { const bad = unknownFlag(rest, command === "add"); if (bad) return fail(bad); }
  const change = (apply) => store.change(apply);
  switch (command) {
    case "check-tests": return require("../checks/feature-tests").run(cwd, store, id, { out, err });
    case "list": out(listText(store.read(), { file: store.file, all: rest.includes("--all"), config: store.config })); return 0;
    case "clone": {
      if (!rest[0]) { out(store.clone() ? `This clone is ${store.clone()}` : "No clone letter yet: trickster story clone <letter>"); return 0; }
      const set = store.setClone(rest[0]);
      if (set.error) return fail(set.error);
      out(`This clone is ${set.cloneId}: its stories are ${set.cloneId}-<n> outside it`);
      return 0;
    }
    case "add": {
      if (!rest[0] || rest[0].startsWith("--")) return fail('Usage: trickster story add "<title>" [--details …] [--kind …] [--step "…"]…');
      if (rest.includes("--track") && !option("--track")) return fail("--track needs an active track id or name");
      if (rest.includes("--repair") && (rest.includes("--branch") || rest.includes("--pr"))) return fail("--repair needs new work: add it without --branch and --pr, then start its new branch");
      if (rest.includes("--repair")) return told(require("../ship/main-red").addRepair(store, { ...fields, title: rest[0] }, { by, agent: Boolean(caller()), track: option("--track") }), "Added"); // #1288
      if (store.read().line) return fail("A line is set: new work goes through story idea");
      if (all("--step").length && caller()) return fail('Agents add ideas, not steps: story idea "<text>" --from <id>');
      return told(store.change((list) => S.addStory(list, { ...fields, title: rest[0], steps: all("--step"), serves: option("--serves") }, { by, now: now(), kinds: store.kinds, config: store.config }), { placement: { agent: Boolean(caller()), track: option("--track") } }), "Added");
    }
    case "set": {
      if (rest.includes("--stage")) return fail("trickster story set: --stage is removed: a stage follows the branch and the PR; `story hold <id> \"<why>\"` and `story resume <id>` set the flag, `story end <id> answered|dropped --why \"<text>\"` ends it");
      if (rest.includes("--force") && caller()) return fail(`trickster story set: a subagent's --force is refused: ask the main conversation to force the field (a subagent's call in the last 30 s may be the cause: the owner can run it from a terminal)`);
      const track = option("--track");
      if (rest.includes("--track")) {
        if (!track) return fail("--track needs a track id or name, or none");
        if (caller()) return fail(`story set --track: ${Line.ONLY}`);
        const home = require("./waits").ownerRefusal(store, { env, cwd, caller }, { agent: "Agents propose a home: ask the main conversation to place it", away: "no home is set" });
        if (home) return fail(home);
        const moved = Line.setTrack(store, id, track);
        if (moved.error) return fail(moved.error);
        out(moved.said);
        if (!Object.keys(fields).length && !all("--step").length) return 0;
      }
      const stays = fields.after !== undefined && require("./on-top").kept(store, Number(String(id).replace(/^#?([a-z]-)?/, "")), fields.after);
      if (stays) return fail(stays);
      // The one typed-change gate, shared with the dashboard's moves (typed-set.js)
      let result = typedSet(store, id, fields, { by, force: option("--force"), actor: env.TRICKSTER_AGENT || by, agent: Boolean(env.TRICKSTER_AGENT), now: now(), why: option("--why") });
      for (const text of all("--step")) if (!result.error) result = change((list) => S.stepStory(list, id, { add: text, type: "task", serves: option("--serves") }, { now: now(), agent: Boolean(caller()) }));
      const code = told(result, "Updated"); return code;
    }
    case "show": case "log": {
      const found = S.find(store.read(), id);
      if (found.error) return fail(found.error);
      out(command === "log" ? logText(found.item) : showText(found.item, { full: rest.includes("--full"), list: store.read(), card: require("./cards").readCard(store.dir, id)?.text }));
      const branchLine = command === "show" && require("./branch-setting").showLine(store, found.item);
      if (branchLine) out(branchLine);
      return 0;
    }
    case "step": return told(change((list) => S.stepStory(list, id, { add: rest[3], type: rest[2], serves: option("--serves") }, { now: now(), agent: Boolean(caller()) })), "Step added to");
    case "note": {
      const words = rest.slice(1).filter((arg, at, all) => arg !== "--by" && all[at - 1] !== "--by");
      if (words.length > 1) return fail(`trickster story note: a note is one text, in quotes: trickster story note ${id} "${words.join(" ")}"`);
      return told(change((list) => S.withItem(list, id, (item) => extras.saveNote(item, words[0], { by, now: now() }), { now: now() })), "Note on");
    }
    case "note-answered": return told(change((list) => S.withItem(list, id, (item) => extras.answerNote(item, rest[1], now()), { now: now() })), "Note answered on");
    case "picture": return pictures.run(rest, { store, id, option, by, now, out, fail, told });
    case "fact": {
      const FLAGS = ["--data", "--by", "--force"], bad = rest.find((arg, at) => arg.startsWith("--") && !FLAGS.includes(arg) && !FLAGS.includes(rest[at - 1]));
      if (bad) return fail(`trickster story fact: unknown flag ${bad}; a field goes in --data '{"${bad.slice(2)}":"${rest[rest.indexOf(bad) + 1] ?? ""}"}'`);
      let data = {};
      try { data = option("--data") ? JSON.parse(option("--data")) : {}; } catch (error) { return fail(`--data is not JSON: ${error.message}`); }
      if (rest[1] === "first-use" && rest[2] && !rest[2].startsWith("--")) data = { ...data, value: rest[2] }; // fact <id> first-use waiting|done
      if (env.TRICKSTER_AGENT && ((rest[1] === "resolved" && data?.kind === "wont-do") || (rest[1] === "triaged" && data?.exit === "decline"))) {
        const target = local(rest[0]);
        if (target.error) return fail(target.error);
        return told(change((list) => agentProposal(list, target.id, data.kind || data.exit, data.reason, { by: env.TRICKSTER_AGENT, now: now() })), "Proposed on");
      }
      // #313 part 3: a core kind is written by its tool or hook; the main conversation repairs one with --force, a subagent never
      if (rest.includes("--force") && caller()) return fail("trickster story fact: a subagent's --force is refused: ask the main conversation to repair the record (a subagent's call in the last 30 s may be the cause: the owner can run it from a terminal)");
      if (Facts.OWNERS.includes(rest[1]) && caller()) return fail(`trickster story fact: ${rest[1]} is the owner's fact: a subagent never records it`);
      const hand = Facts.handProblem(rest[1], rest[0]);
      const force = option("--force");
      if (hand && force === undefined) return fail(`trickster story fact: ${hand}`);
      if (hand && caller()) return fail(`trickster story fact: a subagent's --force is refused: ${hand}; ask the main conversation to run it (a subagent's call in the last 30 s may be the cause: the owner can run it from a terminal)`);
      if (hand && !String(force).trim()) return fail('trickster story fact: --force needs its reason: --force "<reason>"');
      if (rest[1] === "approved" && data?.sha !== undefined) { // #1307: stored in full, as a merged-in base leaves nothing to tell a short name by
        const named = /^[0-9a-f]{4,40}$/i.test(data.sha) ? require("node:child_process").spawnSync("git", ["rev-parse", "--verify", "--quiet", `${data.sha}^{commit}`], { cwd: store.root, encoding: "utf8", windowsHide: true }).stdout.trim() : "";
        if (!named) return fail(`trickster story fact: ${data.sha} names no commit here, or more than one: give the full sha (git rev-parse HEAD)`);
        data.sha = named;
      }
      const done = store.record({ story: String(rest[0] ?? "").replace(/^#/, ""), kind: rest[1], by: option("--by") || env.TRICKSTER_AGENT || "claude", ...(hand ? { via: "forced", agent: caller() || null, data: { ...data, reason: force } } : { data }) });
      if (done.error) return fail(done.error);
      out(`Fact ${rest[1]} recorded for ${rest[0]}${done.refusals?.length ? `; refused: ${done.refusals.join("; ")}` : ""}${done.warning ? `; ${done.warning}` : ""}${done.capped ? `; held by ${done.capped.cap} (${done.capped.reason}): it stays in To do` : ""}`);
      return 0;
    }
    case "watch": return require("./watcher").watch(store, { once: rest.includes("--once"), env, out, err, caller });
    case "pr-name": {
      const found = S.find(store.read(), id);
      if (found.error) return fail(found.error);
      out(`${branchName(found.item, store.clone(), store.config.branches.prefixes, store.kinds)}\n${prTitle(found.item, store.clone())}`);
      return 0;
    }
    case "release-import": {
      let gaps;
      try { gaps = JSON.parse(fs.readFileSync(rest[0], "utf8")); } catch (error) { return fail(`release-import <gaps.json>: ${error.message}`); }
      const result = change((list) => extras.importRelease(list, gaps, { now: now() }));
      if (result.error) return fail(result.error);
      out(`Release: ${result.moved.length} new stories, ${result.linked.length} stories marked`);
      return 0;
    }
    default: return fail(`trickster story: unknown command ${command} (list, add, set, show, end, fact, watch, …: see scripts/story/cli.js)`);
  }
  }, { store, before, command, args: rest, out, err });
}
module.exports = { main: (args, options = {}) => require("./state-refusal").withStateErrors(() => main(args, options),
  { root: options.cwd, err: options.err, command: `story ${args.slice(0, 2).join(" ")}` }), parse };
