// `trickster story …`: the story list from the command line (the main checkout's <state>/stories.json, from any
// worktree). One line per change; a refusal on stderr with exit 1.
//   list                                  the groups (Needs you, Agents working, Next, Waiting merge, On hold), Done, the other clone's
//   add "<title>" [fields] [--track <id|name>] [--step "<text>"]… [--by you]      fields: --details --kind --stage --needs --agent --pr --branch
//   set <id> [fields] [--force "<reason>"]                     --parent [--force-split] [--why "<reason>"] --after <id|PR #n>…
//                                                              --tag --size S|M|L --aim ship|build|early|cheap --gain small|medium|large --about --next-up --release --title --seen
//   show <id> [--full] | log <id> | done <id> | hold <id> "<why>" | resume <id> | restore [<copy>] (cli-moves.js)
//   list --all (old Done too) | delete <id> [--why "<reason>"] | move <id> [--before <id>]
//   step add <id> task|question "<text>" [--serves <n>] | answer <id>.<n> "<text>" | step-done <id> <n> | step-undo <id> <n>
//   tick <id> <n> [--by <who>] | untick <id> <n> | log <id> --kind <type> [--source|--verdict|--role|--sha|--pr|--exit …] "<text>"
//   note <id> "<text>" | note-answered <id> "<what I did>" | picture <id> <file>… [--label "<text>" [--replace]] | merge <from> <into> [--why "<reason>"]
//   refact <id>   the main conversation records the story's refused fact lines that pass now (refact.js)
//   fact <id> <kind> [--by <actor>] [--data '<json>'] [--force "<reason>"]   an extension's fact kind, then the stories reconciled;
//                                         a core kind comes from its tool or hook: by hand only --force from the main conversation
//   watch [--once] | clone [<letter>] | pr-name <id> | release-import <gaps.json> | estimate, plan, of, decision, decisions, round, handoff, retro: the project's memory (cli-more.js)
//   upkeep [--yes]; catch-up --merged <sha> after a merge: each open story branch merges the new base, never pushed (ship/base-sync.js)
//   card, batch, orchestrate: the job card and its tests-first gate, the batch, the orchestrator's check (cli-cards.js)
//   check [--new] [--json]                the list's 8 invariants, each break with its fix (check-invariants.js)
//   sweep [--json] | sweep apply <file.json>: the board sweep and its accepted proposals (sweep.js, sweep-apply.js)
//   next-list                             the shared next 6 To do stories, in order (next-list.js)
//   learn [--transcript <path>] | learn --apply <labels.json> (learn.js) | lessons [--since <date>] (lessons.js): prompts as a pack; repeated refusals
//   status [--json] [--no-file] [--since <ISO>]  the plan as one view, local data only; written to <state>/status.md (cli-status.js)
//   track add|set|order|move|remove|retire|list, status need add|done: the view's tracks and notes (tracks.js); status step …: goal-steps.js
// The stage is derived (stageOf: flags, resolution, PR, branch), never typed: `story hold` and `story resume` set the flag. Tests: test/story/phase3-stories.test.js, test/unit/two-clones.test.js.
const fs = require("node:fs");
const S = require("./stories");
const extras = require("./extras");
const { openStore } = require("./store");
const { listText, showText, logText } = require("./print");
const { parseRef, branchName, prTitle } = require("./clone");
const pictures = require("./pictures");
const { noTick } = require("./steps");
const { mergeStories } = extras;
const Facts = require("./facts");
const FIELDS = [["--title", "title"], ["--details", "details"], ["--kind", "kind"], ["--stage", "stage"], ["--needs", "needs"], ["--agent", "agent"], ["--pr", "pr"],
  ["--short", "short"], ["--branch", "branch"], ["--story-branch", "storyBranch"], ["--parent", "parent"], ["--tag", "tag"], ...Object.keys(require("./criteria").FIELDS).map((key) => [`--${key}`, key]), ["--about", "about"], ["--next-up", "nextUp"], ["--release", "release"], ["--milestone", "milestone"]];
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
const UNSET = { "--untag": "--tag none", "--unparent": "--parent none", "--unrelease": "--release none" };
/** The refusal for the first flag `add`/`set` doesn't know (#407), naming the close match; null when all are known */
function unknownFlag(args, adding = false) {
  const values = [...VALUE_FLAGS, adding ? "--track" : "--why"];
  const known = [...values, ...SWITCHES.map(([flag]) => flag)];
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
  if (command === "next-list") return require("./next-list").run(rest, { store, out, err }); // preserve the numbered output before presentation
  const before = require("../lib/state-read").readState(store.file, null); // refuse before any write
  return require("./short").printed(({ out, err: print }) => {
  const found = {}, err = (line) => { print(line); if (found.lost) /* #1172 value 8: the log holds no line of this call, only an agent near it */ { found.lost = false; print("trickster story: your own call was not recognised: type it as one plain command"); } };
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
  if (moves.COMMANDS.includes(command)) return moves.run(command, rest, { store, env, out, err, local, caller });
  if (inbox.COMMANDS.includes(command) || (command === "log" && rest.includes("--kind"))) return inbox.run(command, rest, { store, env, out, err, local, cwd, caller });
  if (more.COMMANDS.includes(command)) return more.run(command, rest, { store, env, out, err, local, caller });
  if (command === "refact") return require("./refact").run(rest, { store, env, out, err, local, caller, cwd }); // #1001
  if (command === "upkeep") return require("./upkeep").run(rest, { store, env, out, err, caller }); if (command === "look-shown") return require("./look-shown").run(rest, { store, out, err, local, caller, cwd });
  if (command === "short") return require("./short").run(rest, { store, out, err, by });
  const cards = require("./cli-cards");
  if (cards.COMMANDS.includes(command)) return cards.run(command, rest, { store, env, out, err, local, cwd, caller });
  if (command === "check") return require("./check-invariants").main(rest, { store, env, out });
  if (command === "sweep") return require("./sweep-apply").run(rest, { store, env, out, err, cwd, caller });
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
      if (store.read().batch) return fail("Batch open: new work goes through story idea");
      if (all("--step").length && caller()) return fail('Agents add ideas, not steps: story idea "<text>" --from <id>');
      return told(store.change((list) => S.addStory(list, { ...fields, title: rest[0], steps: all("--step"), serves: option("--serves") }, { by, now: now(), kinds: store.kinds, config: store.config }), { placement: { agent: Boolean(caller()), track: option("--track") } }), "Added");
    }
    case "set": {
      if ("parent" in fields) { const refused = require("./triage-pass").homeRefusal(store, { env, cwd, caller }); if (refused) return fail(refused); } // a home: value 13, nothing else of the call is written
      if (rest.includes("--stage")) return fail("trickster story set: --stage is removed: a stage follows the branch and the PR; `story hold <id> \"<why>\"` and `story resume <id>` set the flag, `story done <id>` resolves");
      if (rest.includes("--force") && caller()) return fail(`trickster story set: a subagent's --force is refused: ask the main conversation to force the field (a subagent's call in the last 30 s may be the cause: the owner can run it from a terminal)`);
      // The one typed-change gate, shared with the dashboard's moves (typed-set.js)
      let result = typedSet(store, id, fields, { by, force: option("--force"), actor: env.TRICKSTER_AGENT || by, agent: Boolean(env.TRICKSTER_AGENT), now: now(), why: option("--why") });
      for (const text of all("--step")) if (!result.error) result = change((list) => S.stepStory(list, id, { add: text, type: "task", serves: option("--serves") }, { now: now(), agent: Boolean(caller()) }));
      const code = told(result, "Updated"); if (!result.error) require("./related").print(store, id, out); return code; // #1142: a main story's related open stories, one table
    }
    case "show": case "log": {
      const found = S.find(store.read(), id);
      if (found.error) return fail(found.error);
      out(command === "log" ? logText(found.item) : showText(found.item, { full: rest.includes("--full"), list: store.read() }));
      const branchLine = command === "show" && require("./branch-setting").showLine(store, found.item);
      if (branchLine) out(branchLine);
      return 0;
    }
    case "delete": {
      if (env.TRICKSTER_AGENT) return told(change((list) => agentProposal(list, id, "Drop", option("--reason"), { by: env.TRICKSTER_AGENT, now: now() })), "Proposed drop of");
      const result = store.change((list) => S.removeStory(list, id), { why: option("--why") });
      const code = told(result, "Deleted");
      if (result.unlinked?.length) out(`  its sub-stories stay, without a main story: ${result.unlinked.map((one) => `#${one}`).join(", ")}`);
      return code;
    }
    case "move": return told(change((list) => S.moveStory(list, id, option("--before") ?? null, { now: now() })), "Moved");
    case "step": return told(change((list) => S.stepStory(list, id, { add: rest[3], type: rest[2], serves: option("--serves") }, { now: now(), agent: Boolean(caller()) })), "Step added to");
    case "step-done": case "step-undo": case "tick": case "untick": {
      const who = option("--by") || env.TRICKSTER_AGENT || "claude";
      return told(change((list) => {
        const found = S.find(list, id);
        if (found.error) return found;
        // a resolved step has no tick for anyone: stepStory's guard answers before the agent's own-story rule
        const resolved = (found.item.steps || []).some((step) => step.id === Number(rest[1]) && noTick(step));
        if (!resolved && env.TRICKSTER_AGENT && found.item.agent !== env.TRICKSTER_AGENT) return { status: 409, error: `#${id}: an agent may tick only its own story's steps` };
        return S.stepStory(list, id, { step: rest[1], done: ["tick", "step-done"].includes(command) }, { by: env.TRICKSTER_AGENT || who, now: now() });
      }), "Step of");
    }
    case "note": return told(change((list) => S.withItem(list, id, (item) => extras.saveNote(item, rest[1], { by, now: now() }), { now: now() })), "Note on");
    case "note-answered": return told(change((list) => S.withItem(list, id, (item) => extras.answerNote(item, rest[1], now()), { now: now() })), "Note answered on");
    case "picture": {
      const files = rest.slice(1).filter((one, at, others) => !one.startsWith("--") && !["--label", "--by"].includes(others[at - 1]));
      const label = rest.includes("--label") ? option("--label") : undefined;
      const replace = rest.includes("--replace");
      if (!files.length) return fail("Usage: trickster story picture <id> <file.png> [<file>…] [--label \"<text>\" [--replace]]");
      if (replace && !rest.includes("--label")) return fail("trickster story picture: --replace needs --label");
      if (rest.includes("--label")) {
        const bad = pictures.labelProblem(label);
        if (bad) return fail(`trickster story picture: ${bad}`);
        if (files.length > 1) return fail("trickster story picture: one file per --label");
      }
      const stored = [];
      const drop = () => { for (const one of stored) fs.rmSync(one.path, { force: true }); };
      for (const file of files) {
        let link; // a link as the source is refused: the copy would read whatever it points at
        try { link = fs.lstatSync(file).isSymbolicLink(); } catch { drop(); return fail(`No file ${file}`); }
        if (link) { drop(); return fail(`${file} is a link: name the file itself`); }
        const saved = pictures.savePicture(store.dir, { type: pictures.typeOfFile(file), data: fs.readFileSync(file) });
        if (saved.error) { drop(); return fail(`${file}: ${saved.error}`); }
        stored.push({ path: saved.path, by, at: new Date(now()).toISOString(), ...(label === undefined ? {} : { label }) });
      }
      // the new copy is accepted first; the older ones with that label (this story's only) go in the same change, their files after it
      const gone = [];
      const result = change((list) => S.withItem(list, id, (item) => {
        const old = replace ? (item.pictures || []).filter((one) => one.label === label) : [];
        gone.push(...old.map((one) => one.path));
        return { item: { ...item, pictures: [...(item.pictures || []).filter((one) => !old.includes(one)), ...stored] } };
      }, { now: now() }));
      if (result.error) drop(); else pictures.removePictures(store.dir, gone);
      return told(result, "Pictures added to");
    }
    case "merge": {
      const into = local(rest[1]);
      if (into.error) return fail(into.error);
      const result = store.change((list) => {
        const a = S.find(list, id);
        const b = S.find(list, into.id);
        if (!a.item || !b.item) return a.item ? b : a;
        return mergeStories(list, { from: a.item, into: b.item }, now());
      }, { why: option("--why"), agent: Boolean(env.TRICKSTER_AGENT) });
      return told(result, result.removed ? `Merged #${result.removed.id} into` : "Merged");
    }
    case "fact": {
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
    default: return fail(`trickster story: unknown command ${command} (list, add, set, show, done, fact, watch, …: see scripts/story/cli.js)`);
  }
  }, { store, before, command, args: rest, out, err });
}
module.exports = { main: (args, options = {}) => require("./state-refusal").withStateErrors(() => main(args, options),
  { root: options.cwd, err: options.err, command: `story ${args.slice(0, 2).join(" ")}` }), parse };
