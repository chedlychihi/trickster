// `trickster story …`, the orchestrator's part (cli.js keeps the list, cli-more.js the memory):
//   card save <id> <card.md> [--for builder|codex|either] [--path light] | card show <id> | card brief <id>
//   card check <card.md> | card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]
//   card rules builder|codex|either [--scratchpad <dir>]
//   batch set <name> <id>… [--goal "<goal>"] | batch line | batch show | batch clear
//   orchestrate [--fix] [--batch-done]        the left-out stories (orchestrate.js)
// Cards and briefs need the tests-written fact for prGate.testsFirst kinds, except a qualifying light path card.
// Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const Cards = require("./cards");
const { find } = require("./stories");
const { branchName } = require("./clone");
const { batchLine } = require("./orchestrate");

const COMMANDS = ["card", "batch", "orchestrate"];
const readFile = (file) => (file && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null);

function card(rest, { store, out, err, local, cwd, env }) {
  const [sub, target] = rest;
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const fail = (line) => { err(line); return 1; };
  const storyOf = () => {
    const ref = local(target);
    if (ref.error) return ref;
    return find(store.read(), ref.id);
  };
  switch (sub) {
    case "check": case "save": {
      const text = readFile(sub === "check" ? target : rest[2]);
      if (text === null) return fail(`Usage: trickster story card ${sub === "check" ? "check <card.md>" : "save <id> <card.md>"}`);
      const result = Cards.check(text, store.config);
      const missing = result.ok ? null : `Card is missing: ${result.missing.join(", ")}${result.refusal ? `\n${result.refusal}` : ""}`;
      if (sub === "check") { out(missing || "Card complete"); return missing ? 1 : 0; }
      const found = storyOf();
      if (found.error) return fail(found.error);
      const route = option("--path");
      if (rest.includes("--path") && route !== "light") return fail("--path is light");
      if (route && env?.TRICKSTER_AGENT) return fail(`#${found.item.id} can't take the light path: only the main conversation picks it; save the card without --path light`);
      const who = option("--for") || "either";
      const gate = Cards.gateRefusal(store, found.item, { card: { text, path: route, for: who } });
      if (gate) return fail(`Card refused: ${gate}`);
      if (missing) return fail(missing);
      if (!Cards.FORS.includes(who)) return fail(`--for is one of ${Cards.FORS.join(", ")}`);
      Cards.saveCard(store.dir, found.item.id, text, { for: who, path: route, now: store.now() });
      out(`Card saved on #${found.item.id} (for ${who})`);
      // Never a refusal: another open branch changing the same file is a warning (docs/specs/spec-aware-planner.md, Flow 7)
      for (const line of require("./specs").overlapWarnings(store, found.item.id, Cards.pathsIn(Cards.sectionsOf(text).Files))) err(line);
      return 0;
    }
    case "show": {
      const found = storyOf();
      if (found.error) return fail(found.error);
      const saved = Cards.readCard(store.dir, found.item.id);
      if (!saved) return fail(`No job card on story #${found.item.id}`);
      out(saved.text.trimEnd());
      return 0;
    }
    case "brief": {
      const found = storyOf();
      if (found.error) return fail(found.error);
      const gate = Cards.gateRefusal(store, found.item);
      if (gate) return fail(gate);
      const saved = Cards.readCard(store.dir, found.item.id);
      if (!saved) return fail(`No job card on story #${found.item.id}: trickster story card save ${found.item.id} <card.md>`);
      const comparison = Cards.targetComparison(saved.text, cwd, store.config);
      if (comparison.reason) return fail(comparison.reason);
      const branch = Cards.testsWrittenOf(store, found.item.id)?.data?.branch || found.item.link?.branch || branchName(found.item, store.clone(), store.config.branches.prefixes, store.kinds);
      out(Cards.brief({ id: found.item.id, branch, compare: comparison.compare }));
      return 0;
    }
    case "review": {
      const text = readFile(target);
      const stat = readFile(rest[2]);
      if (text === null || stat === null) return fail("Usage: trickster story card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]");
      const result = Cards.review(text, stat);
      out(Cards.formatReview(result));
      const base = option("--base");
      const branch = option("--branch");
      if (!base || !branch) return result.ok ? 0 : 1;
      let log;
      try { log = execFileSync("git", ["log", "--reverse", "--no-merges", "--name-only", "--format=%x01%s", `${base}..${branch}`], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); } catch (error) {
        out(`Order: git can't read ${base}..${branch} (${String(error.stderr || error.message).trim().split("\n")[0]})`);
        return 1;
      }
      const order = Cards.testsFirst(Cards.commitsOf(log));
      out(order.ok ? 'Order: a "Tests first:" commit comes before the code.' : `Order: ${order.problem}`);
      out("Tests: run the affected test files once; the full suite runs in the ship check.");
      return result.ok && order.ok ? 0 : 1;
    }
    case "rules": {
      if (!Cards.FORS.includes(target)) return fail("Usage: trickster story card rules builder|codex|either [--scratchpad <dir>]");
      out(Cards.rules(target, { root: cwd, config: store.config, scratchpad: option("--scratchpad") }));
      return 0;
    }
    default: return fail("Usage: trickster story card save|show|brief|check|review|rules …");
  }
}

function batch(rest, { store, out, err, local }) {
  const fail = (line) => { err(line); return 1; };
  const [sub, name] = rest;
  if (sub === "line") { const line = batchLine(store.read()); if (line) out(line); return 0; }
  if (sub === "show") { const saved = store.read().batch; out(saved ? `Batch ${saved.name}${saved.goal ? `: ${saved.goal}` : ""} (${saved.ids.map((id) => `#${id}`).join(", ")})` : "No batch"); return 0; }
  if (sub === "clear") { const done = store.change((list) => { const { batch: _, ...rest_ } = list; return { list: rest_ }; }); if (done.error) return fail(done.error); out("Batch cleared"); return 0; }
  if (sub !== "set" || !name) return fail('Usage: trickster story batch set <name> <id>… [--goal "<goal>"] | line | show | clear');
  const goalAt = rest.indexOf("--goal");
  const refs = rest.slice(2, goalAt < 0 ? undefined : goalAt);
  if (!refs.length) return fail("A batch names its stories: trickster story batch set <name> <id>…");
  const ids = [];
  for (const ref of refs) {
    const parsed = local(ref);
    if (parsed.error) return fail(parsed.error);
    ids.push(Number(parsed.id));
  }
  const done = store.change((list) => {
    const absent = ids.filter((id) => !list.items.some((item) => item.id === id && item.stage !== "done"));
    if (absent.length) return { status: 404, error: `No open story ${absent.map((id) => `#${id}`).join(", ")}` };
    return { list: { ...list, batch: { name, goal: goalAt < 0 ? null : rest[goalAt + 1] || null, ids, at: new Date(store.now()).toISOString() } } };
  });
  if (done.error) return fail(done.error);
  out(`Batch ${name}: ${ids.map((id) => `#${id}`).join(", ")}`);
  return 0;
}

function run(command, rest, context) {
  if (command === "card") return card(rest, context);
  if (command === "batch") return batch(rest, context);
  return require("./orchestrate").main(rest, context);
}

module.exports = { COMMANDS, run };
