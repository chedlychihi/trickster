// `trickster story …`, the project's memory around the stories (cli.js keeps the list itself):
//   spec-ready <id> [--agreed | --unattended]   is the spec ready; write the owner's yes (spec-agree.js, #857)
//   estimate <id> | plan <minutes>          a story's phases and total; the Next stories that fit in that time
//   plan --path                             the planner: Path, Parallel now, Parked, Postponed, Clashes (planner.js, specs.js)
//   notes --for <id> [--take <list>.<n>,…]  the punch-list notes on a story's files; take closes them (list-notes.js, #917)
//   low <id>.<n> idea | "drop <reason>"     the main conversation answers a reviewer's low (verdict-lows.js, #1151)
//   catch-up --merged <sha>                 after a merge: each open story branch merges the new base, never pushes (ship/base-sync.js)
//   of --branch <b> [--pr <n>]              the open story of a running check (exit 1: none)
//   decision add "<what>" [--why …] [--asked-by …] [--path <p>]… [--pr n] | decisions [--path <p>]…
//   round add <round.json> | round previous <area> | round outcome <round> <finding> '<json>'
//   handoff write <id> --status DONE|DONE_WITH_CONCERNS|BLOCKED --branch <b> --worktree <abs> --pr-body <abs> --tests <n/m>
//   handoff show <id> | handoff session ["<text>"]
//   recap <id> new|better|fixed "<what>" "<gives>" | recap [--next | --since <…>] [--all]   (recap.js, #1010)
//   retro gather | report | page | pick | due | log | close      (retro.js, retro-log.js)
// Tests: test/story/phase3-stories.test.js.
const fs = require("node:fs");
const { find } = require("./stories");
const { statesOf } = require("./stages");
const Facts = require("./facts");
const estimates = require("./estimates");
const { storyFor } = require("./check-story");
const memory = require("./memory");
const handoffs = require("./handoffs");

const COMMANDS = ["hold", "resume", "estimate", "plan", "of", "decision", "decisions", "round", "handoff", "retro", "catch-up", "spec-ready", "notes", "low", "reopen", "recap"];

const roundLine = (round) => `Round ${round.id} (${round.area}, ${round.kind}): ${round.counts.open} open, ${round.counts.fixed} fixed, ${round.counts.dropped} dropped`;
const readInput = (value) => JSON.parse(fs.existsSync(value) ? fs.readFileSync(value, "utf8") : value);

function run(command, rest, { store, env = process.env, out = console.log, err = console.error, local, caller }) {
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const all = (name) => rest.flatMap((arg, at) => (arg === name && rest[at + 1] !== undefined ? [rest[at + 1]] : []));
  const fail = (line) => { err(line); return 1; };
  const now = store.now();
  const facts = () => Facts.readFacts(store.factsFile).facts;
  const kinds = () => { const list = store.read(); return (id) => list.items.find((item) => item.id === id)?.kind || null; };
  const ctx = () => ({ facts: facts(), now, clone: store.clone(), kindOf: kinds() });
  const mem = memory.memoryOf(store.dir);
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
    case "plan": {
      if (rest[0] === "--path") {
        const list = store.read();
        out(require("./planner").planText(list, handoffs.readSession(store.dir), { ...ctx(), store, config: store.config, specs: require("./specs").specSources(store, list.items) }));
        return 0;
      }
      const minutes = Number(rest[0]);
      if (!(minutes > 0)) return fail("Usage: trickster story plan <minutes> | plan --path");
      const next = statesOf(store.read().items.filter((item) => item.stage !== "done")).find((state) => state.id === "next").items;
      out(estimates.plan(next, minutes, ctx()).text);
      return 0;
    }
    case "of": {
      const found = storyFor(store.read().items, { branch: option("--branch"), pr: option("--pr") }, store.clone());
      if (!found) return fail(`No open story for ${option("--branch") || `PR #${option("--pr")}`}`);
      out(`#${found.id} ${found.title}`);
      return 0;
    }
    case "decision": {
      if (rest[0] !== "add" || !rest[1]) return fail('Usage: trickster story decision add "<what>" [--why …] [--path <p>]…');
      const fields = { what: rest[1], why: option("--why"), askedBy: option("--asked-by"), paths: all("--path"), ...(option("--pr") ? { pr: Number(option("--pr")) } : {}), ...(option("--story") ? { story: Number(option("--story")) } : {}) };
      const done = mem.change((state) => { const added = memory.addDecision(state.decisions, fields, { now, by: env.TRICKSTER_AGENT || "claude" }); return added.error ? added : { ...added, memory: { ...state, decisions: added.decisions } }; });
      if (done.error) return fail(done.error);
      out(`Decision ${done.decision.id}: ${done.decision.what}`);
      return 0;
    }
    case "decisions": {
      const paths = all("--path");
      const { decisions } = mem.read();
      const shown = paths.length ? memory.history(decisions, paths, now) : { entries: decisions, warning: "" };
      if (shown.warning) out(shown.warning);
      for (const one of shown.entries) out(`${one.id}. ${one.date.slice(0, 10)} ${one.what}${one.why ? ` (why: ${one.why})` : ""}${one.paths.length ? ` [${one.paths.join(", ")}]` : ""}`);
      if (!shown.entries.length) out("No decisions recorded");
      return 0;
    }
    case "round": {
      const [sub, a, b, c] = rest;
      if (sub === "add") {
        let fields;
        try { fields = readInput(a); } catch (error) { return fail(`round add <file or JSON>: ${error.message}`); }
        const done = mem.change((state) => memory.addRound(state, fields, { now, by: env.TRICKSTER_AGENT || "claude" }));
        if (done.error) return fail(done.error);
        out(roundLine(done.round));
        return 0;
      }
      if (sub === "previous") {
        const found = memory.previousRound(mem.read(), a);
        if (!found.round) { out(`No round of ${a} yet`); return 0; }
        out([roundLine(found.round), ...found.round.findings.map((one) => `  ${one.id} ${one.priority} ${one.outcome.status}: ${one.evidence}${one.outcome.why ? ` (${one.outcome.why})` : ""}${one.outcome.pr ? ` (PR #${one.outcome.pr})` : ""}`)].join("\n"));
        return 0;
      }
      if (sub === "outcome") {
        let outcome;
        try { outcome = readInput(c); } catch (error) { return fail(`round outcome <round> <finding> '<json>': ${error.message}`); }
        const done = mem.change((state) => memory.setOutcome(state, a, b, outcome));
        if (done.error) return fail(done.error);
        out(roundLine(done.round));
        return 0;
      }
      return fail("Usage: trickster story round add <file> | previous <area> | outcome <round> <finding> '<json>'");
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
    case "recap": return require("./recap").run(rest, { store, out, err, local }); // #1010
    case "low": return require("./verdict-lows").run(rest, { store, env, out, err, local, caller });
    case "notes": return require("./list-notes").run(rest, { store, env, out, err, local, caller });
    case "catch-up": return require("../ship/base-sync").catchUp(store, { merged: option("--merged"), env, out, err });
    case "retro": return require("./retro").run(rest, store, { env, out, err, caller });
    default: return null;
  }
}

module.exports = { COMMANDS, run };
