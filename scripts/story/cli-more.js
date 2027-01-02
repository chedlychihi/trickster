// `trickster story …`, the project's memory around the stories (cli.js keeps the list itself):
//   spec-ready <id> [--agreed | --unattended]   is the spec ready; write the owner's yes (spec-agree.js, #857)
//   estimate <id>                           a story's phases and total
//   notes --for <id> [--take <list>.<n>,…]  the punch-list notes on a story's files; take closes them (list-notes.js, #917)
//   low <id>.<n> idea | "drop <reason>"     the main conversation answers a reviewer's low (verdict-lows.js, #1151)
//   of --branch <b> [--pr <n>]              the open story of a running check (exit 1: none)
//   handoff write <id> --status DONE|DONE_WITH_CONCERNS|BLOCKED --branch <b> --worktree <abs> --pr-body <abs> --tests <n/m>
//   handoff show <id> | handoff session ["<text>"]
//   recap <id> new|better|fixed "<what>" "<gives>" | recap [--next | --since <…>] [--all]   (recap.js, #1010)
//   retro gather | report | page | pick | due | log | close      (retro.js, retro-log.js)
// Tests: test/story/phase3-stories.test.js.
const { find } = require("./stories");
const Facts = require("./facts");
const estimates = require("./estimates");
const { storyFor } = require("./check-story");
const handoffs = require("./handoffs");

const COMMANDS = ["hold", "resume", "estimate", "of", "handoff", "retro", "spec-ready", "notes", "low", "reopen", "recap"];

function run(command, rest, { store, env = process.env, out = console.log, err = console.error, local, caller }) {
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const all = (name) => rest.flatMap((arg, at) => (arg === name && rest[at + 1] !== undefined ? [rest[at + 1]] : []));
  const fail = (line) => { err(line); return 1; };
  const now = store.now();
  const facts = () => Facts.readFacts(store.factsFile).facts;
  const kinds = () => { const list = store.read(); return (id) => list.items.find((item) => item.id === id)?.kind || null; };
  const ctx = () => ({ facts: facts(), now, clone: store.clone(), kindOf: kinds() });
  switch (command) {
    case "hold": case "resume": return require("./waits").run(command, rest, { store, env, out, err, local, caller }); // #931: a hold names what ends it
    case "reopen": return require("./reopen").run(rest, { store, env, out, err, local, caller }); // #993: a Done story open again
    case "spec-ready": return require("./spec-agree").run(rest, { store, env, out, err, local, caller }); // #857: the spec's yes, written down
    case "estimate": {
      const ref = local(rest[0]);
      if (ref.error) return fail(ref.error);
      const found = find(store.read(), ref.id);
      if (found.error) return fail(found.error);
      const estimated = estimates.storyEstimate(found.item, ctx());
      out(estimates.storyLine(estimated, estimates.place(estimated, estimates.freshLanes(now), now).end));
      return 0;
    }
    case "of": {
      const found = storyFor(store.read().items, { branch: option("--branch"), pr: option("--pr") }, store.clone());
      if (!found) return fail(`No open story for ${option("--branch") || `PR #${option("--pr")}`}`);
      out(`#${found.id} ${found.title}`);
      return 0;
    }
    case "handoff": {
      const [sub, id] = rest;
      if (sub === "write") {
        const done = handoffs.writeHandoff(store.dir, local(id).id ?? id, { status: option("--status"), branch: option("--branch"), worktree: option("--worktree"), prBody: option("--pr-body"), tests: option("--tests") }, { now });
        if (done.problems) return fail(`Hand-off not saved:\n${done.problems.map((line) => `- ${line}`).join("\n")}`);
        out(`#${id} hand-off saved: ${done.saved}`);
        return 0;
      }
      if (sub === "show") {
        const saved = handoffs.readHandoff(store.dir, local(id).id ?? id);
        if (!saved) return fail(`No hand-off for #${id}`);
        out(JSON.stringify(saved, null, 2));
        return 0;
      }
      if (sub === "session") {
        if (id === undefined) {
          const saved = handoffs.readSession(store.dir);
          out(saved?.text ? `Hand-off (saved ${saved.at}):\n${saved.text}${saved.changes?.length ? `\n\nWhat changed since the hand-off before:\n${saved.changes.join("\n")}` : ""}` : "No hand-off saved");
          out(handoffs.punchText(store.read()));
          return 0;
        }
        const before = handoffs.readSession(store.dir);
        const done = handoffs.saveSession(store.dir, id, { now, changes: before?.at ? require("./changes").storeLines(store, before.at) : [] });
        if (done.error) return fail(done.error);
        out("Session hand-off saved");
        out(handoffs.punchText(store.read()));
        return 0;
      }
      return fail("Usage: trickster story handoff write <id> … | show <id> | session [\"<text>\"]");
    }
    case "recap": return require("./recap").run(rest, { store, out, err, local, terminal: process.stdout.isTTY, columns: process.stdout.columns }); // #1010
    case "low": return require("./verdict-lows").run(rest, { store, env, out, err, local, caller });
    case "notes": return require("./list-notes").run(rest, { store, env, out, err, local, caller });
    case "retro": return require("./retro").run(rest, store, { env, out, err, caller });
    default: return null;
  }
}

module.exports = { COMMANDS, run };
