// `trickster story …`: the story list from the command line (the main checkout's <state>/stories.json, from any
// worktree). One line per change; a refusal on stderr with exit 1.
//   list                                  the groups (Needs you, Agents working, Next, Waiting merge, On hold), Done, the other clone's
//   add "<title>" [fields] [--step "<text>"]… [--by you]      fields: --details --kind --stage --needs --agent --pr --branch
//   set <id> [fields] [--next] [--force "<reason>"]            --part --parts --parent [--force-split] --after <id|PR #n>…
//                                                              --tag --size S|M|L --about --next-up --release --title --seen
//   show <id> [--full] | log <id> | done <id> | undo <id> | delete <id> | move <id> [--before <id>]
//   step <id> "<text>" | step-done <id> <n> | step-undo <id> <n> | task <id> "<text>" | tick <id> <n> [--by <who>] | untick <id> <n>
//   note <id> "<text>" | note-answered <id> "<what I did>" | picture <id> <file>… | merge <from> <into>
//   fact <id> <kind> [--by <actor>] [--data '<json>']     a fact, then the stories reconciled (facts.js KINDS)
//   watch [--once] | clone [<letter>] | pr-name <id> | release-import <gaps.json>
//   estimate, plan, of, decision, decisions, round, handoff, retro: the project's memory (cli-more.js)
//   card, batch, orchestrate: the job card and its tests-first gate, the batch, the orchestrator's check (cli-cards.js)
// A stage, agent or PR a fact decided is refused when typed, unless --force "<reason>" (recorded as a forced fact).
// Tests: test/phase3-stories.test.js, test/journeys/two-clones.test.js.
const fs = require("node:fs");
const S = require("./stories");
const extras = require("./extras");
const { openStore } = require("./store");
const { listText, showText, logText } = require("./print");
const { parseRef, branchName, prTitle } = require("./clone");
const pictures = require("./pictures");
const { mergeStories } = extras;

const FIELDS = [["--title", "title"], ["--details", "details"], ["--kind", "kind"], ["--stage", "stage"], ["--needs", "needs"], ["--agent", "agent"], ["--pr", "pr"],
  ["--branch", "branch"], ["--parts", "parts"], ["--parent", "parent"], ["--tag", "tag"], ["--size", "size"], ["--about", "about"], ["--next-up", "nextUp"], ["--release", "release"]];
const SWITCHES = [["--next", "next"], ["--part", "part"], ["--force-split", "forceSplit"], ["--seen", "seen"]];
// The fields a fact decides (sync.js factsDecided): typed only with --force
const DERIVED = { stage: "stage", agent: "agent", pr: "pr" };

function parse(args) {
  const option = (name) => { const at = args.indexOf(name); return at < 0 || args[at + 1] === undefined ? undefined : args[at + 1]; };
  const all = (name) => args.flatMap((arg, at) => (arg === name && args[at + 1] !== undefined ? [args[at + 1]] : []));
  const fields = {};
  for (const [flag, key] of FIELDS) if (args.includes(flag)) fields[key] = option(flag) ?? "";
  for (const [flag, key] of SWITCHES) if (args.includes(flag)) fields[key] = true;
  if (args.includes("--after")) fields.after = all("--after");
  return { option, all, fields };
}

