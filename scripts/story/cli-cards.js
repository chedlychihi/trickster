// `trickster story …`, the orchestrator's part (cli.js keeps the list, cli-more.js the memory):
//   card save <id> <card.md> [--for builder|codex|either] [--route tiny|normal|risky] | card show <id> | card brief <id> [--cloud] [--outside --why "<reason>"]
//   card check <card.md> [--for builder|codex|either] | card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]
//   card rules builder|codex|either [--scratchpad <dir>]
//   batch …                                   the plan (batch.js)
//   orchestrate [--fix] [--batch-done] [--limits]  the usage limits, then the left-out stories (orchestrate.js)
// Small-route builders write tests first; risky and already started full chains keep the test-writer's fact gate.
// Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const Cards = require("./cards");
const { withLock } = require("../lib/artifacts");
const { find, withItem } = require("./stories");
const Route = require("./route");
const { branchName } = require("./clone");
const Branch = require("./branch-setting");
const { hasSpecStage, extensionKinds } = require("./stages");
const { logEntry } = require("./management");

const COMMANDS = ["card", "batch", "orchestrate"];
const readFile = (file) => (file && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null);
const saveAgain = (card, why) => `${card} can't be read (${why}): save it again in the new shape (trickster story card save <id> <card.md>)`;

function card(rest, { store, out, err, local, cwd, env, caller }) {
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
      const lacks = (forWho) => {
        const result = Cards.check(text, store.config, { for: forWho });
        return result.ok ? null : `Card is missing: ${result.missing.join(", ")}${result.refusal ? `\n${result.refusal}` : ""}`;
      };
      if (sub === "check") {
        const forWho = option("--for") || "either";
        if (!Cards.FORS.includes(forWho)) return fail(`--for is one of ${Cards.FORS.join(", ")}`);
        const missing = lacks(forWho);
        out(missing || "Card complete");
        return missing ? 1 : 0;
      }
      const found = storyOf();
      if (found.error) return fail(found.error);
      const id = found.item.id;
      if (env?.TRICKSTER_AGENT) return fail(`Card refused: #${id}: only the main conversation saves a card or picks its route (--route)`);
      if (rest.includes("--path") && option("--path") !== "light") return fail("--path is gone: --route tiny|normal|risky");
      if (rest.includes("--path")) err("note: --path light is read as --route tiny (the light path became the tiny route)");
      const flag = rest.includes("--path") ? "tiny" : option("--route");
      if (rest.includes("--route") && !Route.ROUTES.includes(flag)) return fail(`--route is one of ${Route.ROUTES.join(", ")}`);
      const chosen = Route.chooseRoute(found.item, text, { config: store.config, root: store.root, flag, savedAt: Cards.readCard(store.dir, id)?.at });
      if (chosen.error) return fail(`Card refused: ${chosen.error}`);
      const { route } = chosen;
      let who = option("--for") || "either";
      if (route.path === "tiny" && who === "codex") return fail(`Card refused: #${id} is on the tiny route: its builder writes the test; save it --for builder, or --route normal for Codex`);
      if (route.path === "tiny" && who === "either") { who = "builder"; err(`note: #${id} is on the tiny route: saved --for builder (its builder writes the test)`); }
      // the design probe speaks first for a feature with no spec (its line says where it looked), then the spec-ready gate, then the tests-first gate (#857)
      const probe = require("./design-probe").cardRefusal(store, found.item, { route: route.path, warn: (line) => err(`warning: ${line}`) });
      if (probe) return fail([probe, require("./spec-ready").specReady(store, found.item, { route: route.path })].filter(Boolean).join("\n")); // both lines: the probe's and, when the spec is not ready, the gate's
      const gate = Cards.gateRefusal(store, found.item, { route: route.path, for: who, start: false });
      if (gate) return fail(`Card refused: ${gate}`);
      const never = who === "codex" && require("../codex/kinds").refusal(id, text, store.config, store.root);
      if (never) return fail(`Card refused: ${never}`);
      const missing = lacks(who);
      if (missing) return fail(missing);
      if (!Cards.FORS.includes(who)) return fail(`--for is one of ${Cards.FORS.join(", ")}`);
      return withLock(path.join(store.dir, "story-start"), () => {
        if (startRefused(store, id, Cards.filesOf(text), { env, err })) return 1;
        const items = Route.buildItems(text), big = items > Route.NIGHT_ITEMS && !require("./spec-parts").partSteps(found.item).length; // #438 Fix 9c: the mark rides on the route, which each save replaces
        const { tooBig: _, ...plain } = route;
        const stored = store.change((list) => withItem(list, id, (item) => ({ item: { ...item, route: big ? { ...plain, tooBig: true } : plain, storyBranchRule: Branch.ruleOf(store, item, text) } }), { now: store.now() }));
        if (stored.error) return fail(stored.error);
        Cards.saveCard(store.dir, id, text, { for: who, now: store.now() });
        out(`Card saved on #${id} (for ${who})`);
        out(`#${id} route ${route.path}: ${route.why}`);
        const old = require("./links").leftBehind(found.item, require("./view").readView(store.dir), require("./facts").readFacts(store.factsFile).facts);
        if (old) out(`#${id} was reopened after PR #${old.pr} merged and is still on its branch ${old.branch}: trickster story set ${id} --branch <new branch>`);
        if (big) {
          out(`#${id} is too big for a night: ${items} code files, at most ${Route.NIGHT_ITEMS} fit; split it (the parent keeps the shared spec):`);
          for (let part = 1; part <= Math.ceil(items / Route.NIGHT_ITEMS); part += 1) out(`trickster story add ${JSON.stringify(`${found.item.title} (part ${part})`)} --parent ${id}`);
        }
        // a missing `Probe` row is a note, never a refusal (rule design-probe)
        if (!Cards.parseCard(text).know?.Probe && hasSpecStage(found.item.kind, extensionKinds(store.config))) err(`note: #${id}'s card has no Probe row (rule design-probe)`);
        return 0;
      });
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
      const outside = rest.includes("--outside"), why = option("--why")?.trim();
      if (outside && (env?.TRICKSTER_AGENT || caller?.())) return fail("card brief --outside: only the main conversation chooses an outside start");
      if (outside && (!why || why.startsWith("--"))) return fail('card brief --outside needs --why "<reason>"');
      const found = storyOf();
      if (found.error) return fail(found.error);
      const gate = Cards.gateRefusal(store, found.item, { start: false });
      if (gate) return fail(gate);
      const saved = Cards.readCard(store.dir, found.item.id);
      if (!saved) return fail(`No job card on story #${found.item.id}: trickster story card save ${found.item.id} <card.md>`);
      const old = Cards.unreadable(saved.text);
      if (old) return fail(saveAgain(`#${found.item.id}'s card`, old));
      const comparison = Cards.targetComparison(saved.text, cwd, store.config, found.item.id);
      if (comparison.reason) return fail(comparison.reason);
      try { found.item = require("./shared-branch").moveOwn(store, found.item); } catch (error) { return fail(`Own branch: ${error.message}`); } // #1142: a story agreed on a shared docs branch builds on its own
      const branch = found.item.link?.branch || Cards.testsWrittenOf(store, found.item.id)?.data?.branch || branchName(found.item, store.clone(), store.config.branches.prefixes, store.kinds);
      let base, refused = false;
      try {
        base = withLock(path.join(store.dir, "story-start"), () => {
          if (startRefused(store, found.item.id, Cards.filesOf(saved.text), { env, err })) { refused = true; return null; }
          return require("../ship/story-branch").open(store, found.item.id, { env });
        });
      } catch (error) { return fail(`Story branch: ${error.message}`); }
      if (refused) return 1;
      if (outside) {
        const now = store.now();
        const noted = store.change((list) => withItem(list, found.item.id, (item) => {
          const result = logEntry(item, "note", `outside the batch: ${why}`, { now });
          return result.error ? result : { item: { ...result.item, outsideBatch: { at: new Date(now).toISOString(), why } } };
        }, { now }));
        if (noted.error) return fail(noted.error);
      }
      out(Cards.brief({ id: found.item.id, branch, compare: comparison.compare }));
      const profile = require("../lib/workflow-mode").profileOf(store.root, store.config);
      for (const line of require("../lib/config-work").startLines(profile.agents, "builder")) out(line);
      if (found.item.route?.path !== "tiny") out(`Chain: ${Cards.chainOf(store, found.item)}`);
      if (base) out(`Part base: origin/${base}`);
      if (!rest.includes("--cloud")) return 0;
      // a cloud build: the Windows rules, and its session recorded for the watcher
      out(`\n${Cards.cloudRules({ root: cwd, config: store.config })}`);
      require("./cloud").recordCloud(store, found.item, branch);
      return 0;
    }
    case "review": {
      const text = readFile(target);
      const stat = readFile(rest[2]);
      if (text === null || stat === null) return fail("Usage: trickster story card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]");
      const old = Cards.unreadable(text);
      if (old) return fail(saveAgain("The card", old));
      const result = Cards.review(text, stat, store.config);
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

/** The start check (docs/specs/parallel-builds.md): prints its warnings and refusals on stderr; true when it refuses */
function startRefused(store, id, files, { env, err }) {
  const check = require("./overlap").startCheck(store, id, files, { env });
  [...check.warn, ...check.refuse].forEach((line) => err(line));
  return check.refuse.length > 0;
}

function run(command, rest, context) {
  if (command === "card") return card(rest, context);
  if (command === "batch") return require("./batch").run(rest, context);
  return require("./orchestrate").main(rest, context);
}

module.exports = { COMMANDS, run };