function main(args, { cwd = process.cwd(), env = process.env, out = console.log, err = console.error } = {}) {
  const [command = "list", ...rest] = args;
  const { option, all, fields } = parse(rest);
  let store;
  try { store = openStore(cwd); } catch (error) {
    // A bad config or no git checkout: its one line, never a stack
    if (error.name === "ConfigError" || /not in a git checkout|has not imported/.test(error.message)) { err(`trickster story: ${error.message}`); return 1; }
    throw error;
  }
  const now = store.now;
  const by = option("--by") === "you" ? "you" : "claude";
  const fail = (error) => { err(error); return 1; };
  const told = (result, verb) => {
    if (result.error) return fail(result.error);
    out(`${verb} #${result.item.id}: ${result.item.title}`);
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
  if (more.COMMANDS.includes(command)) return more.run(command, rest, { store, env, out, err, local });
  const cards = require("./cli-cards");
  if (cards.COMMANDS.includes(command)) return cards.run(command, rest, { store, env, out, err, local, cwd });
  const target = local(rest[0]);
  const needsTarget = !["list", "add", "watch", "clone", "release-import", "fact"].includes(command);
  if (needsTarget && target.error) return fail(target.error);
  const id = target.id;
  const change = (apply) => store.change(apply);

  switch (command) {
    case "check-tests": return require("../checks/feature-tests").run(cwd, store, id, { out, err });
    case "list": out(listText(store.read(), { file: store.file })); return 0;
    case "clone": {
      if (!rest[0]) { out(store.clone() ? `This clone is ${store.clone()}` : "No clone letter yet: trickster story clone <letter>"); return 0; }
      const set = store.setClone(rest[0]);
      if (set.error) return fail(set.error);
      out(`This clone is ${set.cloneId}: its stories are ${set.cloneId}-<n> outside it`);
      return 0;
    }
    case "add": {
      if (!rest[0] || rest[0].startsWith("--")) return fail('Usage: trickster story add "<title>" [--details …] [--kind …] [--step "…"]…');
      return told(change((list) => S.addStory(list, { ...fields, title: rest[0], steps: all("--step") }, { by, now: now() })), "Added");
    }
    case "set": {
      const item = store.read().items.find((one) => String(one.id) === id);
      const decided = Object.keys(DERIVED).filter((key) => key in fields && item?.factsDecided?.[key]);
      const force = option("--force");
      const fixed = item && "kind" in fields && fields.kind !== item.kind ? require("./cards").kindFixed(store, item) : null;
      if (fixed) return fail(fixed);
      if (decided.length && !force) return fail(decided.map((key) => `#${id} ${key} follows from ${item.factsDecided[key].fact}: record a fact, or --force "<reason>"`).join("\n"));
      const forced = Object.fromEntries(decided.map((key) => [key, fields[key]]));
      const typed = Object.fromEntries(Object.entries(fields).filter(([key]) => !decided.includes(key)));
      let result = Object.keys(typed).length || !decided.length ? change((list) => S.setStory(list, id, typed, { by, now: now() })) : { item };
      if (!result.error && decided.length) {
        const recorded = store.record({ story: id, kind: "forced", by: env.TRICKSTER_AGENT || by, data: { fields: forced, reason: force } });
        if (recorded.error) return fail(recorded.error);
        result = { item: store.read().items.find((one) => String(one.id) === id) };
      }
      for (const text of all("--step")) if (!result.error) result = change((list) => S.stepStory(list, id, { add: text }, { now: now() }));
      return told(result, "Updated");
    }
    case "show": case "log": {
      const found = S.find(store.read(), id);
      if (found.error) return fail(found.error);
      out(command === "log" ? logText(found.item) : showText(found.item, { full: rest.includes("--full") }));
      return 0;
    }
    case "done": return told(change((list) => S.doneStory(list, id, { by, now: now() })), "Done");
    case "undo": return told(change((list) => S.undoStory(list, id, { now: now() })), "Open again");
    case "delete": {
      const result = change((list) => S.removeStory(list, id));
      const code = told(result, "Deleted");
      if (result.unlinked?.length) out(`  its sub-stories stay, without a main story: ${result.unlinked.map((one) => `#${one}`).join(", ")}`);
      return code;
    }
    case "move": return told(change((list) => S.moveStory(list, id, option("--before") ?? null, { now: now() })), "Moved");
    case "step": return told(change((list) => S.stepStory(list, id, { add: rest[1] ?? "" }, { now: now() })), "Step added to");
    case "step-done": case "step-undo": return told(change((list) => S.stepStory(list, id, { step: rest[1], done: command === "step-done" }, { now: now() })), "Step of");
    case "task": return told(change((list) => S.withItem(list, id, (item) => extras.addTask(item, rest[1], now()), { now: now() })), "Task added to");
    case "tick": case "untick": {
      const who = option("--by") || env.TRICKSTER_AGENT || "claude";
      return told(change((list) => S.withItem(list, id, (item) => extras.setTask(item, rest[1], command === "tick", who, now()), { now: now() })), command === "tick" ? "Task ticked on" : "Task unticked on");
    }
    case "note": return told(change((list) => S.withItem(list, id, (item) => extras.saveNote(item, rest[1], { by, now: now() }), { now: now() })), "Note on");
    case "note-answered": return told(change((list) => S.withItem(list, id, (item) => extras.answerNote(item, rest[1], now()), { now: now() })), "Note answered on");
    case "picture": {
      const files = rest.slice(1).filter((one) => !one.startsWith("--"));
      if (!files.length) return fail("Usage: trickster story picture <id> <file.png> [<file>…]");
      const stored = [];
      for (const file of files) {
        if (!fs.existsSync(file)) return fail(`No file ${file}`);
        const saved = pictures.savePicture(store.dir, { type: pictures.typeOfFile(file), data: fs.readFileSync(file) });
        if (saved.error) return fail(`${file}: ${saved.error}`);
        stored.push({ path: saved.path, by });
      }
      return told(change((list) => S.withItem(list, id, (item) => ({ item: { ...item, pictures: [...(item.pictures || []), ...stored] } }), { now: now() })), "Pictures added to");
    }
    case "merge": {
      const into = local(rest[1]);
      if (into.error) return fail(into.error);
      const result = change((list) => {
        const a = S.find(list, id);
        const b = S.find(list, into.id);
        if (!a.item || !b.item) return a.item ? b : a;
        return mergeStories(list, { from: a.item, into: b.item }, now());
      });
      return told(result, result.removed ? `Merged #${result.removed.id} into` : "Merged");
    }
    case "fact": {
      let data = {};
      try { data = option("--data") ? JSON.parse(option("--data")) : {}; } catch (error) { return fail(`--data is not JSON: ${error.message}`); }
      const done = store.record({ story: String(rest[0] ?? "").replace(/^#/, ""), kind: rest[1], by: option("--by") || env.TRICKSTER_AGENT || "claude", data });
      if (done.error) return fail(done.error);
      out(`Fact ${rest[1]} recorded for ${rest[0]}${done.refusals?.length ? `; refused: ${done.refusals.join("; ")}` : ""}${done.warning ? `; ${done.warning}` : ""}`);
      return 0;
    }
    case "watch": return require("./watcher").watch(store, { once: rest.includes("--once"), env, out, err });
    case "pr-name": {
      const found = S.find(store.read(), id);
      if (found.error) return fail(found.error);
      out(`${branchName(found.item, store.clone(), store.config.branches.prefixes)}\n${prTitle(found.item, store.clone())}`);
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
}

module.exports = { main, parse };
